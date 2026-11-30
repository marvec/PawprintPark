// Audio data (PRD §16): the songs compile, every v1 species has a tuned call, call timing is deterministic, and the
// fanfare and UI sounds are short. The engine itself is browser-only; here it must be a harmless no-op.

import { describe, expect, test } from 'bun:test';
import { CALL_MEAN, TUNING, VOICES, callIn, callLength, callOf, callTiming, nextCallAt, syllable } from '../src/data/calls.js';
import { NEEDS } from '../src/data/animals.js';
import { DAY, FANFARE, MUSIC_VOICES, NIGHT, UI_SOUNDS, compileSong, midiToFreq, noteToMidi, parseChord, uiLength } from '../src/data/music.js';
import { SPECIES } from '../src/data/species.js';
import { createAudio } from '../src/engine/audio.js';

const V1 = SPECIES.filter((s) => s.v1);
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

describe('compileSong', () => {
  test('notes and chords parse', () => {
    expect(noteToMidi('C4')).toBe(60);
    expect(noteToMidi('A4')).toBe(69);
    expect(noteToMidi('Bb3')).toBe(58);
    expect(noteToMidi('F#5')).toBe(78);
    expect(midiToFreq(69)).toBe(440);
    expect(parseChord('Fmaj7')).toEqual({ root: 5, tones: [0, 4, 7, 11] });
    expect(parseChord('Bbmaj7').root).toBe(10);
    expect(() => parseChord('Hm7')).toThrow();
  });

  for (const song of [DAY, NIGHT, FANFARE]) {
    test(`${song.name}: events lie in the loop, sorted, with positive durations and known voices`, () => {
      const c = compileSong(song);
      expect(c.events.length).toBeGreaterThan(0);
      expect(c.length).toBeCloseTo(song.chords.length * 16 * (60 / song.bpm / 4), 6);
      for (let i = 0; i < c.events.length; i++) {
        const e = c.events[i];
        expect(e.t).toBeGreaterThanOrEqual(0);
        expect(e.t).toBeLessThan(c.length);
        expect(e.dur).toBeGreaterThan(0);
        expect(e.vel).toBeGreaterThan(0);
        expect(e.vel).toBeLessThanOrEqual(1);
        expect(MUSIC_VOICES).toContain(e.voice);
        if (e.freq !== undefined) {
          expect(e.freq).toBeGreaterThan(30);
          expect(e.freq).toBeLessThan(5000);
        }
        if (i > 0) expect(e.t).toBeGreaterThanOrEqual(c.events[i - 1].t);
      }
    });
  }

  test('is pure: the same song compiles to the same events', () => {
    expect(compileSong(DAY)).toEqual(compileSong(DAY));
  });

  test('the songs are calm (60–90 bpm) and loop for at least 20 seconds', () => {
    for (const song of [DAY, NIGHT]) {
      expect(song.bpm).toBeGreaterThanOrEqual(60);
      expect(song.bpm).toBeLessThanOrEqual(90);
      const c = compileSong(song);
      expect(c.loop).toBe(true);
      expect(c.length).toBeGreaterThan(20);
    }
  });

  test('the night song is sparser and softer than the day', () => {
    const day = compileSong(DAY);
    const night = compileSong(NIGHT);
    expect(night.events.length / night.length).toBeLessThan((day.events.length / day.length) * 0.7);
    expect(mean(night.events.map((e) => e.vel))).toBeLessThan(mean(day.events.map((e) => e.vel)));
    expect(night.bpm).toBeLessThan(day.bpm);
    expect(night.events.some((e) => e.voice === 'cricket')).toBe(true);
  });

  test('holds lengthen a note; rests make no events', () => {
    const c = compileSong({ name: 't', bpm: 60, chords: ['C'], tracks: [{ kind: 'melody', voice: 'mallet', notes: ['C4 - - - . . . . E4 . . . . . . .'] }] });
    expect(c.events.length).toBe(2);
    expect(c.events[0].dur).toBeCloseTo(4 * 0.25, 6);
    expect(c.events[1].t).toBeCloseTo(8 * 0.25, 6);
  });

  test('malformed songs throw instead of playing nonsense', () => {
    expect(() => compileSong({ name: 't', bpm: 60, chords: ['C'], tracks: [{ kind: 'melody', voice: 'mallet', notes: ['C4 - -'] }] })).toThrow();
    expect(() => compileSong({ name: 't', bpm: 60, chords: ['C'], tracks: [{ kind: 'drums', lines: ['z...............'] }] })).toThrow();
  });
});

