// Every tunable in the project lives here. theory.js, synth.js, and the
// renderers read from these objects and nowhere else — sliders come free.

// Tension edge weights, one per named rule. The ordering is the theory flex:
// V7→I is the strongest pull in tonal music, the deceptive cadence is a real
// but weaker pull, and falling-fifth root motion is the baseline current.
export const TENSION = {
  DOMINANT_SEVENTH_RESOLUTION: 1.0, // V7 → I
  DOMINANT_RESOLUTION: 0.85, //        V  → I
  LEADING_TONE: 0.7, //                vii° → I
  PREDOMINANT_II: 0.55, //             ii → V
  PREDOMINANT_IV: 0.5, //              IV → V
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
  holdGrowSeconds: 1.6, // press this long for a full-size flower
  minHold: 0.18, // shortest note the ear should get
  maxFlowers: 48, // meadow prunes oldest beyond this
};
