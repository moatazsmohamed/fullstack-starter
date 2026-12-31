import { describe, expect, it, vi } from 'vitest';
import { categorySummaryHandler } from '../../examples/read-only-category-summary';

describe('optional category-summary GET example', () => {
  it('returns a bounded, fixed-order projection, including empty known categories', async () => {
    const read = vi.fn().mockResolvedValue([
      { category: 'backend', _count: { _all: 3 }, hidden: 'not public' },
      { category: 'guides', _count: { _all: 2 } },
    ]);
    const result = await categorySummaryHandler(read)();
    expect(read).toHaveBeenCalledTimes(1);
    expect(result.status).toBe(200);
    expect(result.headers.get('cache-control')).toBe('no-store');
    expect(await result.json()).toEqual({
      categories: [
        { category: 'general', publishedCount: 0 },
        { category: 'guides', publishedCount: 2 },
        { category: 'frontend', publishedCount: 0 },
        { category: 'backend', publishedCount: 3 },
      ],
    });
  });

  it('returns a fixed non-cacheable 503 without exposing database diagnostics', async () => {
    const result = await categorySummaryHandler(async () => {
      throw new Error('synthetic private diagnostic');
    })();
    expect(result.status).toBe(503);
    expect(result.headers.get('cache-control')).toBe('no-store');
    expect(await result.json()).toEqual({ error: 'category_summary_unavailable' });
  });
});
