import { environmentDiagnostic, validateEnvironment } from './lib/environment';

/** Next server startup hook. Diagnostics are intentionally nonfatal and value-free. */
export function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  for (const issue of validateEnvironment(process.env)) {
    console.warn(environmentDiagnostic(issue));
  }
}
