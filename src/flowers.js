// Generative watercolor flowers. Pure SVG construction — no state, no
// audio. Each flower encodes its chord: two petals per chord tone (6 for
// triads, 8 for sevenths), petal shape by quality (major round, minor
// teardrop, diminished spiky, dominant flared like a poppy), color by
// quality, height/bloom by how long the chord was held. The watercolor
// look comes from seeded control-point wobble + translucent multiply
// layers, not filters — cheap enough for a whole meadow.

const SVG_NS = 'http://www.w3.org/2000/svg';

// Deterministic per-flower randomness so a replayed garden regrows the
// same flowers.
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

const PETAL_STYLE = {
  maj: { width: 0.62, len: 1.0, tip: 1.0 }, // round, open
  min: { width: 0.45, len: 1.05, tip: 0.15 }, // teardrop
  dim: { width: 0.28, len: 0.95, tip: 0.0 }, // spiky aster
  dom7: { width: 0.78, len: 0.98, tip: 0.85 }, // flared poppy
};

function el(name, attrs = {}) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

// One petal, base at the origin, pointing up. tip: 0 pointed → 1 round.
function petalPath(L, W, tip, rnd) {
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

function ring(group, { petals, radius, quality, rnd, inner = false }) {
  const style = PETAL_STYLE[quality];
  const L = radius * style.len * (inner ? 0.62 : 1);
  const W = radius * style.width * (inner ? 0.72 : 1);
  const offset = inner ? 180 / petals : 0;
  for (let i = 0; i < petals; i++) {
    const angle = (360 / petals) * i + offset + (rnd() - 0.5) * 9;
    const petal = el('path', {
      d: petalPath(L, W, style.tip, rnd),
      class: `petal q-${quality}`,
      'fill-opacity': (inner ? 0.5 : 0.62) + rnd() * 0.18,
      transform: `rotate(${angle.toFixed(1)}) translate(0 ${(-radius * 0.14).toFixed(1)})`,
    });
    group.appendChild(petal);
  }
}

// Build one flower as a <g class="flower">. Its base (soil point) is the
// local origin, so the caller positions it with a single translate.
// size: 0..1 (how long the chord was held). seed: any integer.
export function createFlower({ quality, tones, size, seed }) {
  const rnd = mulberry32(seed);
  const g = el('g', { class: 'flower' });

  const height = 36 + size * 84;
  const radius = 9 + size * 13;
  const bend = (rnd() - 0.5) * 18;

  const stem = el('path', {
    d: `M 0 0 C ${bend} ${-height * 0.35}, ${(-bend * 0.7).toFixed(1)} ${-height * 0.7}, 0 ${-height}`,
    class: 'stem',
  });
  g.appendChild(stem);

  const leafCount = 1 + Math.round(rnd());
  for (let i = 0; i < leafCount; i++) {
    const t = 0.3 + rnd() * 0.35;
    const side = rnd() < 0.5 ? -1 : 1;
    const leaf = el('path', {
      d: petalPath(height * 0.18, height * 0.07, 0.4, rnd),
      class: 'leaf',
      transform: `translate(${(bend * 0.5).toFixed(1)} ${(-height * t).toFixed(1)}) rotate(${side * (55 + rnd() * 20)})`,
    });
    g.appendChild(leaf);
  }

  const bloom = el('g', {
    class: 'bloom',
    transform: `translate(0 ${-height})`,
  });
  const petals = tones * 2; // two petals per chord tone
  ring(bloom, { petals, radius, quality, rnd });
  ring(bloom, { petals, radius, quality, rnd, inner: true });

  bloom.appendChild(el('circle', { r: (radius * 0.22).toFixed(1), class: 'flower-center' }));
  if (quality === 'dom7') {
    // the seventh wears a pollen ring — the tension tone, marked
    bloom.appendChild(
      el('circle', { r: (radius * 0.34).toFixed(1), class: 'seventh-ring' })
    );
  }
  g.appendChild(bloom);

  return g;
}
