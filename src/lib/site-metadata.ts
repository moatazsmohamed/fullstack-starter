import { copy, type Locale } from './localization';
import { resourceDetailHref, isResourceSlug } from './resource-detail';
import type { Metadata } from 'next';
import { canonicalSiteOrigin } from './environment';

/** Only an explicitly configured HTTP(S) origin; never infer from a request Host header. */
export function siteOrigin(value = process.env.PUBLIC_SITE_URL): string | null {
  return canonicalSiteOrigin(value);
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
