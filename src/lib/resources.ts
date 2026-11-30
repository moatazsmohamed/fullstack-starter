import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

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

type PrismaGlobal = typeof globalThis & {
  __resourcePrisma?: PrismaClient;
};

function getPrisma(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new ResourceStoreUnavailableError();
  }

  const globalWithPrisma = globalThis as PrismaGlobal;
  if (!globalWithPrisma.__resourcePrisma) {
    const adapter = new PrismaPg({ connectionString });
    globalWithPrisma.__resourcePrisma = new PrismaClient({ adapter });
  }

  return globalWithPrisma.__resourcePrisma;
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
