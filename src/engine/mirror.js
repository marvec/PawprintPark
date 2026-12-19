// Saves mirrored to native storage in the apps (handbook §8): iOS may clear a WebView's localStorage under storage
// pressure, so the app keeps a copy of every `pawprint.` key as a file and puts them back when they're gone.
// Pure apart from the `files` it's given, so it runs under `bun test` with an in-memory store.

const PREFIX = 'pawprint.';
/** The key that says localStorage still holds the zoos: the slot index. */
const INDEX = 'pawprint.slots';

/**
 * @typedef {{ list(): Promise<string[]>, read(name: string): Promise<string | null>,
 *   write(name: string, text: string): Promise<void>, remove(name: string): Promise<void> }} MirrorFiles
 */

/** A key as a file name and back (keys are ASCII, but stay safe). */
export const fileOf = (key) => encodeURIComponent(key);
export const keyOf = (name) => decodeURIComponent(name.endsWith('.tmp') ? name.slice(0, -4) : name);

/**
 * @param {Storage} storage localStorage, or anything with getItem/setItem/removeItem/key/length
 * @param {MirrorFiles} files
 */
export function createMirror(storage, files) {
  /** What the files hold, by key, as last written or read. */
  const known = new Map();
  let busy = null;

  const ownKeys = () => {
    const out = [];
    try {
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (k?.startsWith(PREFIX)) out.push(k);
      }
    } catch {
      // Site data blocked: nothing to mirror.
    }
    return out;
  };
  const get = (k) => {
    try {
      return storage.getItem(k);
    } catch {
      return null;
    }
  };

  return {
    /**
     * At start-up, before anything reads the saves: learns what the files hold and, when localStorage has lost its
     * zoos (no slot index) but the files have them, copies every mirrored key back.
     * @returns {Promise<{ restored: number }>}
     */
    async restore() {
      let restored = 0;
      const names = await files.list().catch(() => []);
      const wiped = get(INDEX) === null;
      for (const name of names) {
        const key = keyOf(name);
        if (!key.startsWith(PREFIX)) continue;
        const text = await files.read(name).catch(() => null);
        if (text === null) continue;
        known.set(key, text);
        if (wiped && get(key) === null) {
          try {
            storage.setItem(key, text);
            restored++;
          } catch {
            // Full: the rest stays in the files for the next start.
          }
        }
      }
      return { restored };
    },
    /**
     * Writes the keys that changed since the last sync and removes the files of keys that are gone. Runs one at a
     * time; a call during a sync waits for it and then syncs again.
     * @returns {Promise<{ written: number, removed: number }>}
     */
    sync() {
      const run = async () => {
        let written = 0;
        let removed = 0;
        const keys = ownKeys();
        const present = new Set(keys);
        for (const key of keys) {
          const text = get(key);
          if (text === null || known.get(key) === text) continue;
          try {
            await files.write(fileOf(key), text);
            known.set(key, text);
            written++;
          } catch {
            // Tried again on the next sync.
          }
        }
        // Only remove files while the index is there: a wiped localStorage must never empty the mirror.
        if (get(INDEX) !== null) {
          for (const key of [...known.keys()]) {
            if (present.has(key)) continue;
            try {
              await files.remove(fileOf(key));
              known.delete(key);
              removed++;
            } catch {
              // Tried again on the next sync.
            }
          }
        }
        return { written, removed };
      };
      busy = (busy ?? Promise.resolve()).then(run, run);
      return busy;
    },
  };
}

/**
 * The app's files for the mirror: the `Filesystem` plugin under Library/saves (kept by iOS and its backups, not shown
 * in the Files app). Each file is written next to the old one and renamed over it, so a crash never leaves half a
 * save. Null when the plugin is missing (the web).
 * @param {any} fs the Capacitor Filesystem plugin
 * @returns {MirrorFiles | null}
 */
export function nativeFiles(fs) {
  if (!fs) return null;
  const directory = 'LIBRARY';
  const dir = 'saves';
  const at = (name) => `${dir}/${name}`;
  let made = false;
  const ensure = async () => {
    if (made) return;
    await fs.mkdir({ path: dir, directory, recursive: true }).catch(() => {});
    made = true;
  };
  return {
    async list() {
      await ensure();
      const { files } = await fs.readdir({ path: dir, directory });
      const names = new Set(files.map((f) => (typeof f === 'string' ? f : f.name)));
      // A `.tmp` alone is a write that stopped between removing the old file and the rename: it's the newest copy.
      return [...names].filter((n) => !n.endsWith('.tmp')).concat([...names].filter((n) => n.endsWith('.tmp') && !names.has(n.slice(0, -4))));
    },
    async read(name) {
      const { data } = await fs.readFile({ path: at(name), directory, encoding: 'utf8' });
      return typeof data === 'string' ? data : null;
    },
    async write(name, text) {
      await ensure();
      const tmp = at(`${name}.tmp`);
      await fs.writeFile({ path: tmp, directory, data: text, encoding: 'utf8' });
      try {
        await fs.rename({ from: tmp, to: at(name), directory, toDirectory: directory });
      } catch {
        // Some versions won't rename over an existing file.
        await fs.deleteFile({ path: at(name), directory }).catch(() => {});
        await fs.rename({ from: tmp, to: at(name), directory, toDirectory: directory });
      }
    },
    async remove(name) {
      await fs.deleteFile({ path: at(name), directory });
    },
  };
}
