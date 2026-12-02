/**
 * HTTP Middleware
 *
 * CORS resolution and security-header decoration applied to responses by the
 * route dispatcher (routes/router.ts). Environment-aware: development allows
 * known local origins; production checks ALLOWED_ORIGINS.
 */

import type { Env } from '../index';

// Standard security headers applied to every decorated response
export const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'",
};

// Helper to add CORS + security headers to response
export function withCors(response: Response, corsHeaders: Record<string, string>): Response {
  const newHeaders = new Headers(response.headers);
  for (const [key, value] of Object.entries(corsHeaders)) {
    if (key.toLowerCase() === 'vary') {
      const existing = newHeaders.get('Vary');
      if (existing) {
        const seen = new Set<string>();
        const merged: string[] = [];
        for (const token of [
          ...existing.split(',').map((s) => s.trim()).filter(Boolean),
          ...value.split(',').map((s) => s.trim()).filter(Boolean),
        ]) {
          const lower = token.toLowerCase();
          if (!seen.has(lower)) {
            seen.add(lower);
            merged.push(token);
          }
        }
        newHeaders.set('Vary', merged.join(', '));
      } else {
        newHeaders.set('Vary', value);
      }
    } else {
      newHeaders.set(key, value);
    }
  }
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    newHeaders.set(key, value);
  }
  const websocket = (response as Response & { webSocket?: WebSocket }).webSocket;
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
    webSocket: websocket,
  });
}

// Local front-end / worker origins the development worker accepts.
const DEV_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:8787',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
];

/**
 * Get CORS headers based on environment and request origin.
 *
 * Security / Fetch-spec invariants:
 * - Access-Control-Allow-Origin: * is NEVER paired with
 *   Access-Control-Allow-Credentials: true.
 * - For allowed explicit origins (dev allowlist or production ALLOWED_ORIGINS
 *   + self-origin), echo the exact Origin with Allow-Credentials: true.
 * - In development with no Origin header (curl, local tooling, integration
 *   tests), emit credential-less Access-Control-Allow-Origin: * without
 *   Allow-Credentials.
 * - For disallowed origins (or missing Origin in production), omit
 *   Access-Control-Allow-Origin and Access-Control-Allow-Credentials entirely
 *   rather than sending an empty string.
 */
export function getCorsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin') || '';
  const isProduction = env.ENVIRONMENT === 'production';

  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Vary': 'Origin', // Important for caching with different origins
  };

  if (!isProduction) {
    if (!origin) {
      headers['Access-Control-Allow-Origin'] = '*';
      return headers;
    }
    if (origin !== '*' && DEV_ORIGINS.includes(origin)) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Credentials'] = 'true';
    }
    return headers;
  }

  // In production, check against ALLOWED_ORIGINS plus the worker's own
  // origin (same-origin requests that still send Origin, e.g. POSTs).
  const allowedOrigins = env.ALLOWED_ORIGINS
    ? env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).filter((o) => Boolean(o) && o !== '*')
    : [];
  const requestUrl = new URL(request.url);
  allowedOrigins.push(`${requestUrl.protocol}//${requestUrl.host}`);

  if (origin && origin !== '*' && allowedOrigins.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true';
  }

  return headers;
}
