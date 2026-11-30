// The Zoopedia and photo mode (PRD §14): every species' page, its bronze, silver and gold marks, and the photos.
// Pure: entries come from the world state and the catalogue; the photos' pictures live in the slot store
// (slots.js), and the state keeps only which photos exist and of what.
//
// - Bronze: own the species (ever: the knowledge stays after the last one leaves).
// - Silver: breed it.
// - Gold: photograph it in photo mode. The photo's subject is the animal nearest the middle of the frame.

import { NEEDS } from '../data/animals.js';
import { SPECIES } from '../data/species.js';
import { isBuilt, speciesLevel } from './progression.js';

/** The photos a zoo keeps: the newest few of each species, and at most this many in all (they take storage). */
export const PHOTOS = { perSpecies: 3, total: 24, width: 480, height: 300 };
/** Facts per species page. */
export const FACTS_PER_SPECIES = 3;

const SPECIES_BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s]));

/**
 * @typedef {'owned' | 'available' | 'locked' | 'soon'} EntryStatus `owned`: owned at some time (its page is open);
 *   `available`: unlocked but never owned; `locked`: unlocks at a higher level; `soon`: not built yet (PRD §8)
 * @typedef {{ id: string, biome: string, plan: string, status: EntryStatus, unlockLevel: number, count: number,
 *   marks: { bronze: boolean, silver: boolean, gold: boolean }, photos: number }} Entry
 */

/** The progress a Zoopedia needs, for older saves. */
export function zoopediaProgress(progress) {
  progress.photographed ??= [];
  progress.photos ??= [];
  progress.nextPhoto ??= 1;
  return progress;
}

/**
 * Every species' Zoopedia entry, in catalogue order (biome by biome).
 * @returns {Entry[]}
 */
export function zoopediaOf(state) {
  const pr = zoopediaProgress(state.progress);
  const living = new Map();
  for (const a of state.animals) living.set(a.species, (living.get(a.species) ?? 0) + 1);
  const level = state.level ?? 1;
  return SPECIES.map((s) => {
    const built = isBuilt(s.id);
    const unlockLevel = built ? speciesLevel(s.id) : Infinity;
    const owned = pr.owned.includes(s.id) || living.has(s.id);
    /** @type {EntryStatus} */
    const status = !built ? 'soon' : owned ? 'owned' : unlockLevel <= level ? 'available' : 'locked';
    return {
      id: s.id,
      biome: s.biome,
      plan: s.plan,
      status,
      unlockLevel: Number.isFinite(unlockLevel) ? unlockLevel : 0,
      count: living.get(s.id) ?? 0,
      marks: { bronze: owned, silver: pr.bred.includes(s.id), gold: pr.photographed.includes(s.id) },
      photos: pr.photos.filter((p) => p.species === s.id).length,
    };
  });
}

/** How many species carry each mark, and how many are owned, for the Zoopedia's header. */
export function zoopediaTotals(entries) {
  const count = (fn) => entries.filter(fn).length;
  return {
    total: entries.length,
    owned: count((e) => e.status === 'owned'),
    bronze: count((e) => e.marks.bronze),
    silver: count((e) => e.marks.silver),
    gold: count((e) => e.marks.gold),
  };
}

/**
 * A species page's facts: conservation status, where it lives, what it eats, lifespan and pregnancy, and the fact
 * keys of the strings table (`range.<id>`, `fact.<id>.1–3`). Species not built yet have no game numbers.
 */
export function speciesFacts(id) {
  const sp = SPECIES_BY_ID[id];
  if (!sp) return null;
  const needs = NEEDS[id];
  return {
    id,
    scientific: sp.scientific,
    biome: sp.biome,
    plan: sp.plan,
    status: sp.iucn,
    diet: sp.diet,
    range: `range.${id}`,
    facts: Array.from({ length: FACTS_PER_SPECIES }, (_, i) => `fact.${id}.${i + 1}`),
    lifespan: needs?.lifespan ?? null,
    gestationDays: needs?.gestation ?? null,
    portions: needs?.portions ?? null,
    nocturnal: !!needs?.nocturnal,
  };
}

/**
 * Filters entries for the Zoopedia's tabs, biome chips and search. `name(id)` gives the species' name in the
 * player's language; the search matches it and the scientific name, ignoring case and accents.
 * @param {Entry[]} entries
 * @param {{ tab?: 'all' | 'owned', biome?: string, query?: string, name?: (id: string) => string }} f
 */
export function filterEntries(entries, { tab = 'all', biome = 'all', query = '', name = (id) => SPECIES_BY_ID[id]?.name ?? id } = {}) {
  const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const q = fold(query.trim());
  return entries.filter(
    (e) =>
      (tab === 'all' || e.status === 'owned') &&
      (biome === 'all' || e.biome === biome) &&
      (!q || fold(name(e.id)).includes(q) || fold(SPECIES_BY_ID[e.id]?.scientific ?? '').includes(q)),
  );
}