describe('the fanfare and UI sounds', () => {
  test('the fanfare is short and bright', () => {
    const c = compileSong(FANFARE);
    expect(c.loop).toBe(false);
    expect(c.length).toBeGreaterThan(1);
    expect(c.length).toBeLessThan(2.5);
    expect(Math.max(...c.events.filter((e) => e.freq).map((e) => e.freq))).toBeGreaterThan(1000);
  });

  test('every UI sound exists and is short', () => {
    for (const name of ['click', 'open', 'close', 'buy', 'error', 'chore', 'shutter', 'place', 'toggle', 'alert']) {
      expect(UI_SOUNDS[name]?.length).toBeGreaterThan(0);
      expect(uiLength(name)).toBeLessThanOrEqual(0.8);
      for (const b of UI_SOUNDS[name]) {
        expect(b.dur).toBeGreaterThan(0);
        expect(b.gain).toBeGreaterThan(0);
        expect(b.gain).toBeLessThanOrEqual(0.5);
      }
    }
  });
});

describe('animal calls', () => {
  test('every v1 species has a tuned call of a sensible length', () => {
    expect(V1.length).toBe(30);
    for (const s of V1) {
      expect(TUNING[s.id]).toBeDefined();
      expect(CALL_MEAN[s.id]).toBeGreaterThan(0);
      const call = callOf(s.id);
      expect(call).not.toBeNull();
      expect(call.plan).toBe(s.plan);
      expect(call.pitch).toBeGreaterThan(40);
      expect(call.pitch).toBeLessThan(2000);
      expect(call.gain).toBeGreaterThan(0);
      expect(call.gain).toBeLessThanOrEqual(0.7);
      expect(callLength(call)).toBeGreaterThan(0.1);
      expect(callLength(call)).toBeLessThan(3);
    }
  });

  test('every v1 body plan has its own voice; every plan in the catalogue has one', () => {
    const v1Plans = [...new Set(V1.map((s) => s.plan))];
    const voices = v1Plans.map((p) => VOICES[p].voice);
    expect(new Set(voices).size).toBe(v1Plans.length);
    for (const plan of new Set(SPECIES.map((s) => s.plan))) expect(VOICES[plan]).toBeDefined();
    for (const s of SPECIES) expect(callOf(s.id)).not.toBeNull();
  });

  test('species of the same plan sound different', () => {
    const byPlan = Map.groupBy(V1, (s) => s.plan);
    for (const [, list] of byPlan) {
      const keys = list.map((s) => JSON.stringify({ ...callOf(s.id), id: 0 }));
      expect(new Set(keys).size).toBe(list.length);
    }
  });

  test('bigger animals call lower; babies higher', () => {
    for (const s of V1) {
      const pitches = [1, 2, 3, 4].map((size) => callOf(s.id, { size }).pitch);
      for (let i = 1; i < 4; i++) expect(pitches[i]).toBeLessThan(pitches[i - 1]);
      expect(callOf(s.id, { baby: true }).pitch).toBeGreaterThan(callOf(s.id).pitch);
    }
    // And the defaults follow NEEDS: a polar bear is lower than a giant panda's growl voice at the same tuning.
    expect(NEEDS['polar-bear'].size).toBeGreaterThan(NEEDS['giant-panda'].size);
  });

  test('a few caricatures: a donkey hee-haws, a lion roars low then grunts, a chicken ends on "-gawk"', () => {
    const donkey = callOf('donkey');
    expect(syllable(donkey, 1).pitch).toBeLessThan(syllable(donkey, 0).pitch * 0.6);
    const lion = callOf('lion');
    expect(lion.pitch).toBeLessThan(callOf('domestic-sheep').pitch);
    expect(syllable(lion, 0).length).toBeGreaterThan(syllable(lion, 1).length * 2);
    const chicken = callOf('chicken');
    const last = syllable(chicken, chicken.syllables - 1);
    expect(last.length).toBeGreaterThan(syllable(chicken, 0).length * 2);
    expect(last.pitch).toBeGreaterThan(syllable(chicken, 0).pitch);
    expect(callOf('domestic-goat').pitch).toBeGreaterThan(callOf('domestic-sheep').pitch);
    expect(callTiming('reticulated-giraffe').mean).toBeGreaterThan(callTiming('chicken').mean * 4);
  });

  test('individuals vary a little, deterministically', () => {
    const a = callOf('domestic-sheep', { seed: 1 });
    const b = callOf('domestic-sheep', { seed: 2 });
    expect(a).toEqual(callOf('domestic-sheep', { seed: 1 }));
    expect(a.pitch).not.toBe(b.pitch);
    const base = callOf('domestic-sheep').pitch;
    for (let seed = 0; seed < 50; seed++) {
      const p = callOf('domestic-sheep', { seed }).pitch;
      expect(p).toBeGreaterThan(base * 0.93);
      expect(p).toBeLessThan(base * 1.07);
    }
  });

  test('unknown species have no call', () => {
    expect(callOf('unicorn')).toBeNull();
  });
});

