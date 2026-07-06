// Generative botanical library. Pure SVG construction — no state, no audio.
// A plant is drawn at a continuous `growth` in 0..1: leaf/frond counts,
// height, and blooms all interpolate, so feeding a plant animates it from a
// seedling up to maturity. Species is set by chord quality — leafy species
// (fern, succulent) stay green; flowering/fruiting species bloom near the top
// of their growth. The watercolor look comes from seeded control-point wobble
// and translucent multiply layers, not filters — cheap enough for a full bed.

const SVG_NS = 'http://www.w3.org/2000/svg';

import { SPECIES } from './config.js';

// Deterministic per-plant randomness so a plant regrows identically as it's fed.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function el(name, attrs = {}) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
// ramp: 0 below `from`, 1 above `to`, smooth between — used to fade features in.
const ramp = (x, from, to) => {
  const t = clamp01((x - from) / (to - from));
  return t * t * (3 - 2 * t);
};

// A leaf/petal, base at origin pointing up. tip: 0 pointed → 1 round.
export function petalPath(L, W, tip, rnd) {
  const j = (amt) => 1 + (rnd() - 0.5) * amt;
  const wL = W * j(0.35);
  const wR = W * j(0.35);
  const len = L * j(0.16);
  const tipW = W * tip * 0.5;
  const shoulder = len * (0.94 + tip * 0.06);
  const f = (n) => n.toFixed(2);
  return (
    `M 0 0` +
    ` C ${f(-wL)} ${f(-len * 0.3)}, ${f(-wL * j(0.25))} ${f(-len * 0.72)}, ${f(-tipW)} ${f(-shoulder)}` +
    ` C ${f(-tipW * 0.5)} ${f(-len * (1 + tip * 0.09))}, ${f(tipW * 0.5)} ${f(-len * (1 + tip * 0.09))}, ${f(tipW)} ${f(-shoulder)}` +
    ` C ${f(wR * j(0.25))} ${f(-len * 0.72)}, ${f(wR)} ${f(-len * 0.3)}, 0 0 Z`
  );
}

// A curved stalk from (0,0) up to (tipX, -height); returns the path string and
// a sampler for placing leaves along it.
function stalk(height, bend) {
  const cx1 = bend;
  const cy1 = -height * 0.4;
  const cx2 = -bend * 0.6;
  const cy2 = -height * 0.75;
  const tipX = -bend * 0.25;
  const tipY = -height;
  const d = `M 0 0 C ${cx1.toFixed(1)} ${cy1.toFixed(1)}, ${cx2.toFixed(1)} ${cy2.toFixed(1)}, ${tipX.toFixed(1)} ${tipY.toFixed(1)}`;
  const at = (t) => {
    const u = 1 - t;
    const x = 3 * u * u * t * cx1 + 3 * u * t * t * cx2 + t * t * t * tipX;
    const y = 3 * u * u * t * cy1 + 3 * u * t * t * cy2 + t * t * t * tipY;
    return { x, y };
  };
  return { d, at, tip: { x: tipX, y: tipY } };
}

function soilMound(g) {
  const w = lerp(12, 26, g);
  return el('ellipse', { class: 'soil-mound', cx: 0, cy: 2, rx: w, ry: 5 });
}

// ---- flower / fruit heads ------------------------------------------------

function flowerHead(g, radius, seed, rnd, cls) {
  const head = el('g', { class: 'bloom' });
  const open = ramp(g, 0.58, 0.85);
  const r = radius * open;
  const petals = 6 + Math.round(rnd() * 2);
  for (let i = 0; i < petals; i++) {
    const a = (360 / petals) * i + (rnd() - 0.5) * 8;
    head.appendChild(
      el('path', {
        d: petalPath(r * 1.15, r * 0.62, 1, rnd),
        class: `bloom-petal ${cls}`,
        'fill-opacity': 0.72 + rnd() * 0.18,
        transform: `rotate(${a.toFixed(1)}) translate(0 ${(-r * 0.14).toFixed(1)})`,
      })
    );
  }
  head.appendChild(el('circle', { r: (r * 0.32).toFixed(1), class: 'bloom-center' }));
  return { head, open };
}

