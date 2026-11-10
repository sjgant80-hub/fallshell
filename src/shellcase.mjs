// src/shellcase.mjs — the cost case on the "For business" part of the page: what the time a team spends getting to its
// web tools costs today, and what it costs if the shell takes a share of that time off. Every external figure is read
// from the vendored, sourced basis (data/basis.json, byte for byte from sjgant80-hub/sovereign-enterprise); the
// people, the minutes and the share are the reader's own. Floors, never top ends: staff time at the UK median hourly
// wage with no on-costs added; CPI applied to every later year. The shell itself has no licence fee (MIT) and no
// server, so nothing is added for running it. No price of ours appears here; there is no sourced price for a paid
// launcher or portal in the basis, so there is no comparison against one.
// Pure, total, deterministic: garbage in gives { ok: false, why }, never a throw.

export const DEFAULTS = Object.freeze({ people: 10, minutesPerWeek: 20, share: 0.5, years: 3 });
export const BASIS_KEYS = Object.freeze(['wageMedianHourly', 'cpi']);
export const WEEKS = 52;          // weeks in a year: the same count the estate's other cost cases use
export const MAX_PEOPLE = 1000000;
export const MAX_MINUTES = 10080; // the minutes in a week

const isNum = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
const r2 = (x) => Math.round(x * 100) / 100;

/** the basis entries the case reads, each a sourced number; null when one is missing or unreadable */
function figures(basis) {
  const b = basis || {};
  const f = (k) => b[k] || {};
  const out = { wage: f('wageMedianHourly').value, cpi: f('cpi').value };
  return Object.values(out).every(isNum) ? out : null;
}

/** where each figure came from, for the page to list beside the numbers */
export function sourcesOf(basis) {
  try { return BASIS_KEYS.map((k) => ({ key: k, what: basis[k].what || basis[k].product, source: basis[k].source })); } catch { return []; }
}

/** a yearly cost carried over `years`, rising by CPI each year after the first */
export function over(perYear, cpi, years) {
  let total = 0;
  let factor = 1;
  for (let y = 0; y < years; y++) { total += perYear * factor; factor *= 1 + cpi; }
  return r2(total);
}

/** a typed number: the field's text as a number, or NaN when it is blank or not text, so the case refuses it by name */
export function fieldNumber(text) {
  try { return typeof text === 'string' && text.trim() !== '' ? Number(text) : NaN; } catch { return NaN; }
}

/** the page's four boxes (text, as typed) to the case's input; the share is typed as a percentage */
export function fromForm(raw) {
  try {
    const r = raw || {};
    return { people: fieldNumber(r.people), minutesPerWeek: fieldNumber(r.minutesPerWeek), share: fieldNumber(r.percent) / 100, years: fieldNumber(r.years) };
  } catch { return { people: NaN, minutesPerWeek: NaN, share: NaN, years: NaN }; }
}

/** the case. input (all optional, defaults above): people, minutesPerWeek (each person), share (0 to 1), years */
export function shellCase(basis, input) {
  try {
    const f = figures(basis);
    if (!f) return { ok: false, why: 'a sourced basis with every figure the case reads' };
    const i = { ...DEFAULTS, ...(input || {}) };
    if (!Number.isInteger(i.people) || i.people < 0 || i.people > MAX_PEOPLE) return { ok: false, why: 'people: a whole number from 0 to 1,000,000' };
    if (!isNum(i.minutesPerWeek) || i.minutesPerWeek > MAX_MINUTES) return { ok: false, why: 'minutes a week: 0 to 10,080' };
    if (!isNum(i.share) || i.share > 1) return { ok: false, why: 'the share of that time taken off: 0 to 1' };
    if (!Number.isInteger(i.years) || i.years < 1 || i.years > 10) return { ok: false, why: 'years: 1 to 10' };
    const hours = i.people * i.minutesPerWeek / 60 * WEEKS;           // hours a year the team spends getting to its tools
    const timeNow = r2(hours * f.wage);                                // what that time costs, a year
    const takenOff = r2(timeNow * i.share);                            // the share the shell takes off (the reader's estimate)
    const perYear = { today: timeNow, withShell: r2(timeNow - takenOff) };
    const total = { today: over(perYear.today, f.cpi, i.years), withShell: over(perYear.withShell, f.cpi, i.years) };
    return {
      ok: true, inputs: i, hoursPerYear: r2(hours), hoursBack: r2(hours * i.share), lines: { timeNow, takenOff }, perYear, over: total,
      savingPerYear: r2(perYear.today - perYear.withShell), savingOver: r2(total.today - total.withShell),
    };
  } catch { return { ok: false, why: 'the inputs could not be read' }; }
}

export default { DEFAULTS, BASIS_KEYS, WEEKS, MAX_PEOPLE, MAX_MINUTES, sourcesOf, over, fieldNumber, fromForm, shellCase };
