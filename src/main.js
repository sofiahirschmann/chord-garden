// Wiring. Owns the audio-clock lookahead scheduler (for replay), the rAF
// visual loop (the tension scene), and the input that turns a press-and-hold
// on a trellis node into a planted, growing chord. theory/synth/renderers
// stay ignorant of each other; this is the only place they meet.

import { createSynth } from './synth.js';
import { createGraph } from './graph.js';
import { createGarden, renderMeadow } from './garden.js';
import { pullsFrom } from './theory.js';
import { KEYS } from './theory.js';
import { VISUAL, PRESETS } from './config.js';

const $ = (sel) => document.querySelector(sel);

const scene = $('#scene');
const trellisSvg = $('#trellis');
const meadowSvg = $('#meadow-svg');
const keyPicker = $('#key-picker');
const timbreBtn = $('#timbre-toggle');
const replayBtn = $('#replay');
const clearBtn = $('#clear');
const tooltip = $('#tooltip');
const hint = $('#hint');

const synth = createSynth();
const garden = createGarden('C');

// ---------------------------------------------------------------- scene ---
// One number tells the whole scene how unresolved it feels. Planting a
// dominant raises it; resolving lowers it; it decays on its own so a garden
// left alone drifts back to calm.
let tension = 0;
let tensionTarget = 0;
let lastFrame = performance.now();

function frame(now) {
  const dt = Math.min((now - lastFrame) / 1000, 0.1);
  lastFrame = now;
  // ease toward target, then bleed the target down so pulls fade if ignored
  tension += (tensionTarget - tension) * Math.min(1, dt * 6);
  tensionTarget = Math.max(0, tensionTarget - VISUAL.tensionDecay * dt);
  scene.style.setProperty('--tension', tension.toFixed(3));
  scene.classList.toggle('windy', tension > VISUAL.windThreshold);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------------------------------------------------------------- graph ---
const graph = createGraph(trellisSvg, {
  onPlant: (degree) => plant(degree),
  onHover: (chord, edges) => showTooltip(chord, edges),
});

function paintGraph() {
  graph.render(garden.chords, garden.edges);
}
function paintMeadow(blooming) {
  renderMeadow(meadowSvg, garden.planted, { blooming });
}

// ---------------------------------------------------------------- plant ---
let lastDegree = null;

// A chord is planted with a hold duration (seconds). Sound it now, grow its
// flower, throb its outgoing pulls, and react to how it followed the last.
function plant(degree, hold = 0.5) {
  synth.unlock();
  const chord = garden.chordFor(degree);

  const record = garden.plant(degree, hold);
  synth.playChord(chord.midi, 0, Math.max(hold, VISUAL.minHold));
  graph.highlightFrom(degree);
  paintMeadow(record);

  // Did this chord answer the pull the last one set up?
  if (lastDegree !== null) {
    const edge = garden.edges.find((e) => e.from === lastDegree && e.to === degree);
    if (edge) {
      if (edge.rule === 'DECEPTIVE') {
        graph.resolve(lastDegree, degree, 'deceptive');
        tensionTarget = Math.max(tensionTarget, 0.45); // the ear stays unsettled
        flashHint('the deceptive cadence — home’s shadow, not home');
      } else if (edge.to === 1) {
        graph.resolve(lastDegree, degree, 'resolve');
        tensionTarget = 0; // resolved to tonic: the scene calms
        flashHint('resolved home');
      }
    }
  }

  // This chord's own strongest outgoing pull becomes the new tension.
  const strongest = pullsFrom(degree, garden.edges)[0];
  if (strongest) tensionTarget = Math.max(tensionTarget, strongest.weight * 0.9);

  lastDegree = degree;
}

// ------------------------------------------------------ hold-to-grow -------
// Press a node and hold to grow a bigger flower / longer note. Because a
// press should sound instantly, we play a short chord on pointerdown via
// graph's onPlant, then, on release, re-plant with the true hold length.
let pressStart = null;
let pressDegree = null;

trellisSvg.addEventListener(
  'pointerdown',
  (ev) => {
    const node = ev.target.closest('.node');
    if (!node) return;
    // graph's own pointerdown already fired plant() with the default hold
    // for an instant sound; remember the press so release can correct it.
    pressStart = performance.now();
    pressDegree = degreeOfNode(node);
  },
  true
);

function endPress() {
  if (pressStart === null) return;
  const hold = (performance.now() - pressStart) / 1000;
  // The instant plant on pointerdown already sounded the chord and told the
  // tension story; a longer hold only grows the flower — no second attack.
  if (hold > 0.28 && pressDegree !== null) {
    const last = garden.planted[garden.planted.length - 1];
    if (last && last.degree === pressDegree) {
      const grown = (hold - VISUAL.minHold) / (VISUAL.holdGrowSeconds - VISUAL.minHold);
      last.size = Math.min(1, Math.max(last.size, grown));
      paintMeadow();
    }
  }
  pressStart = null;
  pressDegree = null;
}
window.addEventListener('pointerup', endPress);
window.addEventListener('pointercancel', endPress);

function degreeOfNode(node) {
  const idx = [...node.parentNode.children].indexOf(node);
  return garden.chords[idx]?.degree ?? null;
}

// ---------------------------------------------------------------- replay ---
// Replays the planted sequence on the AUDIO clock with a lookahead
// scheduler — never setTimeout for anything the ear judges. Visuals are
// nudged from a light rAF poll of the audio clock.
let replaying = false;

function replay() {
  if (replaying || garden.planted.length === 0) return;
  synth.unlock();
  replaying = true;
  replayBtn.textContent = 'Replaying…';

  const seq = garden.planted.map((r) => ({
    degree: r.degree,
    midi: garden.chordFor(r.degree).midi,
    dur: 0.35 + r.size * 1.1,
  }));

  const startClock = synth.now() + 0.15;
  let t = startClock;
  const times = seq.map((s) => {
    const at = t;
    t += s.dur * 0.85; // slight overlap so it phrases, not marches
    return at;
  });
  const endClock = t + 0.6;

  let scheduled = 0;
  let visual = 0;

  const { lookahead, interval } = synth.scheduler;
  const timer = setInterval(() => {
    const clock = synth.now();
    while (scheduled < seq.length && times[scheduled] < clock + lookahead) {
      synth.playChord(seq[scheduled].midi, times[scheduled], seq[scheduled].dur);
      scheduled++;
    }
    // fire visuals as their audio time arrives
    while (visual < seq.length && times[visual] <= clock) {
      graph.highlightFrom(seq[visual].degree);
      visual++;
    }
    if (clock > endClock) {
      clearInterval(timer);
      replaying = false;
      replayBtn.textContent = 'Replay';
    }
  }, interval);
}

// ---------------------------------------------------------------- tooltip --
let tooltipHideTimer = null;

function showTooltip(chord, edges) {
  if (!chord) {
    tooltip.hidden = true;
    return;
  }
  const strongest = pullsFrom(chord.degree, edges)[0];
  const pull = strongest
    ? `<br><em>${strongest.label}</em>`
    : '';
  tooltip.innerHTML = `<strong>${chord.numeral}</strong> · ${chord.name}${pull}`;
  const p = graph.positionFor(chord.degree);
  const rect = trellisSvg.getBoundingClientRect();
  const sx = rect.left + (p.x / 1000) * rect.width;
  const sy = rect.top + (p.y / 1000) * rect.height;
  tooltip.hidden = false;
  const tw = tooltip.offsetWidth;
  tooltip.style.left = `${Math.max(8, Math.min(window.innerWidth - tw - 8, sx - tw / 2))}px`;
  tooltip.style.top = `${sy + rect.height * 0.075 + 12}px`;
}

let hintTimer = null;
const HINT_DEFAULT = 'Plant a chord. Listen for where it wants to go.';
function flashHint(text) {
  hint.textContent = text;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => (hint.textContent = HINT_DEFAULT), 2600);
}

