// npm run setup: installs the check that stops secrets and lectures from being committed. Only people who commit need it.
import path from 'node:path';
import { bad, ok, output, ROOT } from './lib/project.mjs';

const top = output('git', ['rev-parse', '--show-toplevel']);
const hooks = top && path.relative(path.resolve(top), path.join(ROOT, '.githooks')).replaceAll('\\', '/');
if (hooks && output('git', ['config', 'core.hooksPath', hooks]) !== null) ok('Secret check runs before every commit');
else bad('The secret check was not installed', 'Install Git, then run: npm run setup');
