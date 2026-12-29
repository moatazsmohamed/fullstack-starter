import { describe, expect, it } from 'vitest';
import { resourceListResponse, RESOURCE_LIST_UNAVAILABLE } from '../../src/lib/resource-api';

describe('v1 resource list wire contract', () => {
  it('projects only legacy resource fields, preserving content and order', () => {
    const rows = [
      { slug: 'one', title: 'واحد', description: 'وصف', id: 'private', titleEn: 'One' },
      { slug: 'two', title: 'اثنان', description: 'وصف آخر', revision: 4 },
    ];
    expect(resourceListResponse(rows)).toEqual({
      resources: [
        { slug: 'one', title: 'واحد', description: 'وصف' },
        { slug: 'two', title: 'اثنان', description: 'وصف آخر' },
      ],
    });
  });
  it('preserves the legacy empty and unavailable shapes', () => {
    expect(resourceListResponse([])).toEqual({ resources: [] });
    expect(RESOURCE_LIST_UNAVAILABLE).toEqual({ resources: [], error: 'resources_unavailable' });
  });
});
