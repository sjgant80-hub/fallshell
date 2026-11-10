// foldkit.js is vendored unchanged from its canonical source (see its header); these tests pin what the side panel relies
// on, and every other export in the file, so the mutation gate can judge each line of the copy this page actually serves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fk, {
  SPINE, SPINE_GLYPHS, SPINE_NAMES, PHI, KAPPA, OMEGA, BASELINE,
  foldNumber, unfoldState, stateSum, stateSignature, KAPPA_BANDS, depthBand, isOrphanZone, OPS, OP_META, applyOp,
  kawasakiSum, kawasakiFlat, kawasakiFlatState, maekawaValid, signalSurvival, unclogGain, attenuationProfile,
  ISA95_LAYERS, ringToISA95, classifyKappaBand, pickOpForBand, probeFromKappa,
} from '../foldkit.js';

test('spine constants · seven primes, one glyph and one name each; Ω is their product', () => {
  assert.deepEqual(SPINE, [2, 3, 5, 7, 11, 13, 17]);
  assert.equal(SPINE_GLYPHS.length, SPINE.length);
  assert.equal(SPINE_NAMES.length, SPINE.length);
  assert.equal(OMEGA, SPINE.reduce((a, p) => a * p, 1));
  assert.equal(foldNumber(BASELINE), OMEGA);
  assert.ok(Math.abs(KAPPA * PHI - 1) < 1e-15);
  assert.equal(fk.classifyKappaBand, classifyKappaBand);
});

