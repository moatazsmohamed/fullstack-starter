// A small allowlist rather than a caller-provided URL, to avoid an open redirect.
export type AdminArea = 'products' | 'resources';
export function adminArea(value: unknown): AdminArea {
  return value === 'resources' ? 'resources' : 'products';
}
export function adminDestination(area: AdminArea): string {
  return area === 'resources' ? '/admin/resources' : '/admin';
}
export function adminLoginHref(
  area: AdminArea,
  error?: 'invalid' | 'limited' | 'unavailable' | 'expired',
): string {
  const query = new URLSearchParams();
  if (area === 'resources') query.set('area', area);
  if (error) query.set('error', error);
  return '/admin/login' + (query.size ? '?' + query : '');
}
