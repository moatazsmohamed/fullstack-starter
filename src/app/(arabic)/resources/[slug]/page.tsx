import { detailMetadata, ResourceDetailPage } from '@/components/resource-detail-page';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  return detailMetadata('ar', (await params).slug);
}

export default async function Page({ params }: Props) {
  return <ResourceDetailPage locale="ar" slug={(await params).slug} />;
}
