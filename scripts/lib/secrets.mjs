// This repository is public, so nothing secret or personal may be committed.
const SECRETS = [
  ['a Claude API key', /sk-ant-[\w-]{20,}/],
  ['a Google API key', /AIza[\w-]{35}/],
  ['an ElevenLabs or OpenAI key', /\bsk[-_][A-Za-z0-9_-]{32,}/],
  ['a GitHub token', /\b(gh[pousr]_[A-Za-z0-9]{36,}|github_pat_\w{40,})/],
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['a filled-in secret setting', /^\s*\w*(PASSWORD|SECRET|API_KEY|TOKEN)[ \t]*=[ \t]*['"]?[A-Za-z0-9+/_-]{16,}/m],
];
/** Reasons a staged file must not be committed. */
export function problems(file, text) {
  const found = [];
  if (/(^|\/)\.env(\.(?!example$)[^/]*)?$/.test(file)) found.push('it is a settings file with secrets');
  if (/^fahim\/(data|backups|uploads)\//.test(file)) found.push('it is personal data');
  if (/^fahim\/.*\.(pdf|pptx?|docx?|dump)$/i.test(file)) found.push('it is a lecture or a backup');
  for (const [name, pattern] of SECRETS) if (pattern.test(text)) found.push(`it contains ${name}`);
  return found;
}
