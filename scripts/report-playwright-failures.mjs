import { readFileSync } from 'node:fs';

// Keep useful diagnostics visible in GitHub check annotations even if artifacts cannot
// be fetched. Do not print request headers, tokens, test stdout or full browser traces.
// A bounded, token-redacted excerpt of the Playwright error message is included so a
// failure can be diagnosed from the check annotation alone.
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
      if (failed) {
        const output = (test.results ?? []).flatMap(result => result.stdout ?? []).map(entry => entry.text ?? '').join('\n');
        const axeIds = output.includes('axe violations')
          ? [...new Set([...output.matchAll(/"id":\s*"([a-z0-9-]+)"/g)].map(match => match[1]))] : [];
        // The test emits only sanitized tags and computed colour values in this marker.
        const contrast = [...new Set([...output.matchAll(/AXE_CONTRAST:([a-z0-9-]+,(?:#[a-f0-9]{3,8}|unknown),(?:#[a-f0-9]{3,8}|unknown),[0-9.]+)/gi)].map(match => match[1]))];
        const contexts = [...output.matchAll(/TYPOGRAPHY_CONTEXT:(\/[a-z-]*|\/),(light|dark)/g)].map(match => `${match[1]} (${match[2]})`);
        const contract = [...output.matchAll(/COPY_CONTRACT:([a-z-]+),([0-9]+)/g)].map(match => `${match[1]}=${match[2]}`);
        const loanStages = [...output.matchAll(/LOAN_STAGE:([a-z0-9-]+)/g)].map(match => match[1]);
        // Only surface the failing source line, never the error text or browser data.
        const locations = (test.results ?? []).flatMap(result => result.errors ?? []).map(error => {
          const match = String(error.stack ?? error.message ?? '').match(/(?:^|\/)e2e\/[a-z0-9.-]+\.spec\.ts:(\d+):(\d+)/i);
          return match ? `${match[1]}:${match[2]}` : null;
        }).filter(Boolean);
        // Bounded, redacted error excerpt: precise enough to debug from annotations,
        // never long enough to leak a token or dump a whole trace.
        const errExcerpt = (test.results ?? []).flatMap(r => r.errors ?? []).map(e => String(e.message ?? ''))
          .join(' || ')
          .replace(/e30\.[A-Za-z0-9_-]+/g, 'e30.[redacted]')
          .replace(/\s+/g, ' ')
          .substring(0, 600);
        const details = `${locations.length ? `; source line: ${locations[0]}` : ''}${errExcerpt ? `; err: ${errExcerpt}` : ''}${contexts.length ? `; last typography route: ${contexts.at(-1)}` : ''}${axeIds.length ? `; axe rules: ${axeIds.join(', ')}` : ''}${contrast.length ? `; contrast (tag, foreground, background, ratio): ${contrast.slice(0, 10).join(' | ')}` : ''}${contract.length ? `; contract stages: ${contract.join(', ')}` : ''}${loanStages.length ? `; last loan stage: ${loanStages.at(-1)}` : ''}`;
        console.log(`::error title=Playwright failure::${escape(`${spec.file ?? suite.file ?? ''}: ${prefix} › ${spec.title} [${test.projectName ?? ''}]${details}`)}`);
      }
    }
  }
  for (const child of suite.suites ?? []) walk(child, prefix);
}
for (const suite of report.suites ?? []) walk(suite);
