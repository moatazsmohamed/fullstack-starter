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
