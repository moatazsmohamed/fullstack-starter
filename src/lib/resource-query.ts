import { parseDiscoveryParams, type DiscoveryParams } from './discovery';

export const RESOURCE_LIST_DEFAULT_LIMIT = 6;
export const RESOURCE_LIST_MAX_LIMIT = 12;

/**
 * Parse the public list limit without allowing unbounded database reads.
 * Invalid, missing, fractional, or non-positive values use the safe default.
 */
export function parseResourceLimit(value: string | null | undefined): number {
  if (value === null || value === undefined || !/^\d+$/.test(value)) {
    return RESOURCE_LIST_DEFAULT_LIMIT;
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    return RESOURCE_LIST_DEFAULT_LIMIT;
  }

  return Math.min(parsed, RESOURCE_LIST_MAX_LIMIT);
}

/** Optional API discovery parameters: duplicates are ignored; legacy limit is unchanged. */
export function parseResourceApiDiscovery(params: URLSearchParams): DiscoveryParams {
  const read = (key: string) => {
    const values = params.getAll(key);
    return values.length === 1 ? values[0] : undefined;
  };
  return parseDiscoveryParams({ q: read('q'), category: read('category'), page: read('page') });
}
