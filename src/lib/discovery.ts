import type { Locale } from './localization';
import { localeInfo } from './localization';
import { isResourceCategory, type ResourceCategory } from './resource-category';

export const DISCOVERY_QUERY_MAX = 80;
export const DISCOVERY_PAGE_SIZE = 6;
export const DISCOVERY_MAX_PAGE = 1000;
export type DiscoveryParams = { q: string; page: number; category?: ResourceCategory };
export type SearchParams = Record<string, string | string[] | undefined>;

export function parseDiscoveryParams(params: SearchParams): DiscoveryParams {
  const q =
    typeof params.q === 'string'
      ? Array.from(params.q)
          .filter((char) => {
            const code = char.charCodeAt(0);
            return code >= 32 && code !== 127;
          })
          .join('')
          .trim()
          .slice(0, DISCOVERY_QUERY_MAX)
          .trim()
      : '';
  const rawPage = typeof params.page === 'string' ? params.page : '';
  const page = /^\d{1,9}$/.test(rawPage)
    ? Math.max(1, Math.min(DISCOVERY_MAX_PAGE, Number(rawPage)))
    : 1;
  return { q, page, ...(isResourceCategory(params.category) ? { category: params.category } : {}) };
}

/** Prisma contains uses SQL LIKE; escape its wildcard characters for literal search. */
export function escapeSearch(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export function discoveryPageCount(total: number): number {
  return Math.max(1, Math.min(DISCOVERY_MAX_PAGE, Math.ceil(total / DISCOVERY_PAGE_SIZE)));
}

export function discoveryHref(locale: Locale, { q, page, category }: DiscoveryParams): string {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (category) params.set('category', category);
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return localeInfo[locale].home + (query ? '?' + query : '');
}
