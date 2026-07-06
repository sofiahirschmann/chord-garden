// THE BRAIN. Pure functions only: no audio, no DOM. Scale spelling, chord
// construction, Roman-numeral labeling, and the rule-based tension model —
// now generalized across modes. Chord quality is derived from intervals and
// the tension model from interval relationships to the tonic, so the same
// engine describes C major, C minor, C dorian… and every edge weight is still
// traceable to a named rule in config.TENSION.

import { TENSION, VOICING_CENTER } from './config.js';

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const ACCIDENTALS = { '-2': 'bb', '-1': 'b', 0: '', 1: '#', 2: '##' };

// Tonics offered by the picker, in circle-of-fifths order from C.
export const KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'];

// Tonalities: each is a rotation/alteration of the diatonic scale, given as
// semitone steps from the tonic. Same engine builds all of them; the chords
// (and their moods) fall out of the steps.
export const MODES = {
  major: { label: 'Major', steps: [0, 2, 4, 5, 7, 9, 11], mood: 'bright' },
  minor: { label: 'Minor', steps: [0, 2, 3, 5, 7, 8, 10], mood: 'dark' },
  dorian: { label: 'Dorian', steps: [0, 2, 3, 5, 7, 9, 10], mood: 'folk' },
  mixolydian: { label: 'Mixolydian', steps: [0, 2, 4, 5, 7, 9, 10], mood: 'bluesy' },
  lydian: { label: 'Lydian', steps: [0, 2, 4, 6, 7, 9, 11], mood: 'dreamy' },
  phrygian: { label: 'Phrygian', steps: [0, 1, 3, 5, 7, 8, 10], mood: 'Spanish' },
};

export const MODE_ORDER = ['major', 'minor', 'dorian', 'mixolydian', 'lydian', 'phrygian'];

export function noteNameToPc(name) {
  const letter = name[0].toUpperCase();
  let pc = LETTER_PC[letter];
  for (const acc of name.slice(1)) {
    if (acc === '#') pc += 1;
    else if (acc === 'b') pc -= 1;
  }
  return ((pc % 12) + 12) % 12;
}

// Spell a mode's scale from `tonic` with correct letters (one of each,
// accidentals as needed): F major yields Bb not A#; C minor yields Eb, Ab, Bb.
export function spellScale(tonic, mode = 'major') {
  const steps = MODES[mode].steps;
  const tonicPc = noteNameToPc(tonic);
  const tonicLetterIdx = LETTERS.indexOf(tonic[0].toUpperCase());
  return steps.map((step, i) => {
    const letter = LETTERS[(tonicLetterIdx + i) % 7];
    const targetPc = (tonicPc + step) % 12;
    let diff = targetPc - LETTER_PC[letter];
    if (diff > 6) diff -= 12;
    if (diff < -6) diff += 12;
    return letter + ACCIDENTALS[diff];
  });
}

// kept for callers/tests that want the major scale by name
export const spellMajorScale = (tonic) => spellScale(tonic, 'major');

function triadQuality(rootPc, thirdPc, fifthPc) {
  const third = (thirdPc - rootPc + 12) % 12;
  const fifth = (fifthPc - rootPc + 12) % 12;
  if (third === 4 && fifth === 7) return 'maj';
  if (third === 3 && fifth === 7) return 'min';
  if (third === 3 && fifth === 6) return 'dim';
  if (third === 4 && fifth === 8) return 'aug';
  return 'maj';
}

function romanNumeral(degree, quality) {
  const r = ROMAN[degree];
  if (quality === 'min') return r.toLowerCase();
  if (quality === 'dim') return r.toLowerCase() + '°';
  return r; // maj / dom7 stay uppercase
}

