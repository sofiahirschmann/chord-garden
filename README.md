# Chord Garden

Plant chords in a garden and feed it music to make it grow. Every chord you play
sows a plant in the soil bed and lights up a living **tension trellis** — a
circle-of-fifths ring where the pull each chord feels toward the next is drawn as
a vine. Plant a G7 and watch the fat vine to C throb until you satisfy it; resolve
it and the tonic's plant bursts into bloom. Play the deceptive A minor instead and
the garden reacts differently.

**Music is the food.** A plant is born as a sprout and climbs through stages —
seedling, leafy juvenile, mature, flowering — as it's fed. Resolving a progression
nourishes; wandering leaves seedlings. Different chord qualities grow different
species, and not all of them flower: majors are flowering herbs, minors are leafy
ferns, the diminished vii° is a spiky succulent, and the dominant V7 is a fruiting
poppy.

No goal, no score. A toy that secretly teaches functional harmony.

All sound is synthesized from scratch with the Web Audio API — no samples, no
audio library. The only dependency is Vite.

**Live demo:** https://sofiahirschmann.github.io/chord-garden/

![Chord Garden — plant ii → V7 → I, watch the vine resolve and the tonic plant flower](media/demo.gif)

## Play

- **Tap a blossom** on the trellis to sprout that chord in the bed. **Keep tapping
  the same chord** to grow that one plant; once it's fully grown, the next tap sows
  a fresh one.
- **Resolve for a burst.** Sowing a chord that answers the previous one's pull (a
  pollen burst fires down the vine) gives the new plant a head start on growth.
- **Watch the vines.** The chord you just planted lights its outgoing pulls,
  thickest = strongest; deny a cadence and the tension lingers and warms the sky.
- **Replay waters the bed** — each pass feeds every plant, so replaying a good
  progression a few times matures the whole garden.
- **Grow up to three tonalities at once.** Drag a **seed packet** from the shelf
  onto the plot (or tap it) to add that mode's trellis — major, minor, dorian,
  mixolydian, lydian, phrygian — and pick the shared **tonic**. Every panel is the
  same tonic in a different mode, so the chords themselves change and you hear it:
  C major's home chord is a bright major, C minor's is a dark minor, mixolydian
  brings a ♭VII. Each is its own tonal world (its own tension and resolution) but
  all plants share one bed. (Transposing to a different *letter* mostly just moves
  the same music up or down — the mode is what actually changes the sound.)
- **Swap the instrument** (*Meadow* pad / *Music box*) or **Clear** the bed. Hover
  any chord for the theory behind its strongest pull.

You can deep-link a setup to watch it grow on load: `#tonic=C&modes=major,minor,dorian`
pre-loads tonalities and `#play=2,5,1,4,5,1` plays a progression (scale degrees 1–7)
into the first panel — e.g. `…/chord-garden/#tonic=C&modes=major,minor&play=2,5,1`.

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
| `MODAL_DOMINANT` | v → i (minor/modal) | 0.5 |
| `PREDOMINANT_IV` | IV → V | 0.5 |
| `SUBTONIC` | ♭VII → i (modal cadence) | 0.45 |
| `DECEPTIVE` | V → vi | 0.4 |
| `PLAGAL` | IV → I | 0.3 |
| `FIFTHS_BASELINE` | any other falling-fifth root motion | 0.2 |

The model generalizes across **modes**: chord quality is read from intervals and
the rules from each chord's relationship to the tonic, so the same engine describes
major, minor, dorian, mixolydian, lydian, and phrygian. It captures real
differences — natural minor has no leading-tone dominant, so its pull home
(`MODAL_DOMINANT` / `SUBTONIC`) is genuinely weaker than major's `V7→I`.

`theory.js` is pure — no audio, no DOM — and is unit-tested: chord spellings across
keys and modes, and that a minor key's cadence is weaker than a major key's. The
synth never touches theory and the renderers never compute it.

### Growth is the reward

Each plant carries a continuous `growth` (0..1) that's a smooth function of the
energy it's been fed ([`src/config.js`](src/config.js) `growthFromEnergy`), so it
grows visibly rather than snapping. Energy comes only from musical acts: the first
tap sprouts a plant, **each further tap of the same chord** feeds it, a
**resolution** into a new plant (a real cadence, decided by the same tension edges
the trellis draws) gives it a growth burst, and each **Replay** pass waters the
whole bed. A plant grows until it's full, then the next tap sows a new one. Plants are generative
([`src/plants.js`](src/plants.js)): species by chord quality, with leaf/frond/
bloom counts and heights all interpolated by growth and a per-plant seed so no two
are alike — leafy species (fern, succulent) never flower; flowering ones only bloom
near maturity. The bed renders incrementally (an id→group map), so feeding rebuilds
only the one plant that changed, with a growth-spurt.

### The look

A botanical field guide in **Botanical naturals** — fern and moss greens, soil
brown, terracotta, warm bloom accents, all light mode. A cream specimen plate above
holds the trellis; a painterly soil bed below grows the plants, built from layered
gradients and SVG-turbulence grain with no image assets. Each trellis node wears a
mini of the species it grows. Unresolved tension tilts the sky warm and stirs a
breeze through the bed; resolving it settles the scene. Respects
`prefers-reduced-motion` (growth snaps between stages, no drift).

## Run it

```sh
npm install
npm run dev      # dev server
npm test         # theory + growth unit tests (node --test)
npm run build    # production build to dist/
npm run preview  # serve the build
```

## Architecture

| File | Role |
| --- | --- |
| [`src/theory.js`](src/theory.js) | The brain: scales/chords/numerals across modes, and the interval-derived tension model. Pure, tested. |
| [`src/synth.js`](src/synth.js) | The instrument: voice pool, ADSR, compressor, reverb. |
| [`src/graph.js`](src/graph.js) | The trellis: SVG ring, vine weights, pull/pulse motion. |
| [`src/garden.js`](src/garden.js) | State + growth model (plant / feed / water) and the incremental bed renderer. |
| [`src/plants.js`](src/plants.js) | Generative growth-staged plants — species by quality, form by growth. |
| [`src/main.js`](src/main.js) | Wiring: the seed-packet shelf + up to three key panels, audio unlock, scheduler, growth feeding, tension loop. |
| [`src/config.js`](src/config.js) | Every tunable — timbre, tension weights, growth curve, species, visuals. |