test('foldNumber / unfoldState · a tally and its number turn into each other', () => {
  assert.equal(foldNumber([0, 0, 0, 0, 0, 0, 0]), 1);
  assert.equal(foldNumber([3, 0, 0, 1, 0, 0, 0]), 8 * 7);
  assert.equal(foldNumber([0, 0, 0, 0, 0, 0, 2]), 289);
  assert.equal(foldNumber([1, 2]), 2 * 9);                       // missing rings count as zero
  assert.equal(foldNumber([undefined, 1]), 3);
  assert.deepEqual(unfoldState(56), [3, 0, 0, 1, 0, 0, 0]);
  assert.deepEqual(unfoldState(1), [0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(unfoldState(OMEGA), [1, 1, 1, 1, 1, 1, 1]);
  assert.deepEqual(unfoldState(289), [0, 0, 0, 0, 0, 0, 2]);
  assert.deepEqual(unfoldState(12.2), [2, 1, 0, 0, 0, 0, 0]);    // rounded first
  assert.equal(unfoldState(19), null);                           // a prime outside the spine
  assert.equal(unfoldState(2 * 19), null);
  assert.equal(unfoldState(0.6), null);
  assert.equal(unfoldState(0.99), null);
  assert.equal(unfoldState(Infinity), null);
  assert.equal(unfoldState(NaN), null);
  for (const S of [[1, 0, 2, 0, 1, 0, 0], [0, 3, 0, 0, 0, 1, 1], [4, 0, 0, 0, 0, 0, 0]]) assert.deepEqual(unfoldState(foldNumber(S)), S);
});

test('stateSum / stateSignature · the depth total and the readable tally', () => {
  assert.equal(stateSum([1, 2, 3]), 6);
  assert.equal(stateSum([1, undefined, 3, null]), 4);
  assert.equal(stateSum([]), 0);
  assert.equal(stateSignature([0, 0, 0, 0, 0, 0, 0]), '∅');
  assert.equal(stateSignature([]), '∅');
  assert.equal(stateSignature([2, 0, 0, 1, 0, 0, 0]), '●^2·♡^1');
  assert.equal(stateSignature([0, 0, 0, 0, 0, 0, 3]), '◯^3');
  assert.equal(stateSignature([0, 1]), '〜^1');
});

test('depthBand · every band at its lower edge, just under it, and the two open ends', () => {
  const at = (k) => depthBand(k) && depthBand(k).name;
  assert.equal(at(-5), 'ground');
  assert.equal(at(0.1999), 'ground');
  assert.equal(at(0.2), 'perception');
  assert.equal(at(0.3999), 'perception');
  assert.equal(at(0.4), 'gate');
  assert.equal(at(0.6), 'heart');
  assert.equal(at(0.618), 'heart');
  assert.equal(at(0.8), 'naming');
  assert.equal(at(1.0), 'recognition');
  assert.equal(at(1.1999), 'recognition');
  assert.equal(at(1.2), 'collapse');
  assert.equal(at(99), 'collapse');
  assert.equal(depthBand(Infinity), undefined);                  // every band's upper edge is open
  assert.equal(depthBand(NaN), undefined);
  assert.deepEqual(KAPPA_BANDS.map((b) => b.ring), [6, 5, 4, 3, 2, 1, 0]);
  assert.equal(KAPPA_BANDS.find((b) => b.warn).name, 'collapse');
  assert.equal(KAPPA_BANDS.find((b) => b.orphan).name, 'heart');
});

test('isOrphanZone · true only in the heart band', () => {
  assert.equal(isOrphanZone(0.7), true);
  assert.equal(isOrphanZone(KAPPA), true);
  assert.equal(isOrphanZone(0.1), false);
  assert.equal(isOrphanZone(0.9), false);
  assert.equal(isOrphanZone(Infinity), undefined);
});

test('OPS · the six operations on a tally, each leaving its input untouched', () => {
  const S = [0, 3, 5, 0, 1, 0, 2];
  const copy = [...S];
  assert.deepEqual(OPS.fire(S, 1), [0, 6, 5, 0, 1, 0, 2]);
  assert.deepEqual(OPS.fire(S, 0), [1, 3, 5, 0, 1, 0, 2]);
  assert.equal(OPS.fire([], 2)[2], 1);
  assert.equal(OPS.fire([], 2).length, 3);
  assert.deepEqual(OPS.water(S, 2), [0, 3, 2, 0, 1, 0, 2]);
  assert.deepEqual(OPS.water(S, 4), [0, 3, 5, 0, 0, 0, 2]);
  assert.equal(OPS.water([], 1)[1], 0);
  assert.deepEqual(OPS.void(S, 1, 2), [0, 0, 8, 0, 1, 0, 2]);
  assert.deepEqual(OPS.void(S, 2, 0), [5, 3, 0, 0, 1, 0, 2]);
  assert.deepEqual(OPS.void([], 0, 1), [0, 0]);
  assert.deepEqual(OPS.thunder(S), [1, 3, 5, 1, 1, 1, 2]);
  assert.deepEqual(OPS.thunder([undefined, 4]), [1, 4]);
  assert.deepEqual(OPS.echo(S), [2, 0, 1, 0, 5, 3, 0]);
  assert.deepEqual(OPS.flower(S), [0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(S, copy);
  assert.deepEqual(Object.keys(OPS), Object.keys(OP_META));
  assert.deepEqual(applyOp('fire', S, 4), OPS.fire(S, 4));
  assert.deepEqual(applyOp('void', S, 1, 2), OPS.void(S, 1, 2));
  assert.throws(() => applyOp('nope', S), /unknown op: nope/);
});

test('Kawasaki / Maekawa · alternating sums and the fold-count invariant', () => {
  assert.equal(kawasakiSum([5, 3, 2, 4]), 0);
  assert.equal(kawasakiSum([1, 2, 3]), 2);
  assert.equal(kawasakiSum([7]), 7);
  assert.equal(kawasakiSum([]), 0);
  assert.equal(kawasakiFlat([5, 3, 2, 4]), true);
  assert.equal(kawasakiFlat([1, 2, 3]), false);
  assert.equal(kawasakiFlat([0.5, 0.25], 0.25), false);           // |sum| equal to the tolerance is not flat
  assert.equal(kawasakiFlat([0.5, 0.3], 0.25), true);
  assert.equal(kawasakiFlatState([2, 1, 1, 2]), true);
  assert.equal(kawasakiFlatState([2, 1]), false);
  assert.equal(maekawaValid(5, 3), true);
  assert.equal(maekawaValid(3, 5), true);
  assert.equal(maekawaValid(4, 3), false);
  assert.equal(maekawaValid(4, 4), false);
});

test('signal decay · κ per ring crossed; clearing every ring is unbounded', () => {
  assert.equal(signalSurvival(0), 1);
  assert.equal(signalSurvival(2, 0.5), 0.25);
  assert.ok(Math.abs(signalSurvival(1) - KAPPA) < 1e-15);
  assert.equal(unclogGain(3, 1, 0.5), 2);
  assert.equal(unclogGain(3, 2, 0.5), 4);
  assert.equal(unclogGain(3, 3, 0.5), Infinity);
  assert.equal(unclogGain(2, 5), Infinity);
  assert.ok(Math.abs(unclogGain(2) - 1 / KAPPA) < 1e-12);
  const p = attenuationProfile(0.5);
  assert.equal(p.length, SPINE.length);
  assert.deepEqual(p[3], { ring: 3, glyph: '♡', name: 'heart', survivalToGround: 0.125, surviveAsPercent: 12.5 });
});

test('ringToISA95 · rings onto the factory-automation levels; rings 2 and 3 share one', () => {
  assert.equal(ringToISA95(0).layer, 'physical');
  assert.equal(ringToISA95(1).layer, 'sensing');
  assert.equal(ringToISA95(2).layer, 'control');
  assert.equal(ringToISA95(3).layer, 'control');
  assert.equal(ringToISA95(4).layer, 'operations');
  assert.equal(ringToISA95(5).layer, 'business');
  assert.equal(ringToISA95(6).layer, 'enterprise');
  assert.equal(ISA95_LAYERS.length, 6);
});

test('classifyKappaBand · counts marker phrases per band; the most wins; a tie keeps the earlier band; none is ground', () => {
  const band = (t) => classifyKappaBand(t).name;
  assert.equal(band(''), 'ground');
  assert.equal(band('the weather is mild'), 'ground');
  assert.equal(band('I feel sad and lonely today'), 'heart');
  assert.equal(band('I NOTICE it feels like rain'), 'perception');
  assert.equal(band('stepping into the room, letting it be'), 'gate');
  assert.equal(band('this is it, because of you'), 'naming');
  assert.equal(band('watching myself, who is watching'), 'recognition');
  assert.equal(band('nothing left, no ground'), 'collapse');
  assert.equal(band('i notice i feel'), 'perception');             // one each: the earlier band in the list keeps it
  assert.equal(band('i notice i feel sad'), 'heart');               // two beat one
  assert.equal(band("i can't stop"), 'ground');                     // ground's own marker, scored 1, beats nobody
  assert.equal(classifyKappaBand('love').ring, 3);
});

test('pickOpForBand / probeFromKappa · each band routes to one op and its question', () => {
  const op = (b) => pickOpForBand(b).name;
  assert.deepEqual(
    ['ground', 'perception', 'gate', 'heart', 'naming', 'recognition', 'collapse'].map(op),
    ['thunder', 'water', 'echo', 'fire', 'water', 'echo', 'flower'],
  );
  assert.equal(op('no such band'), 'echo');
  assert.deepEqual(pickOpForBand('heart'), { name: 'fire', ...OP_META.fire });
  const p = probeFromKappa(0.7);
  assert.equal(p.band.name, 'heart');
  assert.equal(p.op.name, 'fire');
  assert.equal(p.probe, OP_META.fire.probe);
  assert.equal(probeFromKappa(0.7, 'nothing left').band.name, 'collapse');
  assert.equal(probeFromKappa(0.1, '').band.name, 'ground');
});
