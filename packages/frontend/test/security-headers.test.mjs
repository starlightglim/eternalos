import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const headersFile = readFileSync(join(__dirname, '..', 'public', '_headers'), 'utf8');

function extractGlobalHeaders(raw) {
  const lines = raw.split(/\r?\n/);
  const headers = new Map();
  let inGlobal = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    if (!line.startsWith(' ') && !line.startsWith('\t')) {
      inGlobal = trimmed === '/*';
      continue;
    }
    if (inGlobal) {
      const idx = trimmed.indexOf(':');
      if (idx > 0) {
        headers.set(trimmed.slice(0, idx).trim().toLowerCase(), trimmed.slice(idx + 1).trim());
      }
    }
  }
  return headers;
}

test('Cloudflare Pages _headers defines baseline security headers and a strict SPA CSP', () => {
  const headers = extractGlobalHeaders(headersFile);

  assert.equal(headers.get('x-frame-options'), 'DENY');
  assert.equal(headers.get('x-content-type-options'), 'nosniff');
  assert.match(headers.get('strict-transport-security') || '', /max-age=31536000/);

  const csp = headers.get('content-security-policy');
  assert.ok(csp, 'Content-Security-Policy header must be present on /*');

  const directives = new Map(
    csp
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [name, ...rest] = part.split(/\s+/);
        return [name.toLowerCase(), rest.join(' ')];
      }),
  );

  const scriptSrc = directives.get('script-src') || '';
  assert.ok(scriptSrc.includes("'self'"), 'script-src must include self');
  assert.ok(!scriptSrc.includes("'unsafe-inline'"), 'script-src must not allow unsafe-inline');
  assert.ok(!scriptSrc.includes("'unsafe-eval'"), 'script-src must not allow unsafe-eval');

  assert.equal(directives.get('object-src'), "'none'");
  assert.equal(directives.get('base-uri'), "'none'");
  assert.equal(directives.get('frame-ancestors'), "'none'");
  assert.equal(directives.get('form-action'), "'self'");
  assert.equal(directives.get('worker-src'), "'self'");
});
