import type { NextConfig } from 'next';

// A report-only production starting point, not an enforced XSS mitigation.
// Next's rendered hydration data/scripts and component style attributes need inline
// allowances in this static example. Evaluate nonce/hash strategies separately.
const reportOnlyCsp = [
  "default-src 'none'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');
const cspHeader = { key: 'Content-Security-Policy-Report-Only', value: reportOnlyCsp };

const config: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
      {
        source: '/admin/:path*',
        headers: [
          { key: 'Cache-Control', value: 'private, no-store' },
          // Do not leak admin paths/queries across origins. Unlike no-referrer,
          // same-origin retains the Origin header on native same-origin POSTs.
          { key: 'Referrer-Policy', value: 'same-origin' },
          cspHeader,
        ],
      },
      ...['/', '/en', '/resources/:slug', '/en/resources/:slug'].map((source) => ({
        source,
        headers: [cspHeader],
      })),
    ];
  },
};

export default config;
