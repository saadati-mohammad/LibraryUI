#!/usr/bin/env node
/**
 * Static contract for rows 96 (no default Material theme), 100 (pre-paint
 * theme script) and 130 (branded favicon + OG image). Never throws: every
 * problem is printed as an annotation and the process exits 1 on failure.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

const ANGULAR_DEFAULT_FAVICON =
  'f9102be80297c0529207607be5277b4f90bca89d65988fa1771b91c7894e815f';
const errors = [];
const check = (ok, message) => { if (!ok) errors.push(message); };

// Row 96 — no azure-blue prebuilt theme; the generated brand theme is wired in.
const angularJson = readFileSync('angular.json', 'utf8');
check(!angularJson.includes('azure-blue.css'), 'angular.json still loads azure-blue.css');
check(angularJson.includes('src/material-brand-theme.css'), 'angular.json does not load src/material-brand-theme.css');
const theme = existsSync('src/material-brand-theme.css') ? readFileSync('src/material-brand-theme.css', 'utf8') : '';
check(theme.length > 0, 'src/material-brand-theme.css is missing or empty');
const primary = theme.match(/--mat-sys-primary:\s*#([0-9a-fA-F]{6})/);
check(!!primary, 'brand theme has no --mat-sys-primary');
if (primary) {
  const n = parseInt(primary[1], 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
    h *= 360;
  }
  check(g >= r && g >= b && h >= 140 && h <= 175, `brand primary #${primary[1]} is not in the brand-green hue range (got ${h.toFixed(0)}°)`);
}

// Row 100 — theme applied before first paint + three-state service on board.
const indexHtml = readFileSync('src/index.html', 'utf8');
check(indexHtml.includes('/theme-init.js'), 'index.html is missing the pre-paint theme-init script');
const themeInit = existsSync('public/theme-init.js') ? readFileSync('public/theme-init.js', 'utf8') : '';
check(themeInit.includes('data-theme'), 'public/theme-init.js does not set data-theme');
check(themeInit.includes('system'), 'public/theme-init.js does not honour the system choice');

// Row 130 — branded favicon (not the Angular default) and a generated OG image.
check(indexHtml.includes('og:image'), 'index.html has no og:image meta tag');
for (const asset of ['public/favicon.ico', 'public/og.png', 'public/icons/icon-192x192.png', 'public/icons/icon-512x512.png']) {
  check(existsSync(asset), `${asset} is missing`);
}
if (existsSync('public/favicon.ico')) {
  const hash = createHash('sha256').update(readFileSync('public/favicon.ico')).digest('hex');
  check(hash !== ANGULAR_DEFAULT_FAVICON, 'public/favicon.ico is still the default Angular favicon');
}

if (errors.length) {
  for (const error of errors) console.log(`::error title=Static assets check::${error.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`);
  console.log(`Static assets check FAILED with ${errors.length} problem(s).`);
  process.exit(1);
}
console.log('Static assets check passed: brand theme, pre-paint script and branded icons are in place.');
