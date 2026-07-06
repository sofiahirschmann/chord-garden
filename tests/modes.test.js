import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diatonicChords, tensionEdges, spellScale, MODES, MODE_ORDER } from '../src/theory.js';

test('every listed mode builds seven chords with real qualities', () => {
  for (const mode of MODE_ORDER) {
    const chords = diatonicChords('C', mode);
    assert.equal(chords.length, 7, mode);
    for (const c of chords) assert.ok(['maj', 'min', 'dim', 'dom7'].includes(c.quality), `${mode} ${c.name}`);
  }
});

test('C natural minor is spelled and qualified correctly', () => {
  const c = diatonicChords('C', 'minor');
  assert.deepEqual(spellScale('C', 'minor'), ['C', 'D', 'Eb', 'F', 'G', 'Ab', 'Bb']);
  assert.deepEqual(c.map((x) => x.name), ['Cm', 'D°', 'Eb', 'Fm', 'Gm', 'Ab', 'Bb']);
  assert.deepEqual(c.map((x) => x.quality), ['min', 'dim', 'maj', 'min', 'min', 'maj', 'maj']);
});

test('the tonic chord actually changes quality between tonalities', () => {
  assert.equal(diatonicChords('C', 'major')[0].quality, 'maj'); // C
  assert.equal(diatonicChords('C', 'minor')[0].quality, 'min'); // Cm
  assert.equal(diatonicChords('C', 'dorian')[0].quality, 'min'); // Cm
  assert.equal(diatonicChords('C', 'mixolydian')[0].quality, 'maj'); // C
});

test('natural minor pulls home more weakly than major (no leading-tone dominant)', () => {
  const intoTonic = (chords) => tensionEdges(chords).filter((e) => e.to === 1);
  const majHome = Math.max(...intoTonic(diatonicChords('C', 'major')).map((e) => e.weight));
  const minHome = intoTonic(diatonicChords('C', 'minor'));
  const minMax = Math.max(...minHome.map((e) => e.weight));
  assert.equal(majHome, 1.0, 'major has the V7→I dominant-seventh pull');
  assert.ok(minMax < majHome, 'minor has no such strong cadence');
  assert.equal(
    tensionEdges(diatonicChords('C', 'minor')).some((e) => e.rule === 'DOMINANT_SEVENTH_RESOLUTION'),
    false,
    'natural minor has no dominant seventh'
  );
  const strongestMinHome = minHome.sort((a, b) => b.weight - a.weight)[0];
  assert.ok(['MODAL_DOMINANT', 'SUBTONIC', 'LEADING_TONE'].includes(strongestMinHome.rule));
});

test('mixolydian gets a ♭VII major that leans home (the modal cadence)', () => {
  const mix = diatonicChords('C', 'mixolydian');
  assert.equal(mix[6].name, 'Bb'); // ♭VII major
  const edge = tensionEdges(mix).find((e) => e.from === 7 && e.to === 1);
  assert.equal(edge.rule, 'SUBTONIC');
});

test('MODES all use seven distinct scale steps', () => {
  for (const mode of MODE_ORDER) {
    assert.equal(new Set(MODES[mode].steps).size, 7, mode);
  }
});
