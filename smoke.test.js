// Smoke checks for Do4You tournament app. Run: node smoke.test.js [app-dir]
// No dependencies. Checks: JS syntax, JS-referenced IDs exist in HTML,
// every page loads the 3 scripts, no duplicate IDs per page.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const dir = process.argv[2] || '.';
let fail = 0;
const check = (name, ok, detail) => { console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + (detail ? ' - ' + detail : '')); if (!ok) fail++; };

for (const f of ['app.js', 'sync.js', 'firebase-config.js']) {
  try { execFileSync('node', ['--check', path.join(dir, f)]); check(f + ' syntax', true); }
  catch (e) { check(f + ' syntax', false, String(e.stderr || e.message).split('\n')[0]); }
}
const pages = fs.readdirSync(dir).filter(f => f.endsWith('.html'));
const allIds = new Set();
for (const p of pages) {
  const src = fs.readFileSync(path.join(dir, p), 'utf8');
  const ids = [...src.matchAll(/id="([^"]+)"/g)].map(m => m[1]);
  ids.forEach(id => allIds.add(id));
  const dup = ids.filter((v, i) => ids.indexOf(v) !== i);
  check(p + ' no duplicate ids', dup.length === 0, dup.length ? dup.join(',') : '');
  check(p + ' loads app.js/sync.js/firebase-config.js',
    ['firebase-config.js', 'sync.js', 'app.js'].every(s => src.includes('src="' + s + '"')));
}
const jsSrc = ['app.js', 'sync.js'].map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
const refs = new Set([...jsSrc.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)].map(m => m[1]));
[...jsSrc.matchAll(/querySelector\(['"]#([A-Za-z0-9_-]+)/g)].forEach(m => refs.add(m[1]));
const missing = [...refs].filter(id => !allIds.has(id));
check('every JS-referenced id exists in some page', missing.length === 0, missing.join(','));
console.log(fail ? `\n${fail} check(s) failed` : '\nAll smoke checks passed');
process.exit(fail ? 1 : 0);
