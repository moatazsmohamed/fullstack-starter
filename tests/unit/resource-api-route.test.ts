import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/resources', () => ({ listResources: vi.fn() }));
import { listResources } from '../../src/lib/resources';
import { GET } from '../../src/app/api/resources/route';

describe('public resource route HTTP contract', () => {
  it('returns the exact 200 JSON structure and delegates bounded limit parsing', async () => {
    vi.mocked(listResources).mockResolvedValueOnce([
      { slug: 'one', title: 'عنوان', description: 'وصف' },
    ]);
    const response = await GET(new Request('http://localhost/api/resources?limit=1'));
    expect(listResources).toHaveBeenCalledWith('1');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/application\/json/);
    expect(await response.json()).toEqual({
      resources: [{ slug: 'one', title: 'عنوان', description: 'وصف' }],
    });
  });
  it('returns only legacy 503 error JSON without leaking backend diagnostics', async () => {
    vi.mocked(listResources).mockRejectedValueOnce(new Error('SENSITIVE_TEST_MARKER'));
    const response = await GET(new Request('http://localhost/api/resources'));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ resources: [], error: 'resources_unavailable' });
  });
});
