import { describe, expect, it } from 'vitest';

import {
  PRODUCT_DESCRIPTION_MAX_LENGTH,
  PRODUCT_ID_MAX_LENGTH,
  PRODUCT_NAME_MAX_LENGTH,
  PRODUCT_PRICE_MAX_CENTS,
  parsePriceCents,
  parseProductInput,
} from '../../src/lib/product-input';

describe('parsePriceCents', () => {
  it('converts decimal prices to integer cents without floating point arithmetic', () => {
    expect(parsePriceCents('0')).toBe(0);
    expect(parsePriceCents('12.3')).toBe(1230);
    expect(parsePriceCents('0.29')).toBe(29);
    expect(parsePriceCents('9999999.99')).toBe(PRODUCT_PRICE_MAX_CENTS);
  });

  it('accepts Arabic and Persian digits', () => {
    expect(parsePriceCents('١٢٣٫٤٥')).toBe(12345);
    expect(parsePriceCents('١٢٣.٤٥')).toBe(12345);
    expect(parsePriceCents('۱۲۳.۴۵')).toBe(12345);
  });

  it('rejects missing, malformed, over-precise, and out-of-range values', () => {
    expect(parsePriceCents(undefined)).toBeNull();
    expect(parsePriceCents('')).toBeNull();
    expect(parsePriceCents('12.345')).toBeNull();
    expect(parsePriceCents('.50')).toBeNull();
    expect(parsePriceCents('10.')).toBeNull();
    expect(parsePriceCents('10000000')).toBeNull();
    expect(parsePriceCents('-1')).toBeNull();
  });
});

describe('parseProductInput', () => {
  it('normalizes a create form and defaults an omitted description', () => {
    expect(
      parseProductInput({
        intent: 'create',
        name: '  Arabic coffee  ',
        price: '19.90',
      }),
    ).toEqual({
      ok: true,
      value: {
        intent: 'create',
        name: 'Arabic coffee',
        description: '',
        priceCents: 1990,
      },
    });
  });

  it('accepts the URLSearchParams/get interface used by the form reader', () => {
    const form = new URLSearchParams({
      intent: 'update',
      id: 'cmf_product_123',
      name: 'Updated',
      description: '  Details  ',
      price: '5',
    });

    expect(parseProductInput(form)).toEqual({
      ok: true,
      value: {
        intent: 'update',
        id: 'cmf_product_123',
        name: 'Updated',
        description: 'Details',
        priceCents: 500,
      },
    });
  });

  it('requires a bounded id for update and delete', () => {
    expect(parseProductInput({ intent: 'update', name: 'Name', price: '1', id: '' })).toEqual({
      ok: false,
      error: 'missing',
    });
    expect(parseProductInput({ intent: 'delete', id: 'not valid', confirm: 'yes' })).toEqual({
      ok: false,
      error: 'invalid',
    });
    expect(
      parseProductInput({
        intent: 'delete',
        id: 'a'.repeat(PRODUCT_ID_MAX_LENGTH + 1),
        confirm: 'yes',
      }),
    ).toEqual({ ok: false, error: 'invalid' });
  });

  it('requires name and price and enforces field lengths', () => {
    expect(parseProductInput({ intent: 'create', name: '', price: '1' })).toEqual({
      ok: false,
      error: 'invalid',
    });
    expect(parseProductInput({ intent: 'create', name: 'Name' })).toEqual({
      ok: false,
      error: 'invalid',
    });
    expect(
      parseProductInput({
        intent: 'create',
        name: 'n'.repeat(PRODUCT_NAME_MAX_LENGTH + 1),
        price: '1',
      }),
    ).toEqual({ ok: false, error: 'invalid' });
    expect(
      parseProductInput({
        intent: 'create',
        name: 'Name',
        description: 'd'.repeat(PRODUCT_DESCRIPTION_MAX_LENGTH + 1),
        price: '1',
      }),
    ).toEqual({ ok: false, error: 'invalid' });
  });

  it('requires exact confirmation for deletes', () => {
    expect(parseProductInput({ intent: 'delete', id: 'product-1' })).toEqual({
      ok: false,
      error: 'confirm',
    });
    expect(parseProductInput({ intent: 'delete', id: 'product-1', confirm: ' yes ' })).toEqual({
      ok: true,
      value: { intent: 'delete', id: 'product-1', confirm: 'yes' },
    });
  });

  it('rejects file values instead of treating them as text', () => {
    const file = new File(['content'], 'product.txt', { type: 'text/plain' });
    expect(parseProductInput({ intent: 'create', name: file, price: '1' })).toEqual({
      ok: false,
      error: 'invalid',
    });
  });
});

describe('editor field feedback', () => {
  it('returns fixed field codes for missing, malformed, and overlong fields', async () => {
    const { productFieldIssues } = await import('../../src/lib/product-input');
    expect(
      productFieldIssues({
        intent: 'update',
        name: ' ',
        price: '123.456',
        description: 'X'.repeat(2001),
      }),
    ).toEqual({ name: 'required', price: 'format', description: 'length' });
    expect(productFieldIssues({ name: 'n'.repeat(121), price: '٠٫٢٩' })).toEqual({
      name: 'length',
    });
    expect(productFieldIssues({ name: 'Valid', price: '0' })).toEqual({});
  });
  it.each(['intent', 'id', 'name', 'price', 'description', 'confirm'])(
    'rejects duplicate %s fields',
    (field) => {
      const form = new URLSearchParams({ intent: 'create', name: 'Valid', price: '0.29' });
      form.append(field, 'a');
      form.append(field, 'b');
      expect(parseProductInput(form)).toEqual({ ok: false, error: 'invalid' });
    },
  );
  it('annotates duplicate and file-valued editor fields', async () => {
    const { productFieldIssues } = await import('../../src/lib/product-input');
    const form = new FormData();
    form.append('name', 'One');
    form.append('name', 'Two');
    form.append('description', new File(['fixture'], 'fixture.txt'));
    form.append('price', '12.30');
    expect(productFieldIssues(form)).toEqual({ name: 'duplicate', description: 'format' });
  });
  it('round-trips integer cents exactly including the upper bound', async () => {
    const { formatPriceInput } = await import('../../src/lib/product-input');
    for (const cents of [0, 1, 9, 10, 29, 99, 100, 12345, PRODUCT_PRICE_MAX_CENTS]) {
      expect(parsePriceCents(formatPriceInput(cents))).toBe(cents);
    }
    expect(formatPriceInput(29)).toBe('0.29');
    expect(formatPriceInput(PRODUCT_PRICE_MAX_CENTS)).toBe('9999999.99');
  });
});
