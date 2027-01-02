// Writes the list of files in web/sw.js: run it after any change under web/. With --check it only says whether the list is right.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../web/', import.meta.url)), sw = root + 'sw.js', files = {};
for (const e of readdirSync(root, { recursive: true, withFileTypes: true })) { const f = `${e.parentPath}/${e.name}`.replaceAll('//', '/').slice(root.length); if (e.isFile() && f !== 'sw.js' && !/(^|\/)\./.test(f)) { const b = readFileSync(root + f); files[f] = [createHash('sha256').update(b).digest('base64'), b.length]; } }
const old = readFileSync(sw, 'utf8'), now = old.replace(/^const FILES = .*$/m, () => `const FILES = ${JSON.stringify(Object.fromEntries(Object.entries(files).sort(([a], [b]) => a < b ? -1 : 1)))};`);
if (process.argv.includes('--check')) { if (old !== now) { console.error('web/sw.js is stale: run node scripts/build_offline.mjs'); process.exit(1); } } else writeFileSync(sw, now);
console.log(`offline list: ${Object.keys(files).length} files`);
