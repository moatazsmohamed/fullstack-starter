import { NextResponse } from 'next/server';

import { listResources } from '../../../lib/resources';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL(request.url);

  try {
    const resources = await listResources(url.searchParams.get('limit'));
    return NextResponse.json({ resources });
  } catch {
    return NextResponse.json({ resources: [], error: 'resources_unavailable' }, { status: 503 });
  }
}
