#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Pre-publication scanner for this public repository.
//
//   node scripts/scan-public.mjs [--history] [--deny-file <path>]
//
// Checks every tracked file (and, with --history, every blob ever committed) for:
//   - credential formats (API keys, tokens, private keys, connection strings with passwords, JWTs)
//   - e-mail addresses and local filesystem paths
//   - links outside an allowlist of domains
//   - image metadata (PNG text/EXIF chunks, JPEG EXIF/XMP) and active content in SVG
//   - unexpected file types and oversized files
// --deny-file adds organization-specific terms (one per line, # comments, `re:` prefix for a regex)
// that must never appear.
// That list is kept outside this repository on purpose: publishing it would itself leak the terms.
// Exit code 1 on any finding.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';

const args = process.argv.slice(2);
const history = args.includes('--history');
const denyIdx = args.indexOf('--deny-file');
const denyTerms =
  denyIdx >= 0
    ? readFileSync(args[denyIdx + 1], 'utf8')
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('#'))
    : [];

const SELF = 'scripts/scan-public.mjs';
const ALLOWED_EXT = new Set(['.md', '.js', '.mjs', '.json', '.html', '.css', '.svg', '.png', '.yml', '.yaml', '']);
const ALLOWED_NAMES = new Set(['LICENSE', 'NOTICE', '.gitignore']);
const MAX_BYTES = 2 * 1024 * 1024;

