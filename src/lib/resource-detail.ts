import { hasInputControl } from './input-text';
import { localeInfo, type Locale } from './localization';
import { RESOURCE_SLUG_MAX } from './resource-input';

export function isResourceSlug(slug: string): boolean {
  return (
    !hasInputControl(slug) &&
    slug.length <= RESOURCE_SLUG_MAX &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
  );
}

export function resourceDetailHref(locale: Locale, slug: string): string {
  return (
    (locale === 'ar' ? '' : localeInfo[locale].home) + '/resources/' + encodeURIComponent(slug)
  );
}

export const detailCopy = {
  ar: {
    skip: 'انتقل إلى البحث في الموارد',
    breadcrumb: 'مسار التنقّل',
    back: 'العودة إلى مكتبة الموارد',
    heading: 'تفاصيل المورد',
    share: 'مشاركة المورد',
    copy: 'نسخ الرابط',
    copied: 'تم نسخ الرابط.',
    copyFailed: 'تعذّر النسخ تلقائيًا. افتح الرابط المباشر وانسخ العنوان من المتصفح.',
    direct: 'الرابط المباشر',
    manual: 'يمكنك نسخ عنوان الصفحة من المتصفح.',
    notFoundTitle: 'المورد غير موجود',
    notFoundDescription: 'ربما تغير معرّف المورد أو حُذف. ارجع إلى مكتبة الموارد وابحث عنه.',
    unavailableTitle: 'المورد غير متاح مؤقتًا',
    unavailableDescription: 'تعذّر الاتصال بمصدر الموارد. حاول مجددًا لاحقًا.',
  },
  en: {
    skip: 'Skip to resource search',
    breadcrumb: 'Breadcrumb',
    back: 'Back to resource library',
    heading: 'Resource details',
    share: 'Share this resource',
    copy: 'Copy link',
    copied: 'Link copied.',
    copyFailed: 'Automatic copy failed. Open the direct link and copy the address.',
    direct: 'Direct link',
    manual: 'You can copy the page address from your browser.',
    notFoundTitle: 'Resource not found',
    notFoundDescription:
      'The resource may have moved or been removed. Return to the library to search.',
    unavailableTitle: 'Resource temporarily unavailable',
    unavailableDescription: 'We could not reach the resource store. Try again later.',
  },
} as const;
