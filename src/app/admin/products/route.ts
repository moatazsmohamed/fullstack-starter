import { isAdmin, validOrigin, formResponse } from '@/lib/admin-auth';
import { readForm } from '@/lib/admin-form';
import { getPrisma } from '@/lib/db';
import { parseProductInput } from '@/lib/product-input';

export const dynamic = 'force-dynamic';

function forbiddenResponse(): Response {
  return new Response(null, {
    status: 403,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function POST(request: Request): Promise<Response> {
  if (!validOrigin(request)) return forbiddenResponse();

  let admin = false;
  try {
    admin = await isAdmin();
  } catch {
    return formResponse('/admin?error=unavailable');
  }
  if (!admin) return formResponse('/admin/login');

  const form = await readForm(request);
  if (!form) return formResponse('/admin?error=invalid');

  const parsed = parseProductInput(form);
  if (!parsed.ok) return formResponse(`/admin?error=${parsed.error}`);

  try {
    const product = getPrisma().product;

    if (parsed.value.intent === 'create') {
      await product.create({
        data: {
          name: parsed.value.name,
          description: parsed.value.description ?? '',
          priceCents: parsed.value.priceCents,
        },
      });
      return formResponse('/admin?status=created');
    }

    if (parsed.value.intent === 'update') {
      const result = await product.updateMany({
        where: { id: parsed.value.id },
        data: {
          name: parsed.value.name,
          description: parsed.value.description ?? '',
          priceCents: parsed.value.priceCents,
        },
      });
      return result.count === 1
        ? formResponse('/admin?status=updated')
        : formResponse('/admin?error=missing');
    }

    const result = await product.deleteMany({
      where: { id: parsed.value.id },
    });
    return result.count === 1
      ? formResponse('/admin?status=deleted')
      : formResponse('/admin?error=missing');
  } catch {
    return formResponse('/admin?error=unavailable');
  }
}
