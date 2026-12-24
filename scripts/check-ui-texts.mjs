#!/usr/bin/env node
/**
 * Row 37 — visible UI copy must not contain leftover English/technical terms.
 * Strips Angular control-flow headers and HTML tags, then scans the remaining
 * text nodes against a deny-list. USB / QR / ISBN / HID stay (conventional).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = 'src/app';
const DENY = [
  /\bBluetooth\b/,
  /Wi[\u2011-]Fi/,
  /\bLoading\b/,
  /\bSaving\b/,
  /\bSubmit\b/,
  /\bDelete\b/,
  /\bEdit\b(?!\w)/,
  /\bClose\b/,
  /\bCancel\b/,
  /\bRetry\b/,
  /\bPrevious\b/,
  /\bNext\b/,
];

function collect(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) collect(path, out);
    else if (entry.name.endsWith('.html')) out.push(path);
  }
  return out;
}

const errors = [];
const files = collect(ROOT);
if (files.length < 30) errors.push(`only ${files.length} templates scanned under ${ROOT} — the walk is broken`);
for (const file of files) {
  let text = readFileSync(file, 'utf8');
  // Control-flow headers carry identifiers such as policyLoading().
  text = text.replace(/@(if|else if|for|else|defer|placeholder|empty|let)\s*(\([^)]*\))?\s*\{/g, ' ');
  // Attribute-free text nodes only.
  text = text.replace(/<[^>]*>/g, ' ');
  for (const pattern of DENY) {
    const match = text.match(pattern);
    if (match) errors.push(`${file}: visible text contains "${match[0]}"`);
  }
}

if (errors.length) {
  for (const error of errors) console.log(`::error title=UI text check::${error.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`);
  console.log(`UI text check FAILED with ${errors.length} problem(s).`);
  process.exit(1);
}
console.log('UI text check passed: no denied English/technical terms in visible copy.');
