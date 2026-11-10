// the CI tool check's one judgement: will a tool's page let the shell show it in a frame?
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { originOf, frameAncestors, sourceAllows, framing } from '../src/framing.mjs';

const SHELL = 'https://org.github.io/fallshell/';
const SAME = 'https://org.github.io/tool/';
const OTHER = 'https://tools.example.test/app/';

test('originOf · scheme and host of an http(s) address; anything else is empty', () => {
  assert.equal(originOf('https://org.github.io/fallshell/?x=1#y'), 'https://org.github.io');
  assert.equal(originOf('http://intranet.test:8080/a'), 'http://intranet.test:8080');
  assert.equal(originOf('ftp://org.github.io/'), '');
  assert.equal(originOf('javascript:alert(1)'), '');
  assert.equal(originOf('not a url'), '');
  assert.equal(originOf(''), '');
  assert.equal(originOf(undefined), '');
  assert.equal(originOf(42), '');
});

test('frameAncestors · the directive found wherever it sits, lower-cased; absent is null', () => {
  assert.equal(frameAncestors(''), null);
  assert.equal(frameAncestors(undefined), null);
  assert.equal(frameAncestors("default-src 'self'; script-src 'none'"), null);
  assert.deepEqual(frameAncestors("default-src 'self'; frame-ancestors 'none'"), ["'none'"]);
  assert.deepEqual(frameAncestors('Frame-Ancestors  https://A.test   https://*.b.test ;img-src *'), ['https://a.test', 'https://*.b.test']);
  assert.deepEqual(frameAncestors('frame-ancestors'), []);
  assert.equal(frameAncestors('frame-ancestorsx https://a.test'), null);
});

test('sourceAllows · each kind of source, and the ones that do not match', () => {
  const shell = 'https://org.github.io';
  assert.equal(sourceAllows('*', shell, 'https://x.test'), true);
  assert.equal(sourceAllows("'self'", shell, shell), true);
  assert.equal(sourceAllows("'self'", shell, 'https://x.test'), false);
  assert.equal(sourceAllows("'none'", shell, shell), false);
  assert.equal(sourceAllows('https:', shell, 'https://x.test'), true);
  assert.equal(sourceAllows('https:', 'http://intranet.test', 'https://x.test'), false);
  assert.equal(sourceAllows('https://org.github.io', shell, 'https://x.test'), true);
  assert.equal(sourceAllows('https://org.github.io/', shell, 'https://x.test'), true);
  assert.equal(sourceAllows('https://other.github.io', shell, 'https://x.test'), false);
  assert.equal(sourceAllows('https://*.github.io', shell, 'https://x.test'), true);
  assert.equal(sourceAllows('https://*.github.io', 'http://org.github.io', 'https://x.test'), false);
  assert.equal(sourceAllows('https://*.github.io', 'https://org.gitlab.io', 'https://x.test'), false);
  assert.equal(sourceAllows('https://*.github.io', 'https://github.io', 'https://x.test'), false);
  assert.equal(sourceAllows(undefined, shell, shell), false);
  assert.equal(sourceAllows('*', undefined, undefined), true);
  assert.equal(sourceAllows('https:', undefined, shell), false);
});

test('framing · no framing headers: shown, on the same origin or another', () => {
  assert.deepEqual(framing({}, SHELL, SAME), { ok: true });
  assert.deepEqual(framing({}, SHELL, OTHER), { ok: true });
  assert.deepEqual(framing(null, SHELL, OTHER), { ok: true });
  assert.deepEqual(framing({ 'content-type': 'text/html' }, SHELL, OTHER), { ok: true });
});

test('framing · X-Frame-Options, any case: DENY always refuses, SAMEORIGIN only across origins', () => {
  assert.deepEqual(framing({ 'X-Frame-Options': 'DENY' }, SHELL, SAME), { ok: false, why: 'it sends X-Frame-Options: DENY' });
  assert.deepEqual(framing({ 'x-frame-options': ' deny ' }, SHELL, OTHER).ok, false);
  assert.deepEqual(framing({ 'x-frame-options': 'SAMEORIGIN' }, SHELL, SAME), { ok: true });
  assert.deepEqual(framing({ 'x-frame-options': 'sameorigin' }, SHELL, OTHER), { ok: false, why: 'it sends X-Frame-Options: SAMEORIGIN and the shell is on https://org.github.io' });
  assert.deepEqual(framing({ 'x-frame-options': 'ALLOW-FROM https://org.github.io' }, SHELL, OTHER), { ok: true });
});

test('framing · frame-ancestors decides when present, over X-Frame-Options', () => {
  assert.deepEqual(framing({ 'content-security-policy': "frame-ancestors 'none'" }, SHELL, SAME), { ok: false, why: 'its Content-Security-Policy frame-ancestors does not allow https://org.github.io' });
  assert.deepEqual(framing({ 'content-security-policy': "frame-ancestors 'self'" }, SHELL, SAME), { ok: true });
  assert.deepEqual(framing({ 'content-security-policy': "frame-ancestors 'self'" }, SHELL, OTHER).ok, false);
  assert.deepEqual(framing({ 'content-security-policy': "default-src *; frame-ancestors https://org.github.io" }, SHELL, OTHER), { ok: true });
  assert.deepEqual(framing({ 'content-security-policy': 'frame-ancestors https://org.github.io', 'x-frame-options': 'DENY' }, SHELL, OTHER), { ok: true });
  assert.deepEqual(framing({ 'content-security-policy': "frame-ancestors 'none'", 'x-frame-options': 'SAMEORIGIN' }, SHELL, SAME).ok, false);
  assert.deepEqual(framing({ 'content-security-policy': "default-src 'self'", 'x-frame-options': 'DENY' }, SHELL, SAME).ok, false);
});

test('framing · an address that is not http(s) cannot be judged; toxic headers are refused, not thrown', () => {
  const why = 'the shell and the tool each need an http(s) address';
  assert.deepEqual(framing({}, 'file:///c/fallshell/index.html', SAME), { ok: false, why });
  assert.deepEqual(framing({}, SHELL, 'nope'), { ok: false, why });
  assert.deepEqual(framing({}, '', ''), { ok: false, why });
  assert.deepEqual(framing({ get 'x-frame-options'() { throw new Error('toxic'); } }, SHELL, SAME), { ok: false, why: 'the headers could not be read' });
});
