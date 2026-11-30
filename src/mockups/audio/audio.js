// Review page for the synthesized audio (PRD §16): every v1 species' call grouped by biome, the day and night music
// with a crossfade, the fanfare and every UI sound, the volume buses and mute, and a positional demo (a top view
// with the listener in the middle facing up; tap to place the animal or let it circle) to hear panning and the
// distance falloff. Dev-only page: http://localhost:5427/mockups/audio/

import { createStrings } from '../../core/strings.js';
import { callLength, callOf, callTiming } from '../../data/calls.js';
import { UI_SOUNDS } from '../../data/music.js';
import { SPECIES } from '../../data/species.js';
import { BIOMES } from '../../data/world.js';
import { HEAR_DISTANCE, createAudio } from '../../engine/audio.js';

const { t } = createStrings('en');
const audio = createAudio();
audio.attach(window);
document.addEventListener('visibilitychange', () => audio.background(document.hidden));

const V1_BIOMES = BIOMES.filter((b) => b.v1).map((b) => b.id);
const LIST = V1_BIOMES.flatMap((biome) => SPECIES.filter((s) => s.v1 && s.biome === biome));
const state = { index: 0, baby: false, song: null, circling: false, angle: 0, pos: { x: 8, z: -8 }, radius: 15, nextCall: 0 };

const $ = (id) => document.getElementById(id);
const button = (label, onClick, attrs = {}) => {
  const b = document.createElement('button');
  b.textContent = label;
  b.addEventListener('click', onClick);
  for (const [k, v] of Object.entries(attrs)) b.setAttribute(k, v);
  return b;
};

// ---- Volume ----------------------------------------------------------------------------------------------------------

for (const key of ['master', 'music', 'sound']) {
  const input = /** @type {HTMLInputElement} */ ($(`vol-${key}`));
  const show = () => {
    input.nextElementSibling.textContent = `${Math.round(Number(input.value) * 100)}`;
    audio.setVolumes({ [key]: Number(input.value) });
  };
  input.addEventListener('input', show);
  show();
}
const mute = $('mute');
const toggleMute = () => {
  const muted = mute.getAttribute('aria-pressed') !== 'true';
  mute.setAttribute('aria-pressed', String(muted));
  audio.setVolumes({ muted });
};
mute.addEventListener('click', toggleMute);

// ---- Music, fanfare, UI sounds ---------------------------------------------------------------------------------------

const musicRow = $('music');
const songButtons = {};
const setSong = (name) => {
  state.song = name;
  audio.music(name);
  for (const [n, b] of Object.entries(songButtons)) b.setAttribute('aria-pressed', String(n === name));
};
songButtons.day = button('Day', () => setSong('day'));
songButtons.night = button('Night', () => setSong('night'));
musicRow.append(songButtons.day, songButtons.night, button('Stop', () => setSong(null)), button('Crossfade ↔', () => crossfade()));
const crossfade = () => setSong(state.song === 'day' ? 'night' : 'day');

const uiRow = $('ui');
uiRow.append(button('Fanfare', () => audio.fanfare(), { 'aria-label': 'Level-up fanfare' }));
for (const name of Object.keys(UI_SOUNDS)) uiRow.append(button(name, () => audio.ui(name)));

// ---- Species -------------------------------------------------------------------------------------------------------

const describe = (call) => {
  const timing = callTiming(call.id);
  const parts = [
    `${call.wave} ${call.pitch} Hz · ${call.syllables}× ${call.length}s · ${callLength(call).toFixed(2)}s`,
    `bright ${call.brightness} · noise ${call.noise}${call.formant ? ` · formant ${call.formant}` : ''}`,
  ];
  const extra = [];
  if (call.vibrato.depth) extra.push(`vib ${call.vibrato.rate}Hz`);
  if (call.rough.depth) extra.push(`growl ${call.rough.rate}Hz ${call.rough.depth}`);
  if (call.alt !== 1) extra.push(`alt ×${call.alt}`);
  if (call.first) extra.push('first long');
  if (call.last) extra.push('last long');
  extra.push(`size ${call.size}`, `every ~${Math.round(timing.day)}s${timing.nocturnal ? ` (night ${Math.round(timing.night)}s)` : ''}`);
  parts.push(extra.join(' · '));
  return parts.join('\n');
};

