// Animal calls (PRD §16): one synth voice per body plan, tuned per species. Pure data and functions; the engine
// (src/engine/audio.js, `renderCall`) turns a call's parameters into Web Audio nodes.
//
// A call is a few syllables of one oscillator (with vibrato, a growl's amplitude flutter and a pitch contour) mixed
// with breathy noise, through a lowpass ("brightness") and a vowel-like formant. The caricatures are deliberately
// toy-like: short, soft-edged and never harsh.
//
// Call parameters (`callOf`):
//   voice     the plan's voice name; plan
//   wave      sine | triangle | sawtooth | square | pulse25 | pulse12
//   pitch     Hz of the first syllable before the contour
//   syllables how many; length (s, each) and gap (s, between)
//   contour   [start, middle, end] pitch multipliers within a syllable
//   alt       pitch multiplier for every second syllable (a donkey's hee-haw); climb: multiplier per syllable
//   first, last  { pitch, length, gain } multipliers for the first or the last syllable (a lion's roar before its
//             grunts, a chicken's "ba-GAWK"), or null
//   vibrato   { rate Hz, depth: a fraction of the pitch }; rough { rate Hz, depth 0–1 }: amplitude flutter (growl)
//   brightness 0–1 (the lowpass above the pitch); formant Hz (0 none); noise 0–1 (breath vs tone)
//   attack (s), gain (0–1)
// Sizes 1–4 come from NEEDS (src/data/animals.js): bigger animals call lower.
//
// Timing (`callTiming`, `nextCallAt`, `callIn`): each animal calls at times derived from a hash of its species,
// its seed and a slot number, so the same animal calls at the same moments for the same clock. Times are seconds on
// any steady clock (the game uses real time). Nocturnal species call more at night, the others less.

import { hashString } from '../core/rng.js';
import { NEEDS } from './animals.js';
import { SPECIES } from './species.js';

const BY_ID = new Map(SPECIES.map((s) => [s.id, s]));

/** Pitch multiplier by size (1 small … 4 huge), relative to size 2. */
export const SIZE_PITCH = { 1: 1.45, 2: 1, 3: 0.72, 4: 0.52 };

const DEFAULTS = {
  wave: 'sawtooth',
  pitch: 300,
  syllables: 1,
  length: 0.4,
  gap: 0.1,
  contour: [1, 1, 1],
  alt: 1,
  climb: 1,
  first: null,
  last: null,
  vibrato: { rate: 0, depth: 0 },
  rough: { rate: 0, depth: 0 },
  brightness: 0.4,
  formant: 0,
  noise: 0.1,
  attack: 0.02,
  gain: 0.5,
  size: 2,
};

/**
 * The voice of each body plan, at size 2. v1 plans each have their own; the water plans share "bubble".
 * @type {Record<string, object>}
 */
