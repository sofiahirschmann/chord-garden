// THE BRAIN. Pure functions only: no audio, no DOM. Chord construction,
// Roman-numeral labeling, and the rule-based tension model. Every edge
// weight is traceable to a named rule in config.TENSION — no vibes.

import { TENSION, VOICING_CENTER } from './config.js';

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];

// Keys offered by the picker, in circle-of-fifths order from C.
export const KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'];

const DEGREE_QUALITY = [null, 'maj', 'min', 'min', 'maj', 'maj', 'min', 'dim'];
const DEGREE_NUMERAL = [null, 'I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'];

export function noteNameToPc(name) {
  const letter = name[0].toUpperCase();
  let pc = LETTER_PC[letter];
  for (const acc of name.slice(1)) {
    if (acc === '#') pc += 1;
    else if (acc === 'b') pc -= 1;
  }
  return ((pc % 12) + 12) % 12;
}

const ACCIDENTALS = { '-2': 'bb', '-1': 'b', 0: '', 1: '#', 2: '##' };

// Spell the major scale of `tonic` with correct letters (one of each,
// accidentals as needed): F major yields Bb, not A#.
export function spellMajorScale(tonic) {
  const tonicPc = noteNameToPc(tonic);
  const tonicLetterIdx = LETTERS.indexOf(tonic[0].toUpperCase());
  return MAJOR_STEPS.map((step, i) => {
    const letter = LETTERS[(tonicLetterIdx + i) % 7];
    const targetPc = (tonicPc + step) % 12;
    let diff = targetPc - LETTER_PC[letter];
    if (diff > 6) diff -= 12;
    if (diff < -6) diff += 12;
    return letter + ACCIDENTALS[diff];
  });
}

function midiForRoot(pc) {
  // Root in the octave nearest VOICING_CENTER, so every key sits in the
  // same warm register.
  let midi = pc + 12 * Math.floor((VOICING_CENTER - pc) / 12 + 0.5);
  return midi;
}

// Diatonic chord on `degree` (1..7) of the major key. Root-position triad,
// or the diatonic seventh chord when `seventh` is true.
export function diatonicChord(key, degree, { seventh = false } = {}) {
  const scale = spellMajorScale(key);
  const steps = seventh ? [0, 2, 4, 6] : [0, 2, 4];
  const noteNames = steps.map((s) => scale[(degree - 1 + s) % 7]);
  const rootPc = noteNameToPc(noteNames[0]);
  const rootMidi = midiForRoot(rootPc);
  let prev = rootMidi;
  const midi = noteNames.map((n, i) => {
    if (i === 0) return rootMidi;
    let m = rootMidi + (((noteNameToPc(n) - rootPc) % 12) + 12) % 12;
    while (m <= prev) m += 12;
    prev = m;
    return m;
  });

  const quality = seventh && degree === 5 ? 'dom7' : DEGREE_QUALITY[degree];
  const numeral = DEGREE_NUMERAL[degree] + (seventh ? '7' : '');
  return {
    degree,
    numeral,
    quality,
    seventh,
    noteNames,
    midi,
    name: chordName(noteNames[0], quality),
  };
}

function chordName(root, quality) {
  switch (quality) {
    case 'maj':
      return root;
    case 'min':
      return root + 'm';
    case 'dim':
      return root + '°';
    case 'dom7':
      return root + '7';
    default:
      return root;
  }
}

// The seven trellis nodes: diatonic triads, except V which the garden
// plants as V7 — the fattest pull in the model is the marquee interaction.
export function diatonicChords(key) {
  return [1, 2, 3, 4, 5, 6, 7].map((d) => diatonicChord(key, d, { seventh: d === 5 }));
}

// --------------------------------------------------------------- tension --

// Ordered rule table: first match wins. Each rule sees (from, to) chord
// objects and returns true if it applies. `label` is the ink-annotation
// shown in tooltips — the theory jargon lives there, not in the primary UI.
const EDGE_RULES = [
  {
    rule: 'DOMINANT_SEVENTH_RESOLUTION',
    applies: (f, t) => f.degree === 5 && f.seventh && t.degree === 1,
    label: 'V7 → I — the tritone inside V7 snaps shut into the tonic. The strongest pull in tonal music.',
  },
  {
    rule: 'DOMINANT_RESOLUTION',
    applies: (f, t) => f.degree === 5 && !f.seventh && t.degree === 1,
    label: 'V → I — the authentic cadence: dominant home to tonic.',
  },
  {
    rule: 'LEADING_TONE',
    applies: (f, t) => f.degree === 7 && t.degree === 1,
    label: 'vii° → I — the leading tone aches upward into the tonic.',
  },
  {
    rule: 'PREDOMINANT_II',
    applies: (f, t) => f.degree === 2 && t.degree === 5,
    label: 'ii → V — predominant to dominant, the engine of most progressions.',
  },
  {
    rule: 'PREDOMINANT_IV',
    applies: (f, t) => f.degree === 4 && t.degree === 5,
    label: 'IV → V — the subdominant leans into the dominant.',
  },
  {
    rule: 'DECEPTIVE',
    applies: (f, t) => f.degree === 5 && t.degree === 6,
    label: 'V → vi — the deceptive cadence: the ear expects home and lands on its shadow.',
  },
  {
    rule: 'PLAGAL',
    applies: (f, t) => f.degree === 4 && t.degree === 1,
    label: 'IV → I — the plagal cadence, the “amen” ending.',
  },
  {
    rule: 'FIFTHS_BASELINE',
    applies: (f, t) => (noteNameToPc(f.noteNames[0]) - noteNameToPc(t.noteNames[0]) + 12) % 12 === 7,
    label: 'Root falls a fifth — the default current of tonal motion.',
  },
];

// All tension edges between the given chords (the seven trellis nodes).
// Returns [{ from, to, weight, rule, label }] with degrees for from/to.
export function tensionEdges(chords = diatonicChords('C')) {
  const edges = [];
  for (const from of chords) {
    for (const to of chords) {
      if (from.degree === to.degree) continue;
      const match = EDGE_RULES.find((r) => r.applies(from, to));
      if (!match) continue;
      edges.push({
        from: from.degree,
        to: to.degree,
        weight: TENSION[match.rule],
        rule: match.rule,
        label: match.label,
      });
    }
  }
  return edges;
}

// Outgoing pulls for a degree, strongest first — what the graph animates
// after a chord is planted.
export function pullsFrom(degree, edges) {
  return edges.filter((e) => e.from === degree).sort((a, b) => b.weight - a.weight);
}
