// The Web Audio engine (PRD §16, handbook §6). Everything is synthesized: no audio files. Browser only; without Web
// Audio (bun test, an old browser) every method is a harmless no-op, and nothing here ever throws into the game.
//
//   const audio = createAudio();        // lazy: no AudioContext until the first gesture
//   const detach = audio.attach(window) // the first pointerdown / keydown / touchend creates or resumes the context
//                                       // (and every later gesture resumes it if iOS left it 'interrupted')
//   audio.unlocked                      // true once the context exists and runs
//   audio.setVolumes({ music, sound, muted, master })   // 0–1 each (squared for a natural feel), ramped, no
//                                       // clicks; master is optional (default 1)
//   audio.music('day' | 'night' | null) // crossfades (~3 s); remembered until unlock, then started
//   audio.ui(name)                      // click, open, close, buy, error, chore, shutter, place, toggle, alert;
//                                       // 'levelup' plays the fanfare
//   audio.fanfare()                     // the level-up fanfare (ducks the music for a moment)
//   audio.setListener({ x, y, z, fx, fz })  // the listener in metres (the keeper) and the horizontal facing (camera)
//   audio.call(speciesId, { x, y, z, seed, gain, baby })  // a positional animal call, fading out by HEAR_DISTANCE;
//                                       // at most MAX_CALLS at once: a quieter new one is dropped, else the quietest
//                                       // playing one fades out to make room
//   audio.play(speciesId, { seed, baby })   // the same call, not positional (the Zoopedia's "hear its call")
//   audio.background(hidden)            // suspend when hidden, resume when back (also clears iOS 'interrupted')
//   audio.stats()                       // { state, song, calls } for dev pages
//   audio.dispose()
//
// Graph: music voices → song gain (crossfades) → music bus → duck → master; UI sounds and calls → SFX bus → master;
// master (mute) → compressor (a gentle limiter) → speakers. Calls go through a PannerNode (equal power, linear
// distance model) and a lowpass that closes a little with distance. The music is scheduled by a look-ahead pump
// (every 25 ms, 150 ms ahead) from `compileSong` events; one-shots are scheduled whole.

import { createRng } from '../core/rng.js';
import { callOf, syllable } from '../data/calls.js';
import { FANFARE, SONGS, UI_SOUNDS, compileSong } from '../data/music.js';

const PUMP_MS = 25;
const LOOKAHEAD = 0.15;
const SONG_LEAD = 0.05;
const CROSSFADE = 3;
/** Bus levels at full volume: the music sits under the sounds. */
const MUSIC_LEVEL = 0.55;
const SFX_LEVEL = 0.9;
const CALL_LEVEL = 0.55;
const UI_LEVEL = 0.8;
/** Calls fade to silence at this distance (metres). */
export const HEAR_DISTANCE = 70;
export const MAX_CALLS = 6;
const GESTURES = ['pointerdown', 'keydown', 'touchend', 'mousedown'];

const noop = () => {};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** @returns {typeof AudioContext | null} */
function contextClass() {
  if (typeof window === 'undefined') return null;
  return window.AudioContext || /** @type {any} */ (window).webkitAudioContext || null;
}

/**
 * Create the audio engine. Nothing is created until the first gesture (browsers require one).
 * @param {{ volumes?: { music?: number, sound?: number, muted?: boolean, master?: number } }} [options]
 */
