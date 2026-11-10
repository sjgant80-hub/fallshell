#!/usr/bin/env node
// tools/receipt.mjs — the gate's receipt, and the only source of the gate numbers the page shows.
//
// It runs the whole test suite, then witness (pinned at v0.6) over every kernel with that kernel's own tests, then the
// witness fuzz battery over every function the page calls from the two kernels written for this repo.
//   --write  saves receipts/gate.json
//   --check  (CI, on GitHub's runner) re-derives the receipt and fails when it differs from the committed copy, when a
//            test fails, when a mutant survives without a written reason in witness.baseline.json, when a run was capped
//            or mutated nothing, or when a fuzzed function throws.
// The receipt holds only what is deterministic (counts, hashes, reasons), never a time, so CI and a laptop agree.
//
//   node tools/receipt.mjs --witness <path/to/witness.mjs> --write | --check
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const KERNELS = [
  { file: 'src/shell.mjs', test: 'test/shell.test.mjs', what: 'the tool list, the one order every control shares, the frame guard, the side panel tally and history, the autopilot handlers' },
  { file: 'foldkit.js', test: 'test/foldkit.test.mjs', what: 'the side panel: bands, ops, questions, the fingerprint (vendored unchanged from its canonical source)' },
  { file: 'src/shellcase.mjs', test: 'test/shellcase.test.mjs', what: 'the For-business cost case, from the sourced basis and the inputs the reader types' },
  { file: 'src/framing.mjs', test: 'test/framing.test.mjs', what: 'the judgement in the CI tool check: will a listed tool page let the shell show it in a frame' },
];
export const FUZZ = [
  ['src/shell.mjs', ['matches', 'categoriesOf', 'visible', 'groups', 'quickPick', 'toolByUrl', 'keep', 'recent', 'escapeHtml', 'suggestNext', 'flagText', 'snapshot']],
  ['src/shellcase.mjs', ['shellCase', 'sourcesOf', 'over', 'fieldNumber', 'fromForm']],
  ['src/framing.mjs', ['originOf', 'frameAncestors', 'sourceAllows', 'framing']],
];
const OUT = 'receipts/gate.json';
const CAP = 500;

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const val = (n) => { const i = args.indexOf(n); return i === -1 ? undefined : args[i + 1]; };
const witnessPath = val('--witness');
if (!witnessPath || (flag('--write') === flag('--check'))) {
  console.error('usage: node tools/receipt.mjs --witness <path/to/witness.mjs> --write | --check');
  process.exit(2);
}

const lf = (s) => s.replace(/\r\n/g, '\n');
const sha256 = (file) => createHash('sha256').update(lf(readFileSync(file, 'utf8'))).digest('hex');

function tap(files) {
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...files], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const n = (k) => { const m = (r.stdout || '').match(new RegExp('^# ' + k + ' (\\d+)$', 'm')); return m ? Number(m[1]) : -1; };
  return { tests: n('tests'), pass: n('pass'), fail: n('fail'), status: r.status };
}

function mutate(k) {
  const r = spawnSync(process.execPath, [witnessPath, 'mutate', k.file, '--cap', String(CAP), '--test', process.execPath, '--test', k.test],
    { encoding: 'utf8', maxBuffer: 1 << 26 });
  let j;
  try { j = JSON.parse(r.stdout); } catch { throw new Error(`witness printed no verdict for ${k.file}:\n${r.stderr}`); }
  return j;
}