function poppyHead(g, radius, rnd) {
  const head = el('g', { class: 'bloom' });
  const open = ramp(g, 0.56, 0.84);
  const r = radius * open;
  for (let i = 0; i < 4; i++) {
    const a = 90 * i + (rnd() - 0.5) * 12;
    head.appendChild(
      el('path', {
        d: petalPath(r * 1.3, r * 0.95, 1, rnd),
        class: 'bloom-petal q-dom7',
        'fill-opacity': 0.7 + rnd() * 0.2,
        transform: `rotate(${a.toFixed(1)}) translate(0 ${(-r * 0.1).toFixed(1)})`,
      })
    );
  }
  // the tension seed: a dark poppy pod at the center
  head.appendChild(el('circle', { r: (r * 0.34).toFixed(1), class: 'poppy-pod' }));
  return { head, open };
}

function thistleBud(g, radius, rnd) {
  const bud = el('g', { class: 'bloom' });
  const open = ramp(g, 0.72, 0.95);
  const r = radius * 0.7 * open;
  bud.appendChild(el('ellipse', { rx: (r * 0.7).toFixed(1), ry: r.toFixed(1), class: 'thistle-base' }));
  const spikes = 9;
  for (let i = 0; i < spikes; i++) {
    const a = (360 / spikes) * i - 90;
    bud.appendChild(
      el('line', {
        x1: 0,
        y1: 0,
        x2: (Math.cos((a * Math.PI) / 180) * r * 1.1).toFixed(1),
        y2: (Math.sin((a * Math.PI) / 180) * r * 1.1 - r).toFixed(1),
        class: 'thistle-tuft',
      })
    );
  }
  return { head: bud, open };
}

// ---- species builders ----------------------------------------------------
// Each returns nothing; it appends into `g`. Origin is the soil point.

function buildLeafyStalk(g, ctx, { round }) {
  const { rnd, height } = ctx;
  const bend = (rnd() - 0.5) * height * 0.18;
  const s = stalk(height, bend);
  ctx.tip = s.tip;
  ctx.g.appendChild(el('path', { class: 'plant-stem', d: s.d, 'stroke-width': lerp(1.6, 5.5, g).toFixed(1) }));

  // Leaves grow in pairs up the stem, spread across the whole stalk by how
  // many have grown in — so a juvenile is a full little bush, not a bare pole.
  const levels = Math.max(1, Math.round(ramp(g, 0.14, 1) * Math.ceil(ctx.species.maxLeaves / 2)));
  for (let l = 0; l < levels; l++) {
    const t = 0.18 + (l / Math.max(1, levels)) * 0.74;
    const p = s.at(t);
    const lift = 1 - t; // lower leaves larger
    const L = lerp(10, 30, g) * (0.55 + lift * 0.6);
    for (const side of [-1, 1]) {
      ctx.g.appendChild(
        el('path', {
          class: 'leaf',
          d: petalPath(L * (0.85 + rnd() * 0.3), L * (round ? 0.6 : 0.34), round ? 0.8 : 0.3, rnd),
          'fill-opacity': 0.78 + rnd() * 0.16,
          transform: `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${side * (46 + rnd() * 18)})`,
        })
      );
    }
  }
}

function buildHerb(g, ctx) {
  buildLeafyStalk(g, ctx, { round: true });
  if (g > 0.56) {
    const { head } = flowerHead(g, lerp(11, 21, g), ctx.seed, ctx.rnd, ctx.blushBloom ? 'q-blush' : 'q-maj');
    head.setAttribute('transform', `translate(${ctx.tip.x.toFixed(1)} ${ctx.tip.y.toFixed(1)})`);
    ctx.g.appendChild(head);
  }
}

