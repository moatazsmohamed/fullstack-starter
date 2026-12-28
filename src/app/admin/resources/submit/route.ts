import { isAdmin, validOrigin, formResponse } from '@/lib/admin-auth';
import { readForm } from '@/lib/admin-form';
import { getPrisma } from '@/lib/db';
import { parseResourceInput } from '@/lib/resource-input';

export const dynamic = 'force-dynamic';
const destination = '/admin/resources';

export async function POST(request: Request): Promise<Response> {
  if (!validOrigin(request)) {
    return new Response(null, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  try {
    if (!(await isAdmin())) return formResponse('/admin/login');
  } catch {
    return formResponse('/admin/login');
  }
  const form = await readForm(request);
  if (!form) return formResponse(destination + '?error=invalid');
  const parsed = parseResourceInput(form);
  if (!parsed.ok) return formResponse(destination + '?error=' + parsed.error);

  try {
    const model = getPrisma().resource;
    const value = parsed.value;
    if (value.intent === 'delete') {
      const deleted = await model.deleteMany({ where: { id: value.id } });
      return formResponse(destination + (deleted.count ? '?status=deleted' : '?error=missing'));
    }
    const data = {
      slug: value.slug,
      title: value.title,
      description: value.description,
      ...value.translation,
    };
    if (value.intent === 'create') {
      await model.create({ data });
      return formResponse(destination + '?status=created');
    }
    const updated = await model.updateMany({ where: { id: value.id }, data });
    return formResponse(destination + (updated.count ? '?status=updated' : '?error=missing'));
  } catch (error) {
    const duplicate =
      typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
    return formResponse(destination + (duplicate ? '?error=duplicate' : '?error=unavailable'));
  }
}
