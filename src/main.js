// Wiring. Owns the audio-clock lookahead scheduler (for replay), the rAF
// visual loop (the tension scene), and the input that turns a press-and-hold
// on a trellis node into a planted, growing chord. Music is the food: planting
// births a plant, holding and resolving feed it. theory/synth/renderers stay
// ignorant of each other; this is the only place they meet.

import { createSynth } from './synth.js';
import { createGraph } from './graph.js';
import { createGarden, createBed } from './garden.js';
import { pullsFrom, KEYS } from './theory.js';
import { VISUAL, PRESETS, GROWTH } from './config.js';

const $ = (sel) => document.querySelector(sel);

const scene = $('#scene');
const trellisSvg = $('#trellis');
const bedSvg = $('#meadow-svg');
const keyPicker = $('#key-picker');
const timbreBtn = $('#timbre-toggle');
const replayBtn = $('#replay');
const clearBtn = $('#clear');
const tooltip = $('#tooltip');
const hint = $('#hint');

const synth = createSynth();
const garden = createGarden('C');
const bed = createBed(bedSvg);

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const PLANT_SOUND_SECONDS = 0.7;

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
function paintBed(growingId) {
  bed.sync(garden.plants, { growingId });
}

// ---------------------------------------------------------------- plant ---
let lastDegree = null;
let lastBorn = null; // the record from the most recent plant() — hold feeds it

// Plant (birth) a chord: sound it now, decide whether it resolved the last
// one (which nourishes the new plant), sprout it, and throb its pulls.
function plant(degree) {
  synth.unlock();
  const chord = garden.chordFor(degree);

  // Did this chord answer the pull the last one set up?
  let resolved = null;
  if (lastDegree !== null) {
    const edge = garden.edges.find((e) => e.from === lastDegree && e.to === degree);
    if (edge) {
      if (edge.rule === 'DECEPTIVE') resolved = 'deceptive';
      else if (edge.to === 1) resolved = 'resolve';
    }
  }

  const record = garden.plant(degree, { resolved });
  lastBorn = record;
  synth.playChord(chord.midi, 0, PLANT_SOUND_SECONDS);
  graph.highlightFrom(degree);
  paintBed(record.id);
  nourish(degree, record.id);

  if (resolved === 'deceptive') {
    graph.resolve(lastDegree, degree, 'deceptive');
    tensionTarget = Math.max(tensionTarget, 0.45);
    flashHint('the deceptive cadence — home’s shadow, not home');
  } else if (resolved === 'resolve') {
    graph.resolve(lastDegree, degree, 'resolve');
    tensionTarget = 0;
    flashHint('resolved home — the tonic flourishes');
  }

  // This chord's own strongest outgoing pull becomes the new tension.
  const strongest = pullsFrom(degree, garden.edges)[0];
  if (strongest) tensionTarget = Math.max(tensionTarget, strongest.weight * 0.9);

  lastDegree = degree;
}

// A soft mote of light drifts from the trellis node down into the bed and
// settles on the plant it just fed — music, made visible as nourishment.
function nourish(degree, plantId) {
  if (reduceMotion.matches) return;
  try {
    const target = bed.elementFor(plantId);
    if (!target) return;
    const p = graph.positionFor(degree);
    const tr = trellisSvg.getBoundingClientRect();
    const from = { x: tr.left + (p.x / 1000) * tr.width, y: tr.top + (p.y / 1000) * tr.height };
    const box = target.getBoundingClientRect();
    const to = { x: box.left + box.width / 2, y: box.top + box.height * 0.35 };

    const mote = document.createElement('div');
    mote.className = 'nourish-mote';
    mote.style.left = `${from.x}px`;
    mote.style.top = `${from.y}px`;
    document.body.appendChild(mote);
    const anim = mote.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.6)', opacity: 0.9 },
        { transform: `translate(${(to.x - from.x).toFixed(1)}px, ${(to.y - from.y).toFixed(1)}px) scale(1.1)`, opacity: 0 },
      ],
      { duration: 620, easing: 'cubic-bezier(0.4, 0.1, 0.5, 1)' }
    );
    anim.onfinish = () => mote.remove();
  } catch {
    /* cosmetic only — never let a mote break planting */
  }
}

// ------------------------------------------------------ hold-to-grow -------
// The instant plant on pointer-down already sounded the chord and sowed a
// sprout; holding then feeds that plant so it grows the longer you sustain.
let pressStart = null;
let pressDegree = null;

trellisSvg.addEventListener(
  'pointerdown',
  (ev) => {
    const node = ev.target.closest('.node');
    if (!node) return;
    pressStart = performance.now();
    pressDegree = degreeOfNode(node);
  },
  true
);

function endPress() {
  if (pressStart === null) return;
  const hold = (performance.now() - pressStart) / 1000;
  if (hold > 0.28 && lastBorn && lastBorn.degree === pressDegree) {
    garden.feed(lastBorn, hold * GROWTH.holdEnergyPerSec);
    paintBed(lastBorn.id);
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
// Replays the planted sequence on the AUDIO clock with a lookahead scheduler
// — never setTimeout for anything the ear judges. Each pass waters the plants
// as their chords sound, so replaying a good progression matures the bed.
let replaying = false;

function replay() {
  const plants = garden.plants;
  if (replaying || plants.length === 0) return;
  synth.unlock();
  replaying = true;
  replayBtn.textContent = 'Replaying…';

  const seq = plants.map((r) => ({
    id: r.id,
    rec: r,
    midi: garden.chordFor(r.degree).midi,
    degree: r.degree,
    dur: 0.35 + r.growth * 1.1,
  }));

  const startClock = synth.now() + 0.15;
  let t = startClock;
  const times = seq.map((s) => {
    const at = t;
    t += s.dur * 0.85;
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
    while (visual < seq.length && times[visual] <= clock) {
      graph.highlightFrom(seq[visual].degree);
      garden.feed(seq[visual].rec, GROWTH.replayFeed); // watering
      paintBed(seq[visual].id);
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
function showTooltip(chord, edges) {
  if (!chord) {
    tooltip.hidden = true;
    return;
  }
  const strongest = pullsFrom(chord.degree, edges)[0];
  const pull = strongest ? `<br><em>${strongest.label}</em>` : '';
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
const HINT_DEFAULT = 'Plant a chord. Feed it music to make it grow.';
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
  lastBorn = null;
  tensionTarget = 0;
  graph.clearHighlight();
  bed.clear();
});

window.addEventListener('resize', () => paintBed());

// ------------------------------------------------------------------ boot ---
buildKeyPicker();
synth.setPreset('meadow');
refreshTimbreLabel();
paintGraph();
paintBed();

// Deep-link demo: #play=1,4,5,1 auto-plants a progression a beat apart, so a
// link (or a screenshot) shows the bed mid-growth. Purely visual until the
// viewer clicks — audio still waits for their gesture.
const demo = new URLSearchParams(location.hash.slice(1)).get('play');
if (demo) {
  const seq = demo.split(',').map((n) => parseInt(n, 10)).filter((d) => d >= 1 && d <= 7);
  seq.forEach((degree, i) => setTimeout(() => plant(degree), 350 + i * 900));
}
