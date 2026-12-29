import 'dotenv/config';
import { environmentDiagnostic, validateEnvironment } from '../src/lib/environment';

const issues = validateEnvironment(process.env);
for (const issue of issues) console.error(environmentDiagnostic(issue));
if (issues.length === 0)
  console.log('[starter-env] Configuration syntax looks valid; connectivity was not checked.');
else process.exitCode = 1;
