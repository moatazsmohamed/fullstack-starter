import { isAdmin, validOrigin, formResponse } from '@/lib/admin-auth';
import { adminLoginHref } from '@/lib/admin-session';
import { readForm } from '@/lib/admin-form';
import { getPrisma } from '@/lib/db';
import {
  parseProductInput,
  productFieldIssues,
  type ProductFieldIssues,
} from '@/lib/product-input';
import { productAdminRequestQuery, productAdminUrl } from '@/lib/product-admin-navigation';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  if (!validOrigin(request))
    return new Response(null, {
      status: 403,
      headers: { 'Cache-Control': 'no-store' },
    });
  const query = productAdminRequestQuery(request);
  const json = request.headers.get('accept') === 'application/json';
  const send = (data: object, status: number) =>
    Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
  const failure = (error: string, status = 400, fields?: ProductFieldIssues) =>
    json
      ? send({ ok: false, error, ...(fields ? { fields } : {}) }, status)
      : formResponse(productAdminUrl(query, { error }));
  const success = (status: 'created' | 'updated' | 'deleted') =>
    json
      ? send({ ok: true, status }, status === 'created' ? 201 : 200)
      : formResponse(productAdminUrl(query, { status }));

  try {
    if (!(await isAdmin()))
      return json
        ? send({ ok: false, error: 'login' }, 401)
        : formResponse(adminLoginHref('products', 'expired'));
  } catch {
    return failure('unavailable', 503);
  }
  const form = await readForm(request);
  if (!form) return failure('invalid');

  const parsed = parseProductInput(form);
  if (!parsed.ok) {
    const fields = ['create', 'update'].includes(form.get('intent') ?? '')
      ? productFieldIssues(form)
      : undefined;
    return failure(parsed.error, 400, fields);
  }

  try {
    const db = getPrisma();
    const product = db.product;
    const value = parsed.value;
    if (value.intent === 'create') {
      await product.create({
        data: { name: value.name, description: value.description, priceCents: value.priceCents },
      });
      return success('created');
    }
    if (value.intent === 'update') {
      const result = await product.updateMany({
        where: { id: value.id },
        data: { name: value.name, description: value.description, priceCents: value.priceCents },
      });
      return result.count === 1 ? success('updated') : failure('missing', 404);
    }
    const result = await db.$transaction(async (tx) => {
      const deleted = await tx.product.deleteMany({ where: { id: value.id } });
      if (deleted.count === 1)
        await tx.adminAudit.create({ data: { action: 'product_deleted', targetId: value.id } });
      return deleted;
    });
    return result.count === 1 ? success('deleted') : failure('missing', 404);
  } catch {
    return failure('unavailable', 503);
  }
}
