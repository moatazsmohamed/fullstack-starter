import { describe, expect, it } from 'vitest';
import {
  parseProductInput,
  productFieldIssues,
  parsePriceCents,
} from '../../src/lib/product-input';
import { parseResourceInput, resourceFieldIssues } from '../../src/lib/resource-input';
import { parseDiscoveryParams } from '../../src/lib/discovery';
import { isResourceSlug } from '../../src/lib/resource-detail';

const product = (extra: Record<string, string> = {}) => ({
  intent: 'create',
  name: 'دليل API 日本語 😀',
  description: 'شرح\r\nDetails\t中文',
  price: '١۲.٣۵',
  ...extra,
});
const resource = (extra: Record<string, string> = {}) =>
  new URLSearchParams({
    intent: 'create',
    slug: 'valid-slug',
    title: 'دليل API 日本語 😀',
    description: 'شرح\r\nDetails\t中文',
    ...extra,
  });

describe('mixed-script and identifier boundaries', () => {
  it('accepts genuine multilingual content and mixed Arabic/Persian decimals', () => {
    expect(parseProductInput(product())).toMatchObject({
      ok: true,
      value: {
        name: 'دليل API 日本語 😀',
        description: 'شرح\r\nDetails\t中文',
        priceCents: 1235,
      },
    });
    expect(
      parseResourceInput(resource({ titleEn: 'Guide العربية', descriptionEn: '中文\nEnglish' })),
    ).toMatchObject({
      ok: true,
      value: {
        title: 'دليل API 日本語 😀',
        translation: { titleEn: 'Guide العربية', descriptionEn: '中文\nEnglish' },
      },
    });
  });
  it.each(['\u0000', '\u0001', '\u007f', '\u0085', '\u009f', '\n', '\r', '\t'])(
    'rejects a disallowed single-line control %j without silently trimming it',
    (control) => {
      expect(productFieldIssues(product({ name: control + 'Name' }))).toEqual({ name: 'format' });
      expect(parseProductInput(product({ name: 'Name' + control })).ok).toBe(false);
      expect(resourceFieldIssues(resource({ title: 'Title' + control }))).toEqual({
        title: 'format',
      });
      expect(parseResourceInput(resource({ title: control + 'Title' })).ok).toBe(false);
      expect(parsePriceCents('10' + control)).toBeNull();
      expect(parseProductInput(product({ intent: 'update', id: 'a' + control })).ok).toBe(false);
      expect(parseResourceInput(resource({ intent: 'update', id: 'a' + control })).ok).toBe(false);
      expect(parseResourceInput(resource({ slug: 'slug' + control })).ok).toBe(false);
      expect(isResourceSlug('slug' + control)).toBe(false);
    },
  );
  it.each(['\u0000', '\u000b', '\u007f', '\u0085'])(
    'rejects prohibited multiline control %j',
    (control) => {
      expect(productFieldIssues(product({ description: 'a' + control + 'b' }))).toEqual({
        description: 'format',
      });
      expect(resourceFieldIssues(resource({ description: 'a' + control + 'b' }))).toEqual({
        description: 'format',
      });
      expect(
        resourceFieldIssues(resource({ titleEn: 'Guide', descriptionEn: 'a' + control + 'b' })),
      ).toEqual({ descriptionEn: 'format' });
    },
  );
  it('enforces slug 80 and ID 128 boundaries, rejects uppercase slug but permits case-sensitive IDs', () => {
    const slug = 'a'.repeat(80);
    expect(parseResourceInput(resource({ slug })).ok).toBe(true);
    expect(isResourceSlug(slug)).toBe(true);
    for (const invalid of ['a'.repeat(81), 'A-slug', 'a--b', 'a_b', 'دليل', 'a\n']) {
      expect(parseResourceInput(resource({ slug: invalid })).ok).toBe(false);
      expect(isResourceSlug(invalid)).toBe(false);
    }
    const id = 'Ab' + 'x'.repeat(126);
    expect(parseProductInput(product({ intent: 'update', id })).ok).toBe(true);
    expect(parseResourceInput(resource({ intent: 'update', id })).ok).toBe(true);
    expect(parseProductInput(product({ intent: 'update', id: id + 'x' })).ok).toBe(false);
    expect(parseResourceInput(resource({ intent: 'update', id: id + 'x' })).ok).toBe(false);
    expect(parseResourceInput(resource({ intent: 'update', id, revision: '0\n' })).ok).toBe(false);
  });
  it('keeps discovery query well-formed at the UTF-16 limit without losing mixed-script text', () => {
    expect(parseDiscoveryParams({ q: ' Arabic\u0085 العربية 日本語 😀\u0000 ' }).q).toBe(
      'Arabic العربية 日本語 😀',
    );
    expect(parseDiscoveryParams({ q: 'x'.repeat(78) + '😀suffix' }).q).toBe('x'.repeat(78) + '😀');
    expect(parseDiscoveryParams({ q: 'x'.repeat(79) + '😀' }).q).toBe('x'.repeat(79));
  });
});
