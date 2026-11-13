import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const files = ['README.md', 'SECURITY.md', 'CONTRIBUTING.md', 'backend/README.md'];
async function collect(dir) {
  for (const entry of await readdir(resolve(root, dir), { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) await collect(path);
    else if (entry.name.endsWith('.md')) files.push(path);
  }
}
await collect('docs');
const errors = [];
let links = 0;
let diagrams = 0;
for (const file of files) {
  const content = await readFile(resolve(root, file), 'utf8');
  if (/\/Users\/[^\s]+/.test(content)) errors.push(`${file}: absolute developer-machine path`);
  if ((content.match(/^```/gm) || []).length % 2) errors.push(`${file}: unclosed code fence`);
  diagrams += (content.match(/^```mermaid\s*$/gm) || []).length;
  // Check repository-local paths. External URLs and heading fragments are not crawled.
  for (const match of content.matchAll(/!?\[[^\]]*\]\(([^\s)]+)(?:\s+"[^"]*")?\)/g)) {
    const href = match[1];
    if (/^(?:https?:|mailto:|#)/.test(href)) continue;
    const target = resolve(root, dirname(file), decodeURIComponent(href.split('#')[0]));
    if (relative(root, target).startsWith('..')) { errors.push(`${file}: link escapes repository: ${href}`); continue; }
    links++;
    try { await stat(target); } catch { errors.push(`${file}: missing target: ${href}`); }
  }
}
if (errors.length) {
  errors.forEach(error => process.stderr.write(`${error}\n`));
  process.exitCode = 1;
} else {
  process.stdout.write(`Documentation OK: ${files.length} files, ${links} local links, ${diagrams} Mermaid blocks.\n`);
}
