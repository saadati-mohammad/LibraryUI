import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Turns the CI build job's tool output (eslint JSON, tsc logs, the unit-test
// log) into GitHub ::error annotations so lint/typecheck/unit failures are
// visible in the check UI without downloading artifacts. Emits only file,
// line and message; never prints raw environment or credentials.
const dir = process.argv[2] ?? 'ci-logs';
const MAX_ANNOTATIONS = 40;

const escape = (value) => String(value).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const relative = (file) => String(file).replace(/^.*?LibraryUI[\\/]/, '').replace(/\\/g, '/');

let emitted = 0;
const seen = new Set();
function emit(file, line, title, message) {
  const key = `${file}:${line}:${message}`;
  if (seen.has(key) || emitted >= MAX_ANNOTATIONS) return;
  seen.add(key);
  emitted += 1;
  console.log(`::error file=${relative(file)},line=${line},title=${escape(title)}::${escape(message)}`);
}

function readIfExists(name) {
  const path = join(dir, name);
  return existsSync(path) ? readFileSync(path, 'utf8') : null;
}

// 1) ESLint JSON report (produced by the annotate step).
const eslintText = readIfExists('eslint.json');
if (eslintText) {
  try {
    for (const file of JSON.parse(eslintText)) {
      for (const message of file.messages ?? []) {
        if (message.severity !== 2) continue;
        const rule = message.ruleId ? ` (${message.ruleId})` : '';
        emit(file.filePath, message.line ?? 1, 'ESLint', `${message.message}${rule}`);
      }
    }
  } catch { /* not JSON — ignore */ }
}

// 2) tsc logs: `path(line,col): error TSxxxx: message`.
for (const name of ['tsc.log', 'tsc-e2e.log']) {
  const text = readIfExists(name);
  if (!text) continue;
  for (const line of text.split('\n')) {
    const match = line.match(/^(.*?)\((\d+),(\d+)\): error (TS\d+): (.+)$/);
    if (match) emit(match[1], Number(match[2]), match[4], match[5]);
  }
}

// 3) Unit-test log (vitest via `ng test`): track the current spec file from
//    header/stack lines and attach the nearest error message.
const unitText = readIfExists('unit.log');
if (unitText) {
  let currentFile = null;
  let pendingMessage = null;
  let unitFailures = 0;
  for (const line of unitText.split('\n')) {
    const specFile = line.match(/(src\/[^\s:()'"]+\.spec\.ts)/);
    if (specFile && !line.trimStart().startsWith('at ')) currentFile = specFile[1];
    const message = line.match(/^\s*(?:→|Error:|AssertionError:|TypeError:|RangeError:)\s*(.+)$/)
      ?? line.match(/^\s*×\s+(.+)$/);
    if (message) pendingMessage = message[1].trim().substring(0, 300);
    const stackFrame = line.match(/\(?((?:src|e2e)\/[^\s():]+\.spec\.ts):(\d+)(?::\d+)?\)?/);
    if (stackFrame && pendingMessage) {
      emit(stackFrame[1], Number(stackFrame[2]), 'Unit test', pendingMessage);
      unitFailures += 1;
    } else if (/^\s*(?:FAIL|×)\s/.test(line) && currentFile && pendingMessage) {
      emit(currentFile, 1, 'Unit test', pendingMessage);
      unitFailures += 1;
    }
  }
  if (unitFailures === 0 && /(?:failed|FAIL)/.test(unitText)) {
    // Failure without a parseable frame: still surface a file-level marker.
    const header = unitText.match(/((?:src|e2e)\/[^\s:()'"]+\.spec\.ts)/);
    if (header) emit(header[1], 1, 'Unit test', 'Failed — see the unit.log artifact for details.');
  }
}

if (emitted > 0) {
  console.log(`::notice title=CI failure annotations::${emitted} annotation(s) generated from ${dir}`);
}
process.exit(0);
