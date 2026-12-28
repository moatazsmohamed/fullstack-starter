import { describe, expect, it } from 'vitest';
import {
  categoryCopy,
  defaultResourceCategory,
  isResourceCategory,
  resourceCategories,
} from '../../src/lib/resource-category';
import { discoveryHref, parseDiscoveryParams } from '../../src/lib/discovery';
import { parseResourceInput, resourceFieldIssues } from '../../src/lib/resource-input';

const resourceForm = (category?: string, intent: 'create' | 'update' = 'create') => {
  const form = new URLSearchParams({
    intent,
    slug: 'my-resource',
    title: 'عنوان',
    description: 'وصف',
  });
  if (intent === 'update') {
    form.set('id', 'fixture');
    form.set('revision', '1');
  }
  if (category !== undefined) form.set('category', category);
  return form;
};

describe('resource categories', () => {
  it('uses unique fixed keys and bilingual labels', () => {
    expect(defaultResourceCategory).toBe('general');
    expect(new Set(resourceCategories).size).toBe(resourceCategories.length);
    for (const locale of ['ar', 'en'] as const) {
      expect(Object.keys(categoryCopy[locale].categories)).toEqual([...resourceCategories]);
      expect(new Set(Object.values(categoryCopy[locale].categories)).size).toBe(
        resourceCategories.length,
      );
    }
  });
  it.each(resourceCategories)('accepts category %s exactly', (category) => {
    expect(isResourceCategory(category)).toBe(true);
    const params = parseDiscoveryParams({ category, q: 'literal&search', page: '2' });
    expect(params).toEqual({ category, q: 'literal&search', page: 2 });
    expect(discoveryHref('en', params)).toBe(
      '/en?q=literal%26search&category=' + category + '&page=2',
    );
    expect(parseResourceInput(resourceForm(category))).toMatchObject({
      ok: true,
      value: { category },
    });
  });
  it.each(['', 'GUIDES', 'general ', 'invalid', 'a'.repeat(500)])(
    'defaults invalid discovery category %s and rejects it for writes',
    (category) => {
      expect(parseDiscoveryParams({ category })).toEqual({ q: '', page: 1 });
      const form = resourceForm(category, 'update');
      expect(parseResourceInput(form)).toEqual({ ok: false, error: 'invalid' });
      expect(resourceFieldIssues(form)).toEqual({ category: 'format' });
    },
  );
  it('rejects repeated query and form category keys, even identical values', () => {
    expect(parseDiscoveryParams({ category: ['guides', 'guides'] })).toEqual({ q: '', page: 1 });
    const form = resourceForm('guides');
    form.append('category', 'guides');
    expect(parseResourceInput(form)).toEqual({ ok: false, error: 'invalid' });
    expect(resourceFieldIssues(form)).toEqual({ category: 'duplicate' });
  });
  it('omits category from legacy edit instead of resetting it', () => {
    const result = parseResourceInput(resourceForm(undefined, 'update'));
    expect(result).toMatchObject({ ok: true, value: { intent: 'update', revision: 1 } });
    expect(result.ok && result.value).not.toHaveProperty('category');
  });
});
