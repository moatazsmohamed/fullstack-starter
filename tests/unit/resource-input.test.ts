import { describe, expect, it } from 'vitest';
import { parseResourceInput } from '../../src/lib/resource-input';

const create = (overrides: Record<string, string> = {}) =>
  new URLSearchParams({
    intent: 'create',
    slug: 'new-resource',
    title: 'مورد جديد',
    description: 'شرح',
    ...overrides,
  });

describe('resource admin input', () => {
  it('accepts normalized Arabic and mixed-script content', () => {
    expect(parseResourceInput(create({ title: '  دليل API  ', description: 'شرح\nجديد' }))).toEqual(
      {
        ok: true,
        value: {
          intent: 'create',
          slug: 'new-resource',
          title: 'دليل API',
          description: 'شرح\nجديد',
        },
      },
    );
  });
  it.each(['', 'UPPER', '-bad', 'a--b', 'a/b', 'عربي', 'a'.repeat(81)])(
    'rejects invalid slug %s',
    (slug) => {
      expect(parseResourceInput(create({ slug }))).toEqual({ ok: false, error: 'invalid' });
    },
  );
  it.each([
    ['title', ' '],
    ['title', 'x'.repeat(121)],
    ['description', ''],
    ['description', 'x'.repeat(1001)],
    ['title', 'a\u0000b'],
  ])('rejects malformed content in %s', (field, value) => {
    expect(parseResourceInput(create({ [field]: value }))).toEqual({ ok: false, error: 'invalid' });
  });
  it('rejects duplicate and unexpected fields', () => {
    const duplicate = create();
    duplicate.append('title', 'different');
    expect(parseResourceInput(duplicate)).toEqual({ ok: false, error: 'invalid' });
    expect(parseResourceInput(create({ id: 'unexpected' }))).toEqual({
      ok: false,
      error: 'invalid',
    });
  });
  it('requires a valid target for updates', () => {
    expect(parseResourceInput(create({ intent: 'update' }))).toEqual({
      ok: false,
      error: 'missing',
    });
    expect(parseResourceInput(create({ intent: 'update', id: '../../bad' }))).toEqual({
      ok: false,
      error: 'invalid',
    });
    expect(parseResourceInput(create({ intent: 'update', id: 'resource-123' }))).toMatchObject({
      ok: true,
      value: { intent: 'update', id: 'resource-123' },
    });
  });
  it('requires explicit delete confirmation', () => {
    expect(parseResourceInput(new URLSearchParams({ intent: 'delete', id: 'abc' }))).toEqual({
      ok: false,
      error: 'confirm',
    });
    expect(
      parseResourceInput(new URLSearchParams({ intent: 'delete', id: 'abc', confirm: 'yes' })),
    ).toEqual({ ok: true, value: { intent: 'delete', id: 'abc' } });
  });
});

describe('optional English translation input', () => {
  const create = (extra: Record<string, string>) =>
    new URLSearchParams({
      intent: 'create',
      slug: 'translation-test',
      title: 'مورد',
      description: 'وصف',
      ...extra,
    });
  it('accepts paired English fields', () => {
    expect(
      parseResourceInput(
        create({ titleEn: 'English title', descriptionEn: 'English description' }),
      ),
    ).toMatchObject({
      ok: true,
      value: { translation: { titleEn: 'English title', descriptionEn: 'English description' } },
    });
  });
  it('clears a pair when both are empty', () => {
    expect(parseResourceInput(create({ titleEn: '', descriptionEn: '' }))).toMatchObject({
      ok: true,
      value: { translation: { titleEn: null, descriptionEn: null } },
    });
  });
  it.each([
    { titleEn: 'Only title' },
    { titleEn: 'Title', descriptionEn: '' },
    { titleEn: 'a'.repeat(121), descriptionEn: 'Description' },
  ])('rejects incomplete or excessive entries %s', (fields) => {
    expect(parseResourceInput(create(fields as Record<string, string>))).toEqual({
      ok: false,
      error: 'invalid',
    });
  });
});

describe('resource field and revision validation', () => {
  it('returns only field issue codes for invalid input', async () => {
    const { resourceFieldIssues } = await import('../../src/lib/resource-input');
    expect(
      resourceFieldIssues(
        new URLSearchParams({
          slug: 'bad/slug',
          title: ' ',
          description: 'وصف',
          titleEn: 'Half',
          descriptionEn: '',
        }),
      ),
    ).toEqual({ slug: 'format', title: 'required', titleEn: 'pair', descriptionEn: 'pair' });
  });
  it('parses nonnegative revision and rejects malformed values', () => {
    const clear = new URLSearchParams({ intent: 'delete', id: 'a', confirm: 'yes', revision: '0' });
    expect(parseResourceInput(clear)).toEqual({
      ok: true,
      value: { intent: 'delete', id: 'a', revision: 0 },
    });
    clear.set('revision', '-1');
    expect(parseResourceInput(clear)).toEqual({ ok: false, error: 'invalid' });
    clear.set('revision', '1.2');
    expect(parseResourceInput(clear)).toEqual({ ok: false, error: 'invalid' });
  });
});

describe('resource publication lifecycle', () => {
  it('accepts explicit new drafts without altering legacy creates', () => {
    expect(parseResourceInput(create({ initialStatus: 'draft' }))).toMatchObject({
      ok: true,
      value: { intent: 'create', initialStatus: 'draft' },
    });
    for (const status of ['published', 'archived', 'unknown', ''])
      expect(parseResourceInput(create({ initialStatus: status }))).toEqual({
        ok: false,
        error: 'invalid',
      });
  });
  it.each(['publish', 'archive', 'restore'])('parses a scoped %s transition', (intent) => {
    const input = new URLSearchParams({ intent, id: 'fixture-1', revision: '2' });
    expect(parseResourceInput(input)).toEqual({
      ok: true,
      value: { intent, id: 'fixture-1', revision: 2 },
    });
    input.set('title', 'Unexpected');
    expect(parseResourceInput(input)).toEqual({ ok: false, error: 'invalid' });
  });
  it('rejects state mutation in the edit request', () => {
    expect(
      parseResourceInput(create({ intent: 'update', id: 'fixture-1', initialStatus: 'draft' })),
    ).toEqual({ ok: false, error: 'invalid' });
  });
});