const SECRET_PATTERNS = [
  ['provider API key (sk-…)', /\bsk-[A-Za-z0-9_-]{16,}/],
  ['vendor-prefixed API key', /\bxai-[A-Za-z0-9]{20,}/],
  ['GitHub token', /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})/],
  ['AWS access key', /\b(AKIA|ASIA)[A-Z0-9]{16}\b/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['private key block', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['connection string with password', /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]+@[^\s]+/i],
  ['JWT', /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
  ['bearer token', /\bBearer\s+[A-Za-z0-9._~+/-]{20,}/],
  ['password assignment', /\b(password|passwd|secret|api[_-]?key|token)\s*[:=]\s*['"][^'"\s]{6,}['"]/i],
  ['unquoted secret assignment', /\b[A-Z0-9_]*(PASSWORD|PASSWD|SECRET|API_KEY|TOKEN)[A-Z0-9_]*=[^\s'"$]{6,}/],
  ['database URL', /\b(postgres(ql)?|mysql|mongodb(\+srv)?|redis):\/\/[^\s"'<>]+/i],
];
// Generic shapes of internal identifiers (works without a deny list, e.g. in CI).
const INTERNAL_PATTERNS = [
  ['AI session or thread id', /\b(session|cmsg|chan|cse|user)_[0-9][0-9A-Za-z]{12,}/],
  ['agent work branch name', /\bclaude\/[a-z0-9][a-z0-9-]*/],
  ['SSH git remote', /git@github\.com:/],
];
const PRIVACY_PATTERNS = [
  ['e-mail address', /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/],
  ['local path', /(\/home\/[a-z]|\/Users\/[A-Za-z]|\/mnt\/|\/root\/|\/tmp\/|\/var\/|\/opt\/|[A-Za-z]:[\\/]+Users[\\/])/],
  ['dotfile state path', /~\/\.(local|config|ssh|aws)\b/],
];
const ALLOWED_HOSTS = new Set([
  'x.com',
  'github.com',
  'www.apache.org',
  'apache.org',
  '127.0.0.1',
  'localhost',
  'www.w3.org',
]);
// Official pages docs/channel-privacy.md has to link to. Exact pages, so no other link to these hosts passes.
const ALLOWED_PAGES = new Set([
  'www.youtube.com/t/terms',
  'policies.google.com/privacy',
  'security.google.com/settings/security/permissions',
  'developers.google.com/terms/api-services-user-data-policy',
]);
const THIS_REPO = /^github\.com\/nadugam\/infinora-public(\.git)?([/#?].*)?$/i;

function scanText(name, text, findings) {
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    const where = `${name}:${i + 1}`;
    for (const [label, re] of SECRET_PATTERNS) if (re.test(line)) findings.push(`${where} ${label}`);
    if (name !== SELF) {
      for (const [label, re] of [...PRIVACY_PATTERNS, ...INTERNAL_PATTERNS]) if (re.test(line)) findings.push(`${where} ${label}`);
      // Scheme-less GitHub references must point at this repository too.
      for (const m of line.matchAll(/(?<![\w/.])github\.com\/[^\s"'<>)]+/gi)) {
        if (!THIS_REPO.test(m[0])) findings.push(`${where} GitHub reference other than this repository: ${m[0]}`);
      }
    }
    denyTerms.forEach((term, n) => {
      const hit = term.startsWith('re:') ? new RegExp(term.slice(3), 'i').test(line) : line.toLowerCase().includes(term.toLowerCase());
      if (hit) findings.push(`${where} deny-listed term #${n + 1}`);
    });
    for (const m of line.matchAll(/https?:\/\/([^\s/"'<>)]+)([^\s"'<>)]*)/g)) {
      // Only as a whole Markdown link target or a bare address: a quote or bracket can cut `m` short.
      const before = line.slice(0, m.index);
      const after = line.slice(m.index + m[0].length);
      const whole = before.endsWith('](') ? after.startsWith(')') : /^(\s|$)/.test(after);
      if (whole && ALLOWED_PAGES.has(m[0].replace(/^https:\/\//, ''))) continue;
      const host = m[1].toLowerCase().replace(/:[0-9]+$|:\$\{[a-z]+\}$/i, '');
      if (!ALLOWED_HOSTS.has(host)) findings.push(`${where} link to non-allowlisted host ${host}`);
      else if (host === 'github.com' && !THIS_REPO.test(`${host}${m[2]}`)) {
        findings.push(`${where} link to a GitHub location other than this repository: ${m[0]}`);
      }
    }
  });
}

// Only image-data chunks are allowed; text, EXIF, time, ICC profiles and private chunks are not.
const PNG_ALLOWED = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'sRGB', 'gAMA', 'cHRM', 'pHYs', 'sBIT']);
function scanPng(name, buf, findings) {
  if (buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return findings.push(`${name} not a PNG`);
  let off = 8;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.subarray(off + 4, off + 8).toString('latin1');
    if (!PNG_ALLOWED.has(type)) findings.push(`${name} PNG chunk ${type} (metadata or unknown)`);
    off += 12 + len;
    if (type === 'IEND') break;
  }
  if (off !== buf.length) findings.push(`${name} data after PNG end`);
}

function scanSvg(name, text, findings) {
  if (/<script|on[a-z]+\s*=|<foreignObject|xlink:href\s*=\s*["']https?:|href\s*=\s*["']https?:/i.test(text)) {
    findings.push(`${name} SVG has active content or external references`);
  }
  if (/<metadata|sodipodi:|inkscape:|<!--/i.test(text)) findings.push(`${name} SVG has editor metadata or comments`);
}

function scanFile(name, buf, findings) {
  scanText(`path:${name}`, name, findings);
  const ext = extname(name).toLowerCase();
  const base = name.split('/').pop();
  if (!ALLOWED_EXT.has(ext) || (ext === '' && !ALLOWED_NAMES.has(base))) findings.push(`${name} unexpected file type`);
  if (/(^|\/)\.env(\.|$)/.test(name)) findings.push(`${name} environment file`);
  if (buf.length > MAX_BYTES) findings.push(`${name} larger than ${MAX_BYTES} bytes`);
  if (ext === '.png') return scanPng(name, buf, findings);
  const text = buf.toString('utf8');
  if (ext === '.svg') scanSvg(name, text, findings);
  scanText(name, text, findings);
}

const git = (...a) => execFileSync('git', a, { maxBuffer: 256 * 1024 * 1024 });
const findings = [];
let count = 0;
if (history) {
  const seen = new Set();
  for (const line of git('rev-list', '--all', '--objects').toString().split('\n')) {
    const [sha, ...rest] = line.split(' ');
    const path = rest.join(' ');
    if (!sha || !path || seen.has(sha)) continue;
    if (git('cat-file', '-t', sha).toString().trim() !== 'blob') continue;
    seen.add(sha);
    scanFile(path, git('cat-file', 'blob', sha), findings);
    count++;
  }
  // Author/committer identities must be no-reply addresses; anything else is reported as an e-mail.
  const noreply = /[A-Za-z0-9._%+-]+@users\.noreply\.github\.com|\bnoreply@(?:anthropic|github)\.com/g;
  for (const line of git('log', '--all', '--format=%an%x09%ae%x09%cn%x09%ce%x09%s%x09%b').toString().split('\n')) {
    if (line) scanText('commit-metadata', line.replace(noreply, '<noreply>'), findings);
  }
} else {
  for (const path of git('ls-files', '-z').toString().split('\0').filter(Boolean)) {
    scanFile(path, readFileSync(path), findings);
    count++;
  }
}
const unique = [...new Set(findings)];
console.log(`scanned ${count} ${history ? 'blobs (full history)' : 'tracked files'}, ${denyTerms.length} deny-listed terms`);
if (unique.length) {
  console.log(unique.map((f) => `  ✗ ${f}`).join('\n'));
  process.exit(1);
}
console.log('  ✓ no findings');
