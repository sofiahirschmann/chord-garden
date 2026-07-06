import { test } from 'node:test';
import assert from 'node:assert/strict';
import { growthFromEnergy, growthStage, GROWTH, SPECIES } from '../src/config.js';

test('growthFromEnergy is 0 at rest, 1 at full, and monotonic', () => {
  assert.equal(growthFromEnergy(0), 0);
  assert.equal(growthFromEnergy(GROWTH.energyForFull), 1);
  assert.equal(growthFromEnergy(GROWTH.energyForFull * 2), 1); // clamps
  let prev = -1;
  for (let e = 0; e <= GROWTH.energyForFull; e += 0.1) {
    const g = growthFromEnergy(e);
    assert.ok(g >= prev, 'growth never decreases as energy rises');
    prev = g;
  }
});

test('growthStage crosses seed → sprout → juvenile → mature', () => {
  assert.equal(growthStage(0.0), 'seed');
  assert.equal(growthStage(0.1), 'seed');
  assert.equal(growthStage(0.3), 'sprout');
  assert.equal(growthStage(0.5), 'juvenile');
  assert.equal(growthStage(0.9), 'mature');
});

test('a resolution burst grows a plant more than a bare birth', () => {
  const bare = growthFromEnergy(GROWTH.birthEnergy);
  const resolved = growthFromEnergy(GROWTH.birthEnergy + GROWTH.resolutionBurst);
  assert.ok(resolved > bare, 'resolving nourishes the new plant');
  // a bare chord is a young plant; resolving carries it to full maturity + bloom
  assert.ok(['sprout', 'juvenile'].includes(growthStage(bare)), `bare was ${growthStage(bare)}`);
  assert.equal(growthStage(resolved), 'mature');
});

test('repeated taps grow one plant from a sprout to full', () => {
  // first tap sprouts; each further tap of the same chord adds tapEnergy
  let energy = GROWTH.birthEnergy;
  assert.equal(growthStage(growthFromEnergy(energy)), 'sprout', 'one tap is a sprout');
  let taps = 1;
  while (growthFromEnergy(energy) < 0.999 && taps < 20) {
    energy += GROWTH.tapEnergy;
    taps++;
  }
  assert.ok(growthFromEnergy(energy) >= 0.999, 'enough taps reach full growth');
  assert.ok(taps >= 3 && taps <= 6, `full in a handful of taps (was ${taps})`);
});

test('every chord quality maps to a species, and leafy species never flower', () => {
  for (const q of ['maj', 'min', 'dim', 'dom7']) {
    assert.ok(SPECIES[q], `${q} has a species`);
  }
  assert.equal(SPECIES.min.bloom, 'none', 'minor fern stays leafy');
  assert.equal(SPECIES.maj.bloom, 'flower');
  assert.equal(SPECIES.dom7.bloom, 'fruit');
});
