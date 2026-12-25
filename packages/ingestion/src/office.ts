import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { access } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const LIMIT = 180_000;

/** Runs a program without a window. False means it is missing, failed, or took too long. */
const run = (program: string, args: string[], env = {}) =>
  new Promise<boolean>((resolve) => {
    const child = spawn(program, args, { stdio: 'ignore', windowsHide: true, timeout: LIMIT, env: { ...process.env, ...env } });
    child.once('error', () => resolve(false));
    child.once('exit', (code) => resolve(code === 0));
  });

// Paths reach PowerShell as settings, never as part of the command, so a file name cannot run anything.
// 3 turns macros off. An Office window the student already had open stays open.
const MICROSOFT = {
  '.pptx': `$ErrorActionPreference='Stop'; $was=@(Get-Process POWERPNT -ErrorAction SilentlyContinue).Count; $app=New-Object -ComObject PowerPoint.Application
try { $app.AutomationSecurity=3; $doc=$app.Presentations.Open($env:FAHIM_IN,-1,0,0); try { $doc.SaveAs($env:FAHIM_OUT,32) } finally { $doc.Close() } } finally { if ($was -eq 0) { $app.Quit() } }`,
  '.docx': `$ErrorActionPreference='Stop'; $app=New-Object -ComObject Word.Application
try { $app.Visible=$false; $app.DisplayAlerts=0; $app.AutomationSecurity=3; $doc=$app.Documents.Open($env:FAHIM_IN,$false,$true,$false); try { $doc.ExportAsFixedFormat($env:FAHIM_OUT,17) } finally { $doc.Close(0) } } finally { $app.Quit() }`,
};

const libreOffice = () =>
  ['C:\\Program Files\\LibreOffice\\program\\soffice.exe', '/Applications/LibreOffice.app/Contents/MacOS/soffice', '/usr/bin/soffice'].find((p) => existsSync(p));

/**
 * Turns a PowerPoint or Word file into a PDF, so its pages can be seen as the doctor drew them. Uses the Office on this
 * computer, or LibreOffice. Answers null when there is neither: the text is still read, only without pictures.
 */
export async function toPdf(file: string, workFolder: string): Promise<string | null> {
  const type = path.extname(file) as keyof typeof MICROSOFT;
  const out = path.join(workFolder, `${path.basename(file, type)}.pdf`);
  const made = () => access(out).then(() => out, () => null);
  if (process.platform === 'win32' && MICROSOFT[type]) {
    const encoded = Buffer.from(MICROSOFT[type], 'utf16le').toString('base64');
    if (await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { FAHIM_IN: file, FAHIM_OUT: out })) return made();
  }
  const soffice = libreOffice();
  if (!soffice) return null;
  const profile = pathToFileURL(path.join(workFolder, 'profile')).href; // apart from a LibreOffice the student has open
  return (await run(soffice, [`-env:UserInstallation=${profile}`, '--headless', '--norestore', '--convert-to', 'pdf', '--outdir', workFolder, file])) ? made() : null;
}
