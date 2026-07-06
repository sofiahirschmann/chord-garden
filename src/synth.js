// The instrument. Framework-free, sample-free: raw Web Audio nodes only.
// Never touches theory or the DOM. Per-note voice = 2 slightly-detuned
// oscillators → lowpass → ADSR gain; all voices share one bus → soft
// compressor → master, plus a feedback-delay reverb send.

import { PRESETS, REVERB, MASTER, VOICE_POOL_SIZE, SCHEDULER } from './config.js';

const midiToFreq = (m) => 440 * 2 ** ((m - 69) / 12);

export function createSynth() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();

  // ------------------------------------------------------------ master bus
  const bus = ctx.createGain();
  bus.gain.value = 1;

  const compressor = ctx.createDynamicsCompressor();
  const c = MASTER.compressor;
  compressor.threshold.value = c.threshold;
  compressor.knee.value = c.knee;
  compressor.ratio.value = c.ratio;
  compressor.attack.value = c.attack;
  compressor.release.value = c.release;

  const master = ctx.createGain();
  master.gain.value = MASTER.gain;

  bus.connect(compressor);
  compressor.connect(master);
  master.connect(ctx.destination);

  // ------------------------------------------- feedback-delay reverb send
  // Two feedback loops at unrelated times, panned apart, with a lowpass in
  // each loop so the tail darkens as it decays — a wash, not an echo.
  const send = ctx.createGain();
  send.gain.value = 0; // preset sets this
  bus.connect(send);

  const wet = ctx.createGain();
  wet.gain.value = REVERB.wetLevel;
  wet.connect(compressor);

  for (const [time, pan] of [
    [REVERB.delayTime, -0.4],
    [REVERB.delayTime * 1.47, 0.4],
  ]) {
    const delay = ctx.createDelay(1);
    delay.delayTime.value = time;
    const feedback = ctx.createGain();
    feedback.gain.value = REVERB.feedback;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = REVERB.tone;
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;

    send.connect(delay);
    delay.connect(tone);
    tone.connect(feedback);
    feedback.connect(delay);
    tone.connect(panner);
    panner.connect(wet);
  }

  // ------------------------------------------------------------ voice pool
  // Oscillators start once and run forever; a voice is "off" when its gain
  // sits at zero. Reuse = retune + re-envelope, so nothing allocates while
  // playing and nothing ever hard-stops mid-sound.
  const voices = [];
  for (let i = 0; i < VOICE_POOL_SIZE; i++) {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    osc1.start();
    osc2.start();
    voices.push({ osc1, osc2, filter, gain, busyUntil: 0 });
  }

  let preset = PRESETS.meadow;
  let presetKey = 'meadow';

  function allocVoice(when) {
    let best = null;
    for (const v of voices) {
      if (v.busyUntil <= when) return v;
      if (!best || v.busyUntil < best.busyUntil) best = v;
    }
    // Steal the voice closest to done: release it quickly (never truncate —
    // a hard cut clicks), then the new envelope takes over from near-zero.
    const now = ctx.currentTime;
    best.gain.gain.cancelScheduledValues(now);
    best.gain.gain.setTargetAtTime(0, now, 0.02);
    return best;
  }

  function playNote(midi, when, duration) {
    const p = preset;
    const v = allocVoice(when);
    const freq = midiToFreq(midi + (p.octaveUp ? 12 : 0));
    const { attack, decay, sustain, release } = p.adsr;

    v.osc1.type = p.oscTypes[0];
    v.osc2.type = p.oscTypes[1];
    v.osc1.frequency.setValueAtTime(freq, when);
    v.osc2.frequency.setValueAtTime(freq, when);
    v.osc1.detune.setValueAtTime(p.detuneCents, when);
    v.osc2.detune.setValueAtTime(-p.detuneCents, when);

    // Filter envelope: swell bright through the attack, relax over the decay.
    const f = v.filter.frequency;
    v.filter.type = p.filter.type;
    v.filter.Q.setValueAtTime(p.filter.q, when);
    f.cancelScheduledValues(when);
    f.setValueAtTime(p.filter.cutoff, when);
    f.linearRampToValueAtTime(p.filter.cutoff + p.filter.envAmount, when + attack + 0.005);
    f.setTargetAtTime(p.filter.cutoff, when + attack + 0.005, decay);

    // ADSR built entirely from setTargetAtTime: it always departs from the
    // value actually playing, so reused (or stolen) voices never step — and
    // a step is a click.
    const g = v.gain.gain;
    const tOff = when + Math.max(duration, attack + 0.05);
    g.cancelScheduledValues(when);
    g.setTargetAtTime(p.voiceGain, when, Math.max(attack / 3, 0.002));
    g.setTargetAtTime(p.voiceGain * sustain, when + attack, decay);
    g.setTargetAtTime(0, tOff, release / 4);

    v.busyUntil = tOff + release;
  }

  return {
    ctx,

    // Browsers gate audio behind a user gesture; call this from the first
    // pointerdown so the first planted flower sounds instantly.
    unlock() {
      if (ctx.state !== 'running') ctx.resume();
    },

    now: () => ctx.currentTime,

    // `when` in AudioContext time (never setTimeout time); pass 0 for "now".
    playChord(midiNotes, when = 0, duration = 1) {
      const t = Math.max(when, ctx.currentTime + 0.005);
      for (const m of midiNotes) playNote(m, t, duration);
    },

    get preset() {
      return presetKey;
    },

    setPreset(name) {
      if (!PRESETS[name]) return;
      presetKey = name;
      preset = PRESETS[name];
      send.gain.setTargetAtTime(preset.reverbSend, ctx.currentTime, 0.05);
    },

    presets: PRESETS,
    scheduler: SCHEDULER,
  };
}
