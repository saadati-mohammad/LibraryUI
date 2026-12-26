import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

// Row 98 gate: component CSS/TS/HTML must use design tokens (var(--app-…)) instead of
// literal hex colors. Token definition sources are exempt: the global stylesheet, the
// generated Material brand theme, the cover-chart palettes (data, not styling), specs.
const EXEMPT = new Set([
  'src/styles.css',
  'src/index.html', // <meta name="theme-color"> cannot use var()
  'src/material-brand-theme.css',
  'src/app/core/util/cover-color.util.ts',
  'src/app/core/util/chart-theme.util.ts',
]);
const root = process.argv[2] ?? 'src';
const hexPattern = /#[0-9a-fA-F]{3,8}\b/g;

function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) yield* walk(path);
    else if (/\.(css|ts|html)$/.test(entry) && !entry.endsWith('.spec.ts')) yield path;
  }
}

const violations = [];
for (const file of walk(root)) {
  const rel = relative('.', file).split('\\').join('/');
  if (EXEMPT.has(rel)) continue;
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, i) => {
    for (const match of line.matchAll(hexPattern)) {
      // Skip SVG paint references like url(#gradient) and fragment ids.
      if (line.slice(Math.max(0, match.index - 4), match.index) === 'url(') continue;
      violations.push(`${rel}:${i + 1}: ${match[0]} — ${line.trim().slice(0, 120)}`);
    }
  });
}

if (violations.length) {
  console.log(`::error title=Hardcoded colors::${violations.length} literal hex color(s) outside design tokens:`);
  for (const v of violations.slice(0, 60)) console.log(`::error title=Hardcoded colors::${v.replace(/%/g, '%25').replace(/\n/g, '%0A')}`);
  if (violations.length > 60) console.log(`::error title=Hardcoded colors::…and ${violations.length - 60} more`);
  process.exit(1);
}
console.log(`Hardcoded-color check passed: no literal hex colors outside token sources in ${root}.`);