function buildPoppy(g, ctx) {
  buildLeafyStalk(g, ctx, { round: true });
  if (g > 0.54) {
    const { head } = poppyHead(g, lerp(11, 20, g), ctx.rnd);
    head.setAttribute('transform', `translate(${ctx.tip.x.toFixed(1)} ${ctx.tip.y.toFixed(1)})`);
    ctx.g.appendChild(head);
  }
}

function buildFern(g, ctx) {
  const { rnd, height, g: group } = ctx;
  const fronds = 1 + Math.round(ramp(g, 0.18, 1) * 4);
  for (let f = 0; f < fronds; f++) {
    const spread = ((f / Math.max(1, fronds - 1)) - 0.5) * 2; // -1..1
    const fh = height * lerp(0.6, 1, 1 - Math.abs(spread) * 0.3);
    const bend = spread * height * 0.4 + (rnd() - 0.5) * 8;
    const s = stalk(fh, bend);
    group.appendChild(el('path', { class: 'plant-stem frond-rachis', d: s.d, 'stroke-width': lerp(1.2, 3, g).toFixed(1) }));
    const pinnae = Math.max(0, Math.round(ramp(g, 0.2, 1) * 7));
    for (let i = 0; i < pinnae; i++) {
      const t = 0.2 + (i / Math.max(1, pinnae)) * 0.72;
      const p = s.at(t);
      const L = lerp(4, 12, g) * (1 - t * 0.5);
      for (const side of [-1, 1]) {
        group.appendChild(
          el('path', {
            class: 'frond',
            d: petalPath(L, L * 0.4, 0.5, rnd),
            'fill-opacity': 0.7 + rnd() * 0.2,
            transform: `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${side * 62})`,
          })
        );
      }
    }
  }
}

function buildSucculent(g, ctx) {
  const { rnd, height, g: group } = ctx;
  const spikes = 3 + Math.round(ramp(g, 0.16, 1) * 5);
  const L = lerp(14, height * 0.9, g);
  for (let i = 0; i < spikes; i++) {
    const a = lerp(-72, 72, spikes === 1 ? 0.5 : i / (spikes - 1)) + (rnd() - 0.5) * 8;
    group.appendChild(
      el('path', {
        class: 'spike',
        d: petalPath(L * (0.7 + rnd() * 0.5), L * 0.22, 0, rnd),
        'fill-opacity': 0.72 + rnd() * 0.16,
        transform: `rotate(${a.toFixed(1)})`,
      })
    );
  }
  if (g > 0.72) {
    const stalkH = height * 1.05;
    const s = stalk(stalkH, (rnd() - 0.5) * 10);
    group.appendChild(el('path', { class: 'plant-stem', d: s.d, 'stroke-width': lerp(1.5, 3, g).toFixed(1) }));
    const { head } = thistleBud(g, lerp(8, 13, g), rnd);
    head.setAttribute('transform', `translate(${s.tip.x.toFixed(1)} ${s.tip.y.toFixed(1)})`);
    group.appendChild(head);
  }
}

const BUILDERS = { herb: buildHerb, fern: buildFern, succulent: buildSucculent, poppy: buildPoppy };

// Build a plant as a <g class="plant q-<quality>">. Its base (soil point) is
// the local origin; the caller positions it with one translate.
export function createPlant({ quality, growth, seed }) {
  const g = clamp01(growth);
  const rnd = mulberry32(seed >>> 0);
  const species = SPECIES[quality] ?? SPECIES.maj;
  const group = el('g', { class: `plant q-${quality} kind-${species.kind}` });

  group.appendChild(soilMound(g));

  const height = lerp(14, 142, g);
  const ctx = { g: group, rnd, height, seed, species, blushBloom: rnd() < 0.4, tip: { x: 0, y: -height } };
  (BUILDERS[species.kind] ?? buildHerb)(g, ctx);

  return group;
}
