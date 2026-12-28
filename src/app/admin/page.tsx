import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { isAdmin } from '@/lib/admin-auth';
import { getPrisma } from '@/lib/db';

import styles from './admin.module.css';

export const metadata: Metadata = {
  title: 'إدارة المنتجات',
  robots: {
    index: false,
    follow: false,
  },
};
export const dynamic = 'force-dynamic';

const PAGE_SIZE = 8;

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
  return Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
}

function getPage(value: string | null) {
  const page = Number.parseInt(value ?? '1', 10);
  return Number.isFinite(page) && page > 0 ? page : 1;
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
  if (!(await isAdmin())) {
    redirect('/admin/login');
  }

  const params = await searchParams;
  const page = getPage(getParam(params, 'page'));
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
    total = await prisma.product.count();
    const totalPagesForQuery = Math.max(1, Math.ceil(total / PAGE_SIZE));
    currentPage = Math.min(page, totalPagesForQuery);
    products = await prisma.product.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (currentPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    });
  } catch {
    unavailable = true;
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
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
        <form className={styles.form} action="/admin/products" method="post">
          <input type="hidden" name="intent" value="create" />
          <div className={styles.formGrid}>
            <div className={styles.field}>
              <label htmlFor="new-name">اسم المنتج</label>
              <input id="new-name" name="name" type="text" required maxLength={120} />
            </div>
            <div className={styles.field}>
              <label htmlFor="new-price">السعر بالجنيه المصري</label>
              <input
                id="new-price"
                name="price"
                type="number"
                inputMode="decimal"
                min="0"
                max="9999999.99"
                step="0.01"
                required
                dir="ltr"
                placeholder="0.00"
              />
            </div>
            <div className={`${styles.field} ${styles.fullField}`}>
              <label htmlFor="new-description">
                الوصف <span>(اختياري)</span>
              </label>
              <textarea id="new-description" name="description" rows={3} maxLength={2000} />
            </div>
          </div>
          <button className={styles.primaryButton} type="submit">
            إضافة المنتج
          </button>
        </form>
      </section>

      <section className={styles.productsSection} id="products" aria-labelledby="products-heading">
        <div className={styles.listHeader}>
          <div>
            <p className={styles.sectionKicker}>الكتالوج</p>
            <h2 id="products-heading">المنتجات الحالية</h2>
          </div>
          {!unavailable && total > 0 ? <p className={styles.countLabel}>{total} منتج</p> : null}
        </div>

        {!unavailable && !hasProducts ? (
          <div className={styles.emptyState}>
            <h3>لا توجد منتجات بعد</h3>
            <p>ابدأ بإضافة أول منتج من النموذج أعلاه، وستظهر تفاصيله هنا.</p>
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
                <form className={styles.form} action="/admin/products" method="post">
                  <input type="hidden" name="intent" value="update" />
                  <input type="hidden" name="id" value={product.id} />
                  <div className={styles.formGrid}>
                    <div className={styles.field}>
                      <label htmlFor={`name-${product.id}`}>اسم المنتج</label>
                      <input
                        id={`name-${product.id}`}
                        name="name"
                        type="text"
                        required
                        maxLength={120}
                        defaultValue={product.name}
                      />
                    </div>
                    <div className={styles.field}>
                      <label htmlFor={`price-${product.id}`}>السعر بالجنيه المصري</label>
                      <input
                        id={`price-${product.id}`}
                        name="price"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        max="9999999.99"
                        step="0.01"
                        required
                        dir="ltr"
                        defaultValue={(product.priceCents / 100).toFixed(2)}
                      />
                    </div>
                    <div className={`${styles.field} ${styles.fullField}`}>
                      <label htmlFor={`description-${product.id}`}>
                        الوصف <span>(اختياري)</span>
                      </label>
                      <textarea
                        id={`description-${product.id}`}
                        name="description"
                        rows={3}
                        maxLength={2000}
                        defaultValue={product.description}
                      />
                    </div>
                  </div>
                  <div className={styles.cardActions}>
                    <button className={styles.primaryButton} type="submit">
                      حفظ التعديلات
                    </button>
                  </div>
                </form>
                <form className={styles.deleteForm} action="/admin/products" method="post">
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
              <Link href={`/admin?page=${currentPage - 1}#products`}>السابق</Link>
            ) : (
              <span />
            )}
            <span aria-current="page">
              صفحة {currentPage} من {totalPages}
            </span>
            {currentPage < totalPages ? (
              <Link href={`/admin?page=${currentPage + 1}#products`}>التالي</Link>
            ) : (
              <span />
            )}
          </nav>
        ) : null}
      </section>
    </main>
  );
}