export const VOICES = {
  hoof: { voice: 'bleat', pitch: 300, length: 0.6, contour: [0.95, 1.05, 0.9], vibrato: { rate: 6, depth: 0.02 }, rough: { rate: 22, depth: 0.4 }, brightness: 0.35, formant: 850, noise: 0.12, attack: 0.04, gain: 0.5 },
  cat: { voice: 'roar', pitch: 200, length: 1, contour: [0.8, 1.15, 0.6], vibrato: { rate: 5, depth: 0.02 }, rough: { rate: 32, depth: 0.55 }, brightness: 0.3, formant: 600, noise: 0.35, attack: 0.12, gain: 0.6, size: 3 },
  dog: { voice: 'yip', pitch: 500, syllables: 3, length: 0.12, gap: 0.12, contour: [0.85, 1.25, 0.9], brightness: 0.4, formant: 1200, noise: 0.1, attack: 0.01, gain: 0.45 },
  bear: { voice: 'growl', pitch: 130, syllables: 2, length: 0.6, gap: 0.15, contour: [0.9, 1.05, 0.8], rough: { rate: 28, depth: 0.6 }, brightness: 0.22, formant: 450, noise: 0.45, attack: 0.08, gain: 0.55, size: 3 },
  small: { voice: 'squeak', wave: 'triangle', pitch: 900, syllables: 3, length: 0.08, gap: 0.07, contour: [0.9, 1.2, 1], brightness: 0.5, noise: 0.05, attack: 0.008, gain: 0.4, size: 1 },
  pachy: { voice: 'trumpet', pitch: 260, length: 0.9, contour: [0.75, 1.15, 1], vibrato: { rate: 7, depth: 0.035 }, rough: { rate: 40, depth: 0.15 }, brightness: 0.65, formant: 1300, noise: 0.22, attack: 0.06, gain: 0.55, size: 4 },
  pinniped: { voice: 'bark', wave: 'pulse25', pitch: 240, syllables: 3, length: 0.2, gap: 0.12, contour: [0.9, 1.1, 0.8], rough: { rate: 38, depth: 0.4 }, brightness: 0.4, formant: 700, noise: 0.2, attack: 0.015, gain: 0.55 },
  'bird-walk': { voice: 'cluck', wave: 'pulse25', pitch: 420, syllables: 4, length: 0.07, gap: 0.11, contour: [1.1, 1, 0.8], last: { pitch: 1.35, length: 4, gain: 1 }, brightness: 0.4, formant: 1100, noise: 0.15, attack: 0.008, gain: 0.45, size: 1 },
  'bird-perch': { voice: 'squawk', pitch: 700, syllables: 2, length: 0.25, gap: 0.12, contour: [0.85, 1.15, 0.8], rough: { rate: 60, depth: 0.3 }, brightness: 0.42, formant: 1600, noise: 0.3, attack: 0.02, gain: 0.45, size: 1 },
  penguin: { voice: 'bray', pitch: 380, syllables: 6, length: 0.14, gap: 0.04, alt: 1.12, contour: [0.9, 1.1, 0.95], last: { pitch: 1.1, length: 2.5, gain: 1 }, rough: { rate: 32, depth: 0.35 }, brightness: 0.45, formant: 1000, noise: 0.2, attack: 0.02, gain: 0.45, size: 1 },
  lizard: { voice: 'hiss', wave: 'sine', pitch: 200, length: 0.6, noise: 0.92, brightness: 0.6, formant: 3500, attack: 0.05, gain: 0.35, size: 1 },
  turtle: { voice: 'puff', wave: 'sine', pitch: 120, syllables: 2, length: 0.4, gap: 0.25, noise: 0.85, brightness: 0.25, formant: 1200, attack: 0.08, gain: 0.28, size: 1 },
  // Beyond v1: cheap, since a voice is only numbers.
  primate: { voice: 'hoot', wave: 'sine', pitch: 380, syllables: 4, length: 0.22, gap: 0.08, climb: 1.08, contour: [0.85, 1.15, 1.05], brightness: 0.3, formant: 800, noise: 0.05, attack: 0.03, gain: 0.45 },
  croc: { voice: 'rumble', pitch: 70, length: 1, rough: { rate: 18, depth: 0.7 }, noise: 0.5, brightness: 0.2, formant: 300, attack: 0.15, gain: 0.55, size: 3 },
  snake: { voice: 'hiss', wave: 'sine', pitch: 200, length: 0.9, noise: 0.95, brightness: 0.6, formant: 5000, attack: 0.1, gain: 0.3 },
  amphibian: { voice: 'croak', wave: 'pulse25', pitch: 180, syllables: 3, length: 0.12, gap: 0.15, rough: { rate: 60, depth: 0.6 }, brightness: 0.35, formant: 600, noise: 0.1, attack: 0.01, gain: 0.4, size: 1 },
  bat: { voice: 'chirp', wave: 'sine', pitch: 1500, syllables: 5, length: 0.03, gap: 0.05, contour: [1.2, 1, 0.8], noise: 0, attack: 0.004, gain: 0.25, size: 1 },
  bug: { voice: 'buzz', pitch: 180, length: 0.7, vibrato: { rate: 12, depth: 0.06 }, rough: { rate: 70, depth: 0.5 }, brightness: 0.3, formant: 2200, noise: 0.1, attack: 0.05, gain: 0.22, size: 1 },
  fish: { voice: 'bubble', wave: 'sine', pitch: 500, syllables: 4, length: 0.06, gap: 0.09, climb: 1.15, contour: [0.7, 1.2, 1.6], brightness: 0.2, noise: 0, attack: 0.005, gain: 0.3 },
};
for (const plan of ['shark', 'ray', 'jelly', 'cephalopod']) VOICES[plan] = VOICES.fish;

