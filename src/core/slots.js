// Save slots (PRD §18): unlimited slots, one zoo each, in any localStorage-like store. Pure: it only calls
// getItem/setItem/removeItem on the storage it's given, so tests pass a Map-backed one and the apps can mirror it.
//
// Each save sits under its own key, its thumbnail under another, and a small index holds the summaries, so the slot
// picker never parses a save (handbook §8). Every storage call is guarded: a full or blocked storage returns an
// error instead of throwing, and the game keeps running unsaved.

import { deserialize } from './state.js';

/** About what browsers give one origin. */
export const STORAGE_QUOTA = 5 * 1024 * 1024;
/** The picker warns from this share of the quota. */
export const NEARLY_FULL = 0.8;
const EXPORT_FORMAT = 'pawprint-park-save';

/**
 * @typedef {{ getItem(k: string): string | null, setItem(k: string, v: string): void, removeItem(k: string): void }} Storage
 * @typedef {{ id: number, name: string, savedAt: number, day: number, level: number, bytes: number, hasThumbnail: boolean,
 *   photos?: Record<string, number> }} SlotMeta
 *   `savedAt` is a wall-clock timestamp (ms) from the caller; `day` the day of play (the game passes days since the zoo
 *   opened, from 1); `level` the zoo's level; `bytes` what the save and its thumbnail take in storage; `photos` the
 *   Zoopedia's photos kept with the slot (photo id → bytes; the pictures sit under their own keys).
 */

/** localStorage keeps UTF-16, so a character costs two bytes. */
const cost = (key, value) => (key.length + value.length) * 2;

/**
 * @param {Storage} storage
 * @param {{ prefix?: string, quota?: number }} [opts]
 */
