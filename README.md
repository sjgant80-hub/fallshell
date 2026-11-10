# FallShell

**Live: <https://sjgant80-hub.github.io/fallshell/>**

One web page you install once, that opens a list of browser tools inside itself: one search box, one set of shortcuts, one window, and a small reflection panel at the side. No account, no server, no tracking. MIT, supplied by AI Native Solutions (<https://www.ai-nativesolutions.com>).

The live page explains itself: what it is, a numbered Start here, How it works (diagrams of the three real flows plus a trace the page runs on its own kernels as it loads), the Blueprint part by part with each part's gate status read from the receipt, Adoption, the business brochure with a cost case computed from sourced figures and your own inputs, buyers' questions, and the white paper.

## Using it

- Pick a tool from the cards or the list on the left (on a phone, **☰ tools**). It opens inside the shell, from its own address.
- `Ctrl+K` (`⌘K` on a Mac): search the tools, arrows and `Enter` to open, `Esc` to close.
- `Ctrl+B`: show or hide the tool list. `Ctrl+1` to `Ctrl+9` open tools in the order the list numbers them (in the installed app; an ordinary browser tab may keep those keys).
- **⌂ home** or the FallShell name returns to the explainer; **open ↗** opens the tool in its own tab.
- The side panel: type a line, the panel names a band and suggests a question; `Enter` keeps it. The history tab exports what this browser holds to a file, or clears it.
- **install** (Chrome, Edge): FallShell opens as an app and the shell works offline.

## How it is built

| part | what it does | how it is checked |
|---|---|---|
| `index.html` | the page: list, frame, side panel, explainer, brochure. It calls the kernels; it decides nothing itself | `test/page.test.mjs` (scripts parse, every import and element exists, no duplicate ids, no typed-in numbers, credits, no prices) and `tools/page-check.mjs` |
| `src/shell.mjs` | the tool list, the one order every control shares (`visible`), the frame guard (`toolByUrl`), the panel tally and history (`keep`, `recent`), the autopilot handlers | `test/shell.test.mjs` + witness |
| `foldkit.js` | the side panel's bands, operations and questions; vendored byte for byte from `sjgant80-hub/foldkit` | `test/foldkit.test.mjs` + witness (one reviewed equivalent mutant, reason in `witness.baseline.json`) |
| `src/shellcase.mjs` | the cost case: the reader's inputs × the sourced wage, CPI on later years | `test/shellcase.test.mjs` + witness |
| `src/framing.mjs` | will a tool's page let the shell frame it (X-Frame-Options, CSP frame-ancestors) | `test/framing.test.mjs` + witness |
| `data/basis.json` | sourced figures, vendored byte for byte from `sjgant80-hub/sovereign-enterprise` | its git blob hash is pinned in a test |
| `tools/receipt.mjs` → `receipts/gate.json` | runs every test, witness over every kernel, and the fuzz battery; writes the receipt the page reads | CI re-derives it on every push and fails on any difference |
| `tools/check-tools.mjs` | every listed tool: page answers 200, frameable, repository public | CI on every push and daily |
| `sw.js` | offline copy of the shell's own files, network first | `test/page.test.mjs` checks it keeps every file the page loads |

All gate numbers live in `receipts/gate.json` and on the live page, read from that file, never typed in here.

## Running the gate yourself

```sh
npm test                                   # every test
node tools/page-check.mjs                  # the page check
node tools/check-tools.mjs                 # the tool list, live
git clone --depth 1 --branch v0.6 https://github.com/sjgant80-hub/witness.git ../witness
node tools/receipt.mjs --witness ../witness/witness.mjs --write   # then: git diff receipts/gate.json
```

## Putting in your own tools

Fork, edit `RAW` and `HOME` in `src/shell.mjs` (category, name, one-line description, repo or path under `HOME`), push. CI checks every entry; publish on GitHub Pages or copy the files to any web server.

## What leaves the device

The pages of the tools you open, the Google Fonts files, and the code of two optional helpers from the estate's site (the Fall Kit AI chip and the autopilot), which do nothing until switched on. Nothing typed into the shell is sent anywhere by the shell. A tool served from the same origin as the shell shares its browser storage; list only tools you trust.

## Credits and licence

Powered by the Konomi architecture, created by Thomas Frumkin.

MIT. Supplied by AI Native Solutions; support, SLA, warranty and liability are agreed per deployment, in each deployment's agreement.
