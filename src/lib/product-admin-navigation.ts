import { DISCOVERY_MAX_PAGE, parseDiscoveryParams } from './discovery';

export const PRODUCT_ADMIN_PAGE_SIZE = 8;
export type ProductAdminQuery = { q: string; page: number };
export function productAdminQuery(
  params: Record<string, string | string[] | undefined>,
): ProductAdminQuery {
  const { q, page } = parseDiscoveryParams(params);
  return { q, page };
}
export function productAdminPageCount(total: number): number {
  return Math.max(1, Math.min(DISCOVERY_MAX_PAGE, Math.ceil(total / PRODUCT_ADMIN_PAGE_SIZE)));
}
export function productAdminUrl(
  query: ProductAdminQuery,
  options: { status?: string; error?: string; action?: boolean; anchor?: boolean } = {},
): string {
  const search = new URLSearchParams();
  if (query.q) search.set('q', query.q);
  if (query.page > 1) search.set('page', String(query.page));
  if (options.status) search.set('status', options.status);
  if (options.error) search.set('error', options.error);
  return (
    (options.action ? '/admin/products' : '/admin') +
    (search.size ? '?' + search : '') +
    (options.anchor ? '#products' : '')
  );
}
export function productAdminRequestQuery(request: Request): ProductAdminQuery {
  const { searchParams } = new URL(request.url);
  const field = (name: string) => {
    const values = searchParams.getAll(name);
    return values.length === 1 ? values[0] : undefined;
  };
  return productAdminQuery({ q: field('q'), page: field('page') });
}
