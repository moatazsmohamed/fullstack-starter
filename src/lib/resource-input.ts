export const RESOURCE_SLUG_MAX = 80;
export const RESOURCE_TITLE_MAX = 120;
export const RESOURCE_DESCRIPTION_MAX = 1000;

type TranslationInput = { titleEn: string | null; descriptionEn: string | null };

export type ResourceInput =
  | {
      intent: 'create';
      slug: string;
      title: string;
      description: string;
      translation?: TranslationInput;
    }
  | {
      intent: 'update';
      id: string;
      slug: string;
      title: string;
      description: string;
      translation?: TranslationInput;
    }
  | { intent: 'delete'; id: string };
export type ResourceInputResult =
  { ok: true; value: ResourceInput } | { ok: false; error: 'invalid' | 'confirm' | 'missing' };

function hasControl(value: string, multiline = false) {
  return Array.from(value).some((char) => {
    const code = char.charCodeAt(0);
    return (code < 32 && !(multiline && [9, 10, 13].includes(code))) || code === 127;
  });
}

export function parseResourceInput(form: URLSearchParams): ResourceInputResult {
  // Reject ambiguous or unexpected fields rather than selecting an arbitrary value.
  const intent = form.get('intent');
  const permitted =
    intent === 'delete'
      ? ['intent', 'id', 'confirm']
      : intent === 'update'
        ? ['intent', 'id', 'slug', 'title', 'description', 'titleEn', 'descriptionEn']
        : ['intent', 'slug', 'title', 'description', 'titleEn', 'descriptionEn'];
  for (const key of form.keys()) {
    if (!permitted.includes(key) || form.getAll(key).length !== 1) {
      return { ok: false, error: 'invalid' };
    }
  }
  if (intent !== 'create' && intent !== 'update' && intent !== 'delete') {
    return { ok: false, error: 'invalid' };
  }
  const id = form.get('id') ?? '';
  if (intent !== 'create') {
    if (!id) return { ok: false, error: 'missing' };
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(id)) {
      return { ok: false, error: 'invalid' };
    }
  }
  if (intent === 'delete') {
    if (form.get('confirm') !== 'yes') return { ok: false, error: 'confirm' };
    return { ok: true, value: { intent, id } };
  }

  const slug = form.get('slug')?.trim() ?? '';
  const title = form.get('title')?.trim() ?? '';
  const description = form.get('description')?.trim() ?? '';
  if (
    !slug ||
    slug.length > RESOURCE_SLUG_MAX ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
    !title ||
    title.length > RESOURCE_TITLE_MAX ||
    hasControl(title) ||
    !description ||
    description.length > RESOURCE_DESCRIPTION_MAX ||
    hasControl(description, true)
  ) {
    return { ok: false, error: 'invalid' };
  }
  const hasTitleEn = form.has('titleEn');
  const hasDescriptionEn = form.has('descriptionEn');
  let translation: TranslationInput | undefined;
  if (hasTitleEn || hasDescriptionEn) {
    if (!hasTitleEn || !hasDescriptionEn) return { ok: false, error: 'invalid' };
    const titleEn = form.get('titleEn')?.trim() ?? '';
    const descriptionEn = form.get('descriptionEn')?.trim() ?? '';
    if (
      Boolean(titleEn) !== Boolean(descriptionEn) ||
      titleEn.length > RESOURCE_TITLE_MAX ||
      descriptionEn.length > RESOURCE_DESCRIPTION_MAX ||
      hasControl(titleEn) ||
      hasControl(descriptionEn, true)
    )
      return { ok: false, error: 'invalid' };
    translation = { titleEn: titleEn || null, descriptionEn: descriptionEn || null };
  }
  const content = { slug, title, description, ...(translation ? { translation } : {}) };
  return {
    ok: true,
    value: intent === 'create' ? { intent, ...content } : { intent, id, ...content },
  };
}
