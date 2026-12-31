import { beforeEach, describe, expect, it, vi } from 'vitest';

const { transaction, count, findMany } = vi.hoisted(() => ({
  transaction: vi.fn(),
  count: vi.fn(),
  findMany: vi.fn(),
}));
vi.mock('../../src/lib/db', () => ({ getPrisma: () => ({ $transaction: transaction }) }));

import { discoverResources, ResourceStoreUnavailableError } from '../../src/lib/resources';

const row = (slug: string) => ({
  slug,
  title: 'Synthetic title',
  description: 'Synthetic description',
  titleEn: null,
  descriptionEn: null,
  category: 'guides',
});

describe('discovery snapshot and deep pagination', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    transaction.mockImplementation((run) => run({ resource: { count, findMany } }));
  });

  it('keeps near pages on one list query within the count snapshot', async () => {
    count.mockResolvedValueOnce(13);
    findMany.mockResolvedValueOnce([row('last')]);
    const result = await discoverResources({ q: '', page: 999 }, 'ar');
    expect(result).toMatchObject({ page: 3, pageCount: 3, total: 13, resources: [row('last')] });
    expect(transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: 'RepeatableRead',
      timeout: 10_000,
    });
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 12, take: 6 }));
  });

  it('hydrates in database key order, using the same public predicates and snapshot', async () => {
    count.mockResolvedValueOnce(24_000);
    findMany
      .mockResolvedValueOnce([{ slug: 'second' }, { slug: 'first' }])
      .mockResolvedValueOnce([row('first'), row('second')]);
    const result = await discoverResources({ q: 'a_%', page: 1000, category: 'guides' }, 'en');
    expect(result).toMatchObject({
      total: 24_000,
      pageCount: 1000,
      page: 1000,
      capped: true,
      resources: [row('second'), row('first')],
    });
    const predicate = count.mock.calls[0][0].where;
    expect(predicate).toMatchObject({ status: 'published', category: 'guides' });
    expect(findMany).toHaveBeenNthCalledWith(1, {
      where: predicate,
      orderBy: [{ title: 'asc' }, { slug: 'asc' }],
      skip: 5994,
      take: 6,
      select: { slug: true },
    });
    expect(findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: { AND: [predicate, { slug: { in: ['second', 'first'] } }] },
      }),
    );
    expect(transaction).toHaveBeenCalledTimes(1);
  });

  it('fails safely if hydration cannot supply every selected key', async () => {
    count.mockResolvedValueOnce(800);
    findMany.mockResolvedValueOnce([{ slug: 'missing' }]).mockResolvedValueOnce([]);
    await expect(discoverResources({ q: '', page: 100 }, 'en')).rejects.toBeInstanceOf(
      ResourceStoreUnavailableError,
    );
  });
});
