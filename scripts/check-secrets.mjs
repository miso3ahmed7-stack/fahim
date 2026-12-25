// Runs before every commit, over the staged version of each file.
import { spawnSync } from 'node:child_process';
import { problems } from './lib/secrets.mjs';

const git = (...args) => {
  const run = spawnSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (run.status !== 0) {
    console.error('The secret check could not read the commit, so the commit was stopped.\n' + run.stderr);
    process.exit(1);
  }
  return run.stdout;
};
const files = git('diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z').split('\0').filter(Boolean);
const blocked = files.flatMap((file) => problems(file, git('show', `:${file}`)).map((why) => `  ✘ ${file}: ${why}`));
if (blocked.length) {
  console.error(`\nCommit stopped. This repository is public.\n\n${blocked.join('\n')}\n`);
  process.exit(1);
}
