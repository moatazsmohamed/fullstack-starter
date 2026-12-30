import { adminConfigured, formResponse, signIn, validOrigin } from '@/lib/admin-auth';
import { readForm } from '@/lib/admin-form';
import { adminArea, adminDestination, adminLoginHref } from '@/lib/admin-session';

export async function POST(request: Request) {
  if (!adminConfigured()) return formResponse('/admin/login?error=unavailable');
  if (!validOrigin(request))
    return new Response(null, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  const fields = await readForm(request);
  const area = adminArea(fields?.getAll('area').length === 1 ? fields.get('area') : null);
  const password = fields?.getAll('password').length === 1 ? fields.get('password') : null;
  if (!password || password.length > 1024) return formResponse(adminLoginHref(area, 'invalid'));
  try {
    const result = await signIn(password);
    return formResponse(result === 'ok' ? adminDestination(area) : adminLoginHref(area, result));
  } catch {
    return formResponse(adminLoginHref(area, 'unavailable'));
  }
}
