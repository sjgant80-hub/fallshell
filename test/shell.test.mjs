// the launcher's logic: one order for every control, a guard in front of the frame, three autopilot handlers, no throw
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  HOME, TOOLS, RINGS, matches, categoriesOf, visible, groups, quickPick, toolByUrl, keep, recent, escapeHtml, suggestNext, flagText, snapshot,
} from '../src/shell.mjs';
import { SPINE, KAPPA_BANDS } from '../foldkit.js';

// a fixture with more than nine tools, two categories interleaved, so order and the ninth/tenth boundaries are visible
const T = (category, name, desc = '') => ({ category, name, desc, url: `https://x.test/${name}/` });
const MANY = [
  T('B', 'b1', 'alpha'), T('A', 'a1', 'beta'), T('B', 'b2'), T('A', 'a2'), T('B', 'b3'), T('A', 'a3'),
  T('B', 'b4'), T('A', 'a4'), T('B', 'b5'), T('A', 'a5'), T('B', 'b6'),
];
const names = (ts) => ts.map((t) => t.name);

test('TOOLS · every entry is an estate page built from its repo name, frozen', () => {
  assert.equal(HOME, 'https://sjgant80-hub.github.io/');
  assert.ok(TOOLS.length > 0);
  for (const t of TOOLS) {
    assert.equal(t.url, HOME + t.repo + '/');
    assert.match(t.repo, /^[a-z0-9-]+$/);
    for (const k of ['category', 'name', 'desc']) assert.equal(typeof t[k], 'string', k);
    assert.ok(Object.isFrozen(t));
  }
  assert.ok(Object.isFrozen(TOOLS));
  assert.equal(new Set(TOOLS.map((t) => t.url)).size, TOOLS.length, 'no tool listed twice');
});

test('matches · name, description or category, any case; empty or blank query matches everything', () => {
  const t = T('Signal', 'FallSignature', 'Ed25519 content signing');
  assert.equal(matches(t, ''), true);
  assert.equal(matches(t, '   '), true);
  assert.equal(matches(t, undefined), true);
  assert.equal(matches(t, 'fallsig'), true);
  assert.equal(matches(t, 'ED25519'), true);
  assert.equal(matches(t, 'signal'), true);
  assert.equal(matches(t, '  content '), true);
  assert.equal(matches(t, 'mirror'), false);
  assert.equal(matches(null, 'x'), false);
  assert.equal(matches({ name: 5, desc: null, category: {} }, 'x'), false);
});

test('categoriesOf · first-appearance order, no blanks, no repeats', () => {
  assert.deepEqual(categoriesOf(MANY), ['B', 'A']);
  assert.deepEqual(categoriesOf([{ name: 'x' }]), []);
  assert.deepEqual(categoriesOf([{ category: '' }, null, 7, { category: 'Z' }, { category: 'Z' }]), ['Z']);
  assert.deepEqual(categoriesOf('nope'), []);
  assert.deepEqual(categoriesOf([{ get category() { throw new Error('toxic'); } }]), []);
});

test('visible · grouped by category in first-appearance order, list order kept inside, filtered by one matcher', () => {
  assert.deepEqual(names(visible(MANY, '')), ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'a1', 'a2', 'a3', 'a4', 'a5']);
  assert.deepEqual(names(visible(MANY, 'a')), ['b1', 'a1', 'a2', 'a3', 'a4', 'a5']);     // b1 by its desc "alpha", a* by name and category
  assert.deepEqual(names(visible(MANY, 'beta')), ['a1']);
  assert.deepEqual(names(visible([null, T('A', 'x'), 'str', T('A', 'y')], '')), ['x', 'y']);
  assert.deepEqual(visible(null, ''), []);
  assert.deepEqual(visible([{ get category() { throw new Error('toxic'); } }], ''), []);
});

test('groups · one group per category with the Ctrl number of each tool; past nine there is no number', () => {
  const g = groups(MANY, '');
  assert.deepEqual(g.map((x) => x.category), ['B', 'A']);
  assert.deepEqual(g[0].tools.map((x) => [x.tool.name, x.quick]), [['b1', 1], ['b2', 2], ['b3', 3], ['b4', 4], ['b5', 5], ['b6', 6]]);
  assert.deepEqual(g[1].tools.map((x) => [x.tool.name, x.quick]), [['a1', 7], ['a2', 8], ['a3', 9], ['a4', 0], ['a5', 0]]);
  assert.deepEqual(groups(MANY, 'beta').map((x) => [x.category, x.tools.map((y) => [y.tool.name, y.quick])]), [['A', [['a1', 1]]]]);
  assert.deepEqual(groups(undefined, 'x'), []);
});

