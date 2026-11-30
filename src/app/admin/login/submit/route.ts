import { adminConfigured, formResponse, signIn, validOrigin } from '@/lib/admin-auth';
import { readForm } from '@/lib/admin-form';

export async function POST(request: Request) {
  if (!adminConfigured()) return formResponse('/admin/login?error=unavailable');
  if (!validOrigin(request)) return new Response(null, { status: 403 });
  const fields = await readForm(request);
  const password = fields?.get('password');
  if (!password || password.length > 1024) return formResponse('/admin/login?error=invalid');
  try {
    const result = await signIn(password);
    return formResponse(result === 'ok' ? '/admin' : `/admin/login?error=${result}`);
  } catch {
    return formResponse('/admin/login?error=unavailable');
  }
}
