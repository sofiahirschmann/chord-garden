// Wiring. Owns the audio-clock lookahead scheduler (for replay), the rAF
// visual loop (the tension scene), and the seed-packet shelf that drops up to
// three tonality panels onto the plot. All panels share one tonic; each is its
// own mode (major, minor, dorian…), so the chords themselves change and you
// hear the difference — and each is its own tonal world (own tension +
// resolution). Every plant they sow grows in one shared soil bed. theory/synth/
// renderers stay ignorant of each other; this is where they meet.

import { createSynth } from './synth.js';
import { createGraph } from './graph.js';
import { createGarden, createBed } from './garden.js';
import { diatonicChords, tensionEdges, pullsFrom, KEYS, MODES, MODE_ORDER } from './theory.js';
import { VISUAL, PRESETS, GROWTH } from './config.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const MAX_PANELS = 3;
const PLANT_SOUND_SECONDS = 0.7;
const $ = (sel) => document.querySelector(sel);

const scene = $('#scene');
const shelf = $('#shelf');
const plot = $('#plot');
const plotEmpty = $('#plot-empty');
const tonicPicker = $('#tonic-picker');
const timbreBtn = $('#timbre-toggle');
const replayBtn = $('#replay');
const clearBtn = $('#clear');
const tooltip = $('#tooltip');
const hint = $('#hint');

const synth = createSynth();
const garden = createGarden();
const bed = createBed($('#meadow-svg'));
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

let tonic = 'C'; // shared by every panel; the mode is what varies
const panels = []; // { id, mode, chords, edges, graph, svg, card, lastDegree }
let panelSeq = 1;
let current = null; // { panelId, degree, record } — taps grow this until full

const modeLabel = (mode) => MODES[mode].label.toLowerCase();

// ---------------------------------------------------------------- scene ---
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

function paintBed(growingId) {
  bed.sync(garden.plants, { growingId });
}

// ---------------------------------------------------------------- panels ---
function renderPanel(panel) {
  panel.chords = diatonicChords(tonic, panel.mode);
  panel.edges = tensionEdges(panel.chords);
  panel.graph.render(panel.chords, panel.edges, { tonic, mode: modeLabel(panel.mode) });
  panel.svg.setAttribute('aria-label', `${tonic} ${modeLabel(panel.mode)} chord trellis`);
}

function addMode(mode) {
  if (!MODES[mode]) return false;
  if (panels.length >= MAX_PANELS) {
    flashHint('Three tonalities is the max — remove one to add another.');
    return false;
  }
  if (panels.some((p) => p.mode === mode)) {
    flashHint(`${tonic} ${modeLabel(mode)} is already on the plot.`);
    return false;
  }

  const card = document.createElement('div');
  card.className = 'panel';
  card.dataset.mode = mode;

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'panel-trellis');
  svg.setAttribute('role', 'group');

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'panel-remove';
  remove.setAttribute('aria-label', `Remove ${modeLabel(mode)}`);
  remove.textContent = '×';

  card.append(svg, remove);
  plot.insertBefore(card, plotEmpty);

  const panel = { id: panelSeq++, mode, chords: null, edges: null, svg, card, lastDegree: null, graph: null };
  panel.graph = createGraph(svg, {
    onPlant: (degree) => plant(panel, degree),
    onHover: (chord, e) => showTooltip(panel, chord, e),
  });
  renderPanel(panel);

  remove.addEventListener('click', () => removePanel(panel));
  panels.push(panel);
  refreshPlot();
  return true;
}

function removePanel(panel) {
  panel.card.remove();
  const i = panels.indexOf(panel);
  if (i >= 0) panels.splice(i, 1);
  if (current && current.panelId === panel.id) current = null;
  refreshPlot();
}

function setTonic(next) {
  tonic = next;
  current = null;
  panels.forEach((p) => {
    p.lastDegree = null;
    renderPanel(p);
  });
}

function refreshPlot() {
  plot.dataset.count = panels.length;
  plotEmpty.hidden = panels.length > 0;
  const modesOnPlot = new Set(panels.map((p) => p.mode));
  const full = panels.length >= MAX_PANELS;
  shelf.querySelectorAll('.packet').forEach((pk) => {
    const used = modesOnPlot.has(pk.dataset.mode);
    pk.classList.toggle('used', used);
    pk.setAttribute('aria-disabled', String(used || full));
  });
}

