import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRODUCTION_FRONTEND_ORIGIN,
  buildAllowedOrigins,
  isCorsOriginAllowed,
  normalizeOrigin,
} from '../../server/middleware/corsConfig.ts';

test('normalizeOrigin keeps exact http/https origins and rejects invalid schemes', () => {
  assert.equal(normalizeOrigin('https://twiggy-agent.vercel.app/'), 'https://twiggy-agent.vercel.app');
  assert.equal(normalizeOrigin('http://localhost:3000/api'), 'http://localhost:3000');
  assert.equal(normalizeOrigin('null'), null);
  assert.equal(normalizeOrigin('javascript:alert(1)'), null);
  assert.equal(normalizeOrigin('ftp://example.com'), null);
  assert.equal(normalizeOrigin('not-a-url'), null);
  assert.equal(normalizeOrigin(''), null);
});

test('production frontend origin is accepted in both production and development', () => {
  assert.equal(isCorsOriginAllowed(PRODUCTION_FRONTEND_ORIGIN, { isProd: true }), true);
  assert.equal(isCorsOriginAllowed(`${PRODUCTION_FRONTEND_ORIGIN}/`, { isProd: true }), true);
  assert.equal(isCorsOriginAllowed(PRODUCTION_FRONTEND_ORIGIN, { isProd: false }), true);
});

test('configured APP_URL and ALLOWED_ORIGINS preview origins are accepted exactly', () => {
  const opts = {
    isProd: true,
    appUrl: 'https://twiggy-genie-2490.ai.studio/',
    allowedOriginsEnv:
      'https://ais-pre-example.asia-southeast1.run.app, https://staging.example.com/',
  };

  assert.equal(isCorsOriginAllowed('https://twiggy-genie-2490.ai.studio', opts), true);
  assert.equal(isCorsOriginAllowed('https://ais-pre-example.asia-southeast1.run.app', opts), true);
  assert.equal(isCorsOriginAllowed('https://staging.example.com', opts), true);

  const set = buildAllowedOrigins(opts);
  assert.equal(set.size, 4);
});

test('untrusted origins, spoofed substrings, and arbitrary .run.app origins are rejected in production', () => {
  const opts = {
    isProd: true,
    appUrl: 'https://twiggy-genie-2490.ai.studio',
  };

  assert.equal(isCorsOriginAllowed('https://evil.example.com', opts), false);
  assert.equal(isCorsOriginAllowed('https://localhost.attacker.com', opts), false);
  assert.equal(isCorsOriginAllowed('https://127.0.0.1.attacker.com', opts), false);
  assert.equal(isCorsOriginAllowed('https://twiggy-agent.vercel.app.evil.com', opts), false);
  assert.equal(isCorsOriginAllowed('https://arbitrary-service-123.run.app', opts), false);
  assert.equal(isCorsOriginAllowed('http://twiggy-agent.vercel.app', opts), false);
  assert.equal(isCorsOriginAllowed('null', opts), false);
});

test('missing origin is allowed for same-origin and non-browser clients', () => {
  assert.equal(isCorsOriginAllowed(undefined, { isProd: true }), true);
  assert.equal(isCorsOriginAllowed('', { isProd: true }), true);
  assert.equal(isCorsOriginAllowed(undefined, { isProd: false }), true);
});

test('local development origins are allowed only in development unless explicitly configured', () => {
  assert.equal(isCorsOriginAllowed('http://localhost:3000', { isProd: false }), true);
  assert.equal(isCorsOriginAllowed('http://127.0.0.1:5173', { isProd: false }), true);
  assert.equal(isCorsOriginAllowed('https://localhost.attacker.com', { isProd: false }), false);

  assert.equal(isCorsOriginAllowed('http://localhost:3000', { isProd: true }), false);
  assert.equal(isCorsOriginAllowed('http://127.0.0.1:5173', { isProd: true }), false);
  assert.equal(
    isCorsOriginAllowed('http://localhost:3000', {
      isProd: true,
      allowedOriginsEnv: 'http://localhost:3000',
    }),
    true
  );
});
