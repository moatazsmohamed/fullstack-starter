import { isAdmin, validOrigin, formResponse } from '@/lib/admin-auth';
import { readForm } from '@/lib/admin-form';
import { getPrisma } from '@/lib/db';
import {
  parseResourceInput,
  resourceFieldIssues,
  type ResourceFieldIssues,
} from '@/lib/resource-input';

export const dynamic = 'force-dynamic';
const destination = '/admin/resources';

export async function POST(request: Request): Promise<Response> {
  if (!validOrigin(request)) {
    return new Response(null, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  // Enhancement is explicit and returns codes only, never submitted content.
  const json = request.headers.get('accept') === 'application/json';
  const send = (data: object, status: number) =>
    Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
  const login = () =>
    json ? send({ ok: false, error: 'login' }, 401) : formResponse('/admin/login');
  const failure = (error: string, status = 400, fields?: ResourceFieldIssues) =>
    json
      ? send({ ok: false, error, ...(fields ? { fields } : {}) }, status)
      : formResponse(destination + '?error=' + error);
  const success = (status: 'created' | 'updated' | 'deleted') =>
    json
      ? send({ ok: true, status }, status === 'created' ? 201 : 200)
      : formResponse(destination + '?status=' + status);

  try {
    if (!(await isAdmin())) return login();
  } catch {
    return login();
  }
  const form = await readForm(request);
  if (!form) return failure('invalid');
  const parsed = parseResourceInput(form);
  if (!parsed.ok)
    return failure(
      parsed.error,
      400,
      parsed.error === 'invalid' && form.get('intent') !== 'delete'
        ? resourceFieldIssues(form)
        : undefined,
    );

  try {
    const model = getPrisma().resource;
    const value = parsed.value;
    // Previous editor forms must refresh: no unversioned write can overwrite a newer edit.
    if (value.intent !== 'create' && value.revision === undefined) return failure('conflict', 409);
    if (value.intent === 'delete') {
      const deleted = await model.deleteMany({ where: { id: value.id, revision: value.revision } });
      return deleted.count ? success('deleted') : failure('conflict', 409);
    }
    const data = {
      slug: value.slug,
      title: value.title,
      description: value.description,
      ...value.translation,
    };
    if (value.intent === 'create') {
      await model.create({ data });
      return success('created');
    }
    const updated = await model.updateMany({
      where: { id: value.id, revision: value.revision },
      data: { ...data, revision: { increment: 1 } },
    });
    return updated.count ? success('updated') : failure('conflict', 409);
  } catch (error) {
    const duplicate =
      typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
    return duplicate
      ? failure('duplicate', 409, { slug: 'duplicate' })
      : failure('unavailable', 503);
  }
}
