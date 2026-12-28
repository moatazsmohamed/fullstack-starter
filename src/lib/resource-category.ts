import type { Locale } from './localization';

// Closed vocabulary: no arbitrary SQL or duplicate category identities.
export const resourceCategories = ['general', 'guides', 'frontend', 'backend'] as const;
export type ResourceCategory = (typeof resourceCategories)[number];
export const defaultResourceCategory: ResourceCategory = 'general';

export function isResourceCategory(value: unknown): value is ResourceCategory {
  return typeof value === 'string' && resourceCategories.some((category) => category === value);
}

export const categoryCopy = {
  ar: {
    label: 'التصنيف',
    all: 'كل التصنيفات',
    categories: {
      general: 'عام',
      guides: 'الأدلة',
      frontend: 'الواجهات',
      backend: 'الخادم وواجهة API',
    },
  },
  en: {
    label: 'Category',
    all: 'All categories',
    categories: {
      general: 'General',
      guides: 'Guides',
      frontend: 'Frontend',
      backend: 'Backend & API',
    },
  },
} satisfies Record<
  Locale,
  { label: string; all: string; categories: Record<ResourceCategory, string> }
>;
