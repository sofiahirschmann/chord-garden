// Garden state: the plants growing in the bed, the current key, and the
// growth model. Music is the food — planting births a plant, holding and
// resolving feed it, replaying waters the whole bed. Owns no audio and no
// theory math; it holds records and drives the bed renderer in plants.js.

import { diatonicChords, tensionEdges } from './theory.js';
import { createPlant, el } from './plants.js';
import { GROWTH, SPECIES, growthFromEnergy } from './config.js';

export function createGarden(initialKey = 'C') {
  let key = initialKey;
  let chords = diatonicChords(key);
  let edges = tensionEdges(chords);
  const plants = []; // { id, degree, chord, quality, species, energy, growth, seed }
  let idCounter = 1;

  const bumpGrowth = (rec) => {
    rec.growth = growthFromEnergy(rec.energy);
    return rec;
  };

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
    get plants() {
      return plants;
    },
    chordFor: (degree) => chords.find((c) => c.degree === degree),

    setKey(next) {
      key = next;
      chords = diatonicChords(key);
      edges = tensionEdges(chords);
    },

    // Plant (birth) a chord. `resolved` is 'resolve' | 'deceptive' | null,
    // decided by main from the tension edge into this chord — a real cadence
    // nourishes the new plant with a growth burst.
    plant(degree, { resolved = null } = {}) {
      const chord = chords.find((c) => c.degree === degree);
      let energy = GROWTH.birthEnergy;
      if (resolved === 'resolve') energy += GROWTH.resolutionBurst;
      else if (resolved === 'deceptive') energy += GROWTH.deceptiveBurst;
      const rec = bumpGrowth({
        id: idCounter++,
        degree,
        chord,
        quality: chord.quality,
        species: SPECIES[chord.quality].kind,
        energy,
        growth: 0,
        seed: (idCounter * 2654435761) >>> 0,
      });
      plants.push(rec);
      while (plants.length > GROWTH.maxPlants) plants.shift();
      return rec;
    },

    // Feed one plant (holding a chord) or every plant (a Replay pass = water).
    feed(rec, amount) {
      rec.energy += amount;
      return bumpGrowth(rec);
    },
    growAll(amount) {
      plants.forEach((rec) => {
        rec.energy += amount;
        bumpGrowth(rec);
      });
    },

    clear() {
      plants.length = 0;
    },
  };
}

// Incremental bed renderer. Plants rise from a painterly soil berm; the bed
// fills left→right as it's played. Keeps an id→<g> map so a feed rebuilds
// only the one plant that changed (with a growth-spurt), while births/prunes
// add and remove groups. Newer plants sit slightly forward for depth.
export function createBed(svg) {
  const groups = new Map(); // id -> { g, growth }
  let empty = null;

  function ensureViewBox() {
    const w = svg.clientWidth || 1200;
    const h = svg.clientHeight || 220;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    return { w, h };
  }

  function showEmpty(w, h) {
    if (!empty) {
      empty = el('text', { class: 'bed-empty', 'text-anchor': 'middle' });
      empty.textContent = 'bare soil — plant a chord to sow it';
    }
    empty.setAttribute('x', w / 2);
    empty.setAttribute('y', h * 0.62);
    if (!empty.isConnected) svg.appendChild(empty);
  }

  function sync(plants, { growingId = null } = {}) {
    const { w, h } = ensureViewBox();

    if (plants.length === 0) {
      groups.forEach(({ slot }) => slot.remove());
      groups.clear();
      showEmpty(w, h);
      return;
    }
    if (empty && empty.isConnected) empty.remove();

    const live = new Set(plants.map((p) => p.id));
    groups.forEach((entry, id) => {
      if (!live.has(id)) {
        entry.slot.remove();
        groups.delete(id);
      }
    });

    const n = plants.length;
    const margin = Math.min(80, w / (n + 1));
    const usable = w - margin * 2;
    const soil = h - Math.min(26, h * 0.14);

    plants.forEach((rec, i) => {
      const x = n === 1 ? w / 2 : margin + (usable * i) / (n - 1);
      const recency = i / Math.max(1, n - 1);
      const depth = 0.72 + recency * 0.34;
      const baseY = soil + (1 - recency) * 8;

      // Three nested groups so animations never fight the position:
      //   slot  — positional transform ATTRIBUTE, never animated
      //   sway  — the breeze rotation
      //   plant — the growth-spurt scale
      let entry = groups.get(rec.id);
      if (!entry) {
        const slot = el('g', { class: 'plant-slot' });
        const sway = el('g', { class: 'sway' });
        slot.appendChild(sway);
        svg.appendChild(slot);
        entry = { slot, sway, growth: -1 };
        groups.set(rec.id, entry);
      }
      if (Math.abs(entry.growth - rec.growth) > 0.001) {
        const plant = createPlant({ quality: rec.quality, growth: rec.growth, seed: rec.seed });
        entry.sway.replaceChildren(plant);
        entry.growth = rec.growth;
        if (rec.id === growingId) spurt(plant);
      }
      entry.slot.setAttribute(
        'transform',
        `translate(${x.toFixed(1)} ${baseY.toFixed(1)}) scale(${depth.toFixed(2)})`
      );
      entry.sway.style.setProperty('--sway-delay', `${((rec.seed % 1000) / 1000) * -3.4}s`);
    });
  }

  function spurt(plant) {
    void plant.getBoundingClientRect();
    plant.classList.add('growing');
    setTimeout(() => plant.classList.remove('growing'), 680);
  }

  function clear() {
    groups.forEach(({ slot }) => slot.remove());
    groups.clear();
    const { w, h } = ensureViewBox();
    showEmpty(w, h);
  }

  const elementFor = (id) => groups.get(id)?.slot ?? null;

  return { sync, clear, elementFor };
}
