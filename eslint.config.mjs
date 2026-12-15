import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores([
    '.agents/**',
    '.codex/**',
    '**/.next/**',
    '**/dist/**',
    '**/next-env.d.ts',
    'apps/api/src/generated/prisma/**',
    'test-results/**',
    'playwright-report/**',
  ]),
  {
    files: ['**/*.{js,mjs,cjs,jsx,ts,tsx,mts,cts}'],
    extends: [js.configs.recommended],
  },
  {
    files: ['**/*.{ts,tsx,mts,cts}'],
    ignores: ['apps/web/**'],
    extends: [tseslint.configs.recommended],
  },
  {
    files: ['apps/web/**/*.{js,mjs,cjs,jsx,ts,tsx,mts,cts}'],
    extends: [nextVitals, nextTypescript],
    settings: { next: { rootDir: 'apps/web/' } },
  },
  {
    files: ['apps/api/test/**/*.test.cjs'],
    languageOptions: { globals: { test: 'readonly' } },
  },
]);