test('quickPick · Ctrl+N opens exactly the tool the sidebar numbers N — filtered or not', () => {
  assert.equal(quickPick(MANY, '', 1).name, 'b1');
  assert.equal(quickPick(MANY, '', 7).name, 'a1');
  assert.equal(quickPick(MANY, '', 9).name, 'a3');
  assert.equal(quickPick(MANY, 'a', 2).name, 'a1');
  assert.equal(quickPick(MANY, 'beta', 1).name, 'a1');      // matched by description: the shortcut agrees with the list
  assert.equal(quickPick(MANY, 'beta', 2), null);
  for (const n of [0, 10, -1, 1.5, '1', NaN, null]) assert.equal(quickPick(MANY, '', n), null, String(n));
  // the regression this file was written for: with the category typed, the numbers beside the tools open those tools
  const sig = groups(TOOLS, 'signal').flatMap((x) => x.tools);
  for (const { tool, quick } of sig) assert.equal(quickPick(TOOLS, 'signal', quick), tool);
});

test('toolByUrl · only a listed tool at exactly that address', () => {
  assert.equal(toolByUrl(MANY, 'https://x.test/a2/').name, 'a2');
  assert.equal(toolByUrl(MANY, 'https://x.test/b1/').name, 'b1');
  assert.equal(toolByUrl(TOOLS, TOOLS[TOOLS.length - 1].url), TOOLS[TOOLS.length - 1]);
  assert.equal(toolByUrl(MANY, 'https://x.test/a2'), null);
  assert.equal(toolByUrl(MANY, 'https://sjgant80-hub.github.io/si-didy/'), null);
  assert.equal(toolByUrl(MANY, ''), null);
  assert.equal(toolByUrl([null, 'x', { url: '' }], ''), null);
  assert.equal(toolByUrl([null, { name: 'n', url: 'u' }], 'u').name, 'n');
  assert.equal(toolByUrl(MANY, 42), null);
  assert.equal(toolByUrl('nope', 'u'), null);
  assert.equal(toolByUrl([{ get url() { throw new Error('toxic'); } }], 'u'), null);
});

test('keep · one added at the kept band ring, on a fresh copy of exactly one count per ring', () => {
  assert.equal(RINGS, SPINE.length);
  for (const b of KAPPA_BANDS) assert.ok(b.ring >= 0 && b.ring < RINGS, b.name);   // every band the panel can show has a ring
  const S = [0, 2, 0, 1, 0, 0, 0];
  assert.deepEqual(keep(S, 3), [0, 2, 0, 2, 0, 0, 0]);
  assert.deepEqual(S, [0, 2, 0, 1, 0, 0, 0]);
  assert.deepEqual(keep(S, 0), [1, 2, 0, 1, 0, 0, 0]);
  assert.deepEqual(keep(S, 6), [0, 2, 0, 1, 0, 0, 1]);
  assert.deepEqual(keep(S, 7), [0, 2, 0, 1, 0, 0, 0]);
  assert.deepEqual(keep(S, -1), [0, 2, 0, 1, 0, 0, 0]);
  assert.deepEqual(keep(S, 2.5), [0, 2, 0, 1, 0, 0, 0]);
  assert.deepEqual(keep(S, '3'), [0, 2, 0, 1, 0, 0, 0]);
  assert.deepEqual(keep(undefined, 1), [0, 1, 0, 0, 0, 0, 0]);
  assert.deepEqual(keep(['4', -3, 2.7, null, 'x', 1, 0, 9, 9], 5), [4, 0, 2, 0, 0, 2, 0]);   // cleaned, and cut to seven
  assert.deepEqual(keep([Symbol('toxic')], 1), [0, 0, 0, 0, 0, 0, 0]);
});

