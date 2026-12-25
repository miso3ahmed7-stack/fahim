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
  { files: ['scripts/**', 'apps/api/**', 'apps/desktop/**', 'packages/{local-runtime,ingestion,storage,database}/**', '*.js', '*.ts'], languageOptions: { globals: globals.node } },
  { files: ['apps/web/**', 'packages/ui/**'], languageOptions: { globals: globals.browser }, ...hooks.configs.flat.recommended },
  { files: ['packages/**', 'apps/**'], rules: { 'no-restricted-imports': ['error', noApps] } },
);
