export const ADMIN_FORM_MAX_BYTES = 48 * 1024;

const formMediaType =
  /^application\/x-www-form-urlencoded(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?\s*$/i;

// URLSearchParams silently repairs malformed percent escapes and UTF-8. Validate
// and decode each form component ourselves before constructing the multimap.
function strictForm(body: Uint8Array): URLSearchParams {
  const decoded = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(body);
  const result = new URLSearchParams();
  const component = (value: string) => decodeURIComponent(value.replace(/\+/g, ' '));
  for (const field of decoded.split('&')) {
    if (!field) continue;
    const separator = field.indexOf('=');
    const key = separator < 0 ? field : field.slice(0, separator);
    const value = separator < 0 ? '' : field.slice(separator + 1);
    result.append(component(key), component(value));
  }
  return result;
}

export async function readForm(request: Request): Promise<URLSearchParams | null> {
  if (!formMediaType.test(request.headers.get('content-type') ?? '')) return null;
  const declared = request.headers.get('content-length');
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > ADMIN_FORM_MAX_BYTES))
    return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  try {
    const chunks: Buffer[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > ADMIN_FORM_MAX_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(Buffer.from(value));
    }
    return strictForm(Buffer.concat(chunks));
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}
