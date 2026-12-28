import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { isAdmin } from '@/lib/admin-auth';
import { getPrisma } from '@/lib/db';
import {
  RESOURCE_SLUG_MAX,
  RESOURCE_TITLE_MAX,
  RESOURCE_DESCRIPTION_MAX,
} from '@/lib/resource-input';
import styles from '../admin.module.css';

export const metadata: Metadata = {
  title: 'إدارة الموارد',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

const PAGE_SIZE = 8;
const statusMessages = {
  created: 'تمت إضافة المورد.',
  updated: 'تم حفظ المورد.',
  deleted: 'تم حذف المورد.',
} as const;
const errors = {
  invalid: 'راجع الحقول المطلوبة وصيغة المعرّف وحدود النص.',
  duplicate: 'معرّف المورد مستخدم بالفعل. اختر معرّفًا آخر.',
  missing: 'لم يتم العثور على المورد المطلوب.',
  confirm: 'فعّل مربع تأكيد الحذف قبل الإرسال.',
  unavailable: 'الخدمة غير متاحة مؤقتًا. حاول مرة أخرى.',
} as const;
type Resource = {
  id: string;
  slug: string;
  title: string;
  description: string;
  titleEn: string | null;
  descriptionEn: string | null;
};
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function ResourceForm({ resource }: { resource?: Resource }) {
  const key = resource?.id ?? 'new';
  return (
    <form action="/admin/resources/submit" method="post" className={styles.form}>
      <input type="hidden" name="intent" value={resource ? 'update' : 'create'} />
      {resource && <input type="hidden" name="id" value={resource.id} />}
      <div className={styles.formGrid}>
        <div className={styles.field}>
          <label htmlFor={'title-' + key}>عنوان المورد</label>
          <input
            id={'title-' + key}
            name="title"
            dir="auto"
            required
            maxLength={RESOURCE_TITLE_MAX}
            defaultValue={resource?.title}
          />
        </div>
        <div className={styles.field}>
          <label htmlFor={'slug-' + key}>المعرّف (Slug)</label>
          <input
            id={'slug-' + key}
            name="slug"
            dir="ltr"
            required
            maxLength={RESOURCE_SLUG_MAX}
            pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
            aria-describedby={'slug-hint-' + key}
            defaultValue={resource?.slug}
            placeholder="example-resource"
          />
          <small id={'slug-hint-' + key}>أحرف إنجليزية صغيرة وأرقام وشرطات فقط.</small>
        </div>
        <div className={styles.field + ' ' + styles.fullField}>
          <label htmlFor={'description-' + key}>وصف المورد</label>
          <textarea
            id={'description-' + key}
            name="description"
            dir="auto"
            required
            maxLength={RESOURCE_DESCRIPTION_MAX}
            rows={3}
            defaultValue={resource?.description}
          />
        </div>
        <div className={styles.field + ' ' + styles.fullField}>
          <label htmlFor={'title-en-' + key}>العنوان بالإنجليزية (اختياري)</label>
          <input
            id={'title-en-' + key}
            name="titleEn"
            dir="auto"
            lang="en"
            maxLength={RESOURCE_TITLE_MAX}
            defaultValue={resource?.titleEn ?? ''}
            aria-describedby={'translation-hint-' + key}
          />
          <small id={'translation-hint-' + key}>
            أدخل الحقلين بالإنجليزية معًا، أو اتركهما فارغين للاحتفاظ بالعرض العربي الأصلي. لا توجد
            ترجمة تلقائية.
          </small>
        </div>
        <div className={styles.field + ' ' + styles.fullField}>
          <label htmlFor={'description-en-' + key}>الوصف بالإنجليزية (اختياري)</label>
          <textarea
            id={'description-en-' + key}
            name="descriptionEn"
            dir="auto"
            lang="en"
            maxLength={RESOURCE_DESCRIPTION_MAX}
            rows={3}
            defaultValue={resource?.descriptionEn ?? ''}
            aria-describedby={'translation-hint-' + key}
          />
        </div>
      </div>
      <button className={styles.primaryButton} type="submit">
        {resource ? 'حفظ التعديلات' : 'إضافة المورد'}
      </button>
    </form>
  );
}

export default async function ResourcesAdmin({ searchParams }: { searchParams: SearchParams }) {
  if (!(await isAdmin().catch(() => false))) redirect('/admin/login');
  const params = await searchParams;
  const status =
    typeof params.status === 'string' && Object.hasOwn(statusMessages, params.status)
      ? statusMessages[params.status as keyof typeof statusMessages]
      : null;
  const error =
    typeof params.error === 'string' && Object.hasOwn(errors, params.error)
      ? errors[params.error as keyof typeof errors]
      : null;
  const page =
    typeof params.page === 'string' && /^\d{1,9}$/.test(params.page)
      ? Math.max(1, Number(params.page))
      : 1;
  let resources: Resource[] = [];
  let total = 0;
  let currentPage = page;
  let unavailable = false;
  try {
    const model = getPrisma().resource;
    total = await model.count();
    currentPage = Math.min(page, Math.max(1, Math.ceil(total / PAGE_SIZE)));
    resources = await model.findMany({
      orderBy: [{ title: 'asc' }, { id: 'asc' }],
      skip: (currentPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        slug: true,
        title: true,
        description: true,
        titleEn: true,
        descriptionEn: true,
      },
    });
  } catch {
    unavailable = true;
  }
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <main className={styles.adminShell} dir="rtl">
      <a className={styles.skipLink} href="#resources">
        الانتقال إلى الموارد
      </a>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>لوحة الإدارة</p>
          <h1>إدارة الموارد</h1>
          <p className={styles.subtitle}>
            هذه النصوص عامة؛ العربية تظهر في واجهة API، والترجمة الاختيارية في الواجهة الإنجليزية.
            لا تضف بيانات خاصة.
          </p>
        </div>
        <nav className={styles.navigation} aria-label="تنقّل لوحة الإدارة">
          <Link href="/admin">المنتجات</Link>
          <Link href="/admin/resources" aria-current="page">
            الموارد
          </Link>
          <form action="/admin/logout" method="post">
            <button className={styles.textButton} type="submit">
              تسجيل الخروج
            </button>
          </form>
        </nav>
      </header>
      {status && (
        <p className={styles.notice + ' ' + styles.success} role="status">
          {status}
        </p>
      )}
      {(error || unavailable) && (
        <p className={styles.notice + ' ' + styles.error} role="alert">
          {unavailable ? errors.unavailable : error}
        </p>
      )}
      <section className={styles.createPanel} aria-labelledby="create-heading">
        <div className={styles.sectionHeading}>
          <h2 id="create-heading">إضافة مورد</h2>
          <p>المحتوى العربي الأصلي يُعرض في الواجهة الإنجليزية إذا لم تتوفر ترجمة مطابقة.</p>
        </div>
        {!unavailable && <ResourceForm />}
      </section>
      <section
        className={styles.productsSection}
        id="resources"
        aria-labelledby="resources-heading"
      >
        <div className={styles.listHeader}>
          <h2 id="resources-heading">الموارد الحالية</h2>
          {!unavailable && (
            <p className={styles.countLabel}>{new Intl.NumberFormat('ar-EG').format(total)} مورد</p>
          )}
        </div>
        {!unavailable && !resources.length && (
          <p className={styles.emptyState}>لا توجد موارد بعد.</p>
        )}
        <div className={styles.productList}>
          {resources.map((resource) => (
            <article className={styles.productCard} key={resource.id}>
              <h3>
                <bdi>{resource.title}</bdi>
              </h3>
              <ResourceForm resource={resource} />
              <form className={styles.deleteForm} action="/admin/resources/submit" method="post">
                <input type="hidden" name="intent" value="delete" />
                <input type="hidden" name="id" value={resource.id} />
                <label className={styles.confirmLabel}>
                  <input type="checkbox" name="confirm" value="yes" required />
                  <span>أؤكد حذف هذا المورد نهائيًا من الواجهة العامة</span>
                </label>
                <button className={styles.deleteButton} type="submit">
                  حذف المورد
                </button>
              </form>
            </article>
          ))}
        </div>
        {!unavailable && totalPages > 1 && (
          <nav className={styles.pagination} aria-label="صفحات الموارد">
            {currentPage > 1 ? (
              <Link href={'/admin/resources?page=' + (currentPage - 1) + '#resources'}>السابق</Link>
            ) : (
              <span />
            )}
            <span aria-current="page">
              صفحة {currentPage} من {totalPages}
            </span>
            {currentPage < totalPages ? (
              <Link href={'/admin/resources?page=' + (currentPage + 1) + '#resources'}>التالي</Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </section>
    </main>
  );
}
