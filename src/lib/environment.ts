/** Syntax-only startup diagnostics. Never connect to a database or log input values. */
type Environment = Readonly<Record<string, string | undefined>>;
export type EnvironmentIssue = Readonly<{
  key: string;
  severity: 'error' | 'warning';
  message: string;
}>;

export function databaseUrl(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || url.hash)
      return null;
    return value;
  } catch {
    return null;
  }
}

function httpOrigin(value: string | undefined, exact: boolean): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return null;
    return exact && url.origin !== value ? null : url.origin;
  } catch {
    return null;
  }
}

export const adminOrigin = (value: string | undefined) => httpOrigin(value, true);
export const canonicalSiteOrigin = (value: string | undefined) => httpOrigin(value, false);
export const validAdminPassword = (value: string | undefined): value is string =>
  !!value && value.length >= 16 && value.length <= 1024;

export function validateEnvironment(env: Environment): EnvironmentIssue[] {
  const issues: EnvironmentIssue[] = [];
  if (!databaseUrl(env.DATABASE_URL)) {
    issues.push({
      key: 'DATABASE_URL',
      severity: 'error',
      message: 'Set a valid postgresql:// or postgres:// connection URL in the server environment.',
    });
  }
  if (env.ADMIN_PASSWORD || env.ADMIN_ORIGIN) {
    if (!validAdminPassword(env.ADMIN_PASSWORD))
      issues.push({
        key: 'ADMIN_PASSWORD',
        severity: 'warning',
        message:
          'Set a private password of 16–1024 characters, or leave both admin settings empty to disable login.',
      });
    if (!adminOrigin(env.ADMIN_ORIGIN))
      issues.push({
        key: 'ADMIN_ORIGIN',
        severity: 'warning',
        message:
          'Set an exact HTTPS origin (HTTP only for loopback), without paths, query strings, credentials or trailing slash.',
      });
  }
  if (env.PUBLIC_SITE_URL && !canonicalSiteOrigin(env.PUBLIC_SITE_URL)) {
    issues.push({
      key: 'PUBLIC_SITE_URL',
      severity: 'warning',
      message:
        'Set an HTTPS origin (HTTP only for loopback), without paths, query strings or credentials, or omit it.',
    });
  }
  return issues;
}

export function environmentDiagnostic(issue: EnvironmentIssue): string {
  return `[starter-env] ${issue.severity.toUpperCase()} ${issue.key}: ${issue.message}`;
}
