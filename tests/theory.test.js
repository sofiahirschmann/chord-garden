import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  KEYS,
  spellMajorScale,
  noteNameToPc,
  diatonicChord,
  diatonicChords,
  tensionEdges,
  pullsFrom,
} from '../src/theory.js';

test('C major scale is spelled naturally', () => {
  assert.deepEqual(spellMajorScale('C'), ['C', 'D', 'E', 'F', 'G', 'A', 'B']);
});

test('flat and sharp keys are spelled with correct letters', () => {
  assert.deepEqual(spellMajorScale('F'), ['F', 'G', 'A', 'Bb', 'C', 'D', 'E']);
  assert.deepEqual(spellMajorScale('E'), ['E', 'F#', 'G#', 'A', 'B', 'C#', 'D#']);
  assert.deepEqual(spellMajorScale('Db'), ['Db', 'Eb', 'F', 'Gb', 'Ab', 'Bb', 'C']);
});

test('C major diatonic chords are spelled correctly', () => {
  const chords = diatonicChords('C');
  assert.deepEqual(chords[0].noteNames, ['C', 'E', 'G']);
  assert.deepEqual(chords[1].noteNames, ['D', 'F', 'A']);
  assert.deepEqual(chords[4].noteNames, ['G', 'B', 'D', 'F']); // V7
  assert.deepEqual(chords[6].noteNames, ['B', 'D', 'F']);
});

test('numerals, names, and qualities line up', () => {
  const chords = diatonicChords('C');
  assert.deepEqual(
    chords.map((c) => c.numeral),
    ['I', 'ii', 'iii', 'IV', 'V7', 'vi', 'vii°']
  );
  assert.deepEqual(
    chords.map((c) => c.name),
    ['C', 'Dm', 'Em', 'F', 'G7', 'Am', 'B°']
  );
  assert.deepEqual(
    chords.map((c) => c.quality),
    ['maj', 'min', 'min', 'maj', 'dom7', 'min', 'dim']
  );
});

test('MIDI notes ascend and match the note spellings', () => {
  for (const key of KEYS) {
    for (const chord of diatonicChords(key)) {
      for (let i = 0; i < chord.midi.length; i++) {
        assert.equal(chord.midi[i] % 12, noteNameToPc(chord.noteNames[i]), `${key} ${chord.name}`);
        if (i > 0) assert.ok(chord.midi[i] > chord.midi[i - 1], `${key} ${chord.name} ascends`);
      }
    }
  }
});

test('every edge has a named rule, a label, and a sane weight', () => {
  const edges = tensionEdges(diatonicChords('C'));
  assert.ok(edges.length > 0);
  for (const e of edges) {
    assert.equal(typeof e.rule, 'string');
    assert.ok(e.label.length > 0, `${e.rule} has a label`);
    assert.ok(e.weight > 0 && e.weight <= 1, `${e.rule} weight in (0, 1]`);
  }
});

test('edge-weight ordering: V7→I > V→vi > fifths baseline', () => {
  const edges = tensionEdges(diatonicChords('C'));
  const w = (from, to) => edges.find((e) => e.from === from && e.to === to).weight;
  assert.ok(w(5, 1) > w(5, 6), 'V7→I beats the deceptive cadence');
  assert.ok(w(5, 6) > w(6, 2), 'deceptive cadence beats the baseline');
  const max = Math.max(...edges.map((e) => e.weight));
  assert.equal(w(5, 1), max, 'V7→I is the strongest edge of all');
});

test('a plain V triad pulls to I more weakly than V7 does', () => {
  const withV7 = tensionEdges(diatonicChords('C'));
  const chords = diatonicChords('C');
  chords[4] = diatonicChord('C', 5); // plain V triad
  const withV = tensionEdges(chords);
  const pull = (edges) => edges.find((e) => e.from === 5 && e.to === 1);
  assert.equal(pull(withV).rule, 'DOMINANT_RESOLUTION');
  assert.ok(pull(withV).weight < pull(withV7).weight);
});

test('pullsFrom returns outgoing edges strongest-first', () => {
  const edges = tensionEdges(diatonicChords('C'));
  const pulls = pullsFrom(5, edges);
  assert.equal(pulls[0].to, 1, 'V7 wants I first');
  for (let i = 1; i < pulls.length; i++) {
    assert.ok(pulls[i - 1].weight >= pulls[i].weight);
  }
});

test('edges are consistent across keys (structure is key-independent)', () => {
  const cEdges = tensionEdges(diatonicChords('C'));
  for (const key of KEYS) {
    const kEdges = tensionEdges(diatonicChords(key));
    assert.deepEqual(
      kEdges.map((e) => [e.from, e.to, e.weight]),
      cEdges.map((e) => [e.from, e.to, e.weight]),
      `edges in ${key} match C`
    );
  }
});
