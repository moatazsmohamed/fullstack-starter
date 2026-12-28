import { copy, type Locale } from './localization';
import { resourceDetailHref, isResourceSlug } from './resource-detail';
import type { Metadata } from 'next';

/** Only an explicitly configured HTTP(S) origin; never infer from a request Host header. */
export function siteOrigin(value = process.env.PUBLIC_SITE_URL): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function publicMetadata(locale: Locale): Metadata {
  return {
    title: copy[locale].pageTitle,
    description: copy[locale].pageDescription,
    icons: { icon: { url: '/icon-' + locale + '.svg', type: 'image/svg+xml' } },
  };
}

export function publicPaths(slugs: string[]): string[] {
  return [
    '/',
    '/en',
    ...Array.from(new Set(slugs))
      .filter(isResourceSlug)
      .flatMap((slug) => (['ar', 'en'] as const).map((locale) => resourceDetailHref(locale, slug))),
  ];
}
