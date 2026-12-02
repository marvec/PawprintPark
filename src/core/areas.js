// Work areas (PRD §9): named, coloured groups of enclosures that several people share. A person works in an area,
// in enclosures picked just for them (`zone`, milestone 8), or in the whole zoo. The save stores only the decisions:
// each area's name, colour and enclosures, and each person's area id.

import { enclosuresOf } from './care.js';
import { headOf } from './enclosure.js';

/** The areas' colours, in the order new areas take them (the approved M3 mockup's three first). */
export const AREA_COLORS = ['#e58f3c', '#3d8fd6', '#7a5bc4', '#3fa66a', '#d6517a', '#c9a227', '#2bb3b1', '#8a6a4f'];
export const AREA_MAX = AREA_COLORS.length;
export const AREA_NAME_MAX = 24;

/**
 * @typedef {{ id: number, name: string, color: number, enclosures: number[] }} Area
 *   `color`: an index into AREA_COLORS; `enclosures`: enclosure ids (heads of joined enclosures).
 */

/** @returns {Area[]} */
export const areasOf = (state) => (state.areas ??= []);

export const findArea = (state, id) => areasOf(state).find((a) => a.id === id) ?? null;

const cleanName = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, AREA_NAME_MAX);

/** Enclosure ids as heads, the ones that exist, each once. */
function heads(state, list) {
  const known = new Set(enclosuresOf(state).map((p) => p.id));
  const out = [];
  for (const id of list ?? []) {
    const p = state.placements.find((q) => q.id === id);
    const h = p?.kind === 'enclosure' ? headOf(state, p).id : null;
    if (h != null && known.has(h) && !out.includes(h)) out.push(h);
  }
  return out;
}

/** A new area: its name (required), a colour (the first one no area has, unless given) and its enclosures. */
export function createArea(state, { name, color = null, enclosures = [] } = {}) {
  const list = areasOf(state);
  if (list.length >= AREA_MAX) return { ok: false, reason: 'full' };
  const n = cleanName(name);
  if (!n) return { ok: false, reason: 'name' };
  const used = new Set(list.map((a) => a.color));
  const c = color != null && color >= 0 && color < AREA_COLORS.length ? color : Math.max(0, AREA_COLORS.findIndex((_, i) => !used.has(i)));
  /** @type {Area} */
  const area = { id: state.nextId++, name: n, color: c, enclosures: heads(state, enclosures) };
  list.push(area);
  return { ok: true, area };
}

export function renameArea(state, id, name) {
  const a = findArea(state, id);
  if (!a) return { ok: false, reason: 'gone' };
  const n = cleanName(name);
  if (!n) return { ok: false, reason: 'name' };
  a.name = n;
  return { ok: true, area: a };
}

export function setAreaColor(state, id, color) {
  const a = findArea(state, id);
  if (!a) return { ok: false, reason: 'gone' };
  if (!(color >= 0 && color < AREA_COLORS.length)) return { ok: false, reason: 'unknown' };
  a.color = color;
  return { ok: true, area: a };
}

/** Sets an area's enclosures (a joined enclosure's part counts as the whole enclosure). */
export function setAreaEnclosures(state, id, enclosures) {
  const a = findArea(state, id);
  if (!a) return { ok: false, reason: 'gone' };
  a.enclosures = heads(state, enclosures);
  return { ok: true, area: a };
}

/** Puts an enclosure into an area, or takes it out if it's there (tapping it on the overview). */
export function toggleAreaEnclosure(state, id, enclosure) {
  const a = findArea(state, id);
  if (!a) return { ok: false, reason: 'gone' };
  const [h] = heads(state, [enclosure]);
  if (h == null) return { ok: false, reason: 'unknown' };
  a.enclosures = a.enclosures.includes(h) ? a.enclosures.filter((e) => e !== h) : [...a.enclosures, h];
  return { ok: true, area: a, on: a.enclosures.includes(h) };
}

/** Deletes an area; the people working in it go back to the whole zoo. */
export function deleteArea(state, id) {
  const a = findArea(state, id);
  if (!a) return { ok: false, reason: 'gone' };
  state.areas = areasOf(state).filter((x) => x !== a);
  const moved = [];
  for (const m of state.staff ?? []) {
    if (m.area !== id) continue;
    m.area = null;
    moved.push(m.id);
  }
  return { ok: true, moved };
}

/** Puts someone in an area (or, with null, back in the whole zoo). Their own picked enclosures are dropped. */
export function setArea(state, staffId, areaId) {
  const m = (state.staff ?? []).find((x) => x.id === staffId);
  if (!m) return { ok: false, reason: 'gone' };
  if (areaId != null && !findArea(state, areaId)) return { ok: false, reason: 'unknown' };
  m.area = areaId ?? null;
  m.zone = null;
  return { ok: true, area: m.area };
}

/** The area someone works in, or null. */
export const areaOfStaff = (state, m) => (m.area != null ? findArea(state, m.area) : null);

/** Who works in an area. */
export const staffInArea = (state, id) => (state.staff ?? []).filter((m) => m.area === id);

/**
 * The enclosure ids someone works in: their area's (an empty area works like the whole zoo), their own picked ones,
 * or null for the whole zoo.
 * @returns {number[] | null}
 */
export function zoneIds(state, m) {
  const a = areaOfStaff(state, m);
  if (a) return a.enclosures.length ? a.enclosures : null;
  return m.zone?.length ? m.zone : null;
}

/**
 * Enclosures that are sold, or joined into another, leave every area and everyone's picked enclosures. A person
 * whose picked enclosures are all gone works in the whole zoo. With `into` (joining: the head's id) the gone ones
 * are replaced by it, never twice in one list.
 */
export function leaveZones(state, ids, into = null) {
  const gone = new Set(ids);
  const swap = (list) => [...new Set(list.map((e) => (gone.has(e) ? into : e)))].filter((e) => e != null);
  for (const a of areasOf(state)) a.enclosures = swap(a.enclosures);
  for (const m of state.staff ?? []) {
    if (!m.zone) continue;
    const zone = swap(m.zone);
    m.zone = zone.length ? zone : null;
  }
}
