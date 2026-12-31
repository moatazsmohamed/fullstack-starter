import { isResourceSlug } from './resource-detail';
import type { Prisma } from '../generated/prisma/client';
import {
  DISCOVERY_PAGE_SIZE,
  discoveryPageCount,
  escapeSearch,
  type DiscoveryParams,
} from './discovery';
import { matchingTranslatedSources, type Locale } from './localization';
import { getPrisma } from './db';
import { parseResourceLimit } from './resource-query';
import { publicResourceWhere } from './resource-status';
import type { ResourceCategory } from './resource-category';

import type { ResourceSummary } from './resource-api';
export type { ResourceSummary } from './resource-api';

export type ResourceWithTranslation = ResourceSummary & {
  titleEn?: string | null;
  descriptionEn?: string | null;
};

export class ResourceStoreUnavailableError extends Error {
  constructor() {
    super('Resource store is unavailable');
    this.name = 'ResourceStoreUnavailableError';
  }
}

export async function listResources(
  limitValue?: string | null,
  { q, page, category }: DiscoveryParams = { q: '', page: 1 },
): Promise<ResourceSummary[]> {
  const limit = parseResourceLimit(limitValue);

  const escaped = escapeSearch(q);
  try {
    const resources = await getPrisma().resource.findMany({
      where: {
        ...publicResourceWhere,
        ...(category ? { category } : {}),
        ...(q
          ? {
              OR: [
                { title: { contains: escaped, mode: 'insensitive' } },
                { description: { contains: escaped, mode: 'insensitive' } },
                { slug: { contains: escaped, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ title: 'asc' }, { slug: 'asc' }],
      skip: (page - 1) * limit,
      take: limit,
      select: {
        slug: true,
        title: true,
        description: true,
      },
    });

    return resources;
  } catch (error) {
    if (error instanceof ResourceStoreUnavailableError) {
      throw error;
    }

    throw new ResourceStoreUnavailableError();
  }
}

export type DiscoveryResult = {
  resources: (ResourceWithTranslation & { category: ResourceCategory })[];
  total: number;
  page: number;
  pageCount: number;
  capped: boolean;
};

export async function discoverResources(
  params: DiscoveryParams,
  locale: Locale,
): Promise<DiscoveryResult> {
  const escaped = escapeSearch(params.q);
  const where: Prisma.ResourceWhereInput = {
    ...publicResourceWhere,
    ...(params.category ? { category: params.category } : {}),
    ...(params.q
      ? {
          OR: [
            { title: { contains: escaped, mode: 'insensitive' } },
            { description: { contains: escaped, mode: 'insensitive' } },
            { slug: { contains: escaped, mode: 'insensitive' } },
            ...(locale === 'en'
              ? [
                  { titleEn: { contains: escaped, mode: 'insensitive' as const } },
                  { descriptionEn: { contains: escaped, mode: 'insensitive' as const } },
                ]
              : []),
            ...matchingTranslatedSources(params.q, locale).map((source) => ({
              ...source,
              titleEn: null,
              descriptionEn: null,
            })),
          ],
        }
      : {}),
  };
  try {
    return await getPrisma().$transaction(
      async ({ resource: model }) => {
        const total = await model.count({ where });
        const pageCount = discoveryPageCount(total);
        const page = Math.min(params.page, pageCount);
        const window = {
          where,
          orderBy: [{ title: 'asc' }, { slug: 'asc' }] as Prisma.ResourceOrderByWithRelationInput[],
          skip: (page - 1) * DISCOVERY_PAGE_SIZE,
          take: DISCOVERY_PAGE_SIZE,
        };
        const select = {
          slug: true,
          title: true,
          description: true,
          titleEn: true,
          descriptionEn: true,
          category: true,
        } as const;
        // Deep OFFSET previously sorted the full description and translations.
        // Select narrow keys first, then hydrate at most six rows by unique slug.
        // Keep the same predicates and ordering, including DB collation; do not
        // sort the resulting records in JavaScript. First/near pages retain the
        // single list query to avoid an unnecessary round trip.
        let resources;
        if (page >= 100) {
          const keys = await model.findMany({ ...window, select: { slug: true } });
          const rows = await model.findMany({
            where: { AND: [where, { slug: { in: keys.map((key) => key.slug) } }] },
            select,
          });
          const bySlug = new Map(rows.map((row) => [row.slug, row]));
          resources = keys.map(({ slug }) => {
            const row = bySlug.get(slug);
            if (!row) throw new ResourceStoreUnavailableError();
            return row;
          });
        } else {
          resources = await model.findMany({ ...window, select });
        }
        return {
          resources,
          total,
          page,
          pageCount,
          capped: total > pageCount * DISCOVERY_PAGE_SIZE,
        };
      },
      // Count, page keys and hydration must observe the same snapshot even if
      // an editor publishes, archives or edits a matching row in between.
      { isolationLevel: 'RepeatableRead', timeout: 10_000 },
    );
  } catch {
    throw new ResourceStoreUnavailableError();
  }
}

export async function getResourceBySlug(slug: string): Promise<ResourceWithTranslation | null> {
  if (!isResourceSlug(slug)) return null;
  try {
    return await getPrisma().resource.findUnique({
      where: { slug, ...publicResourceWhere },
      select: { slug: true, title: true, description: true, titleEn: true, descriptionEn: true },
    });
  } catch {
    throw new ResourceStoreUnavailableError();
  }
}
