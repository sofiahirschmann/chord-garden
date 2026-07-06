// Every tunable in the project lives here. theory.js, synth.js, and the
// renderers read from these objects and nowhere else — sliders come free.

// Tension edge weights, one per named rule. The ordering is the theory flex:
// V7→I is the strongest pull in tonal music, the deceptive cadence is a real
// but weaker pull, and falling-fifth root motion is the baseline current.
export const TENSION = {
  DOMINANT_SEVENTH_RESOLUTION: 1.0, // V7 → I  (major/lydian: has the tritone)
  DOMINANT_RESOLUTION: 0.85, //        V  → I  (major dominant triad)
  LEADING_TONE: 0.7, //                vii° → I
  PREDOMINANT_II: 0.55, //             ii → V
  MODAL_DOMINANT: 0.5, //              v  → i  (minor/modal: gentler, no leading tone)
  PREDOMINANT_IV: 0.5, //              IV → V
  SUBTONIC: 0.45, //                   ♭VII → i (modal cadence from below)
  DECEPTIVE: 0.4, //                   V  → vi
  PLAGAL: 0.3, //                      IV → I
  FIFTHS_BASELINE: 0.2, //             any other falling-fifth root motion
};

// Chord voicing: roots are placed in the octave nearest this MIDI note so
// every chord sits in the same warm register regardless of key.
export const VOICING_CENTER = 57; // A3

export const SCHEDULER = {
  lookahead: 0.1, // seconds of audio scheduled ahead of the clock
  interval: 25, // ms between scheduler ticks
};

// Timbre presets. All times in seconds, frequencies in Hz.
export const PRESETS = {
  meadow: {
    label: 'Meadow',
    icon: '✿', // ✿
    oscTypes: ['triangle', 'sawtooth'],
    detuneCents: 7,
    voiceGain: 0.11,
    filter: { type: 'lowpass', cutoff: 1100, q: 0.7, envAmount: 900 },
    adsr: { attack: 0.04, decay: 0.35, sustain: 0.55, release: 0.9 },
    reverbSend: 0.4,
  },
  musicbox: {
    label: 'Music box',
    icon: '❀', // ❀
    oscTypes: ['triangle', 'sine'],
    detuneCents: 4,
    voiceGain: 0.13,
    octaveUp: true,
    filter: { type: 'lowpass', cutoff: 2600, q: 1.2, envAmount: 2200 },
    adsr: { attack: 0.005, decay: 0.6, sustain: 0.12, release: 0.8 },
    reverbSend: 0.55,
  },
};

export const REVERB = {
  delayTime: 0.16,
  feedback: 0.45,
  tone: 2400, // lowpass inside the feedback loop, keeps tails soft
  wetLevel: 0.5,
};

export const MASTER = {
  gain: 0.9,
  compressor: { threshold: -18, knee: 12, ratio: 4, attack: 0.005, release: 0.2 },
};

export const VOICE_POOL_SIZE = 16;

// Visual tunables.
export const VISUAL = {
  tensionDecay: 0.35, // per second, how fast an unanswered pull fades
  windThreshold: 0.25, // scene tension above this stirs the breeze
  holdGrowSeconds: 1.6, // hold this long to fully feed a plant on one press
  minHold: 0.18, // shortest note the ear should get
};

// Growth: music is the food. Energy accumulates per plant from musical acts;
// growth (0..1) is a smooth function of energy so a plant grows visibly rather
// than snapping between forms.
export const GROWTH = {
  birthEnergy: 0.22, // a fresh sprout on the first tap of a new plant
  tapEnergy: 0.3, // each further tap of the SAME chord grows that plant
  resolutionBurst: 0.35, // bonus when a new plant's chord RESOLVES the last one
  deceptiveBurst: 0.12, // a denied cadence still nourishes a little
  replayFeed: 0.15, // each Replay pass waters every plant that sounds
  energyForFull: 1.1, // energy at which growth reaches 1.0 (mature + bloom)
  maxPlants: 24, // the bed prunes the oldest beyond this
};

// Continuous growth (0..1) from accumulated energy, eased so early feeding
// shows fast then tapers as the plant matures. Pure — unit tested.
export function growthFromEnergy(energy) {
  const t = Math.min(1, Math.max(0, energy / GROWTH.energyForFull));
  return 1 - (1 - t) * (1 - t); // ease-out quad
}

// Named growth stages, for renderers and tooltips. Thresholds on growth (0..1).
export const STAGES = [
  { name: 'seed', from: 0.0 },
  { name: 'sprout', from: 0.2 },
  { name: 'juvenile', from: 0.45 },
  { name: 'mature', from: 0.7 },
];

export function growthStage(growth) {
  let stage = STAGES[0].name;
  for (const s of STAGES) if (growth >= s.from) stage = s.name;
  return stage;
}

// Species by chord quality. Leafy species (fern, succulent) never flower;
// flowering/fruiting species only bloom near maturity.
export const SPECIES = {
  maj: { kind: 'herb', bloom: 'flower', leafShape: 'round', maxLeaves: 8 },
  min: { kind: 'fern', bloom: 'none', leafShape: 'frond', maxLeaves: 8 },
  dim: { kind: 'succulent', bloom: 'thistle', leafShape: 'spike', maxLeaves: 7 },
  dom7: { kind: 'poppy', bloom: 'fruit', leafShape: 'round', maxLeaves: 6 },
};
