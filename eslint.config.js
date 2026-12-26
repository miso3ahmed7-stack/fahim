import js from '@eslint/js';
import hooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import ts from 'typescript-eslint';

/** One-way rule from the design document: shared packages never import an app, and apps never import each other. */
const noApps = { patterns: [{ group: ['@fahim/api', '@fahim/web', '@fahim/api/*', '@fahim/web/*', '**/apps/*'], message: 'Shared code must not depend on an app.' }] };

export default ts.config(
  { ignores: ['**/dist/**', '**/node_modules/**', 'apps/desktop/{build,vendor,dist,test-results}/**'] },
  js.configs.recommended,
  ...ts.configs.strict,
  { files: ['scripts/**', 'apps/api/**', 'apps/desktop/**', 'packages/{local-runtime,ingestion,storage,database,ai,local-ai,voice,engines}/**', '*.js', '*.ts'], languageOptions: { globals: globals.node } },
  { files: ['apps/web/**', 'packages/ui/**'], languageOptions: { globals: globals.browser }, ...hooks.configs.flat.recommended },
  { files: ['**/test/**'], rules: { '@typescript-eslint/no-explicit-any': 'off' } },
  // Engines meet in the knowledge map. One of them reading another's file would tie them together.
  { files: ['packages/engines/src/{understanding,explanation,dialogue,exams}.ts'], rules: { 'no-restricted-imports': ['error', { patterns: ['./understanding.ts', './explanation.ts', './dialogue.ts', './exams.ts', '@fahim/database', '@fahim/api'] }] } },
  { files: ['packages/**', 'apps/**'], ignores: ['packages/engines/src/{understanding,explanation,dialogue,exams}.ts'], rules: { 'no-restricted-imports': ['error', noApps] } },
);