// ---------------------------------------------------------------- plant ---
// A tap on a chord in a panel: sound it, then either GROW the current plant
// (same panel + chord, not yet full) or SOW a new one. A new plant that
// resolves this panel's previous chord gets a growth burst.
function plant(panel, degree) {
  synth.unlock();
  const chord = panel.chords.find((c) => c.degree === degree);

  let resolved = null;
  if (panel.lastDegree !== null && panel.lastDegree !== degree) {
    const edge = panel.edges.find((e) => e.from === panel.lastDegree && e.to === degree);
    if (edge) {
      if (edge.rule === 'DECEPTIVE') resolved = 'deceptive';
      else if (edge.to === 1) resolved = 'resolve';
    }
  }

  let record;
  if (current && current.panelId === panel.id && current.degree === degree && current.record.growth < 0.999) {
    record = garden.feed(current.record, GROWTH.tapEnergy);
  } else {
    record = garden.plant(chord, { resolved, panelId: panel.id });
    current = { panelId: panel.id, degree, record };
  }

  synth.playChord(chord.midi, 0, PLANT_SOUND_SECONDS);
  panel.graph.highlightFrom(degree);
  paintBed(record.id);
  nourish(panel, degree, record.id);

  if (resolved === 'deceptive') {
    panel.graph.resolve(panel.lastDegree, degree, 'deceptive');
    tensionTarget = Math.max(tensionTarget, 0.45);
    flashHint('the deceptive cadence — home’s shadow, not home');
  } else if (resolved === 'resolve') {
    panel.graph.resolve(panel.lastDegree, degree, 'resolve');
    tensionTarget = 0;
    flashHint('resolved home — the tonic flourishes');
  }

  const strongest = pullsFrom(degree, panel.edges)[0];
  if (strongest) tensionTarget = Math.max(tensionTarget, strongest.weight * 0.9);

  panel.lastDegree = degree;
}

// A soft mote of light drifts from the tapped node down into the bed and
// settles on the plant it just fed — music, made visible as nourishment.
function nourish(panel, degree, plantId) {
  if (reduceMotion.matches) return;
  try {
    const target = bed.elementFor(plantId);
    if (!target) return;
    const p = panel.graph.positionFor(degree);
    const tr = panel.svg.getBoundingClientRect();
    const box = panel.svg.viewBox.baseVal;
    const from = { x: tr.left + (p.x / box.width) * tr.width, y: tr.top + (p.y / box.height) * tr.height };
    const tb = target.getBoundingClientRect();
    const to = { x: tb.left + tb.width / 2, y: tb.top + tb.height * 0.35 };

    const mote = document.createElement('div');
    mote.className = 'nourish-mote';
    mote.style.left = `${from.x}px`;
    mote.style.top = `${from.y}px`;
    document.body.appendChild(mote);
    mote.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.6)', opacity: 0.9 },
        { transform: `translate(${(to.x - from.x).toFixed(1)}px, ${(to.y - from.y).toFixed(1)}px) scale(1.1)`, opacity: 0 },
      ],
      { duration: 620, easing: 'cubic-bezier(0.4, 0.1, 0.5, 1)' }
    ).onfinish = () => mote.remove();
  } catch {
    /* cosmetic only — never let a mote break planting */
  }
}

// --------------------------------------------------------- seed packets ---
function buildShelf() {
  shelf.replaceChildren(
    ...MODE_ORDER.map((mode) => {
      const pk = document.createElement('button');
      pk.type = 'button';
      pk.className = 'packet';
      pk.dataset.mode = mode;
      pk.setAttribute('aria-label', `Add ${MODES[mode].label} tonality`);
      pk.innerHTML = `<span class="packet-key">${MODES[mode].label}</span><span class="packet-sub">${MODES[mode].mood}</span>`;
      pk.addEventListener('pointerdown', (ev) => startPacketDrag(ev, mode, pk));
      pk.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          tryAdd(mode, pk);
        }
      });
      return pk;
    })
  );
}

function tryAdd(mode, pk) {
  if (pk.getAttribute('aria-disabled') === 'true') {
    flashHint(
      panels.length >= MAX_PANELS
        ? 'Three tonalities is the max — remove one first.'
        : `${tonic} ${modeLabel(mode)} is already growing.`
    );
    return;
  }
  addMode(mode);
}

// Pointer-based drag so it works on touch. A short press without moving is a
// tap (adds the tonality); dragging shows a ghost and adds when dropped on the plot.
function startPacketDrag(ev, mode, pk) {
  ev.preventDefault();
  const startX = ev.clientX;
  const startY = ev.clientY;
  let ghost = null;
  let dragging = false;

  const overPlot = (e) => {
    const r = plot.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  };

  const move = (e) => {
    if (!dragging && Math.hypot(e.clientX - startX, e.clientY - startY) > 6) {
      dragging = true;
      ghost = pk.cloneNode(true);
      ghost.classList.add('packet-ghost');
      document.body.appendChild(ghost);
    }
    if (ghost) {
      ghost.style.left = `${e.clientX}px`;
      ghost.style.top = `${e.clientY}px`;
      plot.classList.toggle('drop-active', overPlot(e) && panels.length < MAX_PANELS);
    }
  };

  const up = (e) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    plot.classList.remove('drop-active');
    if (ghost) ghost.remove();
    if (!dragging || overPlot(e)) tryAdd(mode, pk);
  };

  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
}

