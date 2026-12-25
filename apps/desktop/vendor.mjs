// Collects the three Microsoft Visual C++ files that PostgreSQL needs on Windows. Many computers have them, but not all,
// so the installer carries its own copy. On Windows they come from the system folder. Elsewhere they come out of
// Microsoft's own installer, which needs `cabextract`.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FILES = ['vcruntime140.dll', 'vcruntime140_1.dll', 'msvcp140.dll'];
const SHA256 = 'cc0ff0eb1dc3f5188ae6300faef32bf5beeba4bdd6e8e445a9184072096b713b';
const SOURCE = `https://download.visualstudio.microsoft.com/download/pr/ced55bd0-7b56-4221-832d-ba87f2f40e8c/${SHA256.toUpperCase()}/VC_redist.x64.exe`;
const target = path.join(path.dirname(fileURLToPath(import.meta.url)), 'vendor', 'vcruntime');

if (FILES.every((f) => existsSync(path.join(target, f)))) process.exit(0);
mkdirSync(target, { recursive: true });
if (process.platform === 'win32') {
  const system = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32');
  for (const file of FILES) cpSync(path.join(system, file), path.join(target, file));
  process.exit(0);
}
const response = await fetch(SOURCE);
if (!response.ok) throw new Error(`Microsoft answered ${response.status}`);
const bytes = Buffer.from(await response.arrayBuffer());
if (createHash('sha256').update(bytes).digest('hex') !== SHA256) throw new Error('The downloaded Microsoft file is not the expected one');
const work = mkdtempSync(path.join(tmpdir(), 'fahim-vc-'));
writeFileSync(path.join(work, 'vc.exe'), bytes);
execFileSync('cabextract', ['-q', '-d', work, path.join(work, 'vc.exe')]);
for (const name of readdirSync(work).filter((n) => /^a\d+$/.test(n))) {
  try {
    execFileSync('cabextract', ['-q', '-d', work, '-F', '*_amd64', path.join(work, name)], { stdio: 'ignore' });
  } catch {
    // Not every part of the installer is an archive.
  }
}
for (const file of FILES) cpSync(path.join(work, `${file}_amd64`), path.join(target, file));