/**
 * Per-species tuning over the plan's voice. `pitch` and `length` multiply (pitch after the size's factor); other keys
 * replace. Every v1 species is here; others get the plan's voice at their size.
 * @type {Record<string, object>}
 */
export const TUNING = {
  // Farmyard
  'domestic-sheep': { pitch: 1, length: 1.25, rough: { rate: 22, depth: 0.55 }, formant: 800 },
  'domestic-goat': { pitch: 1.3, length: 0.75, syllables: 2, gap: 0.1, rough: { rate: 28, depth: 0.6 }, brightness: 0.45, formant: 1000 },
  'domestic-pig': { pitch: 0.45, length: 0.23, syllables: 3, gap: 0.09, contour: [1.25, 1.1, 0.75], last: { pitch: 1.4, length: 1.6, gain: 1 }, vibrato: { rate: 0, depth: 0 }, rough: { rate: 45, depth: 0.5 }, noise: 0.3, brightness: 0.25, formant: 500 },
  'domestic-rabbit': { pitch: 0.6, length: 0.75, syllables: 3, gap: 0.08, noise: 0.6, brightness: 0.35, gain: 0.22 },
  chicken: { pitch: 0.85 },
  donkey: { pitch: 1.6, length: 0.7, syllables: 4, gap: 0.05, alt: 0.5, contour: [0.9, 1.1, 0.95], rough: { rate: 30, depth: 0.3 }, noise: 0.3, brightness: 0.5, formant: 1100 },
  alpaca: { wave: 'triangle', pitch: 1.1, length: 1.15, contour: [0.9, 1, 1.06], vibrato: { rate: 5, depth: 0.02 }, rough: { rate: 0, depth: 0 }, brightness: 0.1, noise: 0.05, formant: 400, gain: 0.38 },
  // African savanna
  meerkat: { wave: 'sine', pitch: 0.7, syllables: 4, length: 0.75, gap: 0.09, contour: [1, 1.25, 0.95] },
  'plains-zebra': { pitch: 1.4, syllables: 4, length: 0.27, gap: 0.06, alt: 0.75, contour: [1.3, 1, 0.7], vibrato: { rate: 0, depth: 0 }, rough: { rate: 35, depth: 0.4 }, noise: 0.35, brightness: 0.55, formant: 1000 },
  'common-ostrich': { wave: 'triangle', pitch: 0.5, syllables: 3, length: 7, gap: 0.25, contour: [1, 1, 0.9], last: null, rough: { rate: 12, depth: 0.3 }, brightness: 0.15, noise: 0.1, attack: 0.1, gain: 0.55 },
  'common-warthog': { pitch: 0.4, syllables: 3, length: 0.2, gap: 0.14, contour: [1.1, 1, 0.85], vibrato: { rate: 0, depth: 0 }, rough: { rate: 40, depth: 0.6 }, noise: 0.4, brightness: 0.2, formant: 400 },
  'reticulated-giraffe': { wave: 'sine', pitch: 0.6, length: 0.6, contour: [1, 1.02, 0.95], vibrato: { rate: 0, depth: 0 }, rough: { rate: 0, depth: 0 }, noise: 0.7, brightness: 0.15, formant: 350, attack: 0.08, gain: 0.25 },
  lion: { pitch: 0.95, syllables: 4, length: 0.35, gap: 0.22, first: { pitch: 1.1, length: 3.5, gain: 1 } },
  // Asian jungle
  'red-panda': { wave: 'sine', pitch: 0.85, syllables: 6, length: 0.6, gap: 0.04, contour: [1.1, 1, 0.9], vibrato: { rate: 30, depth: 0.05 } },
  'asian-small-clawed-otter': { pitch: 0.8, syllables: 5, length: 0.9, gap: 0.05, alt: 1.12, contour: [0.9, 1.3, 1.1], brightness: 0.6 },
  'malayan-tapir': { wave: 'sine', pitch: 4, syllables: 2, length: 0.4, gap: 0.12, contour: [1, 1.15, 0.85], vibrato: { rate: 9, depth: 0.02 }, rough: { rate: 0, depth: 0 }, brightness: 0.2, noise: 0.15, formant: 0, gain: 0.4 },
  'bengal-tiger': { pitch: 0.85, length: 1.4, contour: [0.8, 1.2, 0.7], noise: 0.4 },
  'asian-elephant': { pitch: 2.4, syllables: 2, length: 1.2, gap: 0.05, contour: [0.7, 1.2, 1.05], first: { pitch: 0.25, length: 0.45, gain: 0.7 }, brightness: 0.7 },
  'giant-panda': { pitch: 3, syllables: 2, length: 0.65, rough: { rate: 18, depth: 0.4 }, noise: 0.2, brightness: 0.35, formant: 900 },
  // Wetland
  'chilean-flamingo': { wave: 'sawtooth', pitch: 0.8, syllables: 3, length: 1.85, gap: 0.07, alt: 0.92, contour: [1, 1.05, 0.92], last: null, rough: { rate: 50, depth: 0.2 }, formant: 1000, brightness: 0.45, noise: 0.1 },
  // Polar
  'arctic-fox': { pitch: 1, syllables: 4, length: 0.85, gap: 0.1, contour: [0.8, 1.3, 1], brightness: 0.35 },
  reindeer: { pitch: 0.6, syllables: 2, length: 0.33, gap: 0.12, contour: [1.05, 1, 0.85], vibrato: { rate: 0, depth: 0 }, rough: { rate: 30, depth: 0.5 }, noise: 0.35, brightness: 0.25, formant: 450 },
  'gentoo-penguin': { pitch: 0.75 },
  'polar-bear': { pitch: 1.2, syllables: 3, length: 0.5, gap: 0.15, noise: 0.55, brightness: 0.25 },
  // Coast
  'california-sea-lion': { syllables: 4, gap: 0.1 },
  'harbour-seal': { pitch: 0.6, syllables: 1, length: 3, contour: [1, 1.05, 0.85], rough: { rate: 25, depth: 0.6 }, noise: 0.35, brightness: 0.25, gain: 0.45 },
  // Reptile house
  'leopard-tortoise': {},
  'green-iguana': { length: 0.8 },
  'komodo-dragon': { pitch: 0.8, length: 1.5, noise: 0.8, formant: 1800, rough: { rate: 20, depth: 0.4 }, gain: 0.4 },
  // Aviary
  'scarlet-macaw': { pitch: 0.6, brightness: 0.4 },
};

