import { describe, expect, it } from 'vitest';
import { ADMIN_FORM_MAX_BYTES, readForm } from '../../src/lib/admin-form';

const media = 'application/x-www-form-urlencoded';
function request(body: BodyInit | null, contentType: string | null = media, length?: string) {
  const headers = new Headers();
  if (contentType !== null) headers.set('content-type', contentType);
  if (length !== undefined) headers.set('content-length', length);
  return new Request('http://127.0.0.1/admin/products', {
    method: 'POST',
    body,
    headers,
    ...(body instanceof ReadableStream ? { duplex: 'half' } : {}),
  } as RequestInit);
}

describe('strict bounded native/enhanced form decoding', () => {
  it.each([
    media,
    'APPLICATION/X-WWW-FORM-URLENCODED; CHARSET=UTF-8',
    'application/x-www-form-urlencoded; charset="utf-8"',
  ])('matches native URLSearchParams UTF-8 semantics with %s', async (type) => {
    const params = new URLSearchParams([
      ['text', 'دليل café 日本語 😀 + % _ \\ & = �'],
      ['text', 'duplicate'],
      ['empty', ''],
      ['', 'empty name'],
    ]);
    const value = await readForm(request(params.toString(), type));
    expect(Array.from(value!)).toEqual(Array.from(params));
    expect(Array.from((await readForm(request('a=b=c&empty&&x=+')))!)).toEqual([
      ['a', 'b=c'],
      ['empty', ''],
      ['x', ' '],
    ]);
  });
  it.each([
    null,
    'text/plain',
    'application/json',
    'multipart/form-data; boundary=synthetic',
    'application/x-www-form-urlencoded; charset=iso-8859-1',
    'application/x-www-form-urlencoded; charset=utf-8; charset=utf-8',
    'application/x-www-form-urlencoded-extra',
  ])('rejects unsupported media type %s', async (type) => {
    expect(await readForm(request('a=b', type))).toBeNull();
  });
  it.each([
    'a=%',
    'a=%0',
    'a=%ZZ',
    'a=%C0%AF',
    'a=%80',
    'a=%E2%82',
    'a=%ED%A0%80',
    'a=%F4%90%80%80',
    '%GG=value',
    'valid=ok&malformed=%FF',
  ])('rejects malformed percent/UTF-8 component %s', async (body) => {
    expect(await readForm(request(body))).toBeNull();
  });
  it('rejects malformed raw UTF-8 while allowing valid literal Unicode and encoded replacement glyph', async () => {
    expect(await readForm(request(Uint8Array.of(97, 61, 0xc3, 0x28)))).toBeNull();
    expect((await readForm(request('a=دليل&b=%EF%BF%BD')))?.get('a')).toBe('دليل');
    expect((await readForm(request('a=دليل&b=%EF%BF%BD')))?.get('b')).toBe('�');
  });
  it('permits exact byte boundary; rejects declared and streamed overflow', async () => {
    const exact = 'a=' + 'x'.repeat(ADMIN_FORM_MAX_BYTES - 2);
    expect(
      (await readForm(request(exact, media, String(ADMIN_FORM_MAX_BYTES))))?.get('a'),
    ).toHaveLength(ADMIN_FORM_MAX_BYTES - 2);
    expect(await readForm(request(exact + 'x'))).toBeNull();
    expect(await readForm(request('a=ok', media, String(ADMIN_FORM_MAX_BYTES + 1)))).toBeNull();
    const chunks = [new TextEncoder().encode(exact), Uint8Array.of(120)];
    const body = new ReadableStream({
      pull(controller) {
        if (chunks.length) controller.enqueue(chunks.shift());
        else controller.close();
      },
    });
    expect(await readForm(request(body))).toBeNull();
  });
  it('measures raw bytes rather than Unicode character count and rejects malformed declared length', async () => {
    const limit = 'a=' + 'é'.repeat((ADMIN_FORM_MAX_BYTES - 2) / 2);
    expect((await readForm(request(limit)))?.get('a')).toHaveLength((ADMIN_FORM_MAX_BYTES - 2) / 2);
    expect(await readForm(request(limit + 'é'))).toBeNull();
    for (const invalid of ['-1', '1.2', 'abc', '1e3'])
      expect(await readForm(request('a=ok', media, invalid))).toBeNull();
    expect(await readForm(request(null))).toBeNull();
  });
});