export function createAudio(options = {}) {
  /** @type {AudioContext | null} */
  let ctx = null;
  let master, musicBus, duck, sfxBus, callBus, uiBus, noiseBuffer;
  /** @type {Record<string, PeriodicWave>} */
  const pulses = {};
  let timer = null;
  let hidden = false;
  let disposed = false;
  let warned = false;
  const volumes = { music: 0.7, sound: 0.8, muted: false, master: 1, ...options.volumes };
  /** The song asked for; started on unlock. */
  let wanted = null;
  let current = null;
  let fading = [];
  /** @type {{ end: number, loudness: number, stop: (at: number) => void }[]} */
  let calls = [];
  let preview = null;
  const listener = { x: 0, y: 0, z: 0, fx: 0, fz: -1 };
  const compiled = {};
  const detachers = new Set();

  const guard =
    (fn, fallback) =>
    (...args) => {
      if (disposed) return fallback;
      try {
        return fn(...args);
      } catch (err) {
        if (!warned) console.warn('[audio]', err);
        warned = true;
        return fallback;
      }
    };

  // ---- Context ---------------------------------------------------------------------------------------------------

  function ensure() {
    if (ctx || disposed) return ctx;
    const AC = contextClass();
    if (!AC) return null;
    try {
      ctx = new AC({ latencyHint: 'interactive' });
    } catch {
      try {
        ctx = new AC();
      } catch {
        return null;
      }
    }
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 10;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.006;
    comp.release.value = 0.25;
    comp.connect(ctx.destination);
    master = gainNode(1, comp);
    duck = gainNode(1, master);
    musicBus = gainNode(0, duck);
    sfxBus = gainNode(0, master);
    callBus = gainNode(CALL_LEVEL, sfxBus);
    uiBus = gainNode(UI_LEVEL, sfxBus);
    const rng = createRng(0x5eed);
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = rng.next() * 2 - 1;
    for (const duty of [0.125, 0.25]) pulses[duty === 0.25 ? 'pulse25' : 'pulse12'] = pulseWave(duty);
    applyVolumes(true);
    applyListener();
    return ctx;
  }

  function gainNode(value, dest) {
    const g = ctx.createGain();
    g.gain.value = value;
    if (dest) g.connect(dest);
    return g;
  }

  /** A pulse wave of the given duty cycle, from its Fourier series. */
  function pulseWave(duty) {
    const n = 64;
    const real = new Float32Array(n);
    const imag = new Float32Array(n);
    for (let k = 1; k < n; k++) real[k] = (2 / (k * Math.PI)) * Math.sin(Math.PI * k * duty);
    return ctx.createPeriodicWave(real, imag);
  }

  const running = () => !!ctx && ctx.state === 'running';
  /** One-shots the player asked for may be scheduled while the first gesture's resume() is still pending. */
  const live = () => !!ctx && !hidden && ctx.state !== 'closed';

  function resume() {
    if (!ctx || hidden || ctx.state === 'running' || ctx.state === 'closed') return;
    ctx.resume().catch(noop);
  }

  function startPump() {
    if (timer || !ctx || hidden) return;
    timer = setInterval(guard(pump), PUMP_MS);
  }

  function stopPump() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  const unlock = guard(() => {
    const first = !ctx;
    if (!ensure()) return;
    resume();
    startPump();
    if (first && wanted && !current) startSong(wanted);
  });

  // ---- Volumes and listener --------------------------------------------------------------------------------------

  function applyVolumes(now) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const set = (param, v) => (now ? (param.value = v) : param.setTargetAtTime(v, t, 0.05));
    set(master.gain, volumes.muted ? 0 : clamp(volumes.master, 0, 1) ** 2);
    set(musicBus.gain, clamp(volumes.music, 0, 1) ** 2 * MUSIC_LEVEL);
    set(sfxBus.gain, clamp(volumes.sound, 0, 1) ** 2 * SFX_LEVEL);
  }

  function applyListener() {
    if (!ctx) return;
    const l = ctx.listener;
    const len = Math.hypot(listener.fx, listener.fz) || 1;
    const fx = listener.fx / len;
    const fz = listener.fz / len;
    if (l.positionX) {
      l.positionX.value = listener.x;
      l.positionY.value = listener.y;
      l.positionZ.value = listener.z;
      l.forwardX.value = fx;
      l.forwardY.value = 0;
      l.forwardZ.value = fz;
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    } else {
      l.setPosition(listener.x, listener.y, listener.z);
      l.setOrientation(fx, 0, fz, 0, 1, 0);
    }
  }

  // ---- Node helpers ----------------------------------------------------------------------------------------------

  /** Disconnect every node once the last source has ended. */
  function cleanup(sources, nodes) {
    let left = sources.length;
    const done = () => {
      if (--left > 0) return;
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          /* already gone */
        }
      }
    };
    for (const s of sources) s.onended = done;
  }

  function osc(type, freq) {
    const o = ctx.createOscillator();
    if (pulses[type]) o.setPeriodicWave(pulses[type]);
    else o.type = /** @type {OscillatorType} */ (type);
    o.frequency.value = freq;
    return o;
  }

  function noise() {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuffer;
    s.loop = true;
    return s;
  }

  function filter(type, freq, q = 0.7) {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }

  /** A decaying envelope: up to `peak` in `attack`, then down with time constant `tau`. */
  function pluckEnv(param, t, peak, attack, tau) {
    param.setValueAtTime(0, t);
    param.linearRampToValueAtTime(peak, t + attack);
    param.setTargetAtTime(0, t + attack, tau);
  }

  /** A held envelope: up in `attack`, held until `t + dur`, then released with time constant `release / 3`. */
  function holdEnv(param, t, peak, attack, dur, release) {
    const a = Math.min(attack, dur * 0.5);
    param.setValueAtTime(0, t);
    param.linearRampToValueAtTime(peak, t + a);
    param.setValueAtTime(peak, t + Math.max(a, dur));
    param.setTargetAtTime(0, t + Math.max(a, dur), release / 3);
  }

  // ---- Music voices ----------------------------------------------------------------------------------------------

  /** Play one note event on its voice into `dest` at time `t`. */
  function playVoice(dest, t, ev) {
    const f = ev.freq ?? 440;
    const v = ev.vel ?? 0.7;
    const dur = Math.max(0.02, ev.dur ?? 0.2);
    const nodes = [];
    const sources = [];
    const add = (n) => (nodes.push(n), n);
    const src = (s, start, stop) => {
      s.start(start);
      s.stop(stop);
      sources.push(s);
      nodes.push(s);
      return s;
    };
    const out = add(ctx.createGain());
    out.connect(dest);

    switch (ev.voice) {
      case 'pad': {
        const lp = add(filter('lowpass', Math.min(1400, f * 3), 0.3));
        lp.connect(out);
        const a = add(osc('triangle', f));
        a.detune.value = -7;
        a.connect(lp);
        const saw = add(ctx.createGain());
        saw.gain.value = 0.35;
        saw.connect(lp);
        const b = add(osc('sawtooth', f));
        b.detune.value = 7;
        b.connect(saw);
        const release = 1.6;
        holdEnv(out.gain, t, v * 0.06, Math.min(1.2, dur * 0.4), dur, release);
        src(a, t, t + dur + release * 1.3);
        src(b, t, t + dur + release * 1.3);
        break;
      }
      case 'bass': {
        const lp = add(filter('lowpass', 600));
        lp.connect(out);
        const a = add(osc('sine', f));
        a.connect(lp);
        const hg = add(ctx.createGain());
        hg.gain.value = 0.15;
        hg.connect(lp);
        const b = add(osc('triangle', f * 2));
        b.connect(hg);
        holdEnv(out.gain, t, v * 0.22, 0.02, dur, 0.25);
        src(a, t, t + dur + 0.4);
        src(b, t, t + dur + 0.4);
        break;
      }
      case 'pluck': {
        const lp = add(filter('lowpass', 3000, 0.8));
        lp.frequency.setValueAtTime(3000, t);
        lp.frequency.setTargetAtTime(500, t, 0.15);
        lp.connect(out);
        const a = add(osc('triangle', f));
        a.connect(lp);
        pluckEnv(out.gain, t, v * 0.12, 0.004, 0.25);
        src(a, t, t + 1.5);
        break;
      }
      case 'mallet':
      case 'kalimba':
      case 'bell': {
        const spec = {
          // [ratio, level relative to the fundamental, decay time constant]
          mallet: { level: 0.2, tau: 0.28, partials: [[4, 0.5, 0.04]], end: 1.6 },
          kalimba: { level: 0.2, tau: 0.5, partials: [[5.9, 0.35, 0.05]], end: 2.5 },
          bell: { level: 0.12, tau: 0.7, partials: [[2.76, 0.5, 0.3], [5.4, 0.25, 0.15]], end: 3.5 },
        }[ev.voice];
        const a = add(osc('sine', f));
        a.connect(out);
        pluckEnv(out.gain, t, v * spec.level, 0.003, spec.tau);
        src(a, t, t + spec.end);
        for (const [ratio, level, tau] of spec.partials) {
          if (f * ratio > 12000) continue;
          const g = add(ctx.createGain());
          g.connect(out);
          const p = add(osc('sine', f * ratio));
          p.connect(g);
          pluckEnv(g.gain, t, level, 0.002, tau);
          src(p, t, t + tau * 6 + 0.05);
        }
        break;
      }
      case 'horn': {
        const lp = add(filter('lowpass', 900, 0.7));
        lp.frequency.setValueAtTime(900, t);
        lp.frequency.linearRampToValueAtTime(2300, t + 0.04);
        lp.frequency.setTargetAtTime(1500, t + 0.04, 0.2);
        lp.connect(out);
        for (const detune of [-6, 6]) {
          const o = add(osc('sawtooth', f));
          o.detune.value = detune;
          o.connect(lp);
          src(o, t, t + dur + 0.5);
        }
        holdEnv(out.gain, t, v * 0.07, 0.03, dur, 0.3);
        break;
      }
      case 'kick': {
        const a = add(osc('sine', 120));
        a.frequency.setValueAtTime(120, t);
        a.frequency.exponentialRampToValueAtTime(48, t + 0.12);
        a.connect(out);
        pluckEnv(out.gain, t, v * 0.45, 0.003, 0.08);
        src(a, t, t + 0.5);
        break;
      }
      case 'snap':
      case 'shaker':
      case 'shaker-open': {
        const fl = ev.voice === 'snap' ? filter('bandpass', 1800, 1.5) : filter('highpass', 5500);
        add(fl).connect(out);
        const n = add(noise());
        n.connect(fl);
        const tau = { snap: 0.03, shaker: 0.03, 'shaker-open': 0.08 }[ev.voice];
        const level = ev.voice === 'snap' ? 0.12 : 0.07;
        pluckEnv(out.gain, t, v * level, ev.voice === 'snap' ? 0.002 : 0.008, tau);
        src(n, t, t + tau * 7);
        break;
      }
      case 'rim': {
        const a = add(osc('sine', 1650));
        a.connect(out);
        const b = add(osc('triangle', 820));
        b.connect(out);
        pluckEnv(out.gain, t, v * 0.08, 0.001, 0.025);
        src(a, t, t + 0.2);
        src(b, t, t + 0.2);
        break;
      }
      case 'cricket': {
        const am = add(ctx.createGain());
        am.gain.value = 0.5;
        am.connect(out);
        const tone = add(osc('sine', 4300));
        tone.connect(am);
        const lfo = add(osc('sine', 30));
        const depth = add(ctx.createGain());
        depth.gain.value = 0.5;
        lfo.connect(depth);
        depth.connect(am.gain);
        holdEnv(out.gain, t, v * 0.018, 0.03, Math.min(dur, 0.45), 0.06);
        src(tone, t, t + dur + 0.3);
        src(lfo, t, t + dur + 0.3);
        break;
      }
      default:
        out.disconnect();
        return;
    }
    cleanup(sources, nodes);
  }

  // ---- Songs -----------------------------------------------------------------------------------------------------

  const compiledSong = (name) => (compiled[name] ??= compileSong(name === 'fanfare' ? FANFARE : SONGS[name]));

  function startSong(name) {
    const now = ctx.currentTime;
    if (current) fadeOut(current, now);
    current = null;
    if (!name || !SONGS[name]) return;
    const out = gainNode(0, musicBus);
    out.gain.setValueAtTime(0, now);
    out.gain.setTargetAtTime(1, now + SONG_LEAD, CROSSFADE / 3);
    current = { name, song: compiledSong(name), out, start: now + SONG_LEAD, index: 0, loop: 0, stopAt: Infinity };
  }

  function fadeOut(song, now) {
    song.out.gain.cancelScheduledValues(now);
    song.out.gain.setValueAtTime(song.out.gain.value, now);
    song.out.gain.setTargetAtTime(0, now, CROSSFADE / 4);
    song.stopAt = now + CROSSFADE;
    fading.push(song);
  }

  /** Line a song up with the clock after a stall (a throttled timer, a resumed context). */
  function resync(song, now) {
    const { events, length } = song.song;
    const elapsed = now - song.start;
    song.loop = Math.floor(elapsed / length);
    const into = elapsed - song.loop * length;
    song.index = events.findIndex((e) => e.t >= into);
    if (song.index < 0) {
      song.index = 0;
      song.loop++;
    }
  }

  function schedule(song, horizon) {
    const { events, length } = song.song;
    if (!events.length) return;
    const now = ctx.currentTime;
    for (let guardN = 0; guardN < 512; guardN++) {
      if (song.index >= events.length) {
        song.index = 0;
        song.loop++;
      }
      const ev = events[song.index];
      const t = song.start + song.loop * length + ev.t;
      if (t >= horizon || t >= song.stopAt) return;
      if (t < now - 0.25) {
        resync(song, now);
        continue;
      }
      playVoice(song.out, Math.max(t, now), ev);
      song.index++;
    }
  }

  function pump() {
    if (!ctx || ctx.state !== 'running') return;
    const horizon = ctx.currentTime + LOOKAHEAD;
    if (current) schedule(current, horizon);
    for (const s of fading) schedule(s, horizon);
    fading = fading.filter((s) => {
      if (ctx.currentTime < s.stopAt + 4) return true;
      s.out.disconnect();
      return false;
    });
    calls = calls.filter((c) => c.end > ctx.currentTime);
  }

  // ---- One-shots -------------------------------------------------------------------------------------------------

  function playBlip(b, t0, dest) {
    const t = t0 + (b.at ?? 0);
    const dur = b.dur ?? 0.1;
    const nodes = [];
    const sources = [];
    const out = ctx.createGain();
    nodes.push(out);
    out.connect(dest);
    let input = out;
    if (b.filter) {
      const fl = filter(b.filter.type, b.filter.freq, b.filter.q ?? 0.7);
      fl.connect(out);
      nodes.push(fl);
      input = fl;
    }
    const start = (s) => {
      s.start(t);
      s.stop(t + dur + 0.15);
      sources.push(s);
      nodes.push(s);
    };
    const attack = b.attack ?? 0.005;
    const gain = b.gain ?? 0.2;
    const envelope = (param, peak, tauScale = 4) => {
      if (b.shape === 'pluck') pluckEnv(param, t, peak, attack, dur / tauScale);
      else {
        param.setValueAtTime(0, t);
        param.linearRampToValueAtTime(peak, t + attack);
        param.setValueAtTime(peak, t + Math.max(attack, dur - 0.03));
        param.linearRampToValueAtTime(0, t + dur);
      }
    };
    if (b.wave === 'noise') {
      const n = noise();
      n.connect(input);
      start(n);
    } else {
      const o = osc(b.wave ?? 'sine', b.freq ?? 440);
      o.frequency.setValueAtTime(b.freq ?? 440, t);
      if (b.to) o.frequency.exponentialRampToValueAtTime(b.to, t + dur);
      o.connect(input);
      start(o);
      if (b.partial) {
        const g = ctx.createGain();
        g.connect(out);
        nodes.push(g);
        const p = osc('sine', (b.freq ?? 440) * b.partial.ratio);
        p.connect(g);
        start(p);
        envelope(g.gain, b.partial.gain, 7);
      }
    }
    envelope(out.gain, gain);
    cleanup(sources, nodes);
  }

  function fanfare() {
    if (!live()) return;
    const t0 = ctx.currentTime + 0.03;
    const song = compiledSong('fanfare');
    const out = gainNode(1, uiBus);
    for (const ev of song.events) playVoice(out, t0 + ev.t, ev);
    // Duck the music under the fanfare, then bring it back.
    const end = t0 + song.length + 0.6;
    duck.gain.cancelScheduledValues(t0);
    duck.gain.setTargetAtTime(0.35, t0, 0.08);
    duck.gain.setTargetAtTime(1, end, 0.5);
    setTimeout(() => out.disconnect(), (song.length + 4) * 1000);
  }

  // ---- Animal calls ----------------------------------------------------------------------------------------------

  /**
   * Build a call's nodes into `dest`, starting at `t0`. `air` (0–1) closes the lowpass for distance.
   * `extra` nodes are disconnected with the call's own.
   */
  function renderCall(call, dest, t0, { air = 1, gain = 1, extra = [] } = {}) {
    const nodes = [...extra];
    const sources = [];
    const add = (n) => (nodes.push(n), n);
    const out = add(gainNode(call.gain * gain, dest));
    const lp = add(filter('lowpass', clamp(call.pitch * (1.5 + call.brightness * 10) * air, 300, 6000), 0.5));
    if (call.formant) {
      const pk = add(ctx.createBiquadFilter());
      pk.type = 'peaking';
      pk.frequency.value = call.formant;
      pk.Q.value = 1.4;
      pk.gain.value = 8;
      lp.connect(pk);
      pk.connect(out);
    } else lp.connect(out);
    const am = add(gainNode(1 - call.rough.depth / 2, lp));
    const src = (s, start, stop) => {
      s.start(start);
      s.stop(stop);
      sources.push(s);
      nodes.push(s);
    };

    // Syllable times first, so the shared sources know when to stop.
    const syl = [];
    let t = t0;
    for (let i = 0; i < call.syllables; i++) {
      const s = syllable(call, i);
      syl.push({ ...s, t });
      t += s.length + call.gap;
    }
    const end = t - call.gap;

    let vib = null;
    if (call.vibrato.depth > 0) {
      const lfo = osc('sine', call.vibrato.rate);
      vib = add(gainNode(call.vibrato.depth * call.pitch));
      lfo.connect(vib);
      src(lfo, t0, end + 0.05);
    }
    if (call.rough.depth > 0) {
      const lfo = osc('triangle', call.rough.rate);
      const depth = add(gainNode(call.rough.depth / 2, am.gain));
      lfo.connect(depth);
      src(lfo, t0, end + 0.05);
    }
    let breath = null;
    if (call.noise > 0) {
      const n = noise();
      const bp = add(filter('bandpass', clamp(call.formant || call.pitch * 3, 200, 8000), 0.9));
      breath = add(gainNode(call.noise * 1.5));
      n.connect(bp);
      bp.connect(breath);
      src(n, t0, end + 0.05);
    }

    for (const s of syl) {
      const env = add(gainNode(0, am));
      const atk = Math.min(call.attack, s.length * 0.3);
      const peak = s.gain;
      env.gain.setValueAtTime(0, s.t);
      env.gain.linearRampToValueAtTime(peak, s.t + atk);
      env.gain.linearRampToValueAtTime(peak * 0.75, s.t + s.length * 0.7);
      env.gain.linearRampToValueAtTime(0, s.t + s.length);
      if (breath) breath.connect(env);
      if (call.noise < 0.98) {
        const o = osc(call.wave, s.pitch);
        const [c0, c1, c2] = call.contour;
        o.frequency.setValueAtTime(s.pitch * c0, s.t);
        o.frequency.linearRampToValueAtTime(s.pitch * c1, s.t + s.length * 0.35);
        o.frequency.linearRampToValueAtTime(s.pitch * c2, s.t + s.length);
        if (vib) vib.connect(o.frequency);
        const tone = add(gainNode(1 - call.noise * 0.85, env));
        o.connect(tone);
        src(o, s.t, s.t + s.length + 0.02);
      }
    }
    cleanup(sources, nodes);
    return {
      end,
      stop(at) {
        out.gain.cancelScheduledValues(at);
        out.gain.setValueAtTime(out.gain.value, at);
        out.gain.linearRampToValueAtTime(0, at + 0.06);
        for (const s of sources) {
          try {
            s.stop(at + 0.08);
          } catch {
            /* already stopped */
          }
        }
      },
    };
  }

  function positional(id, opts) {
    if (!running()) return;
    const call = callOf(id, { seed: opts.seed, baby: opts.baby });
    if (!call) return;
    const x = opts.x ?? 0;
    const y = opts.y ?? 0;
    const z = opts.z ?? 0;
    const d = Math.hypot(x - listener.x, y - listener.y, z - listener.z);
    if (d >= HEAR_DISTANCE) return;
    const now = ctx.currentTime;
    const gain = opts.gain ?? 1;
    const loudness = call.gain * gain * (1 - d / HEAR_DISTANCE);
    calls = calls.filter((c) => c.end > now);
    if (calls.length >= MAX_CALLS) {
      let quiet = calls[0];
      for (const c of calls) if (c.loudness < quiet.loudness) quiet = c;
      if (loudness <= quiet.loudness) return;
      quiet.stop(now);
      calls = calls.filter((c) => c !== quiet);
    }
    const panner = ctx.createPanner();
    panner.panningModel = 'equalpower';
    panner.distanceModel = 'linear';
    panner.refDistance = 3;
    panner.maxDistance = HEAR_DISTANCE;
    panner.rolloffFactor = 1;
    if (panner.positionX) {
      panner.positionX.value = x;
      panner.positionY.value = y;
      panner.positionZ.value = z;
    } else panner.setPosition(x, y, z);
    panner.connect(callBus);
    const air = 1 - 0.5 * Math.min(1, d / HEAR_DISTANCE);
    const handle = renderCall(call, panner, now + 0.02, { air, gain, extra: [panner] });
    calls.push({ end: handle.end + 0.1, loudness, stop: handle.stop });
  }

  function direct(id, opts = {}) {
    if (!live()) return;
    const call = callOf(id, { seed: opts.seed, baby: opts.baby });
    if (!call) return;
    const now = ctx.currentTime;
    if (preview && preview.end > now) preview.stop(now);
    preview = renderCall(call, callBus, now + 0.02, { gain: opts.gain ?? 1 });
  }

  // ---- Public API ------------------------------------------------------------------------------------------------

  return {
    attach: guard((target = typeof window !== 'undefined' ? window : null) => {
      if (!target?.addEventListener) return noop;
      const opts = { capture: true, passive: true };
      for (const g of GESTURES) target.addEventListener(g, unlock, opts);
      const detach = () => {
        for (const g of GESTURES) target.removeEventListener(g, unlock, opts);
        detachers.delete(detach);
      };
      detachers.add(detach);
      return detach;
    }, noop),
    get unlocked() {
      return running();
    },
    /** Create or resume the context now (call it from inside a gesture handler). */
    unlock,
    setVolumes: guard((v = {}) => {
      if (v.music !== undefined) volumes.music = v.music;
      if (v.sound !== undefined) volumes.sound = v.sound;
      if (v.muted !== undefined) volumes.muted = !!v.muted;
      if (v.master !== undefined) volumes.master = v.master;
      applyVolumes(false);
    }),
    get volumes() {
      return { ...volumes };
    },
    music: guard((name) => {
      wanted = name && SONGS[name] ? name : null;
      if (!ctx) return;
      if ((current?.name ?? null) === wanted) return;
      startSong(wanted);
      startPump();
    }),
    ui: guard((name) => {
      if (name === 'levelup') return fanfare();
      if (!live() || !UI_SOUNDS[name]) return;
      const t0 = ctx.currentTime + 0.01;
      for (const b of UI_SOUNDS[name]) playBlip(b, t0, uiBus);
    }),
    fanfare: guard(fanfare),
    setListener: guard((l = {}) => {
      for (const k of ['x', 'y', 'z', 'fx', 'fz']) if (Number.isFinite(l[k])) listener[k] = l[k];
      applyListener();
    }),
    call: guard((id, opts = {}) => positional(id, opts)),
    play: guard((id, opts = {}) => direct(id, opts)),
    background: guard((isHidden) => {
      hidden = !!isHidden;
      if (!ctx) return;
      if (hidden) {
        stopPump();
        if (ctx.state === 'running') ctx.suspend().catch(noop);
      } else {
        resume();
        startPump();
      }
    }),
    stats: guard(
      () => ({ state: ctx?.state ?? 'none', song: current?.name ?? null, wanted, calls: ctx ? calls.filter((c) => c.end > ctx.currentTime).length : 0 }),
      { state: 'none', song: null, wanted: null, calls: 0 },
    ),
    dispose: guard(() => {
      for (const d of [...detachers]) d();
      stopPump();
      if (ctx && ctx.state !== 'closed') ctx.close().catch(noop);
      ctx = null;
      current = null;
      fading = [];
      calls = [];
      disposed = true;
    }),
  };
}
