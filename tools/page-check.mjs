#!/usr/bin/env node
// tools/page-check.mjs — the page check CI has run since 601cf30, moved out of the workflow file so it can be run and
// read locally. Four checks, each a failure mode that has shipped in this estate:
//   1. every inline script parses (a module as a module, with `node --check`): a page whose script does not parse
//      loads and does nothing;
//   2. no unresolved template placeholder (__THING__) is served: a generator ran and did not finish;
//   3. every same-repo href/src in the markup resolves to a real file: the dead-link class. A `${...}` inside a script's
//      template literal is not a link in the markup and is skipped; that false positive kept this gate red from
//      7766d5e (2026-09-15) to ec95475;
//   4. no obvious credential is committed anywhere in the tree.
import { readFileSync, readdirSync, statSync, existsSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';

const SKIP = new Set(['.git', 'node_modules']);
function walk(dir) {
  const out = [];
  for (const f of readdirSync(dir)) {
    if (SKIP.has(f)) continue;
    const p = dir === '.' ? f : join(dir, f);
    if (statSync(p).isDirectory()) out.push(...walk(p)); else out.push(p);
  }
  return out;
}

const files = walk('.');
const pages = files.filter((f) => f.endsWith('.html'));
if (!pages.length) { console.error('no HTML in this repo: nothing to serve'); process.exit(1); }
let fail = 0;
const tmp = mkdtempSync(join(tmpdir(), 'page-check-'));
try {
  for (const f of pages) {
    const s = readFileSync(f, 'utf8');

    // 1. every inline script parses
    const blocks = [...s.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)];
    blocks.forEach((m, i) => {
      const attrs = m[1];
      if (/application\/(ld\+)?json/.test(attrs)) return;            // data, not code
      if (/type="module"/.test(attrs)) {
        const t = join(tmp, `s${i}.mjs`);
        writeFileSync(t, m[2]);
        const r = spawnSync(process.execPath, ['--check', t], { encoding: 'utf8' });
        if (r.status !== 0) { console.error(`${f} module script[${i}] DOES NOT PARSE:\n${r.stderr}`); fail = 1; }
      } else {
        try { new vm.Script(m[2]); } catch (e) { console.error(`${f} script[${i}] DOES NOT PARSE: ${e.message}`); fail = 1; }
      }
    });

    // 2. an unresolved placeholder
    const ph = s.match(/__[A-Z][A-Z0-9_]*__/g);
    if (ph) { console.error(`${f} serves unresolved placeholders: ${[...new Set(ph)].join(', ')}`); fail = 1; }

    // 3. a same-repo link in the markup that points at nothing
    for (const m of s.matchAll(/(?:href|src)="(?!https?:|data:|mailto:|blob:|about:|#|\/\/)([^"?#]+)/g)) {
      const t = m[1].replace(/^\.\//, '');
      if (t.includes('${')) continue;                                 // a template literal inside a script, not markup
      if (t && !existsSync(t)) { console.error(`${f} links to a file that is not here: ${t}`); fail = 1; }
    }
  }
} finally { rmSync(tmp, { recursive: true, force: true }); }

// 4. a committed credential, anywhere in the tree
for (const f of files) {
  if (!/\.(html|js|mjs|json|md|txt|yml|yaml|webmanifest)$/.test(f)) continue;
  const s = readFileSync(f, 'utf8');
  const hit = s.match(/(sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/);
  if (hit) { console.error(`${f} contains what looks like a live credential: ${hit[1].slice(0, 12)}…`); fail = 1; }
}

if (fail) { console.error('\nPAGE GATE FAILED'); process.exit(1); }
console.log(`page gate clean: ${pages.length} page(s), scripts parse, no placeholders, no dead same-repo links; ${files.length} files hold no committed key`);
