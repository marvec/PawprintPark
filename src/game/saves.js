// Saving and loading zoos in the browser: the slot store (src/core/slots.js) on localStorage, which slot is being
// played, and a thumbnail of the view with each save.

import { createSlotStore } from '../core/slots.js';
import { deserialize, serialize } from '../core/state.js';
import { isNative, shareText } from '../engine/platform.js';
import { dayOfPlay } from '../ui/model.js';

const LAST_KEY = 'pawprint.last';

/** @param {Storage} storage */
export function createSaves(storage) {
  const store = createSlotStore(storage);
  const get = (k) => {
    try {
      return storage.getItem(k);
    } catch {
      return null;
    }
  };
  const set = (k, v) => {
    try {
      storage.setItem(k, v);
    } catch {
      // Not remembering the last slot only means the picker opens next time.
    }
  };

  return {
    store,
    /** The slot played last, if it still exists; otherwise the most recently saved one. */
    lastSlot() {
      const list = store.list();
      const last = Number(get(LAST_KEY));
      return list.find((s) => s.id === last)?.id ?? list[0]?.id ?? null;
    },
    /**
     * Saves the zoo into its slot (a new one without `id`).
     * @returns {{ ok: true, id: number } | { ok: false, error: 'storage' }}
     */
    save(state, { id, thumbnail = null } = {}) {
      const r = store.save(serialize(state), { id: id ?? undefined, name: state.name, savedAt: Date.now(), day: dayOfPlay(state), level: state.level ?? 1, thumbnail });
      if (r.ok) set(LAST_KEY, String(r.id));
      return r;
    },
    /** Loads a slot's zoo. Throws with a message when it can't be read. */
    load(id) {
      const text = store.load(id);
      if (text === null) throw new Error('This save is missing.');
      const state = deserialize(text);
      set(LAST_KEY, String(id));
      return state;
    },
  };
}

/** Downloads text as a file; in the apps, which can't download, the share sheet offers Save to Files instead. */
export function download(text, filename) {
  if (isNative()) {
    shareText({ text, filename }).catch(() => {});
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Asks for a file and reads it as text (null when cancelled). */
export function pickFile() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.addEventListener('change', async () => resolve(input.files?.[0] ? await input.files[0].text() : null), { once: true });
    input.click();
  });
}