// --------------------------------------------------------------- controls --
function buildKeyPicker() {
  keyPicker.replaceChildren(
    ...KEYS.map((k) => {
      const o = document.createElement('option');
      o.value = k;
      o.textContent = `${k} major`;
      return o;
    })
  );
  keyPicker.value = garden.key;
}

keyPicker.addEventListener('change', () => {
  garden.setKey(keyPicker.value);
  lastDegree = null;
  tensionTarget = 0;
  paintGraph();
});

function refreshTimbreLabel() {
  const p = PRESETS[synth.preset];
  timbreBtn.textContent = `${p.icon} ${p.label}`;
}
timbreBtn.addEventListener('click', () => {
  synth.unlock();
  const keys = Object.keys(PRESETS);
  const next = keys[(keys.indexOf(synth.preset) + 1) % keys.length];
  synth.setPreset(next);
  refreshTimbreLabel();
});

replayBtn.addEventListener('click', replay);
clearBtn.addEventListener('click', () => {
  garden.clear();
  lastDegree = null;
  tensionTarget = 0;
  graph.clearHighlight();
  paintMeadow();
});

window.addEventListener('resize', () => paintMeadow());

// ------------------------------------------------------------------ boot ---
buildKeyPicker();
synth.setPreset('meadow');
refreshTimbreLabel();
paintGraph();
paintMeadow();

// Deep-link demo: #play=1,4,5,1 auto-plants a progression a beat apart, so a
// link (or a screenshot) can show the garden mid-bloom. Purely visual until
// the viewer clicks — audio still waits for their gesture.
const demo = new URLSearchParams(location.hash.slice(1)).get('play');
if (demo) {
  const seq = demo.split(',').map((n) => parseInt(n, 10)).filter((d) => d >= 1 && d <= 7);
  seq.forEach((degree, i) => setTimeout(() => plant(degree, 0.7 + (i % 3) * 0.3), 350 + i * 900));
}
