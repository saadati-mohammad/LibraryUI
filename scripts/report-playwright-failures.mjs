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
      if (failed) {
        const output = (test.results ?? []).flatMap(result => result.stdout ?? []).map(entry => entry.text ?? '').join('\n');
        const axeIds = output.includes('axe violations')
          ? [...new Set([...output.matchAll(/"id":\s*"([a-z0-9-]+)"/g)].map(match => match[1]))] : [];
        // Only emit CSS class tokens (not HTML, text, IDs, attributes, or selectors)
        // to avoid leaking test data or credentials into public check annotations.
        const classes = new Set();
        if (axeIds.length) {
          const start = output.indexOf('[', output.indexOf('axe violations'));
          try {
            const violations = JSON.parse(output.slice(start));
            for (const violation of violations) for (const node of violation.nodes ?? []) {
              for (const target of node.target ?? []) {
                if (typeof target !== 'string') continue;
                for (const match of target.matchAll(/\.([A-Za-z][A-Za-z0-9_-]{0,60})/g)) classes.add(match[1]);
              }
            }
          } catch { /* A missing or incomplete result must not mask the failure. */ }
        }
        const details = axeIds.length ? `; axe rules: ${axeIds.join(', ')}; CSS classes: ${[...classes].slice(0, 30).join(', ') || '(none)'}` : '';
        console.log(`::error title=Playwright failure::${escape(`${spec.file ?? suite.file ?? ''}: ${prefix} › ${spec.title} [${test.projectName ?? ''}]${details}`)}`);
      }
    }
  }
  for (const child of suite.suites ?? []) walk(child, prefix);
}
for (const suite of report.suites ?? []) walk(suite);
