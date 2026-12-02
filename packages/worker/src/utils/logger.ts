/**
 * Structured JSON logger for Cloudflare Workers Logs & Query Builder.
 *
 * Emits single-line JSON objects with consistent fields (`ts`, `level`, `event`)
 * and deliberately avoids logging request bodies, credentials, emails, or user
 * content.
 */

export type LogLevel = 'info' | 'warn' | 'error';

export interface LogFields {
  requestId?: string;
  route?: string;
  method?: string;
  status?: number;
  durationMs?: number;
  [key: string]: string | number | boolean | null | undefined;
}

/**
 * Derive a request correlation ID from Cloudflare's CF-Ray header, an incoming
 * X-Request-Id header (sanitized), or a fresh UUIDv4.
 */
export function resolveRequestId(request: Request): string {
  const cfRay = request.headers.get('CF-Ray');
  if (cfRay && /^[a-zA-Z0-9._-]{1,64}$/.test(cfRay)) {
    return cfRay;
  }
  const incoming = request.headers.get('X-Request-Id');
  if (incoming && /^[a-zA-Z0-9._-]{1,64}$/.test(incoming)) {
    return incoming;
  }
  return crypto.randomUUID();
}

export function logStructured(level: LogLevel, event: string, fields: LogFields = {}): void {
  const entry = {
    ts: new Date().toISOString(),
    level,
    event,
    ...fields,
  };
  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}
