import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';
import rtlLint from './scripts/rtl-lint.mjs';

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  {
    files: [
      'src/components/**/*.{tsx,jsx}',
      'src/app/(arabic)/**/*.{tsx,jsx}',
      'src/app/en/**/*.{tsx,jsx}',
    ],
    plugins: { 'starter-rtl': rtlLint },
    rules: { 'starter-rtl/no-physical-direction': 'error' },
  },
  globalIgnores(['.next/**', 'src/generated/**', 'next-env.d.ts', 'coverage/**']),
]);