const witnessDir = dirname(resolve(witnessPath));
const commit = spawnSync('git', ['-C', witnessDir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
const tag = spawnSync('git', ['-C', witnessDir, 'describe', '--tags', '--exact-match'], { encoding: 'utf8' }).stdout.trim();

const testFiles = readdirSync('test').filter((f) => f.endsWith('.test.mjs')).sort().map((f) => 'test/' + f);
const suite = tap(testFiles);

const kernels = [];
for (const k of KERNELS) {
  const own = tap([k.test]);
  const w = mutate(k);
  kernels.push({
    file: k.file, what: k.what, sha256: sha256(k.file), test: k.test, tests: own.pass,
    mutants: w.total, killed: w.killed,
    survived: (w.survived || []).map((s) => ({ line: s.line, mutation: s.mutation, snippet: s.snippet })),
    baselined: (w.ignored || []).map((s) => ({ line: s.line, mutation: s.mutation, snippet: s.snippet, reason: s.reason })),
    refusedExemptions: (w.rejectedExemptions || []).length,
    capped: w.capped, noMutants: Boolean(w.noMutants), baselineFailed: Boolean(w.baselineFailed), clean: w.clean === true,
  });
}

const wmod = await import(pathToFileURL(resolve(witnessPath)).href);
const fuzz = [];
for (const [file, names] of FUZZ) {
  const mod = await import(pathToFileURL(resolve(file)).href);
  for (const name of names) {
    const r = await wmod.fuzz(mod[name]);
    fuzz.push({ target: `${file}:${name}`, inputs: wmod.hostileInputs().length, throwsOn: r.throwsOn.map((t) => t.input) });
  }
}

const problems = [];
if (suite.fail !== 0 || suite.pass < 1 || suite.status !== 0) problems.push(`the test suite is not green (pass ${suite.pass}, fail ${suite.fail})`);
for (const k of kernels) {
  if (!k.clean) problems.push(`${k.file}: witness is not clean (${k.survived.length} survived${k.noMutants ? ', nothing mutated' : ''}${k.baselineFailed ? ', red baseline' : ''})`);
  if (k.capped) problems.push(`${k.file}: the run was capped at ${CAP}; raise the cap so every mutant is judged`);
  if (k.refusedExemptions) problems.push(`${k.file}: ${k.refusedExemptions} baseline entr(y/ies) refused for want of a reason`);
  if (k.tests < 1) problems.push(`${k.file}: its own tests did not run`);
}
for (const f of fuzz) if (f.throwsOn.length) problems.push(`${f.target} throws on: ${f.throwsOn.join(', ')}`);

const receipt = {
  about: 'Re-derived by tools/receipt.mjs on every push, on GitHub\'s runner; CI fails if this file differs from what it derives. The page reads every gate number it shows from here.',
  witness: { repo: 'sjgant80-hub/witness', tag: tag || null, commit },
  suite: { files: testFiles.length, tests: suite.tests, pass: suite.pass, fail: suite.fail },
  kernels,
  fuzz,
  totals: {
    kernels: kernels.length,
    mutants: kernels.reduce((a, k) => a + k.mutants, 0),
    killed: kernels.reduce((a, k) => a + k.killed, 0),
    baselined: kernels.reduce((a, k) => a + k.baselined.length, 0),
    survived: kernels.reduce((a, k) => a + k.survived.length, 0),
    fuzzed: fuzz.length,
    fuzzThrows: fuzz.filter((f) => f.throwsOn.length).length,
  },
  clean: problems.length === 0,
};
const text = JSON.stringify(receipt, null, 2) + '\n';

for (const p of problems) console.error('✗ ' + p);
if (flag('--write')) {
  mkdirSync('receipts', { recursive: true });
  writeFileSync(OUT, text);
  console.log(`wrote ${OUT}: ${receipt.suite.pass} tests pass; witness ${receipt.totals.killed}/${receipt.totals.mutants} killed, ${receipt.totals.baselined} baselined with reasons, ${receipt.totals.survived} survived; ${receipt.totals.fuzzed} functions fuzzed, ${receipt.totals.fuzzThrows} throw`);
  process.exit(problems.length ? 1 : 0);
}
let committed = '';
try { committed = lf(readFileSync(OUT, 'utf8')); } catch { /* missing */ }
if (committed !== text) {
  console.error(`✗ ${OUT} differs from what this run derives. Derived:\n${text}`);
  process.exit(1);
}
if (problems.length) process.exit(1);
console.log(`receipt re-derived and identical: ${receipt.suite.pass} tests pass; witness ${receipt.totals.killed}/${receipt.totals.mutants} killed, ${receipt.totals.baselined} baselined with reasons, 0 survived; ${receipt.totals.fuzzed} functions fuzzed, none throw`);
