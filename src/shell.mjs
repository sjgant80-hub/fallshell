// src/shell.mjs — the launcher's own logic, kept out of the page so it can be tested and mutation-gated.
//
//   TOOLS        the list the shell offers. It is code: a change to it is a reviewed commit, and CI checks every
//                entry is a public repository with a live page (tools/check-tools.mjs).
//   visible()    the ONE order every control uses: the sidebar, the search box and Ctrl+1–9. Before this file the
//                sidebar matched on the category too and the shortcut did not, so with a filter typed the numbers
//                shown beside the tools did not open those tools.
//   toolByUrl()  the guard in front of the frame: only a listed tool is ever loaded, so a remembered address of a
//                tool that has since been removed (or made private) cannot be reopened from saved state.
//   keep() / recent()   the side panel's tally and history: a kept line adds one to its band's ring; the history tab
//                shows the newest kept lines first.
//   suggestNext / flagText / snapshot   the three autopilot handlers (fall-autopilot-kit manifest fallshell.json).
//
// Pure, total, deterministic: bad input gives an empty list, null, or { ok: false, why }, never a throw.

export const HOME = 'https://sjgant80-hub.github.io/';

const RAW = [
  { category: 'Insight', name: 'FallMirror', repo: 'fallmirror', desc: 'private reflection · 7-ring probes' },
  { category: 'Signal', name: 'FallSignature', repo: 'fallsignature', desc: 'Ed25519 content signing' },
  { category: 'Signal', name: 'Mesh 89 Tracker', repo: 'mesh-89-tracker', desc: 'WebRTC peer count → 89' },
  { category: 'Signal', name: 'Hello Device', repo: 'hello-device', desc: 'browser capability check' },
  { category: 'Signal', name: 'Quine Cube Runner', repo: 'quine-cube-runner', desc: 'programs that print themselves' },
];

export const TOOLS = Object.freeze(RAW.map((t) => Object.freeze({ ...t, url: HOME + t.repo + '/' })));

const str = (x) => (typeof x === 'string' ? x : '');
const list = (x) => (Array.isArray(x) ? x : []);

/** does one tool match what was typed? Name, description or category, case-insensitive; an empty query matches all */
export function matches(tool, query) {
  try {
    const q = str(query).trim().toLowerCase();
    if (q === '') return true;
    return [tool.name, tool.desc, tool.category].some((f) => str(f).toLowerCase().includes(q));
  } catch { return false; }
}

/** the categories, in the order they first appear in the list — so no tool can sit in a category nobody renders */
export function categoriesOf(tools) {
  const out = [];
  try {
    for (const t of list(tools)) {
      const c = str(t && t.category);
      if (c !== '' && !out.includes(c)) out.push(c);
    }
    return out;
  } catch { return []; }
}

/** the tools a person can see right now, in the one order the sidebar, the search box and Ctrl+1–9 all share */
export function visible(tools, query) {
  try {
    const ts = list(tools).filter((t) => t !== null && typeof t === 'object');
    return categoriesOf(ts).flatMap((c) => ts.filter((t) => t.category === c && matches(t, query)));
  } catch { return []; }
}

/** the sidebar's groups: [{ category, tools: [{ tool, quick }] }], quick = the Ctrl+N number (1 to 9), or 0 past nine */
export function groups(tools, query) {
  const out = [];
  visible(tools, query).forEach((tool, i) => {
    let g = out.find((x) => x.category === tool.category);
    if (!g) { g = { category: tool.category, tools: [] }; out.push(g); }
    g.tools.push({ tool, quick: i < 9 ? i + 1 : 0 });
  });
  return out;
}

/** Ctrl+N: the Nth tool the person can see (N from 1 to 9), or null */
export function quickPick(tools, query, n) {
  if (!Number.isInteger(n) || n < 1 || n > 9) return null;
  return visible(tools, query)[n - 1] || null;
}

/** the guard in front of the frame: the listed tool at exactly this address, or null */
export function toolByUrl(tools, url) {
  try {
    const u = str(url);
    if (u === '') return null;
    return list(tools).find((t) => t !== null && typeof t === 'object' && t.url === u) || null;
  } catch { return null; }
}

export const RINGS = 7;   // the side panel's tally has one count per ring of foldkit's spine (foldkit.js SPINE)

/** the tally after one kept line: a copy with one added at `ring`; a ring outside the tally changes nothing */
export function keep(S, ring) {
  try {
    const out = Array.from({ length: RINGS }, (_, i) => Math.max(0, Math.floor(Number(list(S)[i]) || 0)));
    if (Number.isInteger(ring) && ring >= 0 && ring < RINGS) out[ring] += 1;
    return out;
  } catch { return Array.from({ length: RINGS }, () => 0); }
}

/** the history tab: kept lines only, newest first, at most `n` */
export function recent(history, n) {
  try {
    const max = Number.isInteger(n) ? Math.max(0, n) : 0;
    return list(history).filter((h) => h !== null && typeof h === 'object' && h.kind === 'classify')
      .sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0)).slice(0, max);
  } catch { return []; }
}

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '\x22': '&quot;', '\x27': '&#39;' };
/** text made safe to place inside HTML */
export function escapeHtml(s) {
  try { return String(s ?? '').replace(/[&<>\x22\x27]/g, (c) => ESC[c]); } catch { return ''; }
}

/** autopilot · suggest_action: one plain next step, from what the person has done so far */
export function suggestNext(state) {
  try {
    const s = state || {};
    if (!s.currentTool) return { ok: true, step: 'open', say: 'Pick a tool from the list, or press Ctrl+K and type part of its name.' };
    if (!(s.classified > 0)) return { ok: true, step: 'reflect', say: 'Type a line into the side panel and press Enter to keep it: the panel names a band and suggests one question to ask yourself next.' };
    return { ok: true, step: 'export', say: 'Keep a copy of your history: Export in the history tab saves the shell state to a file on this device.' };
  } catch { return { ok: false, why: 'the state could not be read' }; }
}

/** autopilot · flag_issue: the issue text to show, trimmed and capped, or why there is nothing to show */
export function flagText(params) {
  try {
    const t = str(params && params.issue).trim();
    if (t === '') return { ok: false, why: 'no issue was named' };
    return { ok: true, text: t.slice(0, 280) };
  } catch { return { ok: false, why: 'the issue could not be read' }; }
}

/** autopilot · export_state: a plain JSON copy of what this browser holds for the shell */
export function snapshot(input) {
  try {
    const s = input || {};
    const history = list(s.history)
      .filter((h) => h !== null && typeof h === 'object')
      .map((h) => ({ ts: Number(h.ts) || 0, kind: str(h.kind), tool: str(h.tool), band: str(h.band), text: str(h.text) }));
    const fingerprint = list(s.S).map((v) => Number(v) || 0);
    return {
      ok: true,
      file: 'fallshell-state.json',
      data: { app: 'fallshell', version: 1, exported: str(s.now), currentTool: str(s.currentTool), fingerprint, history },
    };
  } catch { return { ok: false, why: 'the state could not be read' }; }
}

export default { HOME, TOOLS, RINGS, matches, categoriesOf, visible, groups, quickPick, toolByUrl, keep, recent, escapeHtml, suggestNext, flagText, snapshot };