export function createSlotStore(storage, { prefix = 'pawprint.', quota = STORAGE_QUOTA } = {}) {
  const indexKey = `${prefix}slots`;
  const saveKey = (id) => `${prefix}slot.${id}`;
  const thumbKey = (id) => `${prefix}thumb.${id}`;
  const photoKey = (id, photo) => `${prefix}photo.${id}.${photo}`;

  const read = (key) => {
    try {
      return storage.getItem(key);
    } catch {
      return null;
    }
  };
  const write = (key, value) => {
    try {
      storage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  };
  const drop = (key) => {
    try {
      storage.removeItem(key);
    } catch {
      // Nothing to do: the key stays.
    }
  };

  /** @returns {{ next: number, slots: SlotMeta[] }} */
  const readIndex = () => {
    try {
      const data = JSON.parse(read(indexKey) ?? 'null');
      if (data && Array.isArray(data.slots) && typeof data.next === 'number') return data;
    } catch {
      // A damaged index starts over; the saves themselves stay in storage.
    }
    return { next: 1, slots: [] };
  };
  const writeIndex = (index) => write(indexKey, JSON.stringify(index));

  const store = {
    /** Slot summaries, the most recently saved first. */
    list() {
      return [...readIndex().slots].sort((a, b) => b.savedAt - a.savedAt || b.id - a.id);
    },

    /**
     * Saves a zoo. Without `id` it makes a new slot.
     * @param {string} text the serialized world state
     * @param {{ id?: number, name: string, savedAt: number, day: number, level?: number, thumbnail?: string | null }} meta
     * @returns {{ ok: true, id: number } | { ok: false, error: 'storage' }}
     */
    save(text, { id, name, savedAt, day, level = 1, thumbnail = null }) {
      const index = readIndex();
      const slotId = id ?? index.next;
      if (!write(saveKey(slotId), text)) return { ok: false, error: 'storage' };
      let bytes = cost(saveKey(slotId), text);
      if (thumbnail) {
        if (write(thumbKey(slotId), thumbnail)) bytes += cost(thumbKey(slotId), thumbnail);
        else {
          // The old thumbnail would stay behind uncounted: drop it.
          drop(thumbKey(slotId));
          thumbnail = null;
        }
      } else {
        drop(thumbKey(slotId));
      }
      const photos = index.slots.find((s) => s.id === slotId)?.photos ?? {};
      /** @type {SlotMeta} */
      const meta = { id: slotId, name, savedAt, day, level, bytes, hasThumbnail: !!thumbnail, photos };
      index.slots = index.slots.filter((s) => s.id !== slotId).concat(meta);
      index.next = Math.max(index.next, slotId + 1);
      if (!writeIndex(index)) return { ok: false, error: 'storage' };
      return { ok: true, id: slotId };
    },

    /** The save text of a slot, or null. */
    load(id) {
      return read(saveKey(id));
    },

    /** The thumbnail (a data URL) of a slot, or null. */
    thumbnail(id) {
      return read(thumbKey(id));
    },

    /** Deletes a slot. */
    remove(id) {
      const index = readIndex();
      if (!index.slots.some((s) => s.id === id)) return false;
      drop(saveKey(id));
      drop(thumbKey(id));
      for (const photo of Object.keys(index.slots.find((s) => s.id === id).photos ?? {})) drop(photoKey(id, photo));
      index.slots = index.slots.filter((s) => s.id !== id);
      writeIndex(index);
      return true;
    },

    /** How much of the storage the slots take, and whether the picker should warn. */
    usage() {
      const index = readIndex();
      const bytes = index.slots.reduce((sum, s) => sum + s.bytes + Object.values(s.photos ?? {}).reduce((a, b) => a + b, 0), 0) + cost(indexKey, JSON.stringify(index));
      const fraction = bytes / quota;
      return { bytes, quota, fraction, nearlyFull: fraction >= NEARLY_FULL };
    },

    /** A slot as a self-contained file, for exporting. Null when the slot doesn't exist. */
    exportSlot(id) {
      const meta = readIndex().slots.find((s) => s.id === id);
      const save = read(saveKey(id));
      if (!meta || save === null) return null;
      const photos = {};
      for (const photo of Object.keys(meta.photos ?? {})) {
        const pic = read(photoKey(id, photo));
        if (pic !== null) photos[photo] = pic;
      }
      return JSON.stringify({ format: EXPORT_FORMAT, version: 1, name: meta.name, day: meta.day, level: meta.level ?? 1, thumbnail: read(thumbKey(id)), save, photos });
    },

    /**
     * Keeps a Zoopedia photo (a data URL) with a slot.
     * @returns {{ ok: true } | { ok: false, error: 'storage' | 'slot' }}
     */
    savePhoto(id, photo, picture) {
      const index = readIndex();
      const meta = index.slots.find((s) => s.id === id);
      if (!meta) return { ok: false, error: 'slot' };
      if (!write(photoKey(id, photo), picture)) return { ok: false, error: 'storage' };
      meta.photos = { ...meta.photos, [photo]: cost(photoKey(id, photo), picture) };
      if (!writeIndex(index)) {
        drop(photoKey(id, photo));
        return { ok: false, error: 'storage' };
      }
      return { ok: true };
    },

    /** A slot's photo (a data URL), or null. */
    photo(id, photo) {
      return read(photoKey(id, photo));
    },

    /** Deletes a slot's photo. */
    removePhoto(id, photo) {
      const index = readIndex();
      const meta = index.slots.find((s) => s.id === id);
      drop(photoKey(id, photo));
      if (!meta?.photos || !(photo in meta.photos)) return false;
      const { [photo]: _, ...rest } = meta.photos;
      meta.photos = rest;
      writeIndex(index);
      return true;
    },

    /**
     * Imports an exported file into a new slot. The save must load.
     * @returns {{ ok: true, id: number } | { ok: false, error: 'format' | 'save' | 'storage', message?: string }}
     */
    importSlot(text, savedAt) {
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        return { ok: false, error: 'format' };
      }
      if (!data || data.format !== EXPORT_FORMAT || typeof data.save !== 'string') return { ok: false, error: 'format' };
      let state;
      try {
        state = deserialize(data.save);
      } catch (e) {
        return { ok: false, error: 'save', message: /** @type {Error} */ (e).message };
      }
      const r = store.save(data.save, {
        name: typeof data.name === 'string' ? data.name : state.name,
        savedAt,
        day: typeof data.day === 'number' ? data.day : 0,
        level: typeof data.level === 'number' ? data.level : 1,
        thumbnail: typeof data.thumbnail === 'string' ? data.thumbnail : null,
      });
      // The photos come along when there's room; a zoo without them still plays.
      if (r.ok && data.photos && typeof data.photos === 'object') {
        for (const [photo, picture] of Object.entries(data.photos)) if (/^\d+$/.test(photo) && typeof picture === 'string' && picture.startsWith('data:image/')) store.savePhoto(r.id, photo, picture);
      }
      return r;
    },
  };
  return store;
}
