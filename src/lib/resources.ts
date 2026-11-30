import { getPrisma } from './db';
import { parseResourceLimit } from './resource-query';

export type ResourceSummary = {
  slug: string;
  title: string;
  description: string;
};

export class ResourceStoreUnavailableError extends Error {
  constructor() {
    super('Resource store is unavailable');
    this.name = 'ResourceStoreUnavailableError';
  }
}

export async function listResources(limitValue?: string | null): Promise<ResourceSummary[]> {
  const limit = parseResourceLimit(limitValue);

  try {
    const resources = await getPrisma().resource.findMany({
      orderBy: { title: 'asc' },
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
