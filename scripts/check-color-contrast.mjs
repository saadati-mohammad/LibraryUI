import { readFileSync } from 'node:fs';

// Verifies WCAG AA contrast (>= 4.5:1) for the semantic/text token pairs declared
// in src/styles.css, in both the light (:root) and dark ([data-theme='dark']) themes
// (rows 36/97). Token values may reference other tokens via var(); references are
// resolved within the merged theme map. Non-hex (e.g. oklch scale) values are skipped.
const file = process.argv[2] ?? 'src/styles.css';
const css = readFileSync(file, 'utf8');

function braceBlock(source, openIndex) {
  let depth = 0;
  for (let i = openIndex; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(openIndex + 1, i);
  }
  return '';
}

function parseTokens(block) {
  const tokens = new Map();
  for (const match of block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    tokens.set(match[1], match[2].trim());
  }
  return tokens;
}

const rootTokens = new Map();
for (const match of css.matchAll(/(?:^|\n):root\s*\{/g)) {
  for (const [k, v] of parseTokens(braceBlock(css, css.indexOf('{', match.index)))) rootTokens.set(k, v);
}
const darkStart = css.indexOf("[data-theme='dark'] {");
const darkTokens = new Map(rootTokens);
if (darkStart >= 0) {
  for (const [k, v] of parseTokens(braceBlock(css, css.indexOf('{', darkStart)))) darkTokens.set(k, v);
}

function resolve(tokens, name, seen = new Set()) {
  if (seen.has(name)) return null;
  seen.add(name);
  const raw = tokens.get(name);
  if (!raw) return null;
  const varMatch = raw.match(/^var\((--[a-z0-9-]+)\)$/i);
  return varMatch ? resolve(tokens, varMatch[1], seen) : raw;
}

function luminance(hex) {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const PAIRS = [
  ['--app-success-text', '--app-success-bg'],
  ['--app-warning-text', '--app-warning-bg'],
  ['--app-danger-text', '--app-danger-bg'],
  ['--app-info-text', '--app-info-bg'],
  ['--app-on-brand', '--app-brand-primary'],
  ['--app-brand-text', '--app-light-bg-secondary'],
  ['--app-text-muted', '--app-light-bg-secondary'],
];
const THEME_PAIRS = {
  light: [
    ['--app-light-text-primary', '--app-light-bg-secondary'],
    ['--app-light-text-secondary', '--app-light-bg-secondary'],
    ['--app-light-text-link', '--app-light-bg-secondary'],
  ],
  dark: [
    ['--app-dark-text-primary', '--app-dark-bg-secondary'],
    ['--app-dark-text-secondary', '--app-dark-bg-secondary'],
    ['--app-dark-text-link', '--app-dark-bg-secondary'],
  ],
};

let failures = 0;
for (const [theme, tokens] of [['light', rootTokens], ['dark', darkTokens]]) {
  for (const [fgName, bgName] of [...PAIRS, ...THEME_PAIRS[theme]]) {
    const fg = resolve(tokens, fgName);
    const bg = resolve(tokens, bgName);
    if (!fg || !bg || !/^#[0-9a-f]{6}$/i.test(fg) || !/^#[0-9a-f]{6}$/i.test(bg)) {
      console.log(`::error title=Color contrast::${theme} ${fgName} on ${bgName}: unresolvable (${fg} on ${bg})`);
      failures++;
      continue;
    }
    const value = ratio(fg.toLowerCase(), bg.toLowerCase());
    const status = value >= 4.5 ? 'ok' : 'FAIL';
    console.log(`${status} ${theme} ${fgName} on ${bgName}: ${value.toFixed(2)}:1`);
    if (value < 4.5) failures++;
  }
}
if (failures) {
  console.log(`::error title=Color contrast::${failures} token pair(s) below AA 4.5:1 in ${file}`);
  process.exit(1);
}
console.log(`Contrast check passed for all token pairs in ${file}.`);