const speciesButtons = [];
const groups = $('species');
for (const biome of V1_BIOMES) {
  const section = document.createElement('div');
  section.className = 'biome';
  const label = document.createElement('div');
  label.className = 'label';
  label.textContent = `${V1_BIOMES.indexOf(biome) + 1} · ${t(`biome.${biome}`)}`;
  const grid = document.createElement('div');
  grid.className = 'species';
  for (const s of LIST.filter((sp) => sp.biome === biome)) {
    const i = LIST.indexOf(s);
    const b = document.createElement('button');
    b.className = 'sp';
    b.addEventListener('click', () => {
      select(i);
      playSelected();
    });
    grid.append(b);
    speciesButtons[i] = b;
  }
  section.append(label, grid);
  groups.append(section);
}

function renderSpecies() {
  LIST.forEach((s, i) => {
    const call = callOf(s.id, { baby: state.baby });
    const b = speciesButtons[i];
    b.innerHTML = '';
    const name = document.createElement('b');
    name.textContent = s.name;
    const plan = document.createElement('span');
    plan.className = 'plan';
    plan.textContent = `${s.plan} · ${call.voice}`;
    const params = document.createElement('span');
    params.className = 'params';
    params.style.whiteSpace = 'pre-line';
    params.textContent = describe(call);
    b.append(name, plan, params);
    b.setAttribute('aria-pressed', String(i === state.index));
  });
}

function select(i, focus = false) {
  state.index = (i + LIST.length) % LIST.length;
  speciesButtons.forEach((b, j) => b.setAttribute('aria-pressed', String(j === state.index)));
  if (focus) speciesButtons[state.index].focus();
  drawPos();
}

const current = () => LIST[state.index];
const playSelected = () => audio.play(current().id, { baby: state.baby });

const babyButton = button('Baby', () => toggleBaby(), { 'aria-pressed': 'false' });
const toggleBaby = () => {
  state.baby = !state.baby;
  babyButton.setAttribute('aria-pressed', String(state.baby));
  renderSpecies();
};
$('call-options').append(
  babyButton,
  button('Random individual', () => audio.play(current().id, { baby: state.baby, seed: Math.floor(performance.now()) })),
);

// ---- Positional demo -----------------------------------------------------------------------------------------------

const canvas = /** @type {HTMLCanvasElement} */ ($('pos'));
const g = canvas.getContext('2d');
const VIEW = HEAR_DISTANCE * 1.1;
const toCanvas = (x, z) => [canvas.width / 2 + (x / VIEW) * (canvas.width / 2), canvas.height / 2 + (z / VIEW) * (canvas.height / 2)];
const toWorld = (cx, cy) => [((cx - canvas.width / 2) / (canvas.width / 2)) * VIEW, ((cy - canvas.height / 2) / (canvas.height / 2)) * VIEW];

function drawPos() {
  const w = canvas.width;
  g.clearRect(0, 0, w, w);
  g.strokeStyle = 'rgb(80 60 30 / 0.15)';
  g.lineWidth = 2;
  for (const r of [10, 20, 40, HEAR_DISTANCE]) {
    g.beginPath();
    g.arc(w / 2, w / 2, (r / VIEW) * (w / 2), 0, Math.PI * 2);
    g.stroke();
  }
  g.fillStyle = '#8a7a66';
  g.font = '18px system-ui';
  g.fillText(`${HEAR_DISTANCE} m`, w / 2 + 6, w / 2 - (HEAR_DISTANCE / VIEW) * (w / 2) + 20);
  // The listener faces up (−z).
  g.fillStyle = '#3b2f25';
  g.beginPath();
  g.moveTo(w / 2, w / 2 - 18);
  g.lineTo(w / 2 - 12, w / 2 + 12);
  g.lineTo(w / 2 + 12, w / 2 + 12);
  g.closePath();
  g.fill();
  const [ax, ay] = toCanvas(state.pos.x, state.pos.z);
  g.fillStyle = '#e08a3a';
  g.beginPath();
  g.arc(ax, ay, 12, 0, Math.PI * 2);
  g.fill();
  const d = Math.hypot(state.pos.x, state.pos.z);
  $('pos-note').textContent = `${current().name}: ${d.toFixed(0)} m away${d >= HEAR_DISTANCE ? ' (too far to hear)' : ''}. You face up; right is your right ear.`;
}

