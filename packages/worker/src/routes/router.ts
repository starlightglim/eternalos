/**
 * Route Dispatcher
 *
 * One dispatcher applies every route's declared policy (see the table in
 * routes/routeTable.ts): rate-limit bucket, then auth mode, then the handler
 * — decorating the response and mapping thrown errors to the canonical JSON
 * 500. This separates *what a route does* (handlers, in routes/*) from *how a
 * route is guarded* (middleware policy, declared per route).
 *
 * Behavior preserved from the original if/else chain in index.ts:
 * - Entries are walked in table order; the first match wins. A handler may
 *   return ROUTE_FALLTHROUGH when its inner conditions (e.g. a method
 *   sub-check) exclude the request, and matching continues with later
 *   entries — the legacy chain fell through the same way.
 * - A request consumes at most one rate-limit check: if an entry already
 *   applied its bucket, the unmatched-path fallback does not check again.
 * - Handler responses are decorated with CORS + security headers unless the
 *   entry opts out (routes with per-outcome decoration do it themselves).
 * - Dispatcher-generated responses keep their legacy header shapes: 401/429
 *   get CORS + security headers; the unmatched-path 404 and the error-mapping
 *   500 carry CORS headers only.
 */

import type { Env } from '../index';
import { resolveRouteAuth, type AuthContext, type AuthMode } from '../middleware/auth';
import { getCorsHeaders, withCors } from '../middleware/http';
import {
  addRateLimitHeaders,
  checkRateLimit,
  rateLimitResponse,
  type RateLimitConfig,
  type RateLimitResult,
} from '../middleware/rateLimit';
import { logStructured, resolveRequestId } from '../utils/logger';

/**
 * Returned by a handler whose inner conditions exclude this request;
 * dispatch continues with later entries (mirrors the legacy if/else
 * fallthrough, e.g. method-specific sub-routes).
 */
export const ROUTE_FALLTHROUGH: unique symbol = Symbol('ROUTE_FALLTHROUGH');
export type RouteHandlerResult = Response | typeof ROUTE_FALLTHROUGH;

/**
 * Path matcher: returns captured path parameters on match, null otherwise.
 * Table order is significant — the first matching entry handles the request.
 */
export type PathMatcher = (path: string) => string[] | null;

/** Exact pathname match. */
export const exact = (expected: string): PathMatcher =>
  (path) => (path === expected ? [] : null);

/** Pathname prefix match; the remainder (may contain '/') becomes param 0. */
export const prefix = (start: string): PathMatcher =>
  (path) => (path.startsWith(start) ? [path.slice(start.length)] : null);

/** Regex match; capture groups become params. */
export const regex = (pattern: RegExp): PathMatcher =>
  (path) => {
    const match = path.match(pattern);
    return match ? match.slice(1) : null;
  };

/** startsWith + endsWith match with the legacy slicing semantics. */
export const startsAndEndsWith = (start: string, end: string): PathMatcher =>
  (path) =>
    path.startsWith(start) && path.endsWith(end)
      ? [path.slice(start.length, -end.length)]
      : null;

/** Matches every pathname (the path-independent OPTIONS handler). */
export const anyPath: PathMatcher = () => [];

/** Per-route guard policy the dispatcher applies before the handler runs. */
export interface RoutePolicy {
  /** Credential enforcement; see AuthMode in middleware/auth.ts. */
  auth: AuthMode;
  /**
   * Rate-limit bucket enforced before auth and handler. `null` is an explicit
   * "not rate limited" decision, documented per route (game console, app
   * serving, previews, capability/draft routes, health, preflights).
   */
  rateLimit: RateLimitConfig | null;
  /**
   * When true, successful handler responses carry X-RateLimit-* headers.
   * Legacy behavior: only /api/auth/* and /api/file-token expose them.
   */
  rateLimitHeaders?: boolean;
}

/** Everything a handler needs; the dispatcher fills in params, auth, CORS. */
export interface RouteContext {
  /** Route name (for diagnostics). */
  route: string;
  /** Correlation ID echoed back in X-Request-Id and structured logs. */
  requestId: string;
  request: Request;
  env: Env;
  ctx: ExecutionContext;
  url: URL;
  /** Captured path params from the entry's matcher. */
  params: string[];
  /**
   * Resolved credential. Non-null when policy.auth is 'required' or
   * 'agent-chat' (the dispatcher rejects unauthenticated requests first);
   * nullable for 'file'; null for 'none' / 'handler-scoped'.
   */
  auth: AuthContext | null;
  /** Environment-aware CORS headers for this request. */
  corsHeaders: Record<string, string>;
}

export type RouteHandler = (c: RouteContext) => Promise<RouteHandlerResult> | RouteHandlerResult;

export interface RouteDefinition {
  /** Stable identifier for diagnostics and policy review. */
  name: string;
  /** HTTP method, or '*' for any. */
  method: string | '*';
  /** Path matcher; first matching entry wins. */
  match: PathMatcher;
  policy: RoutePolicy;
  /**
   * When true (the default) the dispatcher wraps the handler response with
   * CORS + security headers. Entries with per-outcome decoration (raw
   * Dynamic-Worker bodies vs CORS'd errors, CORS-only 400s) set false and
   * decorate themselves using the context's corsHeaders.
   */
  decorate?: boolean;
  handler: RouteHandler;
}