function chordName(root, quality) {
  switch (quality) {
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

function midiForRoot(pc) {
  // Root in the octave nearest VOICING_CENTER, so every chord sits in the
  // same warm register.
  return pc + 12 * Math.floor((VOICING_CENTER - pc) / 12 + 0.5);
}

// Diatonic chord on `degree` (1..7) of `tonic` in `mode`. Root-position triad,
// or the diatonic seventh chord when `seventh` is true. Quality is read from
// the intervals, so it's correct in any mode.
export function diatonicChord(tonic, degree, { seventh = false, mode = 'major' } = {}) {
  const scale = spellScale(tonic, mode);
  const at = (s) => scale[(degree - 1 + s) % 7];
  const noteNames = (seventh ? [0, 2, 4, 6] : [0, 2, 4]).map(at);
  const rootPc = noteNameToPc(noteNames[0]);
  const triadQ = triadQuality(rootPc, noteNameToPc(at(2)), noteNameToPc(at(4)));

  let quality = triadQ;
  if (seventh) {
    const seventhInterval = (noteNameToPc(at(6)) - rootPc + 12) % 12;
    if (triadQ === 'maj' && seventhInterval === 10) quality = 'dom7';
  }

  let prev = midiForRoot(rootPc);
  const midi = noteNames.map((n, i) => {
    if (i === 0) return prev;
    let m = midiForRoot(rootPc) + (((noteNameToPc(n) - rootPc) % 12) + 12) % 12;
    while (m <= prev) m += 12;
    prev = m;
    return m;
  });

  return {
    degree,
    numeral: romanNumeral(degree, quality) + (seventh ? '7' : ''),
    quality,
    seventh,
    noteNames,
    midi,
    name: chordName(noteNames[0], quality),
  };
}

// The seven trellis nodes for a tonality. The chord on the dominant scale
// degree is planted as a seventh only when it's a true dominant seventh
// (a major triad) — that's the marquee pull; minor/modal dominants stay
// plain triads, which is exactly why they feel gentler.
export function diatonicChords(tonic, mode = 'major') {
  return [1, 2, 3, 4, 5, 6, 7].map((d) => {
    if (d === 5) {
      const triad = diatonicChord(tonic, d, { mode });
      return triad.quality === 'maj' ? diatonicChord(tonic, d, { seventh: true, mode }) : triad;
    }
    return diatonicChord(tonic, d, { mode });
  });
}

// --------------------------------------------------------------- tension --

const LABELS = {
  DOMINANT_SEVENTH_RESOLUTION: 'The dominant seventh’s tritone snaps shut into the tonic — the strongest pull in tonal music.',
  DOMINANT_RESOLUTION: 'A major dominant resolves home to the tonic — the authentic cadence.',
  LEADING_TONE: 'The leading tone, a semitone under the tonic, aches upward into it.',
  MODAL_DOMINANT: 'A minor dominant (v → i): with no leading tone, the pull home is gentler than a major key’s.',
  SUBTONIC: '♭VII → i — the modal cadence, leaning home from a whole step below with no leading tone.',
  PREDOMINANT_II: 'Supertonic to dominant (ii → V) — predominant motion, the engine of most progressions.',
  PREDOMINANT_IV: 'Subdominant to dominant (IV → V) — leaning toward the dominant.',
  DECEPTIVE: 'The deceptive cadence: the ear expects home and lands on its shadow instead.',
  PLAGAL: 'The plagal cadence (IV → I) — the “amen” ending.',
  FIFTHS_BASELINE: 'Root falls a fifth — the default current of tonal motion.',
};

// All tension edges between the given chords. Everything is derived from each
// chord's interval to the tonic (`rel`) and between roots, so one rule table
// describes every mode. Returns [{ from, to, weight, rule, label }] by degree.
export function tensionEdges(chords = diatonicChords('C')) {
  const tonicChord = chords.find((c) => c.degree === 1) || chords[0];
  const tonicPc = noteNameToPc(tonicChord.noteNames[0]);
  const rel = (c) => (noteNameToPc(c.noteNames[0]) - tonicPc + 12) % 12;
  const fifthFall = (f, t) =>
    (noteNameToPc(f.noteNames[0]) - noteNameToPc(t.noteNames[0]) + 12) % 12 === 7;
  const isTonic = (c) => c.degree === 1;

  const ruleFor = (f, t) => {
    const rf = rel(f);
    const rt = rel(t);
    const dom = f.quality === 'maj' || f.quality === 'dom7';
    if (isTonic(t) && f.quality === 'dom7' && rf === 7) return 'DOMINANT_SEVENTH_RESOLUTION';
    if (isTonic(t) && f.quality === 'maj' && rf === 7) return 'DOMINANT_RESOLUTION';
    if (isTonic(t) && f.quality === 'dim' && rf === 11) return 'LEADING_TONE';
    if (isTonic(t) && f.quality === 'min' && rf === 7) return 'MODAL_DOMINANT';
    if (isTonic(t) && f.quality === 'maj' && rf === 10) return 'SUBTONIC';
    if (rt === 7 && rf === 2) return 'PREDOMINANT_II';
    if (rt === 7 && rf === 5) return 'PREDOMINANT_IV';
    if (rf === 7 && dom && (rt === 8 || rt === 9) && !isTonic(t)) return 'DECEPTIVE';
    if (isTonic(t) && rf === 5) return 'PLAGAL';
    if (fifthFall(f, t)) return 'FIFTHS_BASELINE';
    return null;
  };

  const edges = [];
  for (const from of chords) {
    for (const to of chords) {
      if (from.degree === to.degree) continue;
      const rule = ruleFor(from, to);
      if (!rule) continue;
      edges.push({ from: from.degree, to: to.degree, weight: TENSION[rule], rule, label: LABELS[rule] });
    }
  }
  return edges;
}

// Outgoing pulls for a degree, strongest first — what the graph animates
// after a chord is planted.
export function pullsFrom(degree, edges) {
  return edges.filter((e) => e.from === degree).sort((a, b) => b.weight - a.weight);
}
