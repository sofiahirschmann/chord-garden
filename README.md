# Chord Garden

Plant chords in a garden and listen for where they want to go. Every chord you
plant grows a watercolor flower in the meadow and lights up a living **tension
trellis** — a circle-of-fifths ring where the pull each chord feels toward the
next is drawn as a vine. Plant a G7 and watch the fat vine to C throb until you
satisfy it; play the deceptive A minor instead and the garden reacts differently.

No goal, no score. A toy that secretly teaches functional harmony.

All sound is synthesized from scratch with the Web Audio API — no samples, no
audio library. The only dependency is Vite.

**Live demo:** https://sofiahirschmann.github.io/chord-garden/

<!-- TODO: record a GIF planting V7 → I (watch the vine resolve) and embed it here -->

## Play

- **Click a blossom** on the trellis to plant that chord. Hold longer for a
  bigger flower and a longer note.
- **Watch the vines.** The chord you just planted lights its outgoing pulls,
  thickest = strongest. Answer a pull (play its resolution) and a pollen burst
  fires down the vine; deny it and the tension lingers and warms the sky.
- **Change key** with the picker, **swap the instrument** between the soft
  *Meadow* pad and the bright *Music box*, **Replay** your progression, or
  **Clear** the bed.
- Hover any chord for the theory behind its strongest pull.

You can deep-link a progression to watch it bloom on load:
`…/chord-garden/#play=1,4,5,1` (scale degrees 1–7).

## How it works

### The synth is half the flex

**Built from raw nodes.** Each voice is two slightly-detuned oscillators → a
lowpass filter → an ADSR gain envelope. A chord is one voice per pitch summed
into a shared bus → a `DynamicsCompressor` → master, with a two-tap
feedback-delay reverb send whose loops each carry a lowpass so the tail darkens
as it decays. The compressor is on the bus from the first note, because four
voices summed will clip otherwise. See [`src/synth.js`](src/synth.js).

**No clicks, ever.** The whole ADSR is built from `setTargetAtTime`, so every
gain move departs smoothly from the value actually playing. The voice pool is
allocated once up front and its oscillators run forever; planting a chord just
retunes and re-envelopes free voices. When all voices are busy, the one nearest
done is *released* (a fast ramp to zero), never hard-stopped — a truncated
oscillator is a click.

**Scheduled on the audio clock.** Replay uses a lookahead scheduler
([`src/main.js`](src/main.js)): a coarse `setInterval` tick wakes up and queues
any chords whose audio-clock time falls inside the next ~100 ms, always via
`AudioContext.currentTime` — never `setTimeout` — so timing the ear can judge is
sample-accurate. `requestAnimationFrame` drives visuals only. And because
browsers refuse to start audio without a gesture, the context resumes on the
first pointer-down so the first flower sounds instantly.

### The theory is the other half

The tension model in [`src/theory.js`](src/theory.js) is **rule-based, not
vibes** — every edge weight is traceable to a named rule, and the ordering is
the point:

| Rule | Edge | Weight |
| --- | --- | --- |
| `DOMINANT_SEVENTH_RESOLUTION` | V7 → I | **1.0** (strongest pull in tonal music) |
| `DOMINANT_RESOLUTION` | V → I | 0.85 |
| `LEADING_TONE` | vii° → I | 0.7 |
| `PREDOMINANT_II` | ii → V | 0.55 |
| `PREDOMINANT_IV` | IV → V | 0.5 |
| `DECEPTIVE` | V → vi | 0.4 |
| `PLAGAL` | IV → I | 0.3 |
| `FIFTHS_BASELINE` | any other falling-fifth root motion | 0.2 |

`theory.js` is pure — no audio, no DOM — and is unit-tested: chord spellings
across all twelve keys, and the weight ordering `V7→I > V→vi > baseline`. The
synth never touches theory and the renderers never compute it.

### The look

A watercolor field guide: an oat specimen plate above (where the trellis lives)
and a wildflower meadow below, built from layered gradients and SVG-turbulence
grain — no image assets. Flowers are generative
([`src/flowers.js`](src/flowers.js)): petal count reads the chord's tones (six
for triads, eight for sevenths), petal shape reads its quality (round major,
teardrop minor, spiky diminished, flared dominant poppy), color reads quality,
size reads how long you held it, and a per-flower seed means no two are alike.
Unresolved tension tilts the sky warm and stirs a breeze; resolving it settles
the scene. Respects `prefers-reduced-motion`.

## Run it

```sh
npm install
npm run dev      # dev server
npm test         # theory unit tests (node --test)
npm run build    # production build to dist/
npm run preview  # serve the build
```

## Architecture

| File | Role |
| --- | --- |
| [`src/theory.js`](src/theory.js) | The brain: chords, Roman numerals, tension edges. Pure, tested. |
| [`src/synth.js`](src/synth.js) | The instrument: voice pool, ADSR, compressor, reverb. |
| [`src/graph.js`](src/graph.js) | The trellis: SVG ring, vine weights, pull/pulse motion. |
| [`src/garden.js`](src/garden.js) | State: planted-chord sequence, the meadow. |
| [`src/flowers.js`](src/flowers.js) | Generative watercolor flower SVG. |
| [`src/main.js`](src/main.js) | Wiring: audio unlock, scheduler, input, the tension loop. |
| [`src/config.js`](src/config.js) | Every tunable — timbre, tension weights, visuals. |
