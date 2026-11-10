// the For-business cost case: every external figure from the sourced basis, the reader's own inputs, never a throw
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { DEFAULTS, BASIS_KEYS, WEEKS, MAX_PEOPLE, MAX_MINUTES, sourcesOf, over, fieldNumber, fromForm, shellCase } from '../src/shellcase.mjs';

const RAW = readFileSync(new URL('../data/basis.json', import.meta.url));
const BASIS = JSON.parse(RAW.toString('utf8'));
const base = (patch) => ({ ...BASIS, ...patch });
const r2 = (x) => Math.round(x * 100) / 100;

test('basis · vendored byte for byte from sjgant80-hub/sovereign-enterprise data/basis.json (git blob 8fe2e39)', () => {
  const blob = createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${RAW.length}\0`), RAW])).digest('hex');
  assert.equal(blob, '8fe2e392afe1be3c8d430225b0786984ba0854ef');
  for (const k of BASIS_KEYS) assert.match(BASIS[k].source, /^https:\/\//, k);
});

test('shellCase · the default case, every line from the sourced basis', () => {
  const r = shellCase(BASIS, {});
  const wage = BASIS.wageMedianHourly.value;
  const cpi = BASIS.cpi.value;
  assert.equal(r.ok, true);
  assert.deepEqual(r.inputs, DEFAULTS);
  const hours = DEFAULTS.people * DEFAULTS.minutesPerWeek / 60 * WEEKS;
  assert.equal(r.hoursPerYear, r2(hours));
  assert.equal(r.lines.timeNow, r2(hours * wage));
  assert.equal(r.lines.takenOff, r2(r2(hours * wage) * DEFAULTS.share));
  assert.equal(r.hoursBack, r2(hours * DEFAULTS.share));
  assert.deepEqual(r.perYear, { today: r.lines.timeNow, withShell: r2(r.lines.timeNow - r.lines.takenOff) });
  assert.deepEqual(r.over, { today: over(r.perYear.today, cpi, 3), withShell: over(r.perYear.withShell, cpi, 3) });
  assert.equal(r.savingPerYear, r2(r.perYear.today - r.perYear.withShell));
  assert.equal(r.savingOver, r2(r.over.today - r.over.withShell));
  // pinned against the basis as vendored, so a changed basis shows here and not silently on the page
  assert.deepEqual([r.hoursPerYear, r.lines.timeNow, r.lines.takenOff, r.savingPerYear, r.over.today, r.savingOver], [173.33, 3409.47, 1704.74, 1704.74, 10548.77, 5274.4]);
});

test('shellCase · the figures move with the basis and the inputs, not with anything typed', () => {
  const dear = shellCase(base({ wageMedianHourly: { ...BASIS.wageMedianHourly, value: 30 } }), { people: 3, minutesPerWeek: 60, share: 1, years: 1 });
  assert.equal(dear.lines.timeNow, 3 * 52 * 30);
  assert.equal(dear.perYear.withShell, 0);
  const flat = shellCase(base({ cpi: { ...BASIS.cpi, value: 0 } }), { years: 4 });
  assert.equal(flat.over.today, r2(flat.perYear.today * 4));
  const half = shellCase(BASIS, { people: 20 });
  assert.equal(half.hoursPerYear, r2(20 * DEFAULTS.minutesPerWeek / 60 * WEEKS));
  assert.equal(shellCase(BASIS, { minutesPerWeek: 0 }).savingPerYear, 0);
});

test('shellCase · boundaries hold at both ends of every input', () => {
  for (const ok of [{ people: 0 }, { people: MAX_PEOPLE }, { minutesPerWeek: 0 }, { minutesPerWeek: MAX_MINUTES }, { share: 0 }, { share: 1 }, { years: 1 }, { years: 10 }]) {
    assert.equal(shellCase(BASIS, ok).ok, true, JSON.stringify(ok));
  }
  assert.equal(shellCase(BASIS, { share: 0 }).savingPerYear, 0);
  assert.equal(shellCase(BASIS, { share: 1 }).perYear.withShell, 0);
  assert.equal(shellCase(BASIS, { years: 1 }).over.today, shellCase(BASIS, {}).perYear.today);
  assert.equal(shellCase(BASIS, { people: 0 }).lines.timeNow, 0);
});

test('shellCase · each bad input refused with its reason', () => {
  const why = (i) => shellCase(BASIS, i).why;
  for (const people of [-1, 2.5, '10', MAX_PEOPLE + 1, NaN]) assert.equal(why({ people }), 'people: a whole number from 0 to 1,000,000', String(people));
  for (const minutesPerWeek of [-1, MAX_MINUTES + 0.5, '20', Infinity, NaN]) assert.equal(why({ minutesPerWeek }), 'minutes a week: 0 to 10,080', String(minutesPerWeek));
  for (const share of [-0.1, 1.01, '0.5', null]) assert.equal(why({ share }), 'the share of that time taken off: 0 to 1', String(share));
  for (const years of [0, 11, 2.5, '3']) assert.equal(why({ years }), 'years: 1 to 10', String(years));
  assert.equal(shellCase(BASIS, { people: 5 }).inputs.people, 5);
  assert.equal(shellCase(BASIS, null).ok, true);
});

test('shellCase · refuses a basis missing or garbling any figure it reads', () => {
  const refused = { ok: false, why: 'a sourced basis with every figure the case reads' };
  assert.deepEqual(shellCase(null, {}), refused);
  assert.deepEqual(shellCase({}, {}), refused);
  for (const k of BASIS_KEYS) { const b = { ...BASIS }; delete b[k]; assert.deepEqual(shellCase(b, {}), refused, k); }
  assert.deepEqual(shellCase(base({ cpi: { value: -0.1 } }), {}), refused);
  assert.deepEqual(shellCase(base({ cpi: { value: '0.03' } }), {}), refused);
  assert.deepEqual(shellCase(base({ wageMedianHourly: { value: Infinity } }), {}), refused);
  assert.deepEqual(shellCase(base({ wageMedianHourly: { value: 0 } }), {}).ok, true);
  assert.deepEqual(shellCase(BASIS, { get people() { throw new Error('toxic'); } }), { ok: false, why: 'the inputs could not be read' });
});

test('over · CPI on every year after the first, compounding', () => {
  assert.equal(over(100, 0.1, 1), 100);
  assert.equal(over(100, 0.1, 2), 210);
  assert.equal(over(100, 0.1, 3), 331);
  assert.equal(over(100, 0, 4), 400);
  assert.equal(over(100, 0.1, 0), 0);
});

test('sourcesOf · every figure the case reads, with what it is and where it came from', () => {
  const s = sourcesOf(BASIS);
  assert.deepEqual(s.map((x) => x.key), [...BASIS_KEYS]);
  assert.equal(s[0].what, BASIS.wageMedianHourly.what);
  assert.equal(s[1].source, BASIS.cpi.source);
  assert.deepEqual(sourcesOf(base({ cpi: { product: 'P', source: 'S' } }))[1], { key: 'cpi', what: 'P', source: 'S' });
  assert.deepEqual(sourcesOf(null), []);
  assert.deepEqual(sourcesOf({}), []);
});

test('fieldNumber / fromForm · the four boxes as typed; a blank box is refused by name, never read as zero', () => {
  assert.equal(fieldNumber('12'), 12);
  assert.equal(fieldNumber(' 2.5 '), 2.5);
  assert.equal(fieldNumber('0'), 0);
  assert.ok(Number.isNaN(fieldNumber('')));
  assert.ok(Number.isNaN(fieldNumber('   ')));
  assert.ok(Number.isNaN(fieldNumber('ten')));
  assert.ok(Number.isNaN(fieldNumber(12)));
  assert.ok(Number.isNaN(fieldNumber(undefined)));
  assert.deepEqual(fromForm({ people: '25', minutesPerWeek: '30', percent: '40', years: '5' }), { people: 25, minutesPerWeek: 30, share: 0.4, years: 5 });
  assert.equal(shellCase(BASIS, fromForm({ people: '10', minutesPerWeek: '20', percent: '50', years: '3' })).savingOver, shellCase(BASIS, {}).savingOver);
  assert.equal(shellCase(BASIS, fromForm({ people: '', minutesPerWeek: '20', percent: '50', years: '3' })).why, 'people: a whole number from 0 to 1,000,000');
  assert.equal(shellCase(BASIS, fromForm({ people: '10', minutesPerWeek: '20', percent: '150', years: '3' })).why, 'the share of that time taken off: 0 to 1');
  const none = fromForm(null);
  for (const k of ['people', 'minutesPerWeek', 'share', 'years']) assert.ok(Number.isNaN(none[k]), k);
  const toxic = fromForm({ get people() { throw new Error('toxic'); } });
  for (const k of ['people', 'minutesPerWeek', 'share', 'years']) assert.ok(Number.isNaN(toxic[k]), k);
});