const callAtPos = () => audio.call(current().id, { x: state.pos.x, y: 0, z: state.pos.z, seed: 1, baby: state.baby });

let dragging = false;
const placeAt = (e) => {
  const r = canvas.getBoundingClientRect();
  const [x, z] = toWorld(((e.clientX - r.left) / r.width) * canvas.width, ((e.clientY - r.top) / r.height) * canvas.height);
  state.pos = { x, z };
  state.circling = false;
  circleButton.setAttribute('aria-pressed', 'false');
  drawPos();
};
canvas.addEventListener('pointerdown', (e) => {
  dragging = true;
  canvas.setPointerCapture(e.pointerId);
  placeAt(e);
});
canvas.addEventListener('pointermove', (e) => dragging && placeAt(e));
canvas.addEventListener('pointerup', () => {
  if (dragging) callAtPos();
  dragging = false;
});

const radius = /** @type {HTMLInputElement} */ ($('radius'));
const showRadius = () => {
  state.radius = Number(radius.value);
  radius.nextElementSibling.textContent = `${state.radius}m`;
};
radius.addEventListener('input', showRadius);
showRadius();

const circleButton = button('Circle', () => toggleCircle(), { 'aria-pressed': 'false' });
const toggleCircle = () => {
  state.circling = !state.circling;
  circleButton.setAttribute('aria-pressed', String(state.circling));
  state.nextCall = 0;
};
$('pos-buttons').append(button('Call here', callAtPos), circleButton);

function frame(now) {
  if (state.circling) {
    state.angle += 0.006;
    state.pos = { x: Math.sin(state.angle) * state.radius, z: -Math.cos(state.angle) * state.radius };
    if (now >= state.nextCall) {
      callAtPos();
      state.nextCall = now + Math.max(1800, (callLength(callOf(current().id)) + 0.8) * 1000);
    }
    drawPos();
  }
  const s = audio.stats();
  $('status').textContent = `context ${s.state} · song ${s.song ?? '—'} · calls ${s.calls}`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---- Keyboard ------------------------------------------------------------------------------------------------------

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;
  const k = e.key;
  if (k === ' ') {
    e.preventDefault();
    setSong(state.song ? null : 'day');
  } else if (k === 'ArrowRight' || k === 'ArrowDown') {
    e.preventDefault();
    select(state.index + 1, true);
  } else if (k === 'ArrowLeft' || k === 'ArrowUp') {
    e.preventDefault();
    select(state.index - 1, true);
  } else if (k === 'Enter') {
    e.preventDefault();
    playSelected();
  } else if (/^[1-8]$/.test(k)) {
    const biome = V1_BIOMES[Number(k) - 1];
    select(LIST.findIndex((s) => s.biome === biome), true);
  } else if (k === 'p' || k === 'P') callAtPos();
  else if (k === 'c' || k === 'C') toggleCircle();
  else if (k === 'n' || k === 'N') crossfade();
  else if (k === 'f' || k === 'F') audio.fanfare();
  else if (k === 'b' || k === 'B') toggleBaby();
  else if (k === 'm' || k === 'M') toggleMute();
});

// Space on a focused button would also click it on keyup; the page's own Space (music) wins.
window.addEventListener('keyup', (e) => {
  if (e.key === ' ' && e.target instanceof HTMLButtonElement) e.preventDefault();
});

renderSpecies();
select(0);
