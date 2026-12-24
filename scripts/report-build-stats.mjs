#!/usr/bin/env node
/**
 * Prints a one-line summary of the production build (initial bundle size vs.
 * the Angular budgets and any CommonJS/budget warnings) so the numbers are
 * visible as a CI step annotation instead of being buried in the log.
 * Never fails the build — the build step itself owns the exit code.
 *
 * Usage: node scripts/report-build-stats.mjs ci-logs/build.log
 */
import { existsSync, readFileSync, appendFileSync } from 'node:fs';

const logPath = process.argv[2];
if (!logPath || !existsSync(logPath)) {
  console.log('::notice title=Build stats::build.log not found (build step did not run)');
  process.exit(0);
}

// Strip ANSI colour codes before matching (the ng CLI colours its tables).
const text = readFileSync(logPath, 'utf8').replace(/\u001b\[[0-9;]*m/g, '');
const lines = text.split('\n');

// Angular prints either "Initial total   123.45 kB" or per-chunk tables that
// include an "Initial total" row; accept both plus the plain largest-KB line.
let initial = lines.map((l) => l.match(/Initial total\s+([\d.]+)\s*kB/)).find(Boolean);
if (!initial) {
  initial = lines.map((l) => l.match(/(?:Initial|initial)[^\d]{0,40}([\d.]+)\s*kB/)).find(Boolean);
}

const commonJs = lines.filter((l) => l.includes('CommonJS'));
const budget = lines.filter((l) => /budget/i.test(l) && /warning|error|exceeded/i.test(l));

const parts = [];
parts.push(initial ? `Initial total ${initial[1]} kB (warn 600 / error 1000)` : 'Initial total not found in log');
parts.push(commonJs.length === 0 ? 'CommonJS warnings: none' : `CommonJS warnings: ${commonJs.length}`);
if (budget.length > 0) parts.push(`budget lines: ${budget.length}`);

const message = parts.join(' · ');
console.log(`::notice title=Build stats::${message}`);
console.log('### Build stats');
console.log('');
console.log(`- ${message}`);
for (const l of commonJs.slice(0, 6)) console.log(`- ⚠ ${l.trim().slice(0, 220)}`);
for (const l of budget.slice(0, 6)) console.log(`- ⚠ ${l.trim().slice(0, 220)}`);

const summaryPath = process.env.GITHUB_STEP_SUMMARY;
if (summaryPath) {
  appendFileSync(summaryPath, `\n### Build stats\n\n- ${message}\n`);
}