/**
 * The species a photo is of: the drawn animal nearest the middle of the frame, within reach and in front. Every
 * candidate is `{ id, species, x, y, z, r }` in metres; the camera gives its eye, a unit forward vector and the
 * vertical field of view (radians) and aspect. An animal counts if its centre is inside the middle 80% of the frame
 * and it's no further than `reach` metres; the nearest to the middle wins, bigger and closer ones a little more.
 * @param {{ id: number, species: string, x: number, y?: number, z: number, r?: number }[]} items
 * @param {{ eye: { x: number, y: number, z: number }, dir: { x: number, y: number, z: number }, fov: number, aspect: number }} camera
 * @returns {{ id: number, species: string } | null}
 */
export function photoSubject(items, { eye, dir, fov, aspect }, reach = 70) {
  // The camera's right and up vectors from its forward one (no roll).
  const rx = -dir.z;
  const rz = dir.x;
  const rl = Math.hypot(rx, rz) || 1;
  const right = { x: rx / rl, y: 0, z: rz / rl };
  const up = { x: right.y * dir.z - right.z * dir.y, y: right.z * dir.x - right.x * dir.z, z: right.x * dir.y - right.y * dir.x };
  const ty = Math.tan(fov / 2);
  const tx = ty * aspect;
  let best = null;
  let bestScore = Infinity;
  for (const it of items) {
    const r = it.r ?? 1;
    const dx = it.x - eye.x;
    const dy = (it.y ?? 0) + r * 0.5 - eye.y;
    const dz = it.z - eye.z;
    const depth = dx * dir.x + dy * dir.y + dz * dir.z;
    if (depth <= 0.5 || depth > reach) continue;
    const sx = (dx * right.x + dy * right.y + dz * right.z) / (depth * tx);
    const sy = (dx * up.x + dy * up.y + dz * up.z) / (depth * ty);
    if (Math.abs(sx) > 0.8 || Math.abs(sy) > 0.8) continue;
    // Off-centre, eased by how much of the frame the animal fills.
    const fill = r / (depth * ty);
    const score = Math.hypot(sx, sy) - Math.min(0.3, fill);
    if (score < bestScore || (score === bestScore && it.id < best.id)) {
      bestScore = score;
      best = it;
    }
  }
  return best ? { id: best.id, species: best.species } : null;
}

/**
 * Records a photo: the species earns its gold mark (once owned, as only owned animals can be photographed), and the
 * photo joins the zoo's list. Older photos make room: the oldest of the species past `PHOTOS.perSpecies`, then the
 * oldest overall past `PHOTOS.total`.
 * @param {string} species the subject's species (only photos of an animal are kept)
 * @returns {{ photo: { id: number, species: string | null, minute: number }, gold: boolean, dropped: number[] }}
 *   `dropped`: photo ids whose pictures the caller should delete
 */
export function takePhoto(state, species, minute = state.clock.minute) {
  const pr = zoopediaProgress(state.progress);
  const photo = { id: pr.nextPhoto++, species, minute };
  let gold = false;
  if (!pr.photographed.includes(species)) {
    pr.photographed.push(species);
    gold = true;
  }
  pr.photos.push(photo);
  const dropped = [];
  const mine = pr.photos.filter((p) => p.species === photo.species);
  for (const p of mine.slice(0, Math.max(0, mine.length - PHOTOS.perSpecies))) dropped.push(p.id);
  let kept = pr.photos.filter((p) => !dropped.includes(p.id));
  while (kept.length > PHOTOS.total) dropped.push(kept.shift().id);
  pr.photos = pr.photos.filter((p) => !dropped.includes(p.id));
  return { photo, gold, dropped };
}

/** Deletes a photo from the list (its picture is the caller's to delete). The gold mark stays. */
export function deletePhoto(state, id) {
  const pr = zoopediaProgress(state.progress);
  const before = pr.photos.length;
  pr.photos = pr.photos.filter((p) => p.id !== id);
  return pr.photos.length < before;
}

/** A species' photos, newest first. */
export const photosOf = (state, species) => zoopediaProgress(state.progress).photos.filter((p) => p.species === species).reverse();

/**
 * Which owned species still needs its gold mark, for photo mode's hint: the one with the most animals, so it's the
 * easiest to find.
 */
export function goldNeeded(state) {
  const pr = zoopediaProgress(state.progress);
  const counts = new Map();
  for (const a of state.animals) if (!a.escape) counts.set(a.species, (counts.get(a.species) ?? 0) + 1);
  let best = null;
  for (const [species, n] of counts) if (!pr.photographed.includes(species) && (!best || n > best.n || (n === best.n && species < best.species))) best = { species, n };
  return best?.species ?? null;
}
