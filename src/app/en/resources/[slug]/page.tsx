import { detailMetadata, ResourceDetailPage } from '@/components/resource-detail-page';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  return detailMetadata('en', (await params).slug);
}

export default async function Page({ params }: Props) {
  return <ResourceDetailPage locale="en" slug={(await params).slug} />;
}
