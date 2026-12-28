import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { isAdmin } from '@/lib/admin-auth';
import { getPrisma } from '@/lib/db';
import type { Prisma } from '@/generated/prisma/client';
import {
  parseDiscoveryParams,
  escapeSearch,
  DISCOVERY_MAX_PAGE,
  DISCOVERY_QUERY_MAX,
} from '@/lib/discovery';
import { translationState } from '@/lib/localization';
import {
  resourceStatusLabels,
  canTransition,
  type ResourceStatusAction,
} from '@/lib/resource-status';
import { ResourceForm, type Resource } from './resource-form';
import styles from '../admin.module.css';

export const metadata: Metadata = {
  title: 'إدارة الموارد',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

const PAGE_SIZE = 8;
const statusMessages = {
  created: 'تمت إضافة المورد. المسودات لا تظهر للجمهور.',
  updated: 'تم حفظ المورد.',
  deleted: 'تم حذف المورد نهائيًا.',
  published: 'تم نشر المورد.',
  archived: 'تم أرشفة المورد وإخفاؤه من المكتبة العامة.',
  restored: 'تمت استعادة المورد كمسودة. اختر نشر المورد لإظهاره مجددًا.',
} as const;
const errors = {
  invalid: 'راجع الحقول المطلوبة وصيغة المعرّف وحدود النص.',
  duplicate: 'معرّف المورد مستخدم بالفعل. اختر معرّفًا آخر.',
  missing: 'لم يتم العثور على المورد المطلوب.',
  confirm: 'فعّل مربع تأكيد الحذف قبل الإرسال.',
  unavailable: 'الخدمة غير متاحة مؤقتًا. حاول مرة أخرى.',
  conflict: 'تغيّر المورد أو لا تسمح حالته بالإجراء. راجع أحدث البيانات ثم حاول مجددًا.',
} as const;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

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
  const { q, page } = parseDiscoveryParams(params);
  const term = escapeSearch(q);
  const where: Prisma.ResourceWhereInput = q
    ? {
        OR: [
          { slug: { contains: term, mode: 'insensitive' } },
          { title: { contains: term, mode: 'insensitive' } },
          { description: { contains: term, mode: 'insensitive' } },
          { titleEn: { contains: term, mode: 'insensitive' } },
          { descriptionEn: { contains: term, mode: 'insensitive' } },
        ],
      }
    : {};
  function pageLink(page: number) {
    const query = new URLSearchParams();
    if (q) query.set('q', q);
    if (page > 1) query.set('page', String(page));
    return '/admin/resources' + (query.toString() ? '?' + query : '') + '#resources';
  }
  let resources: Resource[] = [];
  let total = 0;
  let currentPage = page;
  let unavailable = false;
  try {
    const model = getPrisma().resource;
    total = await model.count({ where });
    currentPage = Math.min(page, DISCOVERY_MAX_PAGE, Math.max(1, Math.ceil(total / PAGE_SIZE)));
    resources = await model.findMany({
      where,
      orderBy: [{ title: 'asc' }, { slug: 'asc' }],
      skip: (currentPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        revision: true,
        status: true,
        category: true,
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
  const totalPages = Math.min(DISCOVERY_MAX_PAGE, Math.max(1, Math.ceil(total / PAGE_SIZE)));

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
            تظهر الموارد المنشورة فقط في المكتبة وواجهة API. احفظ مسودة، ثم اختر نشر المورد عند
            جاهزيته. لا تضف بيانات خاصة.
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
          <p>
            تبدأ الموارد الجديدة كمسودات. يُعرض النص العربي الأصلي بالإنجليزية إذا لم تتوفر ترجمة.
          </p>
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
        <form className={styles.form} action="/admin/resources" method="get" role="search">
          <label htmlFor="admin-resource-query">البحث في الموارد</label>
          <input
            id="admin-resource-query"
            name="q"
            type="search"
            dir="auto"
            defaultValue={q}
            maxLength={DISCOVERY_QUERY_MAX}
          />
          <button className={styles.primaryButton} type="submit">
            بحث
          </button>
          {q && <Link href="/admin/resources">مسح البحث</Link>}
        </form>
        {!unavailable && !resources.length && (
          <p className={styles.emptyState}>{q ? 'لا توجد موارد مطابقة.' : 'لا توجد موارد بعد.'}</p>
        )}
        <div className={styles.productList}>
          {resources.map((resource) => (
            <article className={styles.productCard} key={resource.id}>
              <h3>
                <bdi>{resource.title}</bdi>
              </h3>
              <p className={styles.translationBadge} data-translation={translationState(resource)}>
                {
                  {
                    authored: 'ترجمة إنجليزية مضافة',
                    sample: 'ترجمة نموذجية مطابقة',
                    original: 'لا توجد ترجمة إنجليزية؛ النص العربي الأصلي',
                  }[translationState(resource)]
                }
              </p>
              <p className={styles.translationBadge} data-resource-status={resource.status}>
                الحالة: {resourceStatusLabels[resource.status]}
              </p>
              <ResourceForm key={resource.id + '-' + resource.revision} resource={resource} />
              <div className={styles.lifecycleActions}>
                {(['publish', 'archive', 'restore'] as ResourceStatusAction[])
                  .filter((action) => canTransition(resource.status, action))
                  .map((action) => (
                    <form key={action} action="/admin/resources/submit" method="post">
                      <input type="hidden" name="intent" value={action} />
                      <input type="hidden" name="id" value={resource.id} />
                      <input type="hidden" name="revision" value={resource.revision} />
                      <button className={styles.primaryButton} type="submit">
                        {
                          {
                            publish: 'نشر المورد',
                            archive: 'أرشفة المورد',
                            restore: 'استعادة كمسودة',
                          }[action]
                        }
                      </button>
                    </form>
                  ))}
              </div>
              {resource.status === 'archived' && (
                <form className={styles.deleteForm} action="/admin/resources/submit" method="post">
                  <input type="hidden" name="intent" value="delete" />
                  <input type="hidden" name="id" value={resource.id} />
                  <input type="hidden" name="revision" value={resource.revision} />
                  <label className={styles.confirmLabel}>
                    <input type="checkbox" name="confirm" value="yes" required />
                    <span>أؤكد حذف هذا المورد نهائيًا (لا يمكن استعادته)</span>
                  </label>
                  <button className={styles.deleteButton} type="submit">
                    حذف المورد نهائيًا
                  </button>
                </form>
              )}
            </article>
          ))}
        </div>
        {!unavailable && totalPages > 1 && (
          <nav className={styles.pagination} aria-label="صفحات الموارد">
            {currentPage > 1 ? <Link href={pageLink(currentPage - 1)}>السابق</Link> : <span />}
            <span aria-current="page">
              صفحة {currentPage} من {totalPages}
            </span>
            {currentPage < totalPages ? (
              <Link href={pageLink(currentPage + 1)}>التالي</Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </section>
    </main>
  );
}
