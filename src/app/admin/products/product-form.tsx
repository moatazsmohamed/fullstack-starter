'use client';
import { useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  PRODUCT_NAME_MAX_LENGTH,
  PRODUCT_DESCRIPTION_MAX_LENGTH,
  formatPriceInput,
  type ProductField,
  type ProductFieldIssues,
} from '@/lib/product-input';
import { productAdminUrl, type ProductAdminQuery } from '@/lib/product-admin-navigation';
import { adminLoginHref } from '@/lib/admin-session';
import styles from '../admin.module.css';

type ProductEditor = { id: string; name: string; description: string; priceCents: number };
const fieldMessages = {
  required: 'هذا الحقل مطلوب.',
  length: 'تجاوز النص الحد المسموح.',
  format: 'راجع صيغة هذا الحقل.',
  duplicate: 'أرسل قيمة واحدة فقط.',
} as const;
export function ProductForm({
  product,
  query,
}: {
  product?: ProductEditor;
  query: ProductAdminQuery;
}) {
  const key = product?.id ?? 'new';
  const router = useRouter();
  const action = productAdminUrl(query, { action: true });
  const [fields, setFields] = useState<ProductFieldIssues>({});
  const [status, setStatus] = useState('');
  const [expired, setExpired] = useState(false);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const id = (field: ProductField) => (key === 'new' ? 'new-' + field : field + '-' + key);
  const errorId = (field: ProductField) => key + '-error-' + field;
  function fieldError(field: ProductField) {
    const issue = fields[field];
    return (
      issue && (
        <p className={styles.fieldError} id={errorId(field)}>
          {field === 'price' && issue === 'format'
            ? 'أدخل سعرًا من 0 إلى 9999999.99 بمنزلتين عشريتين على الأكثر.'
            : fieldMessages[issue]}
        </p>
      )
    );
  }
  function described(field: ProductField, hint?: string) {
    return (
      [hint, fields[field] ? errorId(field) : undefined].filter(Boolean).join(' ') || undefined
    );
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = event.currentTarget;
    const data = new URLSearchParams();
    for (const [name, value] of new FormData(form))
      if (typeof value === 'string') data.append(name, value);
    busy.current = true;
    setPending(true);
    setStatus('');
    setExpired(false);
    setFields({});
    try {
      const response = await fetch(action, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: data,
        credentials: 'same-origin',
      });
      const result = await response.json();
      if (response.ok && result.ok && ['created', 'updated'].includes(result.status)) {
        if (!product) form.reset();
        router.push(productAdminUrl(query, { status: result.status }));
        router.refresh();
        return;
      }
      if (response.status === 401 && result.error === 'login') {
        setExpired(true);
        setStatus('انتهت الجلسة. سجّل الدخول في تبويب جديد ثم راجع وحاول الحفظ مرة أخرى بنفسك.');
        return;
      }
      const issues: ProductFieldIssues = result.fields ?? {};
      setFields(issues);
      setStatus(
        result.error === 'missing'
          ? 'لم يتم العثور على المنتج. تعديلاتك ما زالت في النموذج.'
          : 'تعذّر الحفظ. راجع الحقول؛ تعديلاتك ما زالت في النموذج.',
      );
      const first = (['name', 'price', 'description'] as const).find((field) => issues[field]);
      if (first)
        requestAnimationFrame(() => {
          const field = form.elements.namedItem(first);
          if (field instanceof HTMLElement) field.focus();
        });
    } catch {
      setStatus('تعذّر الاتصال. تعديلاتك ما زالت في النموذج.');
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <form className={styles.form} action={action} method="post" onSubmit={submit}>
      <input type="hidden" name="intent" value={product ? 'update' : 'create'} />
      {product && <input type="hidden" name="id" value={product.id} />}
      <div className={styles.formGrid}>
        <div className={styles.field}>
          <label htmlFor={id('name')}>اسم المنتج</label>
          <input
            id={id('name')}
            name="name"
            type="text"
            dir="auto"
            required
            maxLength={PRODUCT_NAME_MAX_LENGTH}
            defaultValue={product?.name}
            aria-invalid={Boolean(fields.name)}
            aria-describedby={described('name')}
          />
          {fieldError('name')}
        </div>
        <div className={styles.field}>
          <label htmlFor={id('price')}>السعر بالجنيه المصري</label>
          <input
            id={id('price')}
            name="price"
            type="text"
            inputMode="decimal"
            required
            maxLength={64}
            dir="ltr"
            placeholder="0.00"
            defaultValue={product && formatPriceInput(product.priceCents)}
            aria-invalid={Boolean(fields.price)}
            aria-describedby={described('price', key + '-price-hint')}
          />
          <small id={key + '-price-hint'}>
            يدعم الأرقام العربية والإنجليزية ومنزلتين عشريتين على الأكثر.
          </small>
          {fieldError('price')}
        </div>
        <div className={styles.field + ' ' + styles.fullField}>
          <label htmlFor={id('description')}>
            الوصف <span>(اختياري)</span>
          </label>
          <textarea
            id={id('description')}
            name="description"
            dir="auto"
            rows={3}
            maxLength={PRODUCT_DESCRIPTION_MAX_LENGTH}
            defaultValue={product?.description}
            aria-invalid={Boolean(fields.description)}
            aria-describedby={described('description')}
          />
          {fieldError('description')}
        </div>
      </div>
      {status && (
        <p role="alert" className={styles.notice + ' ' + styles.error}>
          {status}
        </p>
      )}
      {expired && (
        <a
          className={styles.backLink}
          href={adminLoginHref('products', 'expired')}
          target="_blank"
          rel="noopener noreferrer"
        >
          تسجيل الدخول في تبويب جديد
        </a>
      )}
      <button className={styles.primaryButton} type="submit" disabled={pending}>
        {pending ? 'جاري الحفظ…' : product ? 'حفظ التعديلات' : 'إضافة المنتج'}
      </button>
    </form>
  );
}
