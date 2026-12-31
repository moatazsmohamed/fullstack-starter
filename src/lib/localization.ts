import type { ResourceSummary, ResourceWithTranslation } from './resources';

export type Locale = 'ar' | 'en';

export const localeInfo = {
  ar: { lang: 'ar', dir: 'rtl', intl: 'ar-EG', home: '/' },
  en: { lang: 'en', dir: 'ltr', intl: 'en-EG', home: '/en' },
} as const;

export const copy = {
  ar: {
    pageTitle: 'قالب فل ستاك | مكتبة الموارد',
    pageDescription: 'قالب تطوير عربي باتجاه أصلي وقاعدة بيانات PostgreSQL.',
    brand: 'قالب فل ستاك',
    tagline: 'قالب مفتوح المصدر',
    stackLabel: 'التقنيات والترخيص',
    languageLabel: 'لغة الواجهة',
    eyebrow: 'ابدأ من أساس حقيقي',
    title: 'واجهتك الأولى. بلغتك.',
    intro: 'قالب Next.js جاهز للتوسعة، بموارد من PostgreSQL وتجربة عربية أصيلة تدعم الاتجاهين.',
    listHeading: 'مكتبة الموارد',
    listIntro: 'موارد البداية محفوظة في قاعدة البيانات ويمكنك تعديلها وتوسعتها.',
    countLabel: 'الموارد المعروضة',
    directionLabel: 'اتجاه الواجهة',
    direction: 'RTL',
    fallback: 'النص العربي الأصلي',
    unavailable: 'الموارد غير متاحة مؤقتًا. حاول مرة أخرى لاحقًا.',
    empty: 'لا توجد موارد بعد. أضف بيانات المثال لعرض أول مجموعة.',
    unavailableCount: '—',
    developerHeading: 'للمطوّرين',
    developerIntro: 'نفس البيانات. واجهتان. بدون تغيير في واجهة API الحالية.',
    api: 'قراءة JSON',
    source: 'الكود على GitHub',
    admin: 'دخول إدارة المنتجات',
    adminNote: 'لوحة الإدارة عربية ومغلقة حتى يتم تهيئتها.',
  },
  en: {
    pageTitle: 'Fullstack Starter | Resource library',
    pageDescription: 'A bilingual Next.js starter with native text direction and PostgreSQL.',
    brand: 'Fullstack Starter',
    tagline: 'Open-source template',
    stackLabel: 'Stack and license',
    languageLabel: 'Interface language',
    eyebrow: 'Start with a real foundation',
    title: 'Your first interface. In your language.',
    intro:
      'A reusable Next.js starter with PostgreSQL-backed resources and a genuinely bidirectional public interface.',
    listHeading: 'Resource library',
    listIntro: 'Starter resources are stored in the database and can be extended or edited.',
    countLabel: 'Resources shown',
    directionLabel: 'Interface direction',
    direction: 'LTR',
    fallback: 'Original Arabic content',
    unavailable: 'Resources are temporarily unavailable. Try again later.',
    empty: 'No resources yet. Seed the example data to display the first collection.',
    unavailableCount: '—',
    developerHeading: 'For developers',
    developerIntro: 'The same data. Two interfaces. The existing API contract is unchanged.',
    api: 'View JSON',
    source: 'Source on GitHub',
    admin: 'Product administration',
    adminNote: 'The Arabic admin interface remains closed until configured.',
  },
} as const;

// Only translate the version of the sample content that was actually seeded.
// Custom or edited database text is never silently replaced by a stale translation.
const examples: Record<
  string,
  { source: Omit<ResourceSummary, 'slug'>; english: Omit<ResourceSummary, 'slug'> }
