import { NextResponse } from 'next/server';
import { resourceDetailResponse } from '../../../../lib/resource-api';
import { isResourceSlug } from '../../../../lib/resource-detail';
import { getResourceBySlug } from '../../../../lib/resources';

export const dynamic = 'force-dynamic';

const noStore = { 'Cache-Control': 'no-store' };

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isResourceSlug(slug)) {
    return NextResponse.json({ error: 'resource_not_found' }, { status: 404, headers: noStore });
  }
  try {
    const resource = await getResourceBySlug(slug);
    if (!resource) {
      return NextResponse.json({ error: 'resource_not_found' }, { status: 404, headers: noStore });
    }
    return NextResponse.json(resourceDetailResponse(resource), { headers: noStore });
  } catch {
    return NextResponse.json({ error: 'resources_unavailable' }, { status: 503, headers: noStore });
  }
}
