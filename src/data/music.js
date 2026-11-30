// Music and UI sounds as data (PRD §16, handbook §6). Pure: no Web Audio here; src/engine/audio.js plays it.
//
// A song is tracker-like data. 16 steps make a bar (sixteenth notes), one chord per bar. Tracks:
//   - `chord` tracks play chord tones from a pattern string, one character per step:
//       0–9 a chord tone by index (0 the root; past the chord's last tone it goes up an octave), x the whole chord,
//       - hold the note before, . rest. Spaces and | are ignored. The pattern repeats (16 chars = every bar).
//   - `melody` tracks: one string of 16 space-separated tokens per bar: a note (C5, Bb4, F#3), - hold, . rest.
//     Fewer bars than the song repeat.
//   - `drums` tracks: lines of characters per step: k kick, s snap, h shaker, o open shaker, r rim, c cricket,
//     . rest; upper case is accented. Lines repeat like patterns.
// Any track can take `bars: [from, to)` to play only in those bars, and `vel` (0–1).
// `compileSong(song)` turns that into note events within one loop, which the engine schedules.

import { hashString } from '../core/rng.js';

/** Every voice the songs may use; the engine implements each (tests check the songs stay within these). */
export const MUSIC_VOICES = ['pad', 'bass', 'pluck', 'mallet', 'kalimba', 'bell', 'horn', 'kick', 'snap', 'shaker', 'shaker-open', 'rim', 'cricket'];

const DRUM_VOICES = { k: 'kick', s: 'snap', h: 'shaker', o: 'shaker-open', r: 'rim', c: 'cricket' };
/** How long a drum hit lasts, in steps (the voice's own envelope decides the rest). */
const DRUM_STEPS = { kick: 2, snap: 1, shaker: 1, 'shaker-open': 2, rim: 1, cricket: 2 };

const QUALITIES = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  7: [0, 4, 7, 10],
  6: [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  add9: [0, 4, 7, 14],
  maj9: [0, 4, 7, 11, 14],
  m9: [0, 3, 7, 10, 14],
};
const PITCH_CLASS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** MIDI note number to Hz (A4 = 440). */
export const midiToFreq = (midi) => 440 * 2 ** ((midi - 69) / 12);

/**
 * A note name to its MIDI number: 'C4' → 60, 'Bb3' → 58, 'F#5' → 78.
 * @param {string} name
 */
export function noteToMidi(name) {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`Bad note "${name}"`);
  return 12 * (Number(m[3]) + 1) + PITCH_CLASS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

/**
 * A chord symbol to its root pitch class and intervals: 'Fmaj7' → { root: 5, tones: [0, 4, 7, 11] }.
 * @param {string} symbol
 */