> = {
  'quick-start-guide': {
    source: {
      title: 'دليل البدء السريع',
      description: 'خطوات قصيرة لتشغيل المشروع وفهم بنيته الأساسية.',
    },
    english: {
      title: 'Quick-start guide',
      description: 'Short steps to run the project and understand its structure.',
    },
  },
  'rtl-interface-notes': {
    source: {
      title: 'ملاحظات واجهات RTL',
      description: 'قواعد عملية لبناء واجهة عربية واضحة وسهلة القراءة.',
    },
    english: {
      title: 'RTL interface notes',
      description: 'Practical rules for building a clear and readable Arabic interface.',
    },
  },
  'safe-api-basics': {
    source: {
      title: 'أساسيات واجهة API الآمنة',
      description: 'نصائح مختصرة لقراءة البيانات دون كشف تفاصيل حساسة.',
    },
    english: {
      title: 'Safe API basics',
      description: 'Short tips for reading data without exposing sensitive details.',
    },
  },
};

export type LocalizedResource = ResourceSummary & { language: Locale };

export type TranslationState = 'authored' | 'sample' | 'original';

export function translationState(resource: ResourceWithTranslation): TranslationState {
  if (resource.titleEn?.trim() && resource.descriptionEn?.trim()) return 'authored';
  const sample = Object.hasOwn(examples, resource.slug) ? examples[resource.slug] : undefined;
  return sample &&
    resource.title === sample.source.title &&
    resource.description === sample.source.description
    ? 'sample'
    : 'original';
}

export function localizeResource(
  resource: ResourceWithTranslation,
  locale: Locale,
): LocalizedResource {
  const original = {
    slug: resource.slug,
    title: resource.title,
    description: resource.description,
  };
  if (locale === 'ar') return { ...original, language: 'ar' };
  const state = translationState(resource);
  if (state === 'authored')
    return {
      slug: original.slug,
      title: resource.titleEn!,
      description: resource.descriptionEn!,
      language: 'en',
    };
  if (state === 'sample')
    return { ...original, ...examples[resource.slug].english, language: 'en' };
  return { ...original, language: 'ar' };
}

export function formatResourceCount(count: number, locale: Locale): string {
  return new Intl.NumberFormat(localeInfo[locale].intl).format(count);
}

/** Match English sample copy only if the persisted original still matches the sample. */
export function matchingTranslatedSources(query: string, locale: Locale): ResourceSummary[] {
  if (!query || locale !== 'en') return [];
  const needle = query.toLocaleLowerCase('en');
  return Object.entries(examples)
    .filter(([, item]) =>
      [item.english.title, item.english.description].some((text) =>
        text.toLocaleLowerCase('en').includes(needle),
      ),
    )
    .map(([slug, item]) => ({ slug, ...item.source }));
}

export const discoveryCopy = {
  ar: {
    label: 'ابحث في الموارد',
    placeholder: 'عنوان، وصف، أو معرّف',
    hint: 'ابحث في النص الأصلي أو معرّف المورد.',
    submit: 'بحث',
    clear: 'مسح البحث',
    matched: 'نتائج البحث',
    total: 'إجمالي الموارد',
    noMatches: 'لا توجد موارد مطابقة. جرّب كلمات أخرى أو امسح البحث.',
    previous: 'السابق',
    next: 'التالي',
    pagination: 'صفحات الموارد',
    page: 'صفحة',
    of: 'من',
    narrow: 'تم تحديد الصفحات المتاحة. ضيّق البحث للوصول إلى نتائج أخرى.',
  },
  en: {
    label: 'Search resources',
    placeholder: 'Title, description, or slug',
    hint: 'Search original text, slugs, and available English translations.',
    submit: 'Search',
    clear: 'Clear search',
    matched: 'Matching resources',
    total: 'Total resources',
    noMatches: 'No matching resources. Try a different phrase or clear the search.',
    previous: 'Previous',
    next: 'Next',
    pagination: 'Resource pages',
    page: 'Page',
    of: 'of',
    narrow: 'Pages are bounded. Narrow your search to find more results.',
  },
} as const;