test('recent · kept lines only, newest first, capped', () => {
  const H = [
    { ts: 1, kind: 'classify', text: 'a' }, { ts: 5, kind: 'open', tool: 'x' }, null, 'str',
    { ts: 3, kind: 'classify', text: 'b' }, { ts: 'junk', kind: 'classify', text: 'c' }, { ts: 2, kind: 'classify', text: 'd' },
  ];
  assert.deepEqual(recent(H, 10).map((h) => h.text), ['b', 'd', 'a', 'c']);
  assert.deepEqual(recent(H, 2).map((h) => h.text), ['b', 'd']);
  assert.deepEqual(recent(H, 0), []);
  assert.deepEqual(recent(H, -4), []);
  assert.deepEqual(recent(H, 1.5), []);
  assert.deepEqual(recent(H, undefined), []);
  assert.deepEqual(recent(null, 5), []);
  assert.deepEqual(recent([{ get kind() { throw new Error('toxic'); } }], 5), []);
});

test('escapeHtml · the five characters that change meaning in HTML, nothing else', () => {
  assert.equal(escapeHtml(`<img src=x onerror="a('b')">&`), '&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;');
  assert.equal(escapeHtml('plain ◈ κ text'), 'plain ◈ κ text');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
  assert.equal(escapeHtml(12), '12');
  assert.equal(escapeHtml({ toString() { throw new Error('toxic'); } }), '');
});

test('suggestNext · open a tool first, then reflect, then keep a copy', () => {
  assert.equal(suggestNext({}).step, 'open');
  assert.equal(suggestNext(null).step, 'open');
  assert.equal(suggestNext({ currentTool: '', classified: 3 }).step, 'open');
  assert.equal(suggestNext({ currentTool: 'FallMirror' }).step, 'reflect');
  assert.equal(suggestNext({ currentTool: 'FallMirror', classified: 0 }).step, 'reflect');
  assert.equal(suggestNext({ currentTool: 'FallMirror', classified: 1 }).step, 'export');
  assert.equal(suggestNext({ currentTool: 'FallMirror', classified: 1 }).ok, true);
  assert.match(suggestNext({}).say, /Ctrl\+K/);
  assert.deepEqual(suggestNext({ get currentTool() { throw new Error('toxic'); } }), { ok: false, why: 'the state could not be read' });
});

test('flagText · the named issue, trimmed and capped; nothing named is refused', () => {
  assert.deepEqual(flagText({ issue: '  the frame stayed blank ' }), { ok: true, text: 'the frame stayed blank' });
  assert.equal(flagText({ issue: 'x'.repeat(400) }).text.length, 280);
  assert.deepEqual(flagText({ issue: '   ' }), { ok: false, why: 'no issue was named' });
  assert.deepEqual(flagText({}), { ok: false, why: 'no issue was named' });
  assert.deepEqual(flagText(null), { ok: false, why: 'no issue was named' });
  assert.deepEqual(flagText({ issue: 7 }), { ok: false, why: 'no issue was named' });
  assert.deepEqual(flagText({ get issue() { throw new Error('toxic'); } }), { ok: false, why: 'the issue could not be read' });
});

test('snapshot · a plain JSON copy: known fields only, numbers made numbers, junk rows dropped', () => {
  const r = snapshot({
    now: '2026-11-05T00:00:00.000Z', currentTool: 'FallMirror', S: [0, 2, '3', null],
    history: [{ ts: 5, kind: 'classify', band: 'heart', text: 'i feel', extra: 'dropped' }, null, 7, { ts: 'x', kind: 'open', tool: 'Hello Device' }],
  });
  assert.equal(r.ok, true);
  assert.equal(r.file, 'fallshell-state.json');
  assert.deepEqual(r.data, {
    app: 'fallshell', version: 1, exported: '2026-11-05T00:00:00.000Z', currentTool: 'FallMirror', fingerprint: [0, 2, 3, 0],
    history: [
      { ts: 5, kind: 'classify', tool: '', band: 'heart', text: 'i feel' },
      { ts: 0, kind: 'open', tool: 'Hello Device', band: '', text: '' },
    ],
  });
  assert.deepEqual(snapshot(null).data, { app: 'fallshell', version: 1, exported: '', currentTool: '', fingerprint: [], history: [] });
  assert.deepEqual(snapshot({ history: [{ get ts() { throw new Error('toxic'); } }] }), { ok: false, why: 'the state could not be read' });
});
