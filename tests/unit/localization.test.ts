import { describe, expect, it } from 'vitest';
import { formatResourceCount, localeInfo, localizeResource } from '../../src/lib/localization';

const seed = {
  slug: 'quick-start-guide',
  title: 'دليل البدء السريع',
  description: 'خطوات قصيرة لتشغيل المشروع وفهم بنيته الأساسية.',
};

describe('bilingual public resource localization', () => {
  it('keeps the Arabic home and document direction', () => {
    expect(localeInfo.ar).toMatchObject({ home: '/', dir: 'rtl', lang: 'ar' });
    expect(localizeResource(seed, 'ar')).toEqual({ ...seed, language: 'ar' });
  });

  it('supports a shareable English URL and LTR document', () => {
    expect(localeInfo.en).toMatchObject({ home: '/en', dir: 'ltr', lang: 'en' });
    expect(localizeResource(seed, 'en')).toEqual({
      slug: seed.slug,
      title: 'Quick-start guide',
      description: 'Short steps to run the project and understand its structure.',
      language: 'en',
    });
  });

  it.each([
    {
      slug: 'rtl-interface-notes',
      title: 'ملاحظات واجهات RTL',
      description: 'قواعد عملية لبناء واجهة عربية واضحة وسهلة القراءة.',
      englishTitle: 'RTL interface notes',
    },
    {
      slug: 'safe-api-basics',
      title: 'أساسيات واجهة API الآمنة',
      description: 'نصائح مختصرة لقراءة البيانات دون كشف تفاصيل حساسة.',
      englishTitle: 'Safe API basics',
    },
  ])('localizes seeded sample $slug', ({ englishTitle, ...entry }) => {
    expect(localizeResource(entry, 'en')).toMatchObject({ title: englishTitle, language: 'en' });
  });

  it('preserves custom or edited Arabic data instead of silently replacing it', () => {
    const edited = { ...seed, description: 'محتوى مخصص' };
    const custom = { slug: 'custom', title: 'عنوان خاص', description: 'وصف خاص' };
    expect(localizeResource(edited, 'en')).toEqual({ ...edited, language: 'ar' });
    expect(localizeResource(custom, 'en')).toEqual({ ...custom, language: 'ar' });
  });

  it('treats prototype-name slugs as regular untranslated data', () => {
    const custom = { ...seed, slug: '__proto__' };
    expect(localizeResource(custom, 'en')).toEqual({ ...custom, language: 'ar' });
  });

  it('formats the displayed resource count in the selected locale', () => {
    expect(formatResourceCount(1234, 'ar')).toBe('١٬٢٣٤');
    expect(formatResourceCount(1234, 'en')).toBe('1,234');
  });
});

describe('persisted translations', () => {
  const row = {
    slug: 'custom',
    title: 'مورد',
    description: 'وصف',
    titleEn: 'Resource',
    descriptionEn: 'Description',
  };
  it('displays authored English without leaking extra fields', () => {
    expect(localizeResource(row, 'en')).toEqual({
      slug: 'custom',
      title: 'Resource',
      description: 'Description',
      language: 'en',
    });
    expect(localizeResource(row, 'ar')).toEqual({
      slug: 'custom',
      title: 'مورد',
      description: 'وصف',
      language: 'ar',
    });
  });
  it('falls back to original language if translation is incomplete', () => {
    expect(localizeResource({ ...row, descriptionEn: null }, 'en').language).toBe('ar');
  });
});

describe('translation state and non-mutating fallback', () => {
  it('classifies authored, exact sample and changed original state', async () => {
    const { translationState } = await import('../../src/lib/localization');
    const exact = {
      slug: 'quick-start-guide',
      title: 'دليل البدء السريع',
      description: 'خطوات قصيرة لتشغيل المشروع وفهم بنيته الأساسية.',
    };
    expect(translationState(exact)).toBe('sample');
    const changed = { ...exact, title: 'مورد بعنوان جديد' };
    expect(translationState(changed)).toBe('original');
    expect(localizeResource(changed, 'en').title).toBe(changed.title);
    expect(translationState({ ...changed, titleEn: 'Edited', descriptionEn: 'Body' })).toBe(
      'authored',
    );
    expect(changed.title).toBe('مورد بعنوان جديد');
  });
});
