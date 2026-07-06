// The tension trellis. A pure renderer: it draws the seven diatonic chords
// as fixed nodes on a circle-of-fifths ring and draws the tension edges it
// is handed by theory.js. It never computes theory. Motion (the pull throb,
// the resolution pollen-burst) is presentation, so it lives here too.

import { createFlower } from './flowers.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const VIEW = 1000;
const CENTER = VIEW / 2;
const RING_R = 318;
const NODE_R = 62;

// Falling-fifth order clockwise from the tonic at 12 o'clock. Adjacent
// nodes are a fifth apart, so the baseline current is the ring itself and
// the strong cadences (V→I, ii→V, vii°→I) are short, legible arcs.
const RING_ORDER = [1, 4, 7, 3, 6, 2, 5];

const QUALITY_TONES = { maj: 3, min: 3, dim: 3, dom7: 4 };

function el(name, attrs = {}) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

const prefersReduced = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createGraph(svg, { onPlant, onHover } = {}) {
  svg.setAttribute('viewBox', `0 0 ${VIEW} ${VIEW}`);

  const layerBg = el('g', { class: 'bg' });
  const layerVines = el('g', { class: 'vines' });
  const layerNodes = el('g', { class: 'nodes' });
  const layerBursts = el('g', { class: 'bursts' });
  svg.append(layerBg, layerVines, layerNodes, layerBursts);

  let positions = new Map(); // degree -> {x, y}
  let nodeEls = new Map(); // degree -> <g>
  let edgeEls = []; // { from, to, path, weight, label }
  let chords = [];

  function positionFor(degree) {
    const idx = RING_ORDER.indexOf(degree);
    const a = (-90 + idx * (360 / 7)) * (Math.PI / 180);
    return { x: CENTER + RING_R * Math.cos(a), y: CENTER + RING_R * Math.sin(a) };
  }

  // A vine from node a to node b: it leaves a's rim, bows toward the ring
  // center by an amount that grows with how far apart the nodes sit, and
  // arrives at b's rim — so long pulls curve through the garden's middle
  // instead of cutting a hard chord across it.
  function vinePath(a, b) {
    const pa = positions.get(a);
    const pb = positions.get(b);
    const dx = pb.x - pa.x;
    const dy = pb.y - pa.y;
    const dist = Math.hypot(dx, dy);
    const ux = dx / dist;
    const uy = dy / dist;
    const sx = pa.x + ux * NODE_R;
    const sy = pa.y + uy * NODE_R;
    const ex = pb.x - ux * NODE_R;
    const ey = pb.y - uy * NODE_R;
    const mx = (sx + ex) / 2;
    const my = (sy + ey) / 2;
    const bow = (dist / (RING_R * 2)) * 240;
    const toCx = (CENTER - mx) / (Math.hypot(CENTER - mx, CENTER - my) || 1);
    const toCy = (CENTER - my) / (Math.hypot(CENTER - mx, CENTER - my) || 1);
    const cx = mx + toCx * bow;
    const cy = my + toCy * bow;
    return { d: `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}` };
  }

  function render(nextChords, edges) {
    chords = nextChords;
    layerBg.replaceChildren();
    layerVines.replaceChildren();
    layerNodes.replaceChildren();
    layerBursts.replaceChildren();
    positions = new Map(chords.map((c) => [c.degree, positionFor(c.degree)]));

    // A faint circle-of-fifths guide ring behind the nodes, and the tonic
    // letter as a watermark at its heart — the empty center becomes the
    // name of the key this garden grows in.
    layerBg.appendChild(el('circle', { class: 'ring-guide', cx: CENTER, cy: CENTER, r: RING_R }));
    const tonic = chords[0].noteNames[0];
    const wm = el('text', { class: 'key-watermark', x: CENTER, y: CENTER });
    wm.textContent = tonic;
    layerBg.appendChild(wm);
    const wmSub = el('text', { class: 'key-watermark-sub', x: CENTER, y: CENTER + 92 });
    wmSub.textContent = 'major';
    layerBg.appendChild(wmSub);
    edgeEls = [];
    nodeEls = new Map();

    for (const e of edges) {
      const { d } = vinePath(e.from, e.to);
      const path = el('path', {
        class: `vine rule-${e.rule}`,
        d,
        'stroke-width': 2 + e.weight * 15,
        'stroke-opacity': 0.14 + e.weight * 0.1,
        '--w': (2 + e.weight * 15).toFixed(1),
      });
      layerVines.appendChild(path);
      edgeEls.push({ ...e, path });
    }

    for (const chord of chords) {
      const p = positions.get(chord.degree);
      const g = el('g', {
        class: 'node',
        tabindex: '0',
        role: 'button',
        transform: `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`,
        'aria-label': `${chord.name}, ${chord.numeral}. Plant this chord.`,
      });

      g.appendChild(el('circle', { class: 'halo', r: NODE_R + 8, fill: 'none' }));

      // The node itself blooms: a watercolor seed-pod disc (quality color)
      // crowned by a little flower whose petal shape reads the chord's
      // quality — the node looks like what it plants. Everything that should
      // pulse on plant lives in .blossom, which carries NO positional
      // transform (a CSS transform animation would otherwise override it).
      const blossom = el('g', { class: 'blossom' });
      blossom.appendChild(el('circle', { class: `pod q-${chord.quality}`, r: NODE_R }));

      const crown = createFlower({
        quality: chord.quality,
        tones: QUALITY_TONES[chord.quality],
        size: 0.3,
        seed: chord.degree * 1013904223 + 7,
      });
      crown.setAttribute('transform', `translate(0 ${(-NODE_R * 0.62).toFixed(1)}) scale(0.8)`);
      blossom.appendChild(crown);
      g.appendChild(blossom);

      g.appendChild(el('text', { class: 'numeral', y: 4 })).textContent = chord.numeral;
      g.appendChild(el('text', { class: 'chord-name', y: 28 })).textContent = chord.name;

      const plant = () => onPlant?.(chord.degree);
      g.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        plant();
      });
      g.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          plant();
        }
      });
      g.addEventListener('pointerenter', () => onHover?.(chord, edges));
      g.addEventListener('focus', () => onHover?.(chord, edges));
      g.addEventListener('pointerleave', () => onHover?.(null));
      g.addEventListener('blur', () => onHover?.(null));

      nodeEls.set(chord.degree, g);
      layerNodes.appendChild(g);
    }
  }

  // Throb the outgoing pulls of a just-planted chord: each vine flares to a
  // width and glow set by its weight, then settles. Returns nothing.
  function highlightFrom(degree) {
    for (const e of edgeEls) {
      e.path.classList.toggle('active', e.from === degree);
      if (e.from === degree) {
        e.path.style.setProperty('--pull', e.weight.toFixed(2));
        // restart the CSS throb
        e.path.classList.remove('throb');
        void e.path.getBoundingClientRect();
        if (!prefersReduced()) e.path.classList.add('throb');
      }
    }
    const node = nodeEls.get(degree);
    if (node) {
      node.classList.remove('bloomed');
      void node.getBoundingClientRect();
      node.classList.add('bloomed');
    }
  }

  // Fire a satisfying pulse down the a→b vine and scatter pollen at the
  // resolution. `kind` colors it: 'resolve' (gold) or 'deceptive' (mauve).
  function resolve(from, to, kind = 'resolve') {
    const edge = edgeEls.find((e) => e.from === from && e.to === to);
    if (!edge) return;
    edge.path.classList.add(kind === 'deceptive' ? 'denied' : 'resolved');
    setTimeout(() => edge.path.classList.remove('resolved', 'denied'), 1400);

    const target = positions.get(to);
    if (prefersReduced()) {
      pop(target.x, target.y, kind);
      return;
    }

    const len = edge.path.getTotalLength();
    const seeds = Array.from({ length: 5 }, () => ({
      off: (Math.random() - 0.5) * 26,
      r: 5 + Math.random() * 7,
    }));
    const g = el('g', { class: `pollen-burst kind-${kind}` });
    const dots = seeds.map((s) => {
      const c = el('circle', { r: s.r });
      g.appendChild(c);
      return c;
    });
    layerBursts.appendChild(g);

    const start = performance.now();
    const dur = 620;
    const tick = (now) => {
      const t = Math.min((now - start) / dur, 1);
      const eased = t * t * (3 - 2 * t);
      const pt = edge.path.getPointAtLength(len * eased);
      dots.forEach((c, i) => {
        c.setAttribute('cx', pt.x + seeds[i].off * eased);
        c.setAttribute('cy', pt.y + seeds[i].off * eased * 0.6);
        c.setAttribute('opacity', (1 - eased * 0.3).toFixed(2));
      });
      if (t < 1) requestAnimationFrame(tick);
      else {
        pop(target.x, target.y, kind);
        g.remove();
      }
    };
    requestAnimationFrame(tick);
  }

  // A quick scatter of petals/pollen at (x, y).
  function pop(x, y, kind) {
    const g = el('g', { class: `pollen-burst kind-${kind}`, transform: `translate(${x} ${y})` });
    const n = 9;
    const parts = [];
    for (let i = 0; i < n; i++) {
      const c = el('circle', { r: 3 + Math.random() * 5, cx: 0, cy: 0 });
      g.appendChild(c);
      const a = (i / n) * Math.PI * 2 + Math.random();
      parts.push({ c, vx: Math.cos(a), vy: Math.sin(a), sp: 30 + Math.random() * 60 });
    }
    layerBursts.appendChild(g);
    if (prefersReduced()) {
      setTimeout(() => g.remove(), 300);
      return;
    }
    const start = performance.now();
    const dur = 700;
    const tick = (now) => {
      const t = Math.min((now - start) / dur, 1);
      parts.forEach((p) => {
        p.c.setAttribute('cx', p.vx * p.sp * t);
        p.c.setAttribute('cy', p.vy * p.sp * t + 40 * t * t);
        p.c.setAttribute('opacity', (1 - t).toFixed(2));
      });
      if (t < 1) requestAnimationFrame(tick);
      else g.remove();
    };
    requestAnimationFrame(tick);
  }

  function clearHighlight() {
    for (const e of edgeEls) {
      e.path.classList.remove('active', 'throb', 'resolved', 'denied');
    }
  }

  return { render, highlightFrom, resolve, clearHighlight, positionFor };
}
