'use client';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { adminLoginHref } from '@/lib/admin-session';
import {
  RESOURCE_SLUG_MAX,
  RESOURCE_TITLE_MAX,
  RESOURCE_DESCRIPTION_MAX,
  type ResourceField,
  type ResourceFieldIssues,
} from '@/lib/resource-input';
import styles from '../admin.module.css';
import type { ResourceStatus } from '@/lib/resource-status';
import {
  categoryCopy,
  defaultResourceCategory,
  resourceCategories,
  type ResourceCategory,
} from '@/lib/resource-category';
export type Resource = {
  id: string;
  slug: string;
  title: string;
  description: string;
  revision: number;
  status: ResourceStatus;
  category: ResourceCategory;
  titleEn: string | null;
  descriptionEn: string | null;
};
export function ResourceForm({ resource }: { resource?: Resource }) {
  const key = resource?.id ?? 'new';
  const router = useRouter();
  const [fields, setFields] = useState<ResourceFieldIssues>({});
  const [status, setStatus] = useState('');
  const [pending, setPending] = useState(false);
  const [expired, setExpired] = useState(false);
  function issue(field: ResourceField) {
    return fields[field];
  }
  function fieldError(field: ResourceField) {
    const value = issue(field);
    return value ? (
      <p className={styles.fieldError} id={key + '-error-' + field}>
        {value === 'required'
          ? 'هذا الحقل مطلوب.'
          : value === 'length'
            ? 'تجاوز النص الحد المسموح.'
            : value === 'pair'
              ? 'أدخل حقلي الترجمة معًا أو امسحهما معًا.'
              : value === 'duplicate'
                ? field === 'category'
                  ? 'أرسل تصنيفًا واحدًا فقط.'
                  : 'المعرّف مستخدم بالفعل.'
                : 'راجع صيغة هذا الحقل.'}
      </p>
    ) : null;
  }
  function described(field: ResourceField, hint?: string) {
    return (
      [hint, issue(field) ? key + '-error-' + field : undefined].filter(Boolean).join(' ') ||
      undefined
    );
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new URLSearchParams();
    for (const [name, value] of new FormData(form))
      if (typeof value === 'string') data.append(name, value);
    setPending(true);
    setStatus('');
    setExpired(false);
    setFields({});
    try {
      const response = await fetch('/admin/resources/submit', {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: data,
        credentials: 'same-origin',
      });
      const result = await response.json();
      if (result.ok && ['created', 'updated'].includes(result.status)) {
        form.reset();
        router.push('/admin/resources?status=' + result.status);
        router.refresh();
        return;
      }
      if (result.error === 'login') {
        setExpired(true);
        setStatus('انتهت الجلسة. سجّل الدخول في تبويب جديد ثم راجع وحاول الحفظ مرة أخرى بنفسك.');
        return;
      }
      const issues: ResourceFieldIssues = result.fields ?? {};
      setFields(issues);
      setStatus(
        result.error === 'conflict'
          ? 'تغيّر المورد منذ فتح النموذج. انسخ تعديلاتك قبل تحديث الصفحة.'
          : result.error === 'duplicate'
            ? 'المعرّف مستخدم بالفعل. غيّره وحاول مجددًا.'
            : 'تعذّر الحفظ. راجع الحقول؛ تعديلاتك ما زالت في النموذج.',
      );
      const first = Object.keys(issues)[0];
      if (first)
        requestAnimationFrame(() => {
          const field = form.elements.namedItem(first);
          if (field instanceof HTMLElement) field.focus();
        });
    } catch {
      setStatus('تعذّر الاتصال. تعديلاتك ما زالت في النموذج.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form action="/admin/resources/submit" method="post" className={styles.form} onSubmit={submit}>
      <input type="hidden" name="intent" value={resource ? 'update' : 'create'} />
      {!resource && <input type="hidden" name="initialStatus" value="draft" />}
      {resource && (
        <>
          <input type="hidden" name="id" value={resource.id} />
          <input type="hidden" name="revision" value={resource.revision} />
        </>
      )}
      <div className={styles.formGrid}>
        <div className={styles.field}>
          <label htmlFor={'title-' + key}>عنوان المورد</label>
          <input
            id={'title-' + key}
            name="title"
            aria-invalid={Boolean(issue('title'))}
            aria-describedby={described('title')}
            dir="auto"
            required
            maxLength={RESOURCE_TITLE_MAX}
            defaultValue={resource?.title}
          />
          {fieldError('title')}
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
            aria-invalid={Boolean(issue('slug'))}
            aria-describedby={described('slug', 'slug-hint-' + key)}
            defaultValue={resource?.slug}
            placeholder="example-resource"
          />
          <small id={'slug-hint-' + key}>أحرف إنجليزية صغيرة وأرقام وشرطات فقط.</small>
          {fieldError('slug')}
        </div>
        <div className={styles.field + ' ' + styles.fullField}>
          <label htmlFor={'category-' + key}>{categoryCopy.ar.label}</label>
          <select
            id={'category-' + key}
            name="category"
            defaultValue={resource?.category ?? defaultResourceCategory}
            aria-invalid={Boolean(issue('category'))}
            aria-describedby={described('category')}
          >
            {resourceCategories.map((category) => (
              <option key={category} value={category}>
                {categoryCopy.ar.categories[category]}
              </option>
            ))}
          </select>
          {fieldError('category')}
        </div>
        <div className={styles.field + ' ' + styles.fullField}>
          <label htmlFor={'description-' + key}>وصف المورد</label>
          <textarea
            id={'description-' + key}
            name="description"
            aria-invalid={Boolean(issue('description'))}
            aria-describedby={described('description')}
            dir="auto"
            required
            maxLength={RESOURCE_DESCRIPTION_MAX}
            rows={3}
            defaultValue={resource?.description}
          />
          {fieldError('description')}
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
            aria-invalid={Boolean(issue('titleEn'))}
            aria-describedby={described('titleEn', 'translation-hint-' + key)}
          />
          <small id={'translation-hint-' + key}>
            أدخل الحقلين معًا أو اتركهما فارغين لاستخدام ترجمة المثال المطابقة أو النص الأصلي. لا
            توجد ترجمة تلقائية.
          </small>
          {fieldError('titleEn')}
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
            aria-invalid={Boolean(issue('descriptionEn'))}
            aria-describedby={described('descriptionEn', 'translation-hint-' + key)}
          />
          {fieldError('descriptionEn')}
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
          href={adminLoginHref('resources', 'expired')}
          target="_blank"
          rel="noopener noreferrer"
        >
          تسجيل الدخول في تبويب جديد
        </a>
      )}
      <button className={styles.primaryButton} type="submit" disabled={pending}>
        {pending ? 'جاري الحفظ…' : resource ? 'حفظ التعديلات' : 'حفظ مسودة'}
      </button>
    </form>
  );
}
