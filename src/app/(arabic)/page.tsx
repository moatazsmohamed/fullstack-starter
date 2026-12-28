import type { SearchParams } from '@/lib/discovery';
import { PublicResourcePage } from '@/components/public-resource-page';

export const dynamic = 'force-dynamic';

export default function HomePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <PublicResourcePage locale="ar" searchParams={searchParams} />;
}
