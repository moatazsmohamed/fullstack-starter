import { databaseUrl } from './environment';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

const shared = globalThis as typeof globalThis & { appPrisma?: PrismaClient };

export function getPrisma(): PrismaClient {
  const connectionString = databaseUrl(process.env.DATABASE_URL);
  if (!connectionString) throw new Error('Database is not configured');
  return (shared.appPrisma ??= new PrismaClient({ adapter: new PrismaPg({ connectionString }) }));
}
