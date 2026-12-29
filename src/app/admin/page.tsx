import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { isAdmin } from '@/lib/admin-auth';
import { getPrisma } from '@/lib/db';
import type { Prisma } from '@/generated/prisma/client';
import { DISCOVERY_QUERY_MAX, escapeSearch } from '@/lib/discovery';
import {
  productAdminQuery,
  productAdminPageCount,
  productAdminUrl,
  PRODUCT_ADMIN_PAGE_SIZE,
} from '@/lib/product-admin-navigation';
import { ProductForm } from './products/product-form';

import styles from './admin.module.css';

export const metadata: Metadata = {
  title: 'إدارة المنتجات',
  robots: {
    index: false,
    follow: false,
  },
};
export const dynamic = 'force-dynamic';

const PAGE_SIZE = PRODUCT_ADMIN_PAGE_SIZE;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

type Product = {
  id: string;
  name: string;
  description: string;
  priceCents: number;
  createdAt: Date;
  updatedAt: Date;
};

function getParam(params: Record<string, string | string[] | undefined>, key: string) {
  const value = params[key];
  return typeof value === 'string' ? value : null;
}

function formatPrice(priceCents: number) {
  return new Intl.NumberFormat('ar-EG', {
    style: 'currency',
    currency: 'EGP',
    minimumFractionDigits: 2,
  }).format(priceCents / 100);
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat('ar-EG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(value);
}

const statusMessages = {
  created: 'تمت إضافة المنتج بنجاح.',
  updated: 'تم حفظ تعديلات المنتج.',
  deleted: 'تم حذف المنتج.',
} as const;

const errorMessages = {
  invalid: 'تعذّر تنفيذ الطلب. راجع البيانات المدخلة وحاول مرة أخرى.',
  missing: 'لم يتم العثور على المنتج المطلوب.',
  confirm: 'لتأكيد الحذف، فعّل مربع التأكيد ثم أرسل النموذج.',
  unavailable: 'الخدمة غير متاحة مؤقتًا. حاول مرة أخرى بعد قليل.',
} as const;

export default async function AdminPage({ searchParams }: { searchParams: SearchParams }) {
  if (!(await isAdmin().catch(() => false))) {
    redirect('/admin/login');
  }

  const params = await searchParams;
  const { q, page } = productAdminQuery(params);
  const term = escapeSearch(q);
  const where: Prisma.ProductWhereInput = q
    ? {
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { description: { contains: term, mode: 'insensitive' } },
          { id: { contains: term, mode: 'insensitive' } },
        ],
      }
    : {};
  const status = getParam(params, 'status');
  const error = getParam(params, 'error');
  const validStatus = status && Object.hasOwn(statusMessages, status) ? status : null;
  const validError = error && Object.hasOwn(errorMessages, error) ? error : null;

  let products: Product[] = [];
  let total = 0;
  let currentPage = page;
  let unavailable = false;

  try {
    const prisma = getPrisma();
    total = await prisma.product.count({ where });
    const totalPagesForQuery = productAdminPageCount(total);
    currentPage = Math.min(page, totalPagesForQuery);
    products = await prisma.product.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (currentPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    });
  } catch {
    unavailable = true;
  }

  const totalPages = productAdminPageCount(total);
  const hasProducts = products.length > 0;
  const showUnavailable = unavailable || validError === 'unavailable';

  return (
    <main className={styles.adminShell} dir="rtl">
      <a className={styles.skipLink} href="#products">
        الانتقال إلى المنتجات
      </a>

      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>لوحة الإدارة</p>
          <h1>إدارة المنتجات</h1>
          <p className={styles.subtitle}>أضف المنتجات وعدّل بياناتها أو احذفها من مكان واحد.</p>
        </div>
        <nav className={styles.navigation} aria-label="تنقّل لوحة الإدارة">
          <Link href="#products">المنتجات</Link>
          <Link href="/admin/resources">الموارد</Link>
          <form action="/admin/logout" method="post">
            <button className={styles.textButton} type="submit">
              تسجيل الخروج
            </button>
          </form>
        </nav>
      </header>

      {validStatus ? (
        <p className={`${styles.notice} ${styles.success}`} role="status">
          {statusMessages[validStatus as keyof typeof statusMessages]}
        </p>
      ) : null}
      {validError && validError !== 'unavailable' ? (
        <p className={`${styles.notice} ${styles.error}`} role="alert">
          {errorMessages[validError as keyof typeof errorMessages]}
        </p>
      ) : null}
      {showUnavailable ? (
        <p className={`${styles.notice} ${styles.error}`} role="alert">
          الخدمة غير متاحة مؤقتًا. تعذّر تحميل المنتجات، حاول مرة أخرى بعد قليل.
        </p>
      ) : null}

      <section className={styles.createPanel} aria-labelledby="create-heading">
        <div className={styles.sectionHeading}>
          <p className={styles.sectionKicker}>منتج جديد</p>
          <h2 id="create-heading">إضافة منتج</h2>
          <p>أدخل اسم المنتج وسعره بالجنيه المصري. الوصف اختياري.</p>
        </div>
        {!unavailable && <ProductForm query={{ q, page: currentPage }} />}
      </section>

      <section className={styles.productsSection} id="products" aria-labelledby="products-heading">
        <div className={styles.listHeader}>
          <div>
            <p className={styles.sectionKicker}>الكتالوج</p>
            <h2 id="products-heading">المنتجات الحالية</h2>
          </div>
          {!unavailable ? <p className={styles.countLabel}>{total} منتج</p> : null}
        </div>

        <form className={styles.form} action="/admin" method="get" role="search">
          <div className={styles.field}>
            <label htmlFor="admin-product-query">البحث في المنتجات</label>
            <input
              id="admin-product-query"
              name="q"
              type="search"
              dir="auto"
              defaultValue={q}
              maxLength={DISCOVERY_QUERY_MAX}
            />
          </div>
          <button className={styles.primaryButton} type="submit">
            بحث
          </button>
          {q && <Link href="/admin#products">مسح البحث</Link>}
        </form>
        {!unavailable && !hasProducts ? (
          <div className={styles.emptyState}>
            <h3>{q ? 'لا توجد منتجات مطابقة.' : 'لا توجد منتجات بعد'}</h3>
            <p>
              {q
                ? 'جرّب اسمًا أو وصفًا مختلفًا، أو امسح البحث.'
                : 'ابدأ بإضافة أول منتج من النموذج أعلاه، وستظهر تفاصيله هنا.'}
            </p>
          </div>
        ) : null}

        {hasProducts ? (
          <div className={styles.productList}>
            {products.map((product) => (
              <article className={styles.productCard} key={product.id}>
                <div className={styles.productMeta}>
                  <span className={styles.productId} dir="ltr">
                    {product.id}
                  </span>
                  <span>
                    {formatPrice(product.priceCents)} · أُضيف {formatDate(product.createdAt)}
                  </span>
                </div>
                <ProductForm
                  key={product.id + '-' + product.updatedAt.toISOString()}
                  product={{
                    id: product.id,
                    name: product.name,
                    description: product.description,
                    priceCents: product.priceCents,
                  }}
                  query={{ q, page: currentPage }}
                />
                <form
                  className={styles.deleteForm}
                  action={productAdminUrl({ q, page: currentPage }, { action: true })}
                  method="post"
                >
                  <input type="hidden" name="intent" value="delete" />
                  <input type="hidden" name="id" value={product.id} />
                  <label className={styles.confirmLabel}>
                    <input type="checkbox" name="confirm" value="yes" required />
                    <span>أؤكد حذف هذا المنتج نهائيًا</span>
                  </label>
                  <button className={styles.deleteButton} type="submit">
                    حذف المنتج
                  </button>
                </form>
              </article>
            ))}
          </div>
        ) : null}

        {!unavailable && totalPages > 1 ? (
          <nav className={styles.pagination} aria-label="صفحات المنتجات">
            {currentPage > 1 ? (
              <Link href={productAdminUrl({ q, page: currentPage - 1 }, { anchor: true })}>
                السابق
              </Link>
            ) : (
              <span />
            )}
            <span aria-current="page">
              صفحة {currentPage} من {totalPages}
            </span>
            {currentPage < totalPages ? (
              <Link href={productAdminUrl({ q, page: currentPage + 1 }, { anchor: true })}>
                التالي
              </Link>
            ) : (
              <span />
            )}
          </nav>
        ) : null}
      </section>
    </main>
  );
}