/** Mean seconds between one animal's calls by day. Quiet species call rarely; default 90. */
export const CALL_MEAN = {
  'domestic-sheep': 45, 'domestic-goat': 50, 'domestic-pig': 50, 'domestic-rabbit': 240, chicken: 30, donkey: 90, alpaca: 120,
  meerkat: 35, 'plains-zebra': 90, 'common-ostrich': 150, 'common-warthog': 80, 'reticulated-giraffe': 300, lion: 120,
  'red-panda': 110, 'asian-small-clawed-otter': 40, 'malayan-tapir': 160, 'bengal-tiger': 130, 'asian-elephant': 120,
  'giant-panda': 180, 'chilean-flamingo': 40, 'arctic-fox': 90, reindeer: 120, 'gentoo-penguin': 35, 'polar-bear': 160,
  'california-sea-lion': 40, 'harbour-seal': 90, 'leopard-tortoise': 360, 'green-iguana': 240, 'komodo-dragon': 220,
  'scarlet-macaw': 35,
};

/** The animal's size 1–4: NEEDS for v1 species, the plan's default otherwise. */
function sizeOf(id, plan) {
  return NEEDS[id]?.size ?? VOICES[plan]?.size ?? DEFAULTS.size;
}

/**
 * The call of a species: its plan's voice with the species' tuning, at its size. Pure.
 * Options: `size` (override the size, 1–4), `baby` (higher, shorter, softer), `seed` (the individual: up to ±6%
 * pitch and ±8% length, from a hash). Unknown species get null.
 * @param {string} id
 * @param {{ size?: number, baby?: boolean, seed?: number | string }} [opts]
 */
