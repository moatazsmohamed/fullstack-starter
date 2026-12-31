// Optional example; deliberately outside src/app (no route is enabled).
// Only public published counts are returned, never products or resource rows.
import { getPrisma } from '../src/lib/db';
import { publicResourceWhere } from '../src/lib/resource-status';
import { resourceCategories } from '../src/lib/resource-category';
import type { ResourceCategory } from '../src/lib/resource-category';

type Count = { category: ResourceCategory; _count: { _all: number } };

export async function publishedCategoryCounts(): Promise<Count[]> {
  const rows = await getPrisma().resource.groupBy({
    by: ['category'],
    where: publicResourceWhere,
    _count: { _all: true },
  });
  return rows.map(({ category, _count }) => ({ category, _count }));
}

// Fixed projection and order, independent of database ordering.
// Dependency injection is for unit testing the response contract.
export function categorySummaryHandler(read: () => Promise<readonly Count[]>) {
  return async function GET(): Promise<Response> {
    const headers = { 'Cache-Control': 'no-store' };
    try {
      const rows = await read();
      const categories = resourceCategories.map((category) => ({
        category,
        publishedCount: rows.find((row) => row.category === category)?._count._all ?? 0,
      }));
      return Response.json({ categories }, { headers });
    } catch {
      return Response.json({ error: 'category_summary_unavailable' }, { status: 503, headers });
    }
  };
}
export const getCategorySummary = categorySummaryHandler(publishedCategoryCounts);
