import { hasInputControl } from './input-text';
import type { ResourceStatusAction } from './resource-status';
import { isResourceCategory, type ResourceCategory } from './resource-category';

export const RESOURCE_SLUG_MAX = 80;
export const RESOURCE_TITLE_MAX = 120;
export const RESOURCE_DESCRIPTION_MAX = 1000;

type TranslationInput = { titleEn: string | null; descriptionEn: string | null };

export type ResourceInput =
  | {
      intent: 'create';
      initialStatus?: 'draft';
      slug: string;
      title: string;
      description: string;
      translation?: TranslationInput;
      category?: ResourceCategory;
    }
  | {
      intent: 'update';
      id: string;
      revision?: number;
      slug: string;
      title: string;
      description: string;
      translation?: TranslationInput;
      category?: ResourceCategory;
    }
  | { intent: 'delete'; id: string; revision?: number }
  | { intent: ResourceStatusAction; id: string; revision?: number };
export type ResourceInputResult =
  { ok: true; value: ResourceInput } | { ok: false; error: 'invalid' | 'confirm' | 'missing' };

export function parseResourceInput(form: URLSearchParams): ResourceInputResult {
  // Reject ambiguous or unexpected fields rather than selecting an arbitrary value.
  const intent = form.get('intent');
  const transition = intent === 'publish' || intent === 'archive' || intent === 'restore';
  const permitted = transition
    ? ['intent', 'id', 'revision']
    : intent === 'delete'
      ? ['intent', 'id', 'confirm', 'revision']
      : intent === 'update'
        ? [
            'intent',
            'id',
            'slug',
            'title',
            'description',
            'titleEn',
            'descriptionEn',
            'category',
            'revision',
          ]
        : [
            'intent',
            'slug',
            'title',
            'description',
            'titleEn',
            'descriptionEn',
            'category',
            'initialStatus',
          ];
  for (const key of form.keys()) {
    if (!permitted.includes(key) || form.getAll(key).length !== 1) {
      return { ok: false, error: 'invalid' };
    }
  }
  if (intent !== 'create' && intent !== 'update' && intent !== 'delete' && !transition) {
    return { ok: false, error: 'invalid' };
  }
  const id = form.get('id') ?? '';
  if (intent !== 'create') {
    if (!id) return { ok: false, error: 'missing' };
    if (hasInputControl(id) || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(id)) {
      return { ok: false, error: 'invalid' };
    }
  }
  const revisionText = form.get('revision');
  const revision = revisionText === null ? undefined : Number(revisionText);
  if (
    revisionText !== null &&
    (hasInputControl(revisionText) ||
      !/^\d{1,10}$/.test(revisionText) ||
      !Number.isSafeInteger(revision) ||
      revision! > 2147483646)
  ) {
    return { ok: false, error: 'invalid' };
  }
  const version = revision === undefined ? {} : { revision };
  if (intent === 'delete') {
    if (form.get('confirm') !== 'yes') return { ok: false, error: 'confirm' };
    return { ok: true, value: { intent, id, ...version } };
  }

  if (transition) return { ok: true, value: { intent, id, ...version } };
  const initialStatus = form.get('initialStatus');
  if (initialStatus !== null && initialStatus !== 'draft') return { ok: false, error: 'invalid' };
  const issues = resourceFieldIssues(form);
  if (Object.keys(issues).length) return { ok: false, error: 'invalid' };
  const slug = form.get('slug')!.trim();
  const title = form.get('title')!.trim();
  const description = form.get('description')!.trim();
  let translation: TranslationInput | undefined;
  if (form.has('titleEn') || form.has('descriptionEn')) {
    translation = {
      titleEn: form.get('titleEn')!.trim() || null,
      descriptionEn: form.get('descriptionEn')!.trim() || null,
    };
  }
  const category = form.get('category');
  const content = {
    slug,
    title,
    description,
    ...(translation ? { translation } : {}),
    ...(isResourceCategory(category) ? { category } : {}),
  };
  return {
    ok: true,
    value:
      intent === 'create'
        ? { intent, ...content, ...(initialStatus === 'draft' ? { initialStatus } : {}) }
        : { intent, id, ...version, ...content },
  };
}

export type ResourceField =
  'slug' | 'title' | 'description' | 'titleEn' | 'descriptionEn' | 'category';
export type ResourceFieldIssue = 'required' | 'format' | 'length' | 'pair' | 'duplicate';
export type ResourceFieldIssues = Partial<Record<ResourceField, ResourceFieldIssue>>;

export function resourceFieldIssues(form: URLSearchParams): ResourceFieldIssues {
  const issues: ResourceFieldIssues = {};
  if (form.getAll('category').length > 1) issues.category = 'duplicate';
  else if (form.has('category') && !isResourceCategory(form.get('category')))
    issues.category = 'format';
  const slug = form.get('slug')?.trim() ?? '';
  const title = form.get('title')?.trim() ?? '';
  const description = form.get('description')?.trim() ?? '';
  if (hasInputControl(form.get('slug') ?? '')) issues.slug = 'format';
  else if (!slug) issues.slug = 'required';
  else if (slug.length > RESOURCE_SLUG_MAX) issues.slug = 'length';
  else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) issues.slug = 'format';
  for (const [field, value, max, multiline] of [
    ['title', title, RESOURCE_TITLE_MAX, false],
    ['description', description, RESOURCE_DESCRIPTION_MAX, true],
  ] as const) {
    if (hasInputControl(form.get(field) ?? '', multiline)) issues[field] = 'format';
    else if (!value) issues[field] = 'required';
    else if (value.length > max) issues[field] = 'length';
  }
  if (form.has('titleEn') || form.has('descriptionEn')) {
    const enTitle = form.get('titleEn')?.trim() ?? '';
    const enDescription = form.get('descriptionEn')?.trim() ?? '';
    if (
      !form.has('titleEn') ||
      !form.has('descriptionEn') ||
      Boolean(enTitle) !== Boolean(enDescription)
    ) {
      issues.titleEn = 'pair';
      issues.descriptionEn = 'pair';
    } else {
      if (hasInputControl(form.get('titleEn') ?? '')) issues.titleEn = 'format';
      else if (enTitle.length > RESOURCE_TITLE_MAX) issues.titleEn = 'length';
      if (hasInputControl(form.get('descriptionEn') ?? '', true)) issues.descriptionEn = 'format';
      else if (enDescription.length > RESOURCE_DESCRIPTION_MAX) issues.descriptionEn = 'length';
    }
  }
  return issues;
}
