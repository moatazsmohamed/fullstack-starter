import { NextResponse } from 'next/server';

import { parseResourceApiDiscovery } from '../../../lib/resource-query';
import { listResources } from '../../../lib/resources';
import { resourceListResponse, RESOURCE_LIST_UNAVAILABLE } from '../../../lib/resource-api';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL(request.url);

  try {
    const resources = await listResources(
      url.searchParams.get('limit'),
      parseResourceApiDiscovery(url.searchParams),
    );
    return NextResponse.json(resourceListResponse(resources));
  } catch {
    return NextResponse.json(RESOURCE_LIST_UNAVAILABLE, {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
