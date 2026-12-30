import { hasInputControl } from './input-text';

export const PRODUCT_NAME_MAX_LENGTH = 120;
export const PRODUCT_DESCRIPTION_MAX_LENGTH = 2000;
export const PRODUCT_ID_MAX_LENGTH = 128;
export const PRODUCT_PRICE_MAX_CENTS = 999_999_999;

export type ProductIntent = 'create' | 'update' | 'delete';

export type ProductCreateInput = {
  intent: 'create';
  id?: string;
  name: string;
  description: string;
  priceCents: number;
};

export type ProductUpdateInput = {
  intent: 'update';
  id: string;
  name: string;
  description: string;
  priceCents: number;
};

export type ProductDeleteInput = {
  intent: 'delete';
  id: string;
  confirm: 'yes';
};

export type ProductInput = ProductCreateInput | ProductUpdateInput | ProductDeleteInput;

export type ProductInputError = 'invalid' | 'confirm' | 'missing';

export type ProductInputResult =
  { ok: true; value: ProductInput } | { ok: false; error: ProductInputError };

export type ProductInputSource = Record<string, unknown> | URLSearchParams | Pick<FormData, 'get'>;
export type ProductField = 'name' | 'price' | 'description';
export type ProductFieldIssue = 'required' | 'length' | 'format' | 'duplicate';
export type ProductFieldIssues = Partial<Record<ProductField, ProductFieldIssue>>;
const productFields = ['name', 'price', 'description'] as const;

function duplicate(source: ProductInputSource, field: string): boolean {
  return (
    (source instanceof FormData || source instanceof URLSearchParams) &&
    source.getAll(field).length > 1
  );
}

// Return only fixed codes. No form values travel back from the server.
export function productFieldIssues(source: ProductInputSource): ProductFieldIssues {
  const issues: ProductFieldIssues = {};
  for (const field of productFields) {
    const raw = getValue(source, field);
    const value = typeof raw === 'string' ? raw.trim() : '';
    if (duplicate(source, field)) issues[field] = 'duplicate';
    else if (raw != null && typeof raw !== 'string') issues[field] = 'format';
    else if (typeof raw === 'string' && hasInputControl(raw, field === 'description'))
      issues[field] = 'format';
    else if (field !== 'description' && !value) issues[field] = 'required';
    else if (field === 'name' && value.length > PRODUCT_NAME_MAX_LENGTH) issues[field] = 'length';
    else if (field === 'description' && value.length > PRODUCT_DESCRIPTION_MAX_LENGTH)
      issues[field] = 'length';
    else if (field === 'price' && parsePriceCents(value) === null) issues[field] = 'format';
  }
  return issues;
}

// The amount is an integer, never a floating-point calculation.
export function formatPriceInput(priceCents: number): string {
  return String(Math.trunc(priceCents / 100)) + '.' + String(priceCents % 100).padStart(2, '0');
}

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

function hasGetMethod(source: ProductInputSource): source is Pick<FormData, 'get'> {
  return typeof (source as { get?: unknown }).get === 'function';
}

function isFileValue(value: unknown): boolean {
  if (typeof File !== 'undefined' && value instanceof File) return true;
  if (typeof value !== 'object' || value === null) return false;

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.name === 'string' &&
    typeof candidate.size === 'number' &&
    typeof candidate.type === 'string'
  );
}

function getValues(source: ProductInputSource): unknown[] {
  if (source instanceof FormData) {
    return Array.from(source.values());
  }

  if (source instanceof URLSearchParams) {
    return Array.from(source.values());
  }

  if (hasGetMethod(source)) {
    return ['intent', 'id', 'name', 'description', 'price', 'confirm'].map((key) =>
      source.get(key),
    );
  }

  return Object.values(source);
}

function getValue(source: ProductInputSource, key: string): unknown {
  if (source instanceof FormData || source instanceof URLSearchParams || hasGetMethod(source)) {
    return (source as Pick<FormData, 'get'>).get(key);
  }

  return (source as Record<string, unknown>)[key];
}

function stringValue(source: ProductInputSource, key: string): string | undefined {
  const value = getValue(source, key);
  return typeof value === 'string' ? value : undefined;
}

function normalizeDigits(value: string): string {
  return Array.from(value, (character) => {
    const arabicIndex = ARABIC_DIGITS.indexOf(character);
    if (arabicIndex >= 0) return String(arabicIndex);

    const persianIndex = PERSIAN_DIGITS.indexOf(character);
    if (persianIndex >= 0) return String(persianIndex);

    if (character === '٫') return '.';

    return character;
  }).join('');
}

/**
 * Parse a decimal price without going through floating point arithmetic.
 * Values may have zero, one, or two decimal places and are returned in cents.
 */
export function parsePriceCents(value: string | null | undefined): number | null {
  if (typeof value !== 'string' || hasInputControl(value)) return null;

  const normalized = normalizeDigits(value.trim());
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(normalized);
  if (!match) return null;

  const whole = Number(match[1]);
  if (!Number.isSafeInteger(whole)) return null;

  const fraction = (match[2] ?? '').padEnd(2, '0');
  const cents = whole * 100 + (fraction === '' ? 0 : Number(fraction));
  if (!Number.isSafeInteger(cents) || cents > PRODUCT_PRICE_MAX_CENTS) return null;

  return cents;
}

function parseId(value: string | undefined, required: boolean): string | undefined | null {
  if (value === undefined) return required ? null : undefined;

  const id = value.trim();
  if (
    hasInputControl(value) ||
    id.length === 0 ||
    id.length > PRODUCT_ID_MAX_LENGTH ||
    !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(id)
  ) {
    return null;
  }

  return id;
}

/**
 * Validate and normalize native form fields without touching the database.
 */
export function parseProductInput(source: ProductInputSource): ProductInputResult {
  if (
    getValues(source).some(isFileValue) ||
    ['intent', 'id', 'name', 'description', 'price', 'confirm'].some((key) =>
      duplicate(source, key),
    )
  ) {
    return { ok: false, error: 'invalid' };
  }

  const intent = stringValue(source, 'intent')?.trim();
  if (intent !== 'create' && intent !== 'update' && intent !== 'delete') {
    return { ok: false, error: 'invalid' };
  }

  const parsedId = parseId(stringValue(source, 'id'), intent !== 'create');
  if (parsedId === null) {
    const rawId = stringValue(source, 'id');
    if (intent !== 'create' && (!rawId || rawId.trim() === '')) {
      return { ok: false, error: 'missing' };
    }
    return { ok: false, error: 'invalid' };
  }

  if (intent === 'delete') {
    const confirm = stringValue(source, 'confirm')?.trim();
    if (confirm !== 'yes') return { ok: false, error: 'confirm' };

    return {
      ok: true,
      value: { intent, id: parsedId as string, confirm: 'yes' },
    };
  }

  const name = stringValue(source, 'name')?.trim();
  const description = stringValue(source, 'description')?.trim() ?? '';
  const priceCents = parsePriceCents(stringValue(source, 'price'));

  if (!name || priceCents === null || Object.keys(productFieldIssues(source)).length) {
    return { ok: false, error: 'invalid' };
  }

  if (intent === 'update') {
    return {
      ok: true,
      value: {
        intent,
        id: parsedId as string,
        name,
        description,
        priceCents,
      },
    };
  }

  return {
    ok: true,
    value: {
      intent,
      ...(parsedId === undefined ? {} : { id: parsedId }),
      name,
      description,
      priceCents,
    },
  };
}
