import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Turns the CI build job's tool output (eslint JSON, tsc logs, the unit-test
// log, the production build log) into GitHub ::error annotations so
// lint/typecheck/unit/build failures are visible in the check UI without
// downloading artifacts, and appends the same list to the job step summary.
// Emits only file, line and message; never prints raw environment or
// credentials. Never throws: parsing problems are ignored per section.
const dir = process.argv[2] ?? 'ci-logs';
const MAX_ANNOTATIONS = 40;

const escape = (value) => String(value).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const relative = (file) => String(file).replace(/^.*?LibraryUI[\\/]/, '').replace(/\\/g, '/');

let emitted = 0;
const seen = new Set();
const collected = [];
function emit(file, line, title, message) {
  const key = `${file}:${line}:${message}`;
  if (seen.has(key) || emitted >= MAX_ANNOTATIONS) return;
  seen.add(key);
  emitted += 1;
  collected.push({ file: relative(file), line, title, message });
  console.log(`::error file=${relative(file)},line=${line},title=${escape(title)}::${escape(message)}`);
}
function emitGlobal(title, message) {
  const key = `::${title}:${message}`;
  if (seen.has(key) || emitted >= MAX_ANNOTATIONS) return;
  seen.add(key);
  emitted += 1;
  collected.push({ file: null, line: null, title, message });
  console.log(`::error title=${escape(title)}::${escape(message)}`);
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
const rawUnitText = readIfExists('unit.log');
// Strip ANSI colours first: vitest colourises `AssertionError:` etc., which
// otherwise defeats the line patterns below and collapses to the generic hint.
const unitText = rawUnitText ? rawUnitText.replace(/\u001b\[[0-9;]*m/g, '') : null;
if (unitText) {
  let currentFile = null;
  let pendingMessage = null;
  let unitFailures = 0;
  for (const line of unitText.split('\n')) {
    const specFile = line.match(/(src\/[^\s:()'"]+\.spec\.ts)/);
    if (specFile && !line.trimStart().startsWith('at ')) currentFile = specFile[1];
    const message = line.match(/^\s*(?:→|[A-Za-z]+Error:|AssertionError:|TypeError:|RangeError:)\s*(.+)$/)
      ?? line.match(/^\s*×\s+(.+)$/);
    if (message) pendingMessage = message[1].trim().substring(0, 300);
    const failHeader = line.match(/^\s*FAIL\s+((?:src|e2e)\/[^\s>]+\.spec\.ts)\s*(?:>\s*(.+))?$/);
    if (failHeader && !pendingMessage) {
      pendingMessage = failHeader[2] ? `FAIL: ${failHeader[2]}` : 'test file failed';
      currentFile = failHeader[1];
    }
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
    // Failure without a parseable frame: surface a file-level marker AND the
    // raw tail of the log inside the annotation, so the actual vitest output
    // (load errors, hook failures) is readable without downloading artifacts.
    const header = unitText.match(/((?:src|e2e)\/[^\s:()'"]+\.spec\.ts)/);
    const tail = unitText
      .split('\n')
      .filter((l) => l.trim())
      .slice(-25)
      .join('\n')
      .slice(0, 3500);
    if (header) emit(header[1], 1, 'Unit test', `Failed — raw unit.log tail follows.\n${tail}`);
  }
}

// 4) Production build log (Angular/esbuild): `✘ [ERROR] NGxxxx: message`
//    followed within a few lines by the `path:line:col` location, plus the
//    classic `path(line,col): error TSxxxx:` shape for compiler output.
const buildText = readIfExists('build.log');
if (buildText) {
  const lines = buildText.split('\n');
  let buildErrorsParsed = 0;
  for (let i = 0; i < lines.length; i++) {
    const classic = lines[i].match(/^(.*?)\((\d+),(\d+)\): error (TS\d+): (.+)$/);
    if (classic) {
      emit(classic[1], Number(classic[2]), classic[4], classic[5]);
      buildErrorsParsed += 1;
      continue;
    }
    const esbuild = lines[i].match(/^\s*(?:✘\s*)?\[ERROR\]\s+((?:NG|TS)\d+):\s*(.+)$/);
    if (!esbuild) continue;
    const code = esbuild[1];
    const message = esbuild[2].replace(/\s*\[plugin [^\]]+\]\s*$/, '').trim().substring(0, 300);
    let location = null;
    for (let j = i + 1; j < Math.min(i + 9, lines.length); j++) {
      const found = lines[j].match(/^\s+(?:at\s+)?((?:src|e2e|scripts)\/[^:\s]+):(\d+):(\d+)\s*$/);
      if (found) {
        location = { file: found[1], line: Number(found[2]) };
        break;
      }
    }
    if (location) emit(location.file, location.line, `Build (${code})`, message);
    else emitGlobal(`Build (${code})`, `${message} — see build.log in the ci-tool-logs artifact.`);
    buildErrorsParsed += 1;
  }
  if (buildErrorsParsed === 0 && /(?:✘\s*\[ERROR\]|build failed|error during build|Application bundle generation failed)/i.test(buildText)) {
    emitGlobal('Production build', 'Build failed — see build.log in the ci-tool-logs artifact.');
  }
}

if (emitted > 0) {
  console.log(`::notice title=CI failure annotations::${emitted} annotation(s) generated from ${dir}`);
}

// Same list on the job's step summary page so failures are readable without
// opening the raw log or downloading the artifact.
const summaryPath = process.env['GITHUB_STEP_SUMMARY'];
if (summaryPath && collected.length > 0) {
  try {
    const lines = ['### CI failure annotations', ''];
    for (const entry of collected.slice(0, 40)) {
      const where = entry.file ? `\`${entry.file}${entry.line ? `:${entry.line}` : ''}\`` : '(build)';
      const text = String(entry.message).replace(/`/g, "'").replace(/\s+/g, ' ').substring(0, 240);
      lines.push(`- ${where} — **${entry.title}**: ${text}`);
    }
    lines.push('', 'Raw tool output: `ci-tool-logs` artifact on this run.', '');
    appendFileSync(summaryPath, lines.join('\n'));
  } catch { /* summary is best-effort */ }
}
process.exit(0);
