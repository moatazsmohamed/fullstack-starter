import type { MetadataRoute } from 'next';
import { getPrisma } from '@/lib/db';
import { publicPaths, siteOrigin } from '@/lib/site-metadata';
import { publicResourceWhere } from '@/lib/resource-status';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  if (!origin) return [];
  let slugs: string[] = [];
  try {
    const resources = await getPrisma().resource.findMany({
      where: publicResourceWhere,
      orderBy: { slug: 'asc' },
      take: 10000,
      select: { slug: true },
    });
    slugs = resources.map((item) => item.slug);
  } catch {
    // Public catalog paths remain useful; don't invent unavailable resource URLs.
  }
  return publicPaths(slugs).map((path) => ({ url: origin + path }));
}
