#!/usr/bin/env node
// tools/check-tools.mjs — CI's check on the list the shell offers (src/shell.mjs TOOLS). For every listed tool:
//   1. its page answers 200 at the listed address;
//   2. the page lets the shell show it in a frame (the judgement is src/framing.mjs, tested and mutation-gated);
//   3. when the shell's HOME is a GitHub Pages address (https://<owner>.github.io/), the tool's repository is PUBLIC.
//      A private repository's name, description and link must never sit on this public page (it happened once:
//      removed in ec95475), so a private entry fails the build rather than shipping.
// Network glue only; every judgement it prints is made by a pure function. A run that cannot reach a page retries
// before it fails, so a single dropped connection does not turn the gate red.
//
//   node tools/check-tools.mjs        (GITHUB_TOKEN in the environment raises the API rate limit; it is never printed)
import { TOOLS, HOME } from '../src/shell.mjs';
import { framing } from '../src/framing.mjs';

const SHELL = HOME + 'fallshell/';
const TRIES = 3;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, headers = {}) {
  let last;
  for (let i = 0; i < TRIES; i++) {
    try {
      const r = await fetch(url, { headers, redirect: 'follow' });
      return { status: r.status, headers: Object.fromEntries(r.headers.entries()), json: r.headers.get('content-type')?.includes('json') ? await r.json() : null };
    } catch (e) { last = e; await pause(1500 * (i + 1)); }
  }
  return { status: 0, headers: {}, json: null, error: String(last && last.message) };
}

const pagesOwner = (HOME.match(/^https:\/\/([a-z0-9-]+)\.github\.io\/$/i) || [])[1] || null;
const auth = process.env.GITHUB_TOKEN ? { authorization: 'Bearer ' + process.env.GITHUB_TOKEN } : {};

let failed = 0;
for (const t of TOOLS) {
  const problems = [];
  const page = await get(t.url);
  if (page.status !== 200) problems.push(`the page answered ${page.status || 'nothing'}${page.error ? ' (' + page.error + ')' : ''}`);
  else {
    const f = framing(page.headers, SHELL, t.url);
    if (!f.ok) problems.push(`it cannot be shown in the frame: ${f.why}`);
  }
  if (pagesOwner) {
    const repo = await get(`https://api.github.com/repos/${pagesOwner}/${t.repo}`, { accept: 'application/vnd.github+json', ...auth });
    if (repo.status !== 200) problems.push(`its repository ${pagesOwner}/${t.repo} is not public (the API answered ${repo.status || 'nothing'})`);
    else if (!repo.json || repo.json.private !== false) problems.push(`its repository ${pagesOwner}/${t.repo} is private`);
  }
  if (problems.length) { failed++; console.error(`✗ ${t.name} (${t.url}): ${problems.join('; ')}`); }
  else console.log(`✓ ${t.name} (${t.url}): live, frameable${pagesOwner ? ', public repository' : ''}`);
}
if (failed) { console.error(`\nTOOL CHECK FAILED: ${failed} of ${TOOLS.length} listed tools`); process.exit(1); }
console.log(`\ntool check clean: all ${TOOLS.length} listed tools are live and frameable${pagesOwner ? ', each from a public repository' : ''}`);
