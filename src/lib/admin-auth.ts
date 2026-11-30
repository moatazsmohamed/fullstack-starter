import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { getPrisma } from './db';

const SESSION_SECONDS = 60 * 60 * 8;
const WINDOW_MINUTES = 10;
const MAX_ATTEMPTS = 10;
const tokenPattern = /^[0-9a-f]{64}$/;

function settings() {
  const password = process.env.ADMIN_PASSWORD;
  const origin = process.env.ADMIN_ORIGIN;
  if (!password || password.length < 16 || password.length > 1024 || !origin) return null;
  try {
    const url = new URL(origin);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (
      url.origin !== origin ||
      !(url.protocol === 'https:' || (local && url.protocol === 'http:'))
    )
      return null;
    const secure = url.protocol === 'https:';
    return {
      password,
      origin,
      secure,
      cookie: secure ? '__Host-product-admin' : 'product-admin-local',
    };
  } catch {
    return null;
  }
}

export const adminConfigured = () => settings() !== null;
export const validOrigin = (request: Request) => {
  const config = settings();
  return !!config && request.headers.get('origin') === config.origin;
};

export function formResponse(location: string): Response {
  return new Response(null, {
    status: 303,
    headers: { Location: location, 'Cache-Control': 'no-store' },
  });
}

const passwordDigest = (value: string) => createHash('sha256').update(value).digest();
const tokenDigest = (token: string, password: string) =>
  createHmac('sha256', password).update(token).digest('hex');

export async function isAdmin(): Promise<boolean> {
  const config = settings();
  if (!config) return false;
  const token = (await cookies()).get(config.cookie)?.value;
  if (!token || !tokenPattern.test(token)) return false;
  const session = await getPrisma().adminSession.findUnique({
    where: { digest: tokenDigest(token, config.password) },
    select: { expiresAt: true },
  });
  return !!session && session.expiresAt.getTime() > Date.now();
}

export async function signIn(value: string): Promise<'ok' | 'invalid' | 'limited' | 'unavailable'> {
  const config = settings();
  if (!config) return 'unavailable';
  const db = getPrisma();
  // Reserve attempts atomically across all application replicas for this single admin.
  const rows = await db.$queryRaw<{ attempts: number }[]>`
    INSERT INTO "AdminLoginWindow" ("id", "attempts", "expiresAt")
    VALUES (1, 1, CURRENT_TIMESTAMP + ${WINDOW_MINUTES} * INTERVAL '1 minute')
    ON CONFLICT ("id") DO UPDATE SET
      "attempts" = CASE WHEN "AdminLoginWindow"."expiresAt" <= CURRENT_TIMESTAMP THEN 1 ELSE LEAST("AdminLoginWindow"."attempts" + 1, ${MAX_ATTEMPTS + 1}) END,
      "expiresAt" = CASE WHEN "AdminLoginWindow"."expiresAt" <= CURRENT_TIMESTAMP THEN EXCLUDED."expiresAt" ELSE "AdminLoginWindow"."expiresAt" END
    RETURNING "attempts"`;
  if (rows[0].attempts > MAX_ATTEMPTS) return 'limited';
  if (!timingSafeEqual(passwordDigest(value), passwordDigest(config.password))) return 'invalid';
  const token = randomBytes(32).toString('hex');
  const now = new Date();
  await db.$transaction([
    db.adminLoginWindow.deleteMany({ where: { id: 1 } }),
    db.adminSession.deleteMany({ where: { expiresAt: { lte: now } } }),
    db.adminSession.create({
      data: {
        digest: tokenDigest(token, config.password),
        expiresAt: new Date(now.getTime() + SESSION_SECONDS * 1000),
      },
    }),
  ]);
  (await cookies()).set(config.cookie, token, {
    path: '/',
    httpOnly: true,
    sameSite: 'strict',
    secure: config.secure,
    maxAge: SESSION_SECONDS,
  });
  return 'ok';
}

export async function signOut(): Promise<void> {
  const config = settings();
  if (!config) return;
  const jar = await cookies();
  const token = jar.get(config.cookie)?.value;
  if (token && tokenPattern.test(token)) {
    await getPrisma().adminSession.deleteMany({
      where: { digest: tokenDigest(token, config.password) },
    });
  }
  jar.set(config.cookie, '', {
    path: '/',
    httpOnly: true,
    sameSite: 'strict',
    secure: config.secure,
    maxAge: 0,
  });
}