export function callOf(id, opts = {}) {
  const species = BY_ID.get(id);
  if (!species) return null;
  const plan = species.plan;
  const voice = VOICES[plan] ?? VOICES.small;
  const tune = TUNING[id] ?? {};
  const size = opts.size ?? sizeOf(id, plan);
  const call = { ...DEFAULTS, ...voice, ...tune, id, plan, size };
  call.voice = voice.voice;
  call.pitch = voice.pitch * (SIZE_PITCH[size] ?? 1) * (tune.pitch ?? 1);
  call.length = (voice.length ?? DEFAULTS.length) * (tune.length ?? 1);
  if (opts.seed !== undefined && opts.seed !== null) {
    call.pitch *= 0.94 + 0.12 * unit(`${id}:${opts.seed}:pitch`);
    call.length *= 0.92 + 0.16 * unit(`${id}:${opts.seed}:length`);
  }
  if (opts.baby) {
    call.pitch *= 1.6;
    call.length *= 0.7;
    call.gain *= 0.7;
    call.baby = true;
  }
  call.pitch = round(call.pitch);
  call.length = round(call.length, 3);
  return call;
}

/** How long a call lasts, in seconds (its syllables and gaps). */
export function callLength(call) {
  let t = 0;
  for (let i = 0; i < call.syllables; i++) t += syllable(call, i).length + (i < call.syllables - 1 ? call.gap : 0);
  return t;
}

/**
 * One syllable's pitch, length and gain (the engine and the tests use this, so they agree). Pure.
 * @param {ReturnType<typeof callOf>} call
 * @param {number} i
 */
export function syllable(call, i) {
  let pitch = call.pitch * call.climb ** i * (i % 2 === 1 ? call.alt : 1);
  let length = call.length;
  let gain = 1;
  const over = i === 0 && call.first ? call.first : i === call.syllables - 1 && call.syllables > 1 && call.last ? call.last : null;
  if (over) {
    pitch *= over.pitch ?? 1;
    length *= over.length ?? 1;
    gain *= over.gain ?? 1;
  }
  return { pitch, length, gain };
}

/**
 * How often a species calls: mean seconds between one animal's calls by `day` and at `night`.
 * Nocturnal species (NEEDS) call twice as often at night and seldom by day; the others call less at night.
 * @param {string} id
 */
export function callTiming(id) {
  const mean = CALL_MEAN[id] ?? 90;
  const nocturnal = !!NEEDS[id]?.nocturnal;
  return nocturnal ? { mean, nocturnal, day: mean * 2.5, night: mean * 0.5 } : { mean, nocturnal, day: mean, night: mean * 2.5 };
}

/** Each slot holds at most one call, with this chance; a slot lasts mean × SLOT_CHANCE seconds. */
const SLOT_CHANCE = 0.6;
const unit = (key) => hashString(key) / 4294967296;

/**
 * When an animal next calls at or after time `t` (seconds), from a hash of its species, its seed and the slot: the
 * same animal calls at the same moments for the same clock. Pure. `night` picks the night rate.
 * The game can cache the answer and ask again once it has passed.
 * @param {string} id
 * @param {number | string} seed the animal's seed
 * @param {number} t
 * @param {{ night?: boolean }} [opts]
 */
export function nextCallAt(id, seed, t, opts = {}) {
  const timing = callTiming(id);
  const mean = opts.night ? timing.night : timing.day;
  const slot = mean * SLOT_CHANCE;
  const tag = opts.night ? 'n' : 'd';
  for (let n = Math.floor(t / slot), i = 0; i < 200; n++, i++) {
    const key = `${id}:${seed}:${tag}:${n}`;
    if (unit(key + ':c') >= SLOT_CHANCE) continue;
    const at = (n + unit(key + ':t')) * slot;
    if (at >= t) return at;
  }
  return Infinity;
}

/**
 * The call time in [t0, t1) if the animal calls in that window, else null: "does this drawn animal call this
 * frame?". Pure.
 * @param {string} id
 * @param {number | string} seed
 * @param {number} t0
 * @param {number} t1
 * @param {{ night?: boolean }} [opts]
 */
export function callIn(id, seed, t0, t1, opts = {}) {
  const at = nextCallAt(id, seed, t0, opts);
  return at < t1 ? at : null;
}

function round(v, digits = 1) {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}
