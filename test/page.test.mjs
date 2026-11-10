// the page itself: a kernel can be green while the page that calls it is broken, so the page has its own gate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';

const ROOT = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(f, ROOT), 'utf8');
const HTML = read('index.html');
const SW = read('sw.js');
const RECEIPT = JSON.parse(read('receipts/gate.json'));

const scripts = [...HTML.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].map((m) => ({ attrs: m[1], code: m[2] }));
const inline = scripts.filter((s) => !/\bsrc=/.test(s.attrs));
const modules = inline.filter((s) => /type="module"/.test(s.attrs));
const MAIN = modules.find((s) => /from '\.\/src\/shell\.mjs'/.test(s.code));
const ids = [...HTML.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
const SECTIONS = ['what', 'start', 'how', 'blueprint', 'adoption', 'business', 'faq', 'paper'];

test('every inline script parses: modules as modules, the boot guard as a classic script', () => {
  assert.ok(MAIN, 'the main module script is on the page');
  const dir = mkdtempSync(join(tmpdir(), 'fallshell-page-'));
  try {
    modules.forEach((s, i) => {
      const f = join(dir, `m${i}.mjs`);
      writeFileSync(f, s.code);
      const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
      assert.equal(r.status, 0, `module script ${i} does not parse:\n${r.stderr}`);
    });
  } finally { rmSync(dir, { recursive: true, force: true }); }
  for (const s of inline.filter((x) => !/type="module"/.test(x.attrs))) assert.doesNotThrow(() => new vm.Script(s.code));
});

test('every name the page imports exists in the module it imports from, and every foldkit call exists', async () => {
  const imports = [...MAIN.code.matchAll(/^import\s+(.+?)\s+from\s+'(\.\/[^']+)';$/gm)];
  assert.ok(imports.length >= 3);
  for (const [, what, from] of imports) {
    const mod = await import(new URL(from, ROOT).href);
    const named = (what.match(/\{([^}]*)\}/) || [, ''])[1].split(',').map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean);
    for (const n of named) assert.ok(n in mod, `${from} has no export ${n}`);
    if (/^\w+$/.test(what)) assert.ok(mod.default, `${from} has no default export`);
  }
  const fk = (await import(new URL('foldkit.js', ROOT).href)).default;
  for (const [, name] of MAIN.code.matchAll(/\bfk\.(\w+)/g)) assert.ok(name in fk, `foldkit has no ${name}`);
});

test('every module the page imports is a kernel the receipt gates', () => {
  const gated = RECEIPT.kernels.map((k) => k.file);
  for (const [, from] of MAIN.code.matchAll(/^import\s+.+?\s+from\s+'\.\/([^']+)';$/gm)) assert.ok(gated.includes(from), `${from} is imported by the page but not mutation-gated`);
});

test('every element the script looks up exists, and no id is used twice', () => {
  const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
  assert.deepEqual(dup, [], 'duplicate ids');
  const looked = [...MAIN.code.matchAll(/(?:\$|getElementById)\('([^']+)'\)/g)].map((m) => m[1]);
  assert.ok(looked.length > 20);
  for (const id of new Set(looked)) assert.ok(ids.includes(id), `the script looks up #${id}, which is not on the page`);
  for (const sel of MAIN.code.matchAll(/querySelector(?:All)?\('([.#][\w-]+)/g)) {
    const [kind, name] = [sel[1][0], sel[1].slice(1)];
    if (kind === '#') assert.ok(ids.includes(name), sel[1]);
    else assert.ok(new RegExp(`class="[^"]*\\b${name}\\b`).test(HTML) || MAIN.code.includes(`class="${name}`) || MAIN.code.includes(`"${name}`), sel[1]);
  }
});

test('the page explains itself: every section is there, with a heading, and every in-page link lands on one', () => {
  for (const s of SECTIONS) {
    const m = HTML.match(new RegExp(`<section[^>]*id="${s}"[^>]*>([\\s\\S]*?)</section>`));
    assert.ok(m, `section #${s}`);
    assert.match(m[1], /<h[12][^>]*>[^<]{3,}/, `section #${s} has a heading`);
  }
  for (const [, go] of HTML.matchAll(/data-go="([^"]+)"/g)) assert.ok(SECTIONS.includes(go), go);
  assert.match(MAIN.code, new RegExp(`const SECTIONS = \\[${SECTIONS.map((s) => `'${s}'`).join(', ')}\\];`));
  assert.match(HTML, /<svg[^>]*role="img"[^>]*aria-label="[^"]{20,}"/, 'the diagrams carry text descriptions');
  for (const [, href] of HTML.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(href), `#${href}`);
});

test('no number is typed into the page text: gate figures come from the receipt, counts from the kernels', () => {
  const text = HTML
    .replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<svg[\s\S]*?<\/svg>/g, ' ')
    .replace(/<kbd>[^<]*<\/kbd>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&#?\w+;/g, ' ')
    .replace(/sjgant80/g, 'org');                                  // the GitHub organisation's name, not a figure
  const digits = text.match(/[^\s]*\d[^\s]*/g);
  assert.equal(digits, null, `typed-in numbers: ${digits && digits.join(' ')}`);
  for (const [, path] of HTML.matchAll(/data-r="([^"]+)"/g)) {
    const v = path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), RECEIPT);
    assert.notEqual(v, undefined, `data-r="${path}" is not in the receipt`);
  }
  const known = (MAIN.code.match(/const KCOUNT = \{([^}]*)\}/) || [, ''])[1];
  for (const [, k] of HTML.matchAll(/data-k="([^"]+)"/g)) assert.match(known, new RegExp(`\\b${k}:`), `data-k="${k}"`);
});

test('the brochure: credits, the supplier, and none of our prices', () => {
  assert.ok(HTML.includes('Powered by the Konomi architecture, created by Thomas Frumkin.'));
  assert.ok(HTML.includes('href="https://www.ai-nativesolutions.com"'));
  assert.ok(HTML.includes('agreed per deployment'));
  const visible = HTML.replace(/<script[\s\S]*?<\/script>/g, ' ');
  assert.doesNotMatch(visible, /[£$€]\s?\d/, 'a price on the page');
  assert.doesNotMatch(visible, /per seat|per user per month|\bpricing\b|\btiers?\b/i);
  assert.doesNotMatch(visible, /\bcrypto|\bairdrop|\bearnings?\b|passive income|\bNFT\b|\btoken sale/i);
});

test('the frame, the helpers and the offline copy', () => {
  const frame = HTML.match(/<iframe[^>]*>/)[0];
  assert.match(frame, /sandbox="[^"]*"/);
  assert.doesNotMatch(frame, /allow-top-navigation/, 'a framed tool must not be able to navigate the shell away');
  assert.doesNotMatch(frame, /\ssrc=/, 'the frame gets its address only from the guard, never from markup');
  assert.equal((HTML.match(/fall-kit\/shim\.js/g) || []).length, 1, 'the AI chip is loaded once');
  const cached = [...SW.matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]);
  const loads = [
    ...[...MAIN.code.matchAll(/from '\.\/([^']+)'/g)].map((m) => m[1]),
    ...[...MAIN.code.matchAll(/fetch\('([^']+)'/g)].map((m) => m[1]),
    'manifest.webmanifest', 'index.html',
  ];
  for (const f of loads) {
    assert.ok(cached.includes(f), `sw.js does not keep ${f} for offline`);
    assert.ok(existsSync(new URL(f, ROOT)), `${f} is not in the repository`);
  }
});
