import { readFileSync } from 'node:fs';

// Verifies that the "**جمع:**" summary line of docs/CHECKLIST.md matches the
// actual table rows (marker, status bucket and done-row ids). The checklist is
// the single source of truth for task status, so summary drift must fail CI
// instead of silently misreporting progress. Never throws: every problem is
// printed as an annotation and the process exits 1 on any mismatch.
const file = process.argv[2] ?? 'docs/CHECKLIST.md';
const toAscii = (value) => String(value).replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)));
const escape = (value) => String(value).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');

const errors = [];
let text;
try {
  text = readFileSync(file, 'utf8');
} catch (error) {
  console.log(`::error title=Checklist verification::Cannot read ${escape(file)}: ${escape(error.message)}`);
  process.exit(1);
}

const lines = text.split(/\r?\n/);
const rows = new Map();

for (let i = 0; i < lines.length; i++) {
  const marker = lines[i].match(/^\|\s*([☑☐])\s*(\d+)\s*\|/);
  if (!marker) continue;
  const id = Number(marker[2]);
  if (rows.has(id)) {
    errors.push(`row ${id} is duplicated (line ${i + 1})`);
    continue;
  }
  // Split on unescaped pipes only; escaped \x5c| stays inside its cell.
  const cells = lines[i].split(/(?<!\\)\|/);
  if (cells.length !== 9) {
    errors.push(`row ${id}: expected 7 table cells but found ${cells.length - 2} (line ${i + 1})`);
    continue;
  }
  rows.set(id, { marker: marker[1], status: cells[4].trim(), line: i + 1 });
}

if (rows.size === 0) errors.push('no numbered checklist rows were parsed');

// Status vocabularies (tolerant to the optional zero-width non-joiner in
// انجام‌نشده / انجام‌شده, strict about everything else).
const isVerify = (status) => /^نیاز به تأیید/.test(status);
const isUndone = (status) => /^انجام\S*نشده/.test(status);
const isPartial = (status) => /^ناقص/.test(status);
const isDone = (status) => /^انجام\S*شده/.test(status);

let open = 0;
let undone = 0;
let partial = 0;
let verify = 0;
let done = 0;
const doneIds = [];
const maxId = rows.size ? Math.max(...rows.keys()) : 0;

for (let id = 1; id <= maxId; id++) {
  const row = rows.get(id);
  if (!row) {
    errors.push(`row ${id} is missing (row numbers must be contiguous)`);
    continue;
  }
  if (row.marker === '☑') {
    done += 1;
    doneIds.push(id);
    if (!isDone(row.status)) errors.push(`row ${id}: marked done (☑) but status is "${row.status}"`);
    continue;
  }
  open += 1;
  // Order matters: انجام‌نشده (with the optional zero-width joiner) also
  // matches the permissive انجام\S*شده shape, so the open buckets come first.
  if (isVerify(row.status)) verify += 1;
  else if (isUndone(row.status)) undone += 1;
  else if (isPartial(row.status)) partial += 1;
  else if (isDone(row.status)) errors.push(`row ${id}: still ☐ but status says done ("${row.status}")`);
  else errors.push(`row ${id}: unrecognized status "${row.status}"`);
}

const summaryLine = lines.find((line) => line.startsWith('**جمع:**'));
if (!summaryLine) {
  errors.push('summary line starting with "**جمع:**" not found');
} else {
  const match = toAscii(summaryLine).match(
    /\*\*جمع:\*\*\s*(\d+)\s*کار باز\s*\((\d+)\s*\S+،\s*(\d+)\s*\S+،\s*(\d+)\s*نیاز به تأیید\)؛\s*(\d+)\s*ردیف\s*\(([^)]+)\)\s*انجام\S*شده/,
  );
  if (!match) {
    errors.push('summary line does not match the expected "**جمع:** N کار باز (…)؛ M ردیف (…) انجام‌شده" format');
  } else {
    const [, sOpen, sUndone, sPartial, sVerify, sDone, sIds] = match;
    const expect = (claim, actual, label) => {
      if (Number(claim) !== actual) errors.push(`${label}: summary says ${claim} but rows say ${actual}`);
    };
    expect(sOpen, open, 'open total');
    expect(sUndone, undone, 'انجام‌نشده count');
    expect(sPartial, partial, 'ناقص count');
    expect(sVerify, verify, 'نیاز به تأیید count');
    expect(sDone, done, 'done count');
    const claimedIds = (sIds.match(/\d+/g) ?? []).map(Number);
    if (claimedIds.join(',') !== doneIds.join(',')) {
      errors.push(`done row ids: summary says [${claimedIds.join(', ')}] but rows say [${doneIds.join(', ')}]`);
    }
  }
}

if (errors.length > 0) {
  for (const error of errors) console.log(`::error title=Checklist drift::${escape(error)}`);
  console.log(`Checklist verification FAILED with ${errors.length} problem(s) in ${file}.`);
  process.exit(1);
}

console.log(
  `Checklist verified: ${open} open (${undone} انجام‌نشده, ${partial} ناقص, ${verify} نیاز به تأیید), ${done} done (${doneIds.join(', ')}).`,
);
console.log(`::notice title=Checklist verified::${open} open / ${done} done rows match the summary line`);