// ---------------------------------------------------------------- replay ---
// Replays every plant in the bed on the AUDIO clock with a lookahead scheduler
// — never setTimeout for anything the ear judges. Each pass waters the plants
// as their chords sound. Plants carry their own midi + panel, so replay works
// across all keys on the plot.
let replaying = false;

function replay() {
  const plants = garden.plants;
  if (replaying || plants.length === 0) return;
  synth.unlock();
  replaying = true;
  replayBtn.textContent = 'Replaying…';

  const seq = plants.map((r) => ({ rec: r, midi: r.midi, dur: 0.35 + r.growth * 1.1 }));
  const startClock = synth.now() + 0.15;
  let t = startClock;
  const times = seq.map((s) => {
    const at = t;
    t += s.dur * 0.85;
    return at;
  });
  const endClock = t + 0.6;

  const panelOf = (id) => panels.find((p) => p.id === id);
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
      const rec = seq[visual].rec;
      panelOf(rec.panelId)?.graph.highlightFrom(rec.degree);
      garden.feed(rec, GROWTH.replayFeed);
      paintBed(rec.id);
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
function showTooltip(panel, chord, edges) {
  if (!chord) {
    tooltip.hidden = true;
    return;
  }
  const strongest = pullsFrom(chord.degree, edges)[0];
  const pull = strongest ? `<br><em>${strongest.label}</em>` : '';
  tooltip.innerHTML = `<strong>${chord.numeral}</strong> · ${chord.name} <span class="tt-key">${tonic} ${modeLabel(panel.mode)}</span>${pull}`;
  const p = panel.graph.positionFor(chord.degree);
  const rect = panel.svg.getBoundingClientRect();
  const box = panel.svg.viewBox.baseVal;
  const sx = rect.left + (p.x / box.width) * rect.width;
  const sy = rect.top + (p.y / box.height) * rect.height;
  tooltip.hidden = false;
  const tw = tooltip.offsetWidth;
  tooltip.style.left = `${Math.max(8, Math.min(window.innerWidth - tw - 8, sx - tw / 2))}px`;
  tooltip.style.top = `${sy + rect.height * 0.06 + 10}px`;
}

let hintTimer = null;
const HINT_DEFAULT = 'Plant a chord. Feed it music to make it grow.';
function flashHint(text) {
  hint.textContent = text;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => (hint.textContent = HINT_DEFAULT), 2600);
}

// --------------------------------------------------------------- controls --
function buildTonicPicker() {
  tonicPicker.replaceChildren(
    ...KEYS.map((k) => {
      const o = document.createElement('option');
      o.value = k;
      o.textContent = k;
      return o;
    })
  );
  tonicPicker.value = tonic;
}
tonicPicker.addEventListener('change', () => setTonic(tonicPicker.value));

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
  current = null;
  tensionTarget = 0;
  panels.forEach((p) => {
    p.graph.clearHighlight();
    p.lastDegree = null;
  });
  bed.clear();
});

window.addEventListener('resize', () => paintBed());

// ------------------------------------------------------------------ boot ---
buildShelf();
synth.setPreset('meadow');
refreshTimbreLabel();

// Deep-link setup: #tonic=C sets the shared tonic; #modes=major,minor,dorian
// pre-loads tonalities (up to three); #play=1,4,5,1 auto-plays a progression
// into the first panel. Defaults to a single C major.
const params = new URLSearchParams(location.hash.slice(1));
const wantedTonic = (params.get('tonic') || '').trim();
if (KEYS.includes(wantedTonic)) tonic = wantedTonic;
buildTonicPicker();

const wantedModes = (params.get('modes') || 'major')
  .split(',')
  .map((m) => m.trim().toLowerCase())
  .filter((m) => MODES[m]);
(wantedModes.length ? wantedModes : ['major']).slice(0, MAX_PANELS).forEach(addMode);
paintBed();

const demo = params.get('play');
if (demo && panels[0]) {
  const seq = demo.split(',').map((n) => parseInt(n, 10)).filter((d) => d >= 1 && d <= 7);
  seq.forEach((degree, i) => setTimeout(() => plant(panels[0], degree), 350 + i * 900));
}
