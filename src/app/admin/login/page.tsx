import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { adminConfigured, isAdmin } from '@/lib/admin-auth';
import { adminArea, adminDestination } from '@/lib/admin-session';

import styles from '../admin.module.css';

export const metadata: Metadata = {
  title: 'تسجيل دخول الإدارة',
  robots: {
    index: false,
    follow: false,
  },
};
export const dynamic = 'force-dynamic';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function getParam(params: Record<string, string | string[] | undefined>, key: string) {
  const value = params[key];
  return Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
}

const errorMessages = {
  expired: 'انتهت جلسة الإدارة. سجّل الدخول مجددًا. لم يُحفظ الطلب السابق تلقائيًا.',
  invalid: 'كلمة المرور غير صحيحة. حاول مرة أخرى.',
  limited: 'تم تجاوز عدد المحاولات المسموح به. انتظر قليلًا ثم حاول مرة أخرى.',
  unavailable: 'تسجيل الدخول غير متاح مؤقتًا. حاول مرة أخرى بعد قليل.',
  'logout-unavailable':
    'تم مسح الجلسة من هذا المتصفح، لكن تعذّر إلغاؤها على الخادم. تواصل مع المسؤول.',
} as const;

export default async function AdminLoginPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const area = adminArea(params.area);
  if (await isAdmin().catch(() => false)) redirect(adminDestination(area));
  const error = getParam(params, 'error');
  const validError = error && Object.hasOwn(errorMessages, error) ? error : null;
  const configured = adminConfigured();

  return (
    <main className={styles.loginShell} dir="rtl">
      <a className={styles.skipLink} href="#login-form">
        الانتقال إلى نموذج تسجيل الدخول
      </a>
      <section className={styles.loginCard} aria-labelledby="login-heading">
        <p className={styles.eyebrow}>منطقة محمية</p>
        <h1 id="login-heading">تسجيل دخول الإدارة</h1>
        <p className={styles.subtitle}>أدخل كلمة مرور الإدارة للوصول إلى إدارة المنتجات.</p>

        {validError ? (
          <p className={`${styles.notice} ${styles.error}`} role="alert">
            {errorMessages[validError as keyof typeof errorMessages]}
          </p>
        ) : null}

        {!configured ? (
          <p className={`${styles.notice} ${styles.warning}`} role="status">
            تسجيل دخول الإدارة غير مفعّل حاليًا. لا يمكن المتابعة حتى يتم إعداد الخدمة.
          </p>
        ) : (
          <form
            className={styles.loginForm}
            id="login-form"
            action="/admin/login/submit"
            method="post"
          >
            <input type="hidden" name="area" value={area} />
            <div className={styles.field}>
              <label htmlFor="password">كلمة المرور</label>
              <input
                id="password"
                name="password"
                type="password"
                required
                autoComplete="current-password"
              />
            </div>
            <button className={styles.primaryButton} type="submit">
              تسجيل الدخول
            </button>
          </form>
        )}

        <Link className={styles.backLink} href="/">
          العودة إلى الصفحة الرئيسية
        </Link>
      </section>
    </main>
  );
}
