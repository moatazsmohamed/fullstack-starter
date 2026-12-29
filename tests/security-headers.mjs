import assert from 'node:assert/strict';

export function assertSupportedSecurityHeaders(response, label) {
  assert.equal(
    response.headers.get('x-content-type-options'),
    'nosniff',
    `${label}: MIME sniffing`,
  );
  assert.equal(response.headers.get('x-frame-options'), 'DENY', `${label}: disallow framing`);
}

export function assertReportOnlyCsp(response, label) {
  assertSupportedSecurityHeaders(response, label);
  assert.equal(
    response.headers.get('content-security-policy'),
    null,
    `${label}: do not enforce CSP`,
  );
  const policy = response.headers.get('content-security-policy-report-only');
  assert.ok(policy, `${label}: expected report-only CSP`);
  const directives = Object.fromEntries(
    policy.split(';').map((item) => {
      const [name, ...values] = item.trim().split(/\s+/);
      return [name, values];
    }),
  );
  assert.deepEqual(
    directives,
    {
      'default-src': ["'none'"],
      'script-src': ["'self'", "'unsafe-inline'"],
      'style-src': ["'self'", "'unsafe-inline'"],
      'img-src': ["'self'", 'data:'],
      'font-src': ["'self'"],
      'connect-src': ["'self'"],
      'object-src': ["'none'"],
      'base-uri': ["'none'"],
      'form-action': ["'self'"],
    },
    `${label}: expected local-only candidate with no external reporting endpoint`,
  );
}

export function assertAdminHeaders(response, label) {
  const cache = response.headers.get('cache-control') ?? '';
  const directives = cache
    .toLowerCase()
    .split(',')
    .map((part) => part.trim());
  assert.ok(directives.includes('no-store'), `${label}: missing no-store (${cache})`);
  assert.ok(
    !directives.some((part) => /^public$|^s-maxage\s*=/i.test(part)),
    `${label}: unexpectedly shared cacheable (${cache})`,
  );
  assert.equal(
    response.headers.get('referrer-policy'),
    'same-origin',
    `${label}: sensitive referrer policy`,
  );
  assertReportOnlyCsp(response, label);
  return response;
}
