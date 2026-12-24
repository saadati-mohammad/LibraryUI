import { appendFileSync, readFileSync } from 'node:fs';

// Keep useful diagnostics visible in GitHub check annotations even if artifacts cannot
// be fetched. Do not print request headers, tokens, test stdout or full browser traces.
// A bounded, token-redacted excerpt of the Playwright error message is included so a
// failure can be diagnosed from the check annotation alone.
//
// Results are classified from the attempt history (not a single status field):
//   - any failed attempt whose final attempt also failed  -> ::error   (job fails)
//   - any failed attempt whose final attempt passed       -> ::warning (flaky, green run)
// so retries never hide a flaky test: it stays visible as a warning and in the
// step summary. Never throws.
const path = process.argv[2];
let report;
try { report = JSON.parse(readFileSync(path, 'utf8')); }
catch { console.log('No Playwright JSON result is available.'); process.exit(0); }

const escape = (value) => String(value).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const FAILED_STATUSES = ['failed', 'timedOut', 'interrupted'];
const SUMMARY_MAX = 400;

const failures = [];
const flakies = [];
const totals = { failed: 0, flaky: 0, passed: 0, skipped: 0 };

function excerpt(test, cap) {
  return (test.results ?? []).flatMap((result) => result.errors ?? [])
    .map((error) => String(error.message ?? ''))
    .join(' || ')
    .replace(/e30\.[A-Za-z0-9_-]+/g, 'e30.[redacted]')
    .replace(/\s+/g, ' ')
    .substring(0, cap);
}

function walk(suite, parent = '') {
  const prefix = [parent, suite.title].filter(Boolean).join(' › ');
  for (const spec of suite.specs ?? []) {
    for (const test of spec.tests ?? []) {
      const results = test.results ?? [];
      const anyFailed = results.some((result) => FAILED_STATUSES.includes(result.status));
      const last = results.at(-1);
      const finalPassed = last !== undefined && ['passed', 'skipped'].includes(last.status);
      const skipped = results.length > 0 && results.every((result) => result.status === 'skipped');
      const label = `${spec.file ?? suite.file ?? ''}: ${prefix} › ${spec.title} [${test.projectName ?? ''}]`;

      if (skipped) { totals.skipped += 1; continue; }
      if (anyFailed && finalPassed) {
        totals.flaky += 1;
        const locations = results.flatMap((result) => result.errors ?? []).map((error) => {
          const match = String(error.stack ?? error.message ?? '').match(/(?:^|\/)e2e\/[a-z0-9.-]+\.spec\.ts:(\d+):(\d+)/i);
          return match ? `${match[1]}:${match[2]}` : null;
        }).filter(Boolean);
        const err = excerpt(test, SUMMARY_MAX);
        flakies.push(`${label}${locations.length ? `; source line: ${locations[0]}` : ''}${err ? `; err: ${err}` : ''}`);
        continue;
      }
      if (anyFailed) {
        totals.failed += 1;
        const output = results.flatMap((result) => result.stdout ?? []).map((entry) => entry.text ?? '').join('\n');
        const axeIds = output.includes('axe violations')
          ? [...new Set([...output.matchAll(/"id":\s*"([a-z0-9-]+)"/g)].map((match) => match[1]))] : [];
        // The test emits only sanitized tags and computed colour values in this marker.
        const contrast = [...new Set([...output.matchAll(/AXE_CONTRAST:([a-z0-9-]+,(?:#[a-f0-9]{3,8}|unknown),(?:#[a-f0-9]{3,8}|unknown),[0-9.]+)/gi)].map((match) => match[1]))];
        const contexts = [...output.matchAll(/TYPOGRAPHY_CONTEXT:(\/[a-z-]*|\/),(light|dark)/g)].map((match) => `${match[1]} (${match[2]})`);
        const contract = [...output.matchAll(/COPY_CONTRACT:([a-z-]+),([0-9]+)/g)].map((match) => `${match[1]}=${match[2]}`);
        const loanStages = [...output.matchAll(/LOAN_STAGE:([a-z0-9-]+)/g)].map((match) => match[1]);
        // Only surface the failing source line, never the error text or browser data.
        const locations = results.flatMap((result) => result.errors ?? []).map((error) => {
          const match = String(error.stack ?? error.message ?? '').match(/(?:^|\/)e2e\/[a-z0-9.-]+\.spec\.ts:(\d+):(\d+)/i);
          return match ? `${match[1]}:${match[2]}` : null;
        }).filter(Boolean);
        // Bounded, redacted error excerpt: precise enough to debug from annotations,
        // never long enough to leak a token or dump a whole trace.
        const errExcerpt = excerpt(test, 600);
        const details = `${locations.length ? `; source line: ${locations[0]}` : ''}${errExcerpt ? `; err: ${errExcerpt}` : ''}${contexts.length ? `; last typography route: ${contexts.at(-1)}` : ''}${axeIds.length ? `; axe rules: ${axeIds.join(', ')}` : ''}${contrast.length ? `; contrast (tag, foreground, background, ratio): ${contrast.slice(0, 10).join(' | ')}` : ''}${contract.length ? `; contract stages: ${contract.join(', ')}` : ''}${loanStages.length ? `; last loan stage: ${loanStages.at(-1)}` : ''}`;
        failures.push({ label, details });
        continue;
      }
      totals.passed += 1;
    }
  }
  for (const child of suite.suites ?? []) walk(child, prefix);
}

try {
  for (const suite of report.suites ?? []) walk(suite);
} catch (error) {
  console.log(`::warning title=Playwright reporter::Could not parse the JSON report: ${String(error.message ?? error)}`);
  process.exit(0);
}

for (const failure of failures) {
  console.log(`::error title=Playwright failure::${escape(failure.label + failure.details)}`);
}
for (const flaky of flakies) {
  console.log(`::warning title=Flaky test (passed on retry)::${escape(flaky)}`);
}
if (failures.length > 0 || flakies.length > 0) {
  console.log(`::notice title=Playwright summary::${totals.failed} failed, ${totals.flaky} flaky, ${totals.passed} passed, ${totals.skipped} skipped`);
}

const summaryPath = process.env['GITHUB_STEP_SUMMARY'];
if (summaryPath && (failures.length > 0 || flakies.length > 0)) {
  try {
    const lines = ['### Playwright results', '', `| failed | flaky | passed | skipped |`, `| ---: | ---: | ---: | ---: |`, `| ${totals.failed} | ${totals.flaky} | ${totals.passed} | ${totals.skipped} |`, ''];
    for (const failure of failures) {
      lines.push(`- ❌ ${clean(failure.label)} — ${clean(failure.details).substring(0, SUMMARY_MAX)}`);
    }
    for (const flaky of flakies) {
      lines.push(`- ⚠️ ${clean(flaky).substring(0, SUMMARY_MAX)}`);
    }
    lines.push('', 'Traces and screenshots: `playwright-diagnostics` artifact on this run.', '');
    appendFileSync(summaryPath, lines.join('\n'));
  } catch { /* summary is best-effort */ }
}

function clean(value) {
  return String(value).replace(/`/g, "'").replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
}