export function parseChord(symbol) {
  const m = /^([A-G])(#|b)?(.*)$/.exec(symbol);
  if (!m || !(m[3] in QUALITIES)) throw new Error(`Bad chord "${symbol}"`);
  const root = (PITCH_CLASS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
  return { root, tones: QUALITIES[m[3]] };
}

/** The MIDI note of a chord tone by index in an octave (C4 is octave 4). */
function chordTone(chord, index, octave) {
  const n = chord.tones.length;
  return 12 * (octave + 1) + chord.root + chord.tones[index % n] + 12 * Math.floor(index / n);
}

const clean = (pattern) => pattern.replace(/[\s|]/g, '');

/** A small, fixed velocity wobble per event so repeats don't sound mechanical (a hash, never Math.random). */
const wobble = (key) => 0.88 + 0.12 * (hashString(key) / 4294967296);

/**
 * @typedef {{ t: number, dur: number, voice: string, vel: number, midi?: number, freq?: number }} NoteEvent
 * @typedef {{ name: string, bpm: number, loop: boolean, length: number, step: number, bars: number,
 *   events: NoteEvent[] }} CompiledSong
 */

/**
 * Compile a song into the note events of one loop, sorted by time. Pure.
 * `t` and `dur` are seconds from the loop's start; every `t` lies in [0, length).
 * @param {object} song
 * @returns {CompiledSong}
 */
export function compileSong(song) {
  const bars = song.chords.length;
  const step = 60 / song.bpm / 4;
  const total = bars * 16;
  const length = total * step;
  const swing = song.swing ?? 0;
  const timeOf = (s) => s * step + (s % 2 === 1 ? swing * step : 0);
  const chords = song.chords.map(parseChord);
  /** @type {NoteEvent[]} */
  const events = [];
  const inBars = (track, s) => {
    const bar = Math.floor(s / 16);
    return !track.bars || (bar >= track.bars[0] && bar < track.bars[1]);
  };
  const push = (voice, s, steps, vel, midi, key) => {
    const ev = { t: timeOf(s), dur: steps * step, voice, vel: Math.min(1, vel * wobble(key)) };
    if (midi !== undefined) Object.assign(ev, { midi, freq: midiToFreq(midi) });
    events.push(ev);
  };

  song.tracks.forEach((track, ti) => {
    const vel = track.vel ?? 0.7;
    const key = (s) => `${song.name}:${ti}:${s}`;
    if (track.kind === 'chord') {
      const pattern = clean(track.pattern);
      for (let s = 0; s < total; s++) {
        const c = pattern[s % pattern.length];
        if (c === '.' || c === '-' || !inBars(track, s)) continue;
        let len = 1;
        while (s + len < total && pattern[(s + len) % pattern.length] === '-' && (s + len) % 16 !== 0) len++;
        const chord = chords[Math.floor(s / 16)];
        const notes = c === 'x' ? chord.tones.map((_, i) => i) : [Number(c)];
        if (notes.some(Number.isNaN)) throw new Error(`Bad pattern character "${c}" in ${song.name}`);
        for (const i of notes) push(track.voice, s, len, vel, chordTone(chord, i, track.octave ?? 4), key(s) + i);
      }
    } else if (track.kind === 'melody') {
      const tokens = [];
      for (const bar of track.notes) {
        const list = bar.trim().split(/\s+/);
        if (list.length !== 16) throw new Error(`A melody bar of ${song.name} has ${list.length} steps, not 16: "${bar}"`);
        tokens.push(...list);
      }
      for (let s = 0; s < total; s++) {
        const tok = tokens[s % tokens.length];
        if (tok === '.' || tok === '-' || !inBars(track, s)) continue;
        let len = 1;
        while (s + len < total && tokens[(s + len) % tokens.length] === '-') len++;
        push(track.voice, s, len, vel, noteToMidi(tok), key(s));
      }
    } else if (track.kind === 'drums') {
      for (const raw of track.lines) {
        const line = clean(raw);
        for (let s = 0; s < total; s++) {
          const c = line[s % line.length];
          if (c === '.' || !inBars(track, s)) continue;
          const voice = DRUM_VOICES[c.toLowerCase()];
          if (!voice) throw new Error(`Bad drum character "${c}" in ${song.name}`);
          const accent = c === c.toUpperCase() ? 1 : 0.65;
          push(voice, s, DRUM_STEPS[voice], vel * accent, undefined, key(s) + c);
        }
      }
    } else {
      throw new Error(`Unknown track kind "${track.kind}" in ${song.name}`);
    }
  });

  events.sort((a, b) => a.t - b.t || (a.voice < b.voice ? -1 : a.voice > b.voice ? 1 : 0) || (a.midi ?? 0) - (b.midi ?? 0));
  return { name: song.name, bpm: song.bpm, loop: song.loop !== false, length, step, bars, events };
}

// ---- Songs ---------------------------------------------------------------------------------------------------------

/** Daytime: a warm, unhurried F major with a marimba tune, soft plucks, a pad, a round bass and a light shaker. */
export const DAY = {
  name: 'day',
  bpm: 76,
  swing: 0.12,
  chords: [
    'Fmaj7', 'Am7', 'Bbmaj7', 'C6', 'Fmaj7', 'Dm7', 'Gm7', 'Csus4',
    'Bbmaj7', 'C', 'Am7', 'Dm7', 'Gm7', 'Am7', 'Bbmaj7', 'C',
  ],
  tracks: [
    { kind: 'chord', voice: 'pad', octave: 3, pattern: 'x---------------', vel: 0.5 },
    { kind: 'chord', voice: 'bass', octave: 2, pattern: '0-----..2-----.1', vel: 0.6 },
    { kind: 'chord', voice: 'pluck', octave: 4, pattern: '0.2.1.3.2.1.3.2.', vel: 0.28, bars: [0, 16] },
    {
      kind: 'melody',
      voice: 'mallet',
      vel: 0.62,
      notes: [
        'A4 - - - C5 - - - E5 - - - - - . .',
        '. . G5 - E5 - - - C5 - - - - - - -',
        'D5 - - - F5 - - - A5 - - - G5 - F5 -',
        'E5 - - - - - - - . . . . G4 - A4 -',
        'A4 - - - C5 - - - F5 - - - E5 - - -',
        'D5 - - - - - C5 - A4 - - - - - . .',
        'Bb4 - - - D5 - - - F5 - - - D5 - - -',
        'C5 - - - - - - - - - - - . . . .',
        '. . . . F5 - - - A5 - - - C6 - - -',
        'G5 - - - - - E5 - - - . . C5 - D5 -',
        'E5 - - - - - - - C5 - - - E5 - - -',
        'F5 - - - - - E5 - D5 - - - - - . .',
        'D5 - - - Bb4 - - - D5 - - - F5 - - -',
        'E5 - - - - - - - C5 - - - - - . .',
        'D5 - - - C5 - - - Bb4 - - - A4 - - -',
        'G4 - - - - - - - - - - - . . . .',
      ],
    },
    { kind: 'drums', vel: 0.5, lines: ['k.......r.......', '..h...H...h...h.'] },
  ],
};

/** Night: slower and sparser, a kalimba over a long pad, whole-note bass, far-off bells and crickets. */
export const NIGHT = {
  name: 'night',
  bpm: 62,
  swing: 0,
  chords: [
    'Fmaj7', 'Em7', 'Am7', 'Cmaj7', 'Fmaj7', 'Em7', 'Dm9', 'Gsus4',
    'Dm9', 'Cmaj7', 'Fmaj7', 'Am7', 'Dm7', 'Em7', 'Fmaj7', 'Gsus4',
  ],
  tracks: [
    { kind: 'chord', voice: 'pad', octave: 3, pattern: 'x---------------', vel: 0.42 },
    { kind: 'chord', voice: 'bass', octave: 2, pattern: '0---------------', vel: 0.38 },
    { kind: 'chord', voice: 'bell', octave: 5, pattern: '......2.........|..........4.....', vel: 0.16, bars: [8, 16] },
    {
      kind: 'melody',
      voice: 'kalimba',
      vel: 0.45,
      notes: [
        'A4 - - - . . . . C5 - - - . . . .',
        '. . . . . . . . B4 - - - G4 - - -',
        'E5 - - - - - - - . . . . . . . .',
        '. . . . G4 - - - . . E5 - D5 - - -',
        'C5 - - - . . . . A4 - - - . . . .',
        '. . . . . . . . G4 - - - . . . .',
        'E5 - - - - - - - D5 - - - - - - -',
        'C5 - - - - - - - . . . . . . . .',
        '. . . . . . . . . . . . . . . .',
        'E5 - - - . . . . G5 - - - . . . .',
        'A5 - - - - - - - G5 - - - E5 - - -',
        '. . . . . . . . . . . . . . . .',
        'F5 - - - . . . . E5 - - - D5 - - -',
        'B4 - - - - - - - . . . . . . . .',
        '. . . . A4 - - - C5 - - - E5 - - -',
        'D5 - - - - - - - - - - - . . . .',
      ],
    },
    {
      kind: 'drums',
      vel: 0.5,
      lines: [
        '......c.........|..........c.c...|................|...c........c...',
        '................|.c..............|.........c......|................',
      ],
    },
  ],
};

/** The level-up fanfare: a bright rising "ta-da" in C, about two seconds with its ring. Played once. */
export const FANFARE = {
  name: 'fanfare',
  bpm: 150,
  loop: false,
  chords: ['C'],
  tracks: [
    { kind: 'melody', voice: 'horn', vel: 0.7, notes: ['C5 . E5 . G5 . . E5 C6 - - - - - - -'] },
    { kind: 'chord', voice: 'horn', octave: 4, pattern: '........x-------', vel: 0.42 },
    { kind: 'chord', voice: 'bass', octave: 2, pattern: '........0-------', vel: 0.6 },
    { kind: 'melody', voice: 'bell', vel: 0.32, notes: ['. . . . . . . . E6 . G6 . C7 - - -'] },
    { kind: 'drums', vel: 0.55, lines: ['h.h.h.h.K.......'] },
  ],
};

export const SONGS = { day: DAY, night: NIGHT };

// ---- UI sounds -----------------------------------------------------------------------------------------------------

/**
 * UI sounds: each a list of short blips the engine plays at once.
 *   at, dur: seconds; wave: sine | triangle | square | sawtooth | pulse25 | pulse12 | noise; freq (Hz), `to` glides
 *   there; gain; attack (s); shape: 'flat' (held, released at the end) or 'pluck' (decays over dur);
 *   filter: { type: lowpass | highpass | bandpass, freq, q }; partial: { ratio, gain } adds a sine above.
 * Gains are low on purpose: these sit under the music and the animals.
 */
export const UI_SOUNDS = {
  click: [
    { at: 0, dur: 0.05, wave: 'sine', freq: 1050, to: 820, gain: 0.22, attack: 0.002, shape: 'pluck' },
    { at: 0, dur: 0.02, wave: 'noise', gain: 0.04, filter: { type: 'bandpass', freq: 3200, q: 1.2 }, shape: 'pluck' },
  ],
  toggle: [
    { at: 0, dur: 0.05, wave: 'triangle', freq: 660, gain: 0.2, shape: 'pluck' },
    { at: 0.055, dur: 0.07, wave: 'triangle', freq: 990, gain: 0.2, shape: 'pluck' },
  ],
  open: [
    { at: 0, dur: 0.16, wave: 'sine', freq: 520, to: 780, gain: 0.2, attack: 0.01 },
    { at: 0.06, dur: 0.18, wave: 'sine', freq: 1040, to: 1170, gain: 0.06, attack: 0.02, shape: 'pluck' },
  ],
  close: [
    { at: 0, dur: 0.15, wave: 'sine', freq: 760, to: 480, gain: 0.18, attack: 0.01 },
  ],
  buy: [
    { at: 0, dur: 0.08, wave: 'pulse25', freq: 988, gain: 0.13, filter: { type: 'lowpass', freq: 3000, q: 0.7 } },
    { at: 0.075, dur: 0.38, wave: 'pulse25', freq: 1319, gain: 0.13, filter: { type: 'lowpass', freq: 3400, q: 0.7 }, shape: 'pluck' },
    { at: 0.075, dur: 0.42, wave: 'sine', freq: 2637, gain: 0.04, shape: 'pluck' },
  ],
  error: [
    { at: 0, dur: 0.12, wave: 'triangle', freq: 233, to: 220, gain: 0.32, filter: { type: 'lowpass', freq: 900, q: 0.7 } },
    { at: 0.14, dur: 0.2, wave: 'triangle', freq: 185, to: 170, gain: 0.32, filter: { type: 'lowpass', freq: 800, q: 0.7 }, shape: 'pluck' },
  ],
  chore: [
    { at: 0, dur: 0.2, wave: 'sine', freq: 784, gain: 0.22, shape: 'pluck', partial: { ratio: 4, gain: 0.25 } },
    { at: 0.08, dur: 0.22, wave: 'sine', freq: 988, gain: 0.22, shape: 'pluck', partial: { ratio: 4, gain: 0.25 } },
    { at: 0.16, dur: 0.4, wave: 'sine', freq: 1175, gain: 0.24, shape: 'pluck', partial: { ratio: 4, gain: 0.25 } },
  ],
  shutter: [
    { at: 0, dur: 0.035, wave: 'noise', gain: 0.22, filter: { type: 'highpass', freq: 2200, q: 0.7 }, shape: 'pluck' },
    { at: 0, dur: 0.03, wave: 'sine', freq: 1700, to: 1100, gain: 0.07, shape: 'pluck' },
    { at: 0.07, dur: 0.05, wave: 'noise', gain: 0.16, filter: { type: 'bandpass', freq: 1600, q: 1.5 }, shape: 'pluck' },
  ],
  place: [
    { at: 0, dur: 0.24, wave: 'sine', freq: 170, to: 80, gain: 0.5, shape: 'pluck' },
    { at: 0, dur: 0.12, wave: 'noise', gain: 0.12, filter: { type: 'lowpass', freq: 700, q: 0.7 }, shape: 'pluck' },
    { at: 0.06, dur: 0.3, wave: 'triangle', freq: 660, to: 700, gain: 0.07, shape: 'pluck' },
  ],
  alert: [
    { at: 0, dur: 0.4, wave: 'sine', freq: 880, gain: 0.18, shape: 'pluck', partial: { ratio: 2.76, gain: 0.12 } },
    { at: 0.17, dur: 0.55, wave: 'sine', freq: 698, gain: 0.18, shape: 'pluck', partial: { ratio: 2.76, gain: 0.12 } },
  ],
};

/** How long a UI sound lasts, in seconds. */
export const uiLength = (name) => Math.max(...UI_SOUNDS[name].map((b) => b.at + b.dur));
