import { formResponse, signOut, validOrigin } from '@/lib/admin-auth';

export async function POST(request: Request) {
  if (!validOrigin(request))
    return new Response(null, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  await signOut();
  return formResponse('/admin/login');
}