export interface DispatchOptions {
  /**
   * Rate-limit bucket for requests that match no route — the legacy
   * prefix-based selection. Skipped when an entry already consumed the
   * request's single rate-limit check via fallthrough.
   */
  fallbackRateLimit?: (path: string) => RateLimitConfig | null;
}

/**
 * For handlers whose policy.auth is 'required' or 'agent-chat': the dispatcher
 * guarantees a resolved credential. Fails loudly (surfaced through the
 * dispatcher's error mapping as a 500) if a table entry ever violates that
 * contract.
 */
export function requireAuthContext(c: RouteContext): AuthContext {
  if (!c.auth) {
    throw new Error(`Route ${c.route}: auth policy required a credential but none was resolved`);
  }
  return c.auth;
}

function attachRequestId(response: Response, requestId: string): Response {
  // Never re-wrap WebSocket 101 Switching Protocols responses.
  if (response.status === 101 || (response as Response & { webSocket?: unknown }).webSocket) {
    return response;
  }
  const headers = new Headers(response.headers);
  headers.set('X-Request-Id', requestId);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * Walk the route table and apply the matched entry's policy. See the module
 * comment for the exact legacy semantics being preserved.
 */
export async function dispatchRequest(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  routes: RouteDefinition[],
  options: DispatchOptions = {}
): Promise<Response> {
  const startedAt = Date.now();
  const requestId = resolveRequestId(request);
  const url = new URL(request.url);
  const corsHeaders = getCorsHeaders(request, env);

  // Incident kill-switch (design/07-observability-ops.md): return 503 for all
  // non-health routes when MAINTENANCE_MODE=true.
  if (env.MAINTENANCE_MODE === 'true' && url.pathname !== '/api/health') {
    const maintenanceRes = Response.json(
      {
        error: 'EternalOS is temporarily down for maintenance. Please try again shortly.',
        maintenance: true,
      },
      {
        status: 503,
        headers: {
          'Retry-After': '300',
          'Cache-Control': 'no-store',
        },
      },
    );
    return attachRequestId(withCors(maintenanceRes, corsHeaders), requestId);
  }

  let matchedRoute = 'unmatched';

  try {
    let rateLimitChecked = false;

    for (const route of routes) {
      if (route.method !== '*' && route.method !== request.method) continue;
      const params = route.match(url.pathname);
      if (!params) continue;
      matchedRoute = route.name;

      // --- middleware: rate limit (the entry's bucket) ---
      let rateLimitResult: RateLimitResult | null = null;
      if (route.policy.rateLimit) {
        rateLimitResult = await checkRateLimit(request, env, route.policy.rateLimit);
        rateLimitChecked = true;
        if (!rateLimitResult.allowed) {
          return attachRequestId(withCors(rateLimitResponse(rateLimitResult), corsHeaders), requestId);
        }
      }

      // --- middleware: auth (the entry's credential mode) ---
      const auth = await resolveRouteAuth(route.policy.auth, request, env, corsHeaders);
      if (auth instanceof Response) {
        return attachRequestId(withCors(auth, corsHeaders), requestId);
      }

      // --- dispatch: handler ---
      const result = await route.handler({
        route: route.name,
        requestId,
        request,
        env,
        ctx,
        url,
        params,
        auth,
        corsHeaders,
      });
      if (result === ROUTE_FALLTHROUGH) {
        matchedRoute = 'unmatched';
        continue;
      }

      // --- decoration (per the entry's policy) ---
      let response: Response = result;
      if (route.policy.rateLimitHeaders && rateLimitResult && route.policy.rateLimit) {
        response = addRateLimitHeaders(response, rateLimitResult, route.policy.rateLimit);
      }
      if (route.decorate !== false) {
        response = withCors(response, corsHeaders);
      }
      if (response.status >= 500) {
        logStructured('error', 'request.5xx', {
          requestId,
          route: route.name,
          method: request.method,
          status: response.status,
          durationMs: Date.now() - startedAt,
        });
      }
      return attachRequestId(response, requestId);
    }

    // --- no route matched: the legacy unmatched-path policy ---
    // One rate-limit check per request (skipped when an entry already
    // consumed it through fallthrough), then the shared CORS-only 404.
    if (options.fallbackRateLimit && !rateLimitChecked) {
      const config = options.fallbackRateLimit(url.pathname);
      if (config) {
        const result = await checkRateLimit(request, env, config);
        if (!result.allowed) {
          return attachRequestId(withCors(rateLimitResponse(result), corsHeaders), requestId);
        }
      }
    }
    return attachRequestId(
      Response.json({ error: 'Not found' }, { status: 404, headers: corsHeaders }),
      requestId,
    );
  } catch (error) {
    // Canonical error mapping (legacy catch-block shape: CORS-only headers).
    logStructured('error', 'request.exception', {
      requestId,
      route: matchedRoute,
      method: request.method,
      status: 500,
      durationMs: Date.now() - startedAt,
      errorName: error instanceof Error ? error.name : 'UnknownError',
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    return attachRequestId(
      Response.json(
        { error: 'Internal server error', requestId },
        { status: 500, headers: corsHeaders },
      ),
      requestId,
    );
  }
}
