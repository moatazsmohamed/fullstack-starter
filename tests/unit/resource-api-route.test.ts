import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/resources', () => ({ listResources: vi.fn(), getResourceBySlug: vi.fn() }));
import { getResourceBySlug, listResources } from '../../src/lib/resources';
import { GET } from '../../src/app/api/resources/route';
import { GET as getDetail } from '../../src/app/api/resources/[slug]/route';

describe('public resource route HTTP contract', () => {
  it('returns the exact 200 JSON structure and delegates bounded limit parsing', async () => {
    vi.mocked(listResources).mockResolvedValueOnce([
      { slug: 'one', title: 'عنوان', description: 'وصف' },
    ]);
    const response = await GET(new Request('http://localhost/api/resources?limit=1'));
    expect(listResources).toHaveBeenCalledWith('1', { q: '', page: 1 });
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

describe('public detail and opt-in discovery HTTP contracts', () => {
  const request = new Request('http://localhost/api/resources/one');
  const query = (slug: string) => ({ params: Promise.resolve({ slug }) });
  it('projects published resource fields and sets no-store', async () => {
    vi.mocked(getResourceBySlug).mockResolvedValueOnce({
      slug: 'one',
      title: 'عنوان',
      description: 'وصف',
      titleEn: 'private override',
    });
    const response = await getDetail(request, query('one'));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      resource: { slug: 'one', title: 'عنوان', description: 'وصف' },
    });
  });
  it.each(['bad/slug', 'UPPER', 'a'.repeat(81)])(
    'rejects invalid slug before lookup: %s',
    async (slug) => {
      vi.mocked(getResourceBySlug).mockClear();
      const response = await getDetail(request, query(slug));
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: 'resource_not_found' });
      expect(getResourceBySlug).not.toHaveBeenCalled();
    },
  );
  it('returns 404 for missing/unpublished records', async () => {
    vi.mocked(getResourceBySlug).mockResolvedValueOnce(null);
    const response = await getDetail(request, query('missing'));
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'resource_not_found' });
  });
  it('returns only a safe 503 error', async () => {
    vi.mocked(getResourceBySlug).mockRejectedValueOnce(new Error('private diagnostic'));
    const response = await getDetail(request, query('one'));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'resources_unavailable' });
  });
  it('passes bounded opt-in discovery without widening the response', async () => {
    vi.mocked(listResources).mockResolvedValueOnce([]);
    const response = await GET(
      new Request('http://localhost/api/resources?limit=3&q=foo&category=guides&page=99999'),
    );
    expect(listResources).toHaveBeenLastCalledWith('3', {
      q: 'foo',
      category: 'guides',
      page: 1000,
    });
    expect(await response.json()).toEqual({ resources: [] });
  });
});
