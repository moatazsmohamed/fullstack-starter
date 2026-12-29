import { isAdmin, validOrigin, formResponse } from '@/lib/admin-auth';
import { readForm } from '@/lib/admin-form';
import { adminLoginHref } from '@/lib/admin-session';
import { getPrisma } from '@/lib/db';
import { resourceTransitions } from '@/lib/resource-status';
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
    json
      ? send({ ok: false, error: 'login' }, 401)
      : formResponse(adminLoginHref('resources', 'expired'));
  const failure = (error: string, status = 400, fields?: ResourceFieldIssues) =>
    json
      ? send({ ok: false, error, ...(fields ? { fields } : {}) }, status)
      : formResponse(destination + '?error=' + error);
  const success = (
    status: 'created' | 'updated' | 'deleted' | 'published' | 'archived' | 'restored',
  ) =>
    json
      ? send({ ok: true, status }, status === 'created' ? 201 : 200)
      : formResponse(destination + '?status=' + status);

  try {
    if (!(await isAdmin())) return login();
  } catch {
    return failure('unavailable', 503);
  }
  const form = await readForm(request);
  if (!form) return failure('invalid');
  const parsed = parseResourceInput(form);
  if (!parsed.ok)
    return failure(
      parsed.error,
      400,
      parsed.error === 'invalid' && ['create', 'update'].includes(form.get('intent') ?? '')
        ? resourceFieldIssues(form)
        : undefined,
    );

  try {
    const db = getPrisma();
    const model = db.resource;
    const value = parsed.value;
    // Previous editor forms must refresh: no unversioned write can overwrite a newer edit.
    if (value.intent !== 'create' && value.revision === undefined) return failure('conflict', 409);
    if (value.intent === 'delete') {
      const deleted = await db.$transaction(async (tx) => {
        const result = await tx.resource.deleteMany({
          where: { id: value.id, revision: value.revision, status: 'archived' },
        });
        if (result.count === 1)
          await tx.adminAudit.create({ data: { action: 'resource_deleted', targetId: value.id } });
        return result;
      });
      return deleted.count ? success('deleted') : failure('conflict', 409);
    }
    if (value.intent !== 'create' && value.intent !== 'update') {
      const transition = resourceTransitions[value.intent];
      const changed = await db.$transaction(async (tx) => {
        const result = await tx.resource.updateMany({
          where: { id: value.id, revision: value.revision, status: { in: [...transition.from] } },
          data: { status: transition.to, revision: { increment: 1 } },
        });
        if (result.count === 1 && value.intent === 'archive')
          await tx.adminAudit.create({ data: { action: 'resource_archived', targetId: value.id } });
        return result;
      });
      return changed.count ? success(transition.message) : failure('conflict', 409);
    }
    const data = {
      slug: value.slug,
      title: value.title,
      description: value.description,
      ...value.translation,
      ...(value.category ? { category: value.category } : {}),
    };
    if (value.intent === 'create') {
      await model.create({
        data: { ...data, ...(value.initialStatus ? { status: value.initialStatus } : {}) },
      });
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
