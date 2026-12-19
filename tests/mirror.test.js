// The apps' save mirror (src/engine/mirror.js): every `pawprint.` key copied to files, and copied back when iOS
// clears the WebView's localStorage.

import { describe, expect, test } from 'bun:test';
import { createMirror, fileOf, keyOf, nativeFiles } from '../src/engine/mirror.js';

function memoryStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    m,
    get length() {
      return m.size;
    },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
  };
}

function memoryFiles(init = {}) {
  const m = new Map(Object.entries(init));
  const log = [];
  return {
    m,
    log,
    list: async () => [...m.keys()],
    read: async (n) => m.get(n) ?? null,
    write: async (n, t) => {
      log.push(['write', n]);
      m.set(n, t);
    },
    remove: async (n) => {
      log.push(['remove', n]);
      m.delete(n);
    },
  };
}

describe('save mirror', () => {
  test('copies every pawprint key to files, and only what changed on the next sync', async () => {
    const storage = memoryStorage({ 'pawprint.slots': '[1]', 'pawprint.slot.1': 'zoo', other: 'x' });
    const files = memoryFiles();
    const mirror = createMirror(storage, files);
    await mirror.restore();
    expect(await mirror.sync()).toEqual({ written: 2, removed: 0 });
    expect([...files.m.keys()].map(keyOf).sort()).toEqual(['pawprint.slot.1', 'pawprint.slots']);
    storage.setItem('pawprint.slot.1', 'zoo, a day later');
    expect(await mirror.sync()).toEqual({ written: 1, removed: 0 });
    expect(files.m.get(fileOf('pawprint.slot.1'))).toBe('zoo, a day later');
  });

  test('a deleted slot leaves the mirror too', async () => {
    const storage = memoryStorage({ 'pawprint.slots': '[1]', 'pawprint.slot.1': 'zoo', 'pawprint.thumb.1': 'pic' });
    const files = memoryFiles();
    const mirror = createMirror(storage, files);
    await mirror.sync();
    storage.removeItem('pawprint.slot.1');
    storage.removeItem('pawprint.thumb.1');
    storage.setItem('pawprint.slots', '[]');
    expect(await mirror.sync()).toEqual({ written: 1, removed: 2 });
    expect([...files.m.keys()].map(keyOf)).toEqual(['pawprint.slots']);
  });

  test('after iOS clears localStorage, the start-up puts every zoo back', async () => {
    const storage = memoryStorage({ 'pawprint.slots': '[1]', 'pawprint.slot.1': 'zoo', 'pawprint.settings': '{}' });
    const files = memoryFiles();
    await createMirror(storage, files).sync();
    storage.clear();
    const next = createMirror(storage, files);
    expect(await next.restore()).toEqual({ restored: 3 });
    expect(storage.getItem('pawprint.slot.1')).toBe('zoo');
    // Nothing changed, so nothing is written again.
    files.log.length = 0;
    expect(await next.sync()).toEqual({ written: 0, removed: 0 });
  });

  test('a localStorage that still has its zoos is left alone at start-up', async () => {
    const files = memoryFiles({ [fileOf('pawprint.slots')]: '[1, 2]', [fileOf('pawprint.slot.2')]: 'old zoo' });
    const storage = memoryStorage({ 'pawprint.slots': '[1]', 'pawprint.slot.1': 'zoo' });
    expect(await createMirror(storage, files).restore()).toEqual({ restored: 0 });
    expect(storage.getItem('pawprint.slot.2')).toBeNull();
  });

  test('a wiped localStorage never empties the mirror, even before a restore', async () => {
    const files = memoryFiles();
    const storage = memoryStorage({ 'pawprint.slots': '[1]', 'pawprint.slot.1': 'zoo' });
    const mirror = createMirror(storage, files);
    await mirror.sync();
    storage.clear();
    storage.setItem('pawprint.settings', '{}');
    expect(await mirror.sync()).toEqual({ written: 1, removed: 0 });
    expect(files.m.get(fileOf('pawprint.slot.1'))).toBe('zoo');
  });

  test('syncs run one at a time, and a failed write is tried again', async () => {
    const storage = memoryStorage({ 'pawprint.slots': '[1]' });
    const files = memoryFiles();
    let fail = true;
    const write = files.write;
    files.write = async (n, t) => {
      if (fail) throw new Error('disk');
      return write(n, t);
    };
    const mirror = createMirror(storage, files);
    expect(await mirror.sync()).toEqual({ written: 0, removed: 0 });
    fail = false;
    const [a, b] = await Promise.all([mirror.sync(), mirror.sync()]);
    expect(a.written + b.written).toBe(1);
  });

  test('the native files write beside the old file and rename over it; a lone .tmp is read back', async () => {
    const disk = new Map();
    const calls = [];
    const fs = {
      mkdir: async () => {},
      readdir: async () => ({ files: [...disk.keys()].map((p) => ({ name: p.slice('saves/'.length) })) }),
      readFile: async ({ path }) => ({ data: disk.get(path) }),
      writeFile: async ({ path, data }) => {
        calls.push(['write', path]);
        disk.set(path, data);
      },
      rename: async ({ from, to }) => {
        calls.push(['rename', from, to]);
        if (disk.has(to)) throw new Error('exists');
        disk.set(to, disk.get(from));
        disk.delete(from);
      },
      deleteFile: async ({ path }) => void disk.delete(path),
    };
    const files = nativeFiles(fs);
    await files.write('pawprint.slots', '[1]');
    await files.write('pawprint.slots', '[1,2]');
    expect(disk.get('saves/pawprint.slots')).toBe('[1,2]');
    expect(calls[0]).toEqual(['write', 'saves/pawprint.slots.tmp']);
    disk.set('saves/pawprint.slot.1.tmp', 'zoo');
    const names = await files.list();
    expect(names.sort()).toEqual(['pawprint.slot.1.tmp', 'pawprint.slots']);
    expect(keyOf('pawprint.slot.1.tmp')).toBe('pawprint.slot.1');
    expect(await files.read('pawprint.slot.1.tmp')).toBe('zoo');
    expect(nativeFiles(null)).toBeNull();
  });
});
