import { readFileSync } from 'node:fs';

// Keep useful diagnostics visible in GitHub check annotations even if artifacts cannot
// be fetched. Do not print request headers, tokens, test stdout or full browser traces.
const path = process.argv[2];
let report;
try { report = JSON.parse(readFileSync(path, 'utf8')); }
catch { console.log('No Playwright JSON result is available.'); process.exit(0); }
const escape = (value) => String(value).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
function walk(suite, parent = '') {
  const prefix = [parent, suite.title].filter(Boolean).join(' › ');
  for (const spec of suite.specs ?? []) {
    for (const test of spec.tests ?? []) {
      const failed = (test.results ?? []).some(result => ['failed', 'timedOut', 'interrupted'].includes(result.status));
      if (failed) console.log(`::error title=Playwright failure::${escape(`${spec.file ?? suite.file ?? ''}: ${prefix} › ${spec.title} [${test.projectName ?? ''}]`)}`);
    }
  }
  for (const child of suite.suites ?? []) walk(child, prefix);
}
for (const suite of report.suites ?? []) walk(suite);
