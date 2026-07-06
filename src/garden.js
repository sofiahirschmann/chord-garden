// Garden state: the sequence of planted chords, the current key, and the
// meadow that grows from them. Owns no audio and no theory math — it holds
// records and lays out flowers built by flowers.js. main.js drives it.

import { diatonicChords, tensionEdges } from './theory.js';
import { createFlower } from './flowers.js';
import { VISUAL } from './config.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const QUALITY_TONES = { maj: 3, min: 3, dim: 3, dom7: 4 };

export function createGarden(initialKey = 'C') {
  let key = initialKey;
  let chords = diatonicChords(key);
  let edges = tensionEdges(chords);
  const planted = []; // { degree, quality, tones, size, seed, at }
  let seedCounter = 1;

  return {
    get key() {
      return key;
    },
    get chords() {
      return chords;
    },
    get edges() {
      return edges;
    },
    get planted() {
      return planted;
    },
    chordFor: (degree) => chords.find((c) => c.degree === degree),

    setKey(next) {
      key = next;
      chords = diatonicChords(key);
      edges = tensionEdges(chords);
    },

    // Record a planted chord. `hold` is seconds the node was pressed;
    // it sets both the note duration and the flower size.
    plant(degree, hold) {
      const chord = chords.find((c) => c.degree === degree);
      const size = Math.min(
        1,
        Math.max(0.12, (hold - VISUAL.minHold) / (VISUAL.holdGrowSeconds - VISUAL.minHold))
      );
      const record = {
        degree,
        chord,
        quality: chord.quality,
        tones: QUALITY_TONES[chord.quality],
        size,
        seed: seedCounter++ * 2654435761,
        at: performance.now(),
      };
      planted.push(record);
      while (planted.length > VISUAL.maxFlowers) planted.shift();
      return record;
    },

    clear() {
      planted.length = 0;
    },
  };
}

// Lay the planted chords out as a meadow inside `svg`, near→far by recency
// with gentle depth. Pure view: reads records, builds flowers, positions
// them. `blooming` (a record) gets a just-planted pop.
export function renderMeadow(svg, planted, { blooming } = {}) {
  const w = svg.clientWidth || 1200;
  const h = svg.clientHeight || 220;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.replaceChildren();

  if (planted.length === 0) {
    const hint = document.createElementNS(SVG_NS, 'text');
    hint.setAttribute('x', w / 2);
    hint.setAttribute('y', h / 2);
    hint.setAttribute('class', 'meadow-empty');
    hint.setAttribute('text-anchor', 'middle');
    hint.textContent = 'a bare patch of soil, waiting';
    svg.appendChild(hint);
    return;
  }

  const n = planted.length;
  const margin = Math.min(70, w / (n + 1));
  const usable = w - margin * 2;

  planted.forEach((rec, i) => {
    // spread across the strip; newest flowers sit slightly forward (lower,
    // larger) so the meadow reads with a little depth.
    const x = n === 1 ? w / 2 : margin + (usable * i) / (n - 1);
    const recency = i / Math.max(1, n - 1);
    const depth = 0.72 + recency * 0.28;
    const baseY = h - 8 - (1 - recency) * h * 0.16;

    const flower = createFlower({
      quality: rec.quality,
      tones: rec.tones,
      size: rec.size,
      seed: rec.seed,
    });
    flower.setAttribute(
      'transform',
      `translate(${x.toFixed(1)} ${baseY.toFixed(1)}) scale(${depth.toFixed(2)})`
    );
    flower.style.setProperty('--sway-delay', `${(rec.seed % 1000) / 1000 * -3.2}s`);
    if (rec === blooming) flower.classList.add('just-planted');
    svg.appendChild(flower);
  });
}
