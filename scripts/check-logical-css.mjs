#!/usr/bin/env node
/**
 * CI gate for checklist row 99: physical left/right CSS properties are banned;
 * logical properties (inset-inline-*, margin-inline-*, padding-inline-*,
 * border-inline-*) must be used instead.
 *
 * Notes on scope: composite values that have no logical equivalent yet
 * (e.g. `background-position: left …`, `text-align: right`, `float: right`)
 * are not flagged here — only property declarations named left/right and the
 * margin/padding/border-left|right shorthands.
 *
 * Emits GitHub error annotations inline, like the other report scripts.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const ROOT = process.cwd();
const SRC = join(ROOT, 'src', 'app');
const files = [];

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full);
    else if (entry.endsWith('.css')) files.push(full);
  }
}

walk(SRC);
files.push(join(ROOT, 'src', 'styles.css'));

const SHORTHAND = /(^|[;{])\s*(margin|padding|border)-(left|right)\s*:/;
const POSITION = /(^|[;{])\s*(left|right)\s*:/;

const violations = [];
for (const file of files) {
  const source = readFileSync(file, 'utf8');
  const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  const lines = withoutComments.split('\n');
  lines.forEach((line, index) => {
    if (SHORTHAND.test(line) || POSITION.test(line)) {
      violations.push({ file: relative(ROOT, file).split(sep).join('/'), line: index + 1, text: line.trim() });
    }
  });
}

if (violations.length > 0) {
  for (const v of violations) {
    console.error(`::error file=${v.file},line=${v.line},title=Physical CSS property::Use logical properties (inline-start/end) instead of "${v.text.slice(0, 80)}"`);
  }
  console.error(`Found ${violations.length} physical left/right CSS declaration(s).`);
  process.exit(1);
}

console.log(`Logical-property check passed across ${files.length} CSS files.`);