describe('call timing', () => {
  test('nocturnal species call more at night, the others less', () => {
    for (const s of V1) {
      const t = callTiming(s.id);
      if (NEEDS[s.id].nocturnal) expect(t.night).toBeLessThan(t.day);
      else expect(t.night).toBeGreaterThan(t.day);
    }
    expect(callTiming('red-panda').nocturnal).toBe(true);
  });

  test('nextCallAt is deterministic, never earlier than asked, and differs between animals', () => {
    const a = nextCallAt('domestic-sheep', 42, 1000);
    expect(nextCallAt('domestic-sheep', 42, 1000)).toBe(a);
    expect(a).toBeGreaterThanOrEqual(1000);
    expect(nextCallAt('domestic-sheep', 43, 1000)).not.toBe(a);
    // Asking again from just after a call gives a later one, consistently.
    const b = nextCallAt('domestic-sheep', 42, a + 1e-6);
    expect(b).toBeGreaterThan(a);
    expect(nextCallAt('domestic-sheep', 42, a)).toBe(a);
  });

  test('the average gap matches the timing, by day and at night', () => {
    for (const [id, night] of [['domestic-sheep', false], ['red-panda', true], ['red-panda', false]]) {
      const expected = night ? callTiming(id).night : callTiming(id).day;
      let total = 0;
      let count = 0;
      for (let seed = 0; seed < 40; seed++) {
        let t = 0;
        for (let i = 0; i < 25; i++) {
          const next = nextCallAt(id, seed, t + 1e-6, { night });
          total += next - t;
          t = next;
          count++;
        }
      }
      const gap = total / count;
      expect(gap).toBeGreaterThan(expected * 0.75);
      expect(gap).toBeLessThan(expected * 1.25);
    }
  });

  test('callIn finds a call in a frame window exactly once', () => {
    const at = nextCallAt('lion', 7, 0);
    expect(callIn('lion', 7, at - 0.01, at + 0.01)).toBe(at);
    expect(callIn('lion', 7, at + 0.01, at + 0.02)).toBeNull();
    let hits = 0;
    for (let t = 0; t < 2000; t += 1 / 60) if (callIn('lion', 7, t, t + 1 / 60) !== null) hits++;
    expect(hits).toBeGreaterThan(5);
    expect(hits).toBeLessThan(40);
  });
});

describe('the engine without Web Audio', () => {
  test('every method is a harmless no-op', () => {
    const audio = createAudio();
    const detach = audio.attach({});
    expect(typeof detach).toBe('function');
    detach();
    expect(audio.unlocked).toBe(false);
    audio.setVolumes({ music: 0.5, sound: 0.2, muted: true });
    expect(audio.volumes).toEqual({ music: 0.5, sound: 0.2, muted: true, master: 1 });
    audio.music('day');
    audio.ui('click');
    audio.ui('levelup');
    audio.fanfare();
    audio.setListener({ x: 1, y: 2, z: 3, fx: 0, fz: 1 });
    audio.call('lion', { x: 3, y: 0, z: 4, seed: 1 });
    audio.play('lion');
    audio.background(true);
    audio.background(false);
    expect(audio.stats()).toEqual({ state: 'none', song: null, wanted: 'day', calls: 0 });
    audio.dispose();
    audio.music('night');
  });
});
