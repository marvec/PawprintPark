// The game controller: one session (src/core/session.js) with its 3D view, camera, input and DOM UI. It owns the
// modes (playing, placing, moving, selecting, joining, buying land), the screens (shop, "Get stars", pause, slots, naming,
// controls, alerts, an animal's or an enclosure's panel, quick-travel, naming an animal, a death notice, the
// Remembered list, a market listing, selling or transferring an animal, statistics, prices, goals, a tip, the
// level-up card and its ribbon cutting), the tutorial's panel, saving and loading, chores, and the main loop's frame.
//
// Input: keys (WASD/arrows walk or pan, Q/R turn, +/−/V zoom, 0–3 speed, F skip night, E/Space do the chore, N alerts,
// T quick-travel, B shop, I statistics, G goals, Esc/P menu, Enter confirms, R/M/X in build mode), the mouse (click an animal for its panel,
// click to walk, drag to pan, wheel to zoom, hover moves the ghost) and touch (the same taps, drag to pan, pinch to
// zoom, the joystick and the action button, tap to place the ghost).

import * as THREE from 'three';
import { candidateFor, canMove, isBuildItem, isPiece, itemCost } from '../core/build.js';
import { enclosureAt, headOf, isHouse, partsOf } from '../core/enclosure.js';
import { joinSide } from '../core/joining.js';
import { footprintRect } from '../core/paths.js';
import { buyablePlots, plotOfTile } from '../core/plots.js';
import { hashString } from '../core/rng.js';
import { createSession } from '../core/session.js';
import { createWorld, DEFAULT_ZOO_NAME, serialize } from '../core/state.js';
import { createStrings } from '../core/strings.js';
import { isNight } from '../core/time.js';
import { ECONOMY } from '../data/economy.js';
import { ENCLOSURE_SIZES, FOOTPRINTS } from '../data/world.js';
import { groundY, TILE } from '../scene/world/index.js';
import { clockText, renderHud } from '../ui/hud.js';
import { warningsOf } from '../core/alerts.js';
import { ageYears, suggestName } from '../core/animals.js';
import { dailyNeed } from '../core/care.js';
import { CHORES } from '../core/chores.js';
import {
  alertRows, animalModel, animalName, badgeListModel, badgesModel, careShopModel, enclosureModel, hudModel, placeOf, plotsModel, shopModel, slotRows,
  travelRows,
} from '../ui/model.js';
import {
  alertsScreen, animalNameScreen, animalScreen, choreRing, chorePrompt, deathDialog, enclosureScreen, floatingWarnings,
  badgePopover, hearts, overviewBadges, rememberedScreen, travelBanner, travelScreen,
} from '../ui/care.js';
import {
  buildScreen, cameraButtons, controlsScreen, nameScreen, overviewHint, pauseScreen, plotDialog, plotTags, sellDialog,
  reasonText, shopScreen, slotsScreen, toast,
} from '../ui/screens.js';
import { speciesName } from '../ui/widgets.js';
import { createPortraits } from './portraits.js';
import { isLost } from '../engine/renderer.js';
import { num, placeName } from '../ui/widgets.js';
import { BUILD_DIST, createCameraRig, NEAR_DIST, OVERVIEW_VIEW, PHOTO as PHOTO_CAM } from './camera.js';
import { createSaves, download, pickFile } from './saves.js';
import {
  goalsSheet, inspectionDialog, levelUpDialog, marketDialog, moveDialog, partDialog, PRICES_TABS, pricesDialog, ribbonDialog, starsDialog, statsScreen, tipCard,
  tutorialPanel,
} from '../ui/economy.js';
import { areasModel, conservationModel, goalsModel, listingModel, marketModel, moveModel, partModel, piecesModel, pricesModel, recordsModel, staffModel, statsModel, zonesModel } from '../ui/model.js';
import { areasSheet, staffScreen, zonesSheet } from '../ui/staff.js';
import { AREA_COLORS } from '../core/areas.js';
import { pendingTip, tutorialActive, tutorialStep, tutorialTarget } from '../core/goals.js';
import { isBuilt, speciesLevel } from '../core/progression.js';
import { SPECIES } from '../data/species.js';
import { createWorldView } from './view.js';
import { createSettingsStore, qualityOf, volumesOf } from '../core/settings.js';
import { deletePhoto, filterEntries, goldNeeded, photoSubject, PHOTOS, photosOf, speciesFacts, takePhoto, zoopediaOf, zoopediaTotals } from '../core/zoopedia.js';
import { photoLayer, settingsSheet, speciesPage, zoopediaSheet } from '../ui/zoopedia.js';
import { downloadDataUrl, sharePicture } from '../engine/platform.js';
import { FOCUSABLE, focusSelector, spatialStep, tabStep } from '../ui/focus.js';
import pkg from '../../package.json';
import { callIn } from '../data/calls.js';
import { holidayOfDate, holidaySeasonKey } from '../core/holidays.js';

const NAME_MAX = 28;
const NAME_IDEAS = 8;
const ANIMAL_NAME_MAX = 20;
/**
 * Screens that stop the clock everywhere; the shop, "Get stars", a listing, statistics and prices stop it on phones,
 * where they fill the screen.
 */
const PAUSING = ['pause', 'settings', 'slots', 'name', 'controls', 'animal-name', 'death', 'remembered', 'levelup', 'ribbon', 'inspection'];
const FULL_ON_PHONE = ['shop', 'stars', 'market', 'part', 'stats', 'prices'];

/** No sound (tests, tools): the audio engine's API doing nothing. */
const SILENT = { setVolumes() {}, music() {}, ui() {}, fanfare() {}, call() {}, play() {}, setListener() {}, background() {}, attach: () => () => {}, dispose() {}, unlocked: false };
/** Photo mode's light (PRD §14): the clock's own, then dawn, day, dusk and night (hours). */
const PHOTO_TIMES = [{ id: 'dawn', hour: 6.2 }, { id: 'day', hour: 13 }, { id: 'dusk', hour: 19.2 }, { id: 'night', hour: 23 }];

/** A fresh seed for a new zoo (input, not logic: the seed is then stored and everything follows from it). */
export const randomSeed = () => globalThis.crypto.getRandomValues(new Uint32Array(1))[0];

/**
 * @param {{ stage: HTMLElement, ui: HTMLElement, canvas: HTMLCanvasElement, scene: THREE.Scene,
 *   camera: THREE.PerspectiveCamera, quality: string, touch: 'auto' | 'on' | 'off', long?: boolean,
 *   reduced?: boolean, isTouchDevice: boolean, settings?: ReturnType<typeof import('../core/settings.js').createSettingsStore>,
 *   autoQuality?: string, setQuality?: (q: string) => void, audio?: ReturnType<typeof import('../engine/audio.js').createAudio> }} env
 *   `settings`: the device's settings (PRD §19); `autoQuality` the tier picked for the device; `setQuality` switches the
 *   renderer's tier; `audio` the synthesized sound (PRD §16). Without them (tests, tools) the game runs silent in English.
 */
export function createGame(env) {
  const { stage, ui, canvas, scene, camera } = env;
  const settings = env.settings ?? createSettingsStore({ getItem: () => null, setItem: () => {} });
  let strings = createStrings(settings.get().language, undefined, { long: !!env.long });
  /** The audio engine, or a silent stand-in. */
  const audio = env.audio ?? SILENT;
  audio.setVolumes(volumesOf(settings.get()));
  const reducedNow = () => !!env.reduced || settings.get().reducedMotion;
  const saves = createSaves(localStorage);

  /** @type {ReturnType<typeof createSession>} */
  let session = null;
  /** @type {ReturnType<typeof createWorldView>} */
  let view = null;
  /** @type {ReturnType<typeof createCameraRig>} */
  let cam = null;
  let slotId = null;
  let lastSaveMinute = null;
  let renderer = null;

  const g = {
    /** 'play' | 'place' | 'move' | 'select' | 'join' | 'plots' */
    mode: 'play',
    /** 'hud' | 'shop' | 'stars' | 'pause' | 'slots' | 'controls' | 'name' | 'sell' | 'plot' */
    screen: 'hud',
    /** Where a closed screen goes back to. */
    back: 'hud',
    biome: 'african-savanna',
    /** @type {import('../core/build.js').BuildItem | null} */
    item: null,
    /** The spot of the ghost, and how the ghost moves: with the pointer or with the middle of the screen. */
    spot: { x: 0, z: 0, rot: 0 },
    ghostFrom: 'centre',
    check: null,
    selected: null,
    plot: null,
    name: DEFAULT_ZOO_NAME,
    firstZoo: false,
    previewing: false,
    loaded: '',
    newSeed: 0,
    slotConfirm: null,
    slotError: null,
    toast: null,
    toastUntil: 0,
    layout: 'desktop',
    touch: false,
    overview: false,
    skipShown: null,
    t: 0,
    /** The animal or enclosure whose panel is open, and the animal panel's tab. */
    animal: null,
    animalTab: 'overview',
    enclosure: null,
    shopSection: 'enclosures',
    /** The enclosure the shop's Equipment section installs into. */
    equipFor: null,
    animalsFor: null,
    /** Naming an animal: which, how (rename or a newborn) and the text so far. */
    naming: null,
    /** Newborns waiting for a name, and deaths waiting for their notice. */
    nameQueue: [],
    deathQueue: [],
    death: null,
    /** Hearts popping over animals: anchor and when they go. */
    hearts: [],
    /** The market listing open, and the enclosure picked for it. */
    listing: null,
    listingPlace: null,
    /** Selling or transferring an animal: `{ how, id }`; moving one: `{ id, place }`. */
    part: null,
    moving: null,
    statsTab: 'money',
    goalsTab: 'goals',
    /** Stars to exchange in "Get stars", and the fee step on the slider before Set. */
    exchange: 5,
    feeStep: 2,
    /** The Prices dialog's tab, and the stand and ticket steps on its sliders before Set. */
    pricesTab: 'entrance',
    priceDraft: { stands: {}, tickets: {} },
    /** The staff sheet's tab, and the person whose work zone is being picked. */
    staffTab: 'hire',
    zoneFor: null,
    /** The work area being edited, whether the view was close up before the areas sheet, and what it outlines. */
    areaEdit: null,
    areasFromNear: false,
    areasKey: '',
    /** The screen the UI layer last drew (a sheet drawn again for it keeps its scroll). */
    renderedScreen: '',
    /** Level-ups waiting for their card, the one shown, and a new biome's ribbon. */
    /** The overview badge whose animal list is open (an enclosure id). */
    badge: null,
    levelQueue: [],
    levelUp: null,
    ribbon: null,
    /** The welfare inspector's reports waiting for their card, and the one shown (PRD §13.3). */
    inspectionQueue: [],
    inspection: null,
    /** The day whose weather was announced (PRD §13.4), and an action button held for a chore that needs it. */
    weatherDay: -1,
    heldAction: false,
    /** The pointer holding it, and until when the click that follows letting go is ignored. */
    heldPointer: null,
    skipClickUntil: 0,
    /** The tip shown. */
    tip: null,
    /** The Zoopedia (PRD §14): its tab, biome chip and search, the species page open and the photo shown large. */
    zp: { tab: 'all', biome: 'all', query: '', species: null, photo: null, back: 'zoopedia' },
    /**
     * Photo mode (PRD §14): the thirds grid, the light shown (an index into PHOTO_TIMES; null follows the clock), the
     * last photo taken (its picture for Download and Share) and when its toast goes.
     */
    photo: { grid: true, time: null, last: null, toastUntil: 0, flashUntil: 0, back: 'hud' },
    /** Where Settings and the controls help go back to. */
    settingsBack: 'pause',
    controlsBack: 'pause',
    /** The near-full storage warning was shown this session. */
    storageWarned: false,
    /** What the HUD shows last render, to know when to render again. */
    promptKey: '',
    choreKey: '',
    careKey: '',
    travelKey: '',
  };
  const portraits = createPortraits();

  const ctx = () => ({ t: strings.t, lang: strings.lang, long: !!env.long, layout: g.layout, touch: g.touch, data: null });

  // ---- Sessions: new zoo, load, save ----------------------------------------------------------------------------

  function open(state, id) {
    g.previewing = false;
    if (view) view.dispose();
    session = createSession(state);
    view = createWorldView(scene, session, { quality: env.quality, reduced: reducedNow() });
    view.setLanguage(strings.lang);
    cam = createCameraRig(camera, session.map);
    slotId = id;
    lastSaveMinute = id === null ? null : state.clock.minute;
    g.mode = 'play';
    g.selected = null;
    g.levelQueue = [];
    g.inspectionQueue = [];
    // Another zoo's newborns, deaths and dialogs don't follow it into this one.
    g.nameQueue = [];
    g.deathQueue = [];
    g.death = null;
    g.naming = null;
    g.levelUp = null;
    g.inspection = null;
    g.ribbon = null;
    g.part = null;
    g.moving = null;
    g.listing = null;
    g.badge = null;
    g.hearts = [];
    g.tip = null;
    g.weatherDay = Math.floor(state.clock.minute / 1440);
    // Real-world holidays follow the device's date (PRD §13.5); `holiday=` in the URL tries one out.
    setHoliday(env.holiday !== undefined ? env.holiday : holidayOfDate(new Date()));
    // Tips wait a little after a zoo opens.
    g.tipAfter = performance.now() + 4000;
    cam.snap(keeperPos());
    render();
  }

  /** Starts a new zoo from a seed and saves it into a new slot. */
  function newZoo(seed = randomSeed(), name = DEFAULT_ZOO_NAME) {
    const state = createWorld({ seed, name: name.trim() || DEFAULT_ZOO_NAME });
    open(state, null);
    save();
    return state;
  }

  /** Shows a zoo for a seed behind the naming dialog, before it exists as a save. */
  function preview(seed) {
    g.newSeed = seed;
    open(createWorld({ seed }), null);
    g.previewing = true;
  }

  function load(id) {
    try {
      const state = saves.load(id);
      open(state, id);
      // What was loaded, before any frame runs: a reload must give back exactly what was saved.
      g.loaded = serialize(session.state);
      prunePhotos(id);
      flash(strings.t('toast.loaded', { name: state.name }), 'home');
      return true;
    } catch {
      g.slotError = 'slots.importSave';
      return false;
    }
  }

  /**
   * Deletes the slot's photo pictures the zoo no longer lists (PRD §14): a save that failed after a photo was taken or
   * deleted leaves them behind.
   */
  function prunePhotos(id) {
    const keep = new Set((session.state.progress.photos ?? []).map((p) => String(p.id)));
    const meta = saves.store.list().find((s) => s.id === id);
    for (const photo of Object.keys(meta?.photos ?? {})) if (!keep.has(photo)) saves.store.removePhoto(id, Number(photo));
  }

  /** Saves the zoo being played before another one opens (not a preview being named). */
  function saveCurrent() {
    if (session && !g.previewing) save();
  }

  /** A small picture of the view for the slot picker. */
  function thumbnail() {
    if (!renderer || isLost(renderer)) return null;
    try {
      renderer.render(scene, camera);
      const src = renderer.domElement;
      const c = document.createElement('canvas');
      c.width = 192;
      c.height = 120;
      const k = Math.max(c.width / src.width, c.height / src.height);
      const w = src.width * k;
      const h = src.height * k;
      c.getContext('2d').drawImage(src, (c.width - w) / 2, (c.height - h) / 2, w, h);
      return c.toDataURL('image/jpeg', 0.72);
    } catch {
      return null;
    }
  }

  /** Saves into the current slot (a new one the first time). */
  function save({ quiet = true } = {}) {
    // A zoo being named isn't a zoo yet.
    if (!session || g.previewing) return { ok: false };
    const r = saves.save(session.state, { id: slotId ?? undefined, thumbnail: thumbnail() });
    if (r.ok) {
      slotId = r.id;
      lastSaveMinute = session.state.clock.minute;
      if (!quiet) flash(strings.t('toast.saved'), 'save');
      // Storage nearly full (PRD §18): a warning on screen once a session, as well as in the slot picker.
      if (saves.store.usage().nearlyFull && !g.storageWarned) {
        g.storageWarned = true;
        flash(strings.t('slots.nearlyFull'), 'storage', 6000);
      }
    } else flash(strings.t('slots.saveFailed'), 'info');
    return r;
  }

  // ---- Modes and screens ----------------------------------------------------------------------------------------

  function show(screen) {
    if (screen === 'hud' && g.screen === 'name' && g.firstZoo) return;
    // A zoo being named isn't a zoo yet: it never plays nor pauses (it would never be saved).
    if ((screen === 'hud' || screen === 'pause') && g.previewing) return;
    if (g.screen === 'areas' && screen !== 'areas') leaveAreas();
    if (screen !== g.screen) audio.ui(screen === 'hud' ? 'close' : g.screen === 'hud' ? 'open' : 'click');
    if (g.screen === 'photo' && screen !== 'photo') leavePhoto();
    if (screen === 'controls' && g.screen !== 'controls') g.controlsBack = g.screen === 'settings' ? 'settings' : 'pause';
    if (screen === 'photo' && g.screen !== 'photo') enterPhoto();
    g.screen = screen;
    // Add animals' enclosure holds while the shop and a listing are open.
    if (screen !== 'shop' && screen !== 'market') g.animalsFor = null;
    if (screen === 'slots') {
      g.slotConfirm = null;
      g.slotError = null;
    }
    render();
    // Keyboard users land on the screen's text field, or else its first button. Not a text field on touch screens (it
    // would pop the keyboard up), and not the Zoopedia's search (Z would type into it instead of closing it).
    const field = /** @type {HTMLElement | null} */ (ui.querySelector('.layer input'));
    const text = !!field?.matches('input[type=text], input[type=search], input:not([type])');
    const first =
      (screen === 'zoopedia' ? ui.querySelector('.layer [role=tab][aria-selected=true], .layer .sp-card') : null) ??
      (field && !(text && g.touch) ? field : null) ??
      ui.querySelector('.layer [role=dialog] button:not([disabled]), .layer [role=alertdialog] button');
    /** @type {HTMLElement | null} */ (first)?.focus({ preventScroll: true });
  }

  /** Closes the open screen, back to where it came from. */
  function close() {
    if (g.screen === 'sell' || g.screen === 'plot') return show('hud');
    if (g.screen === 'market') return show('shop');
    if (g.screen === 'move-animal') return g.moving && session.state.animals.some((a) => a.id === g.moving.id) ? openAnimal(g.moving.id) : show('hud');
    if (g.screen === 'part') return show(g.back === 'shop' ? 'shop' : g.animal != null && session.state.animals.some((a) => a.id === g.animal) ? 'animal' : 'hud');
    if (g.screen === 'prices') return show(g.back === 'stats' ? 'stats' : 'hud');
    if (g.screen === 'zones') return actions['zone-done']();
    if (g.screen === 'areas') return actions['areas-done']();
    if (g.screen === 'levelup') return actions['levelup-ok']();
    if (g.screen === 'inspection') return actions['inspection-ok']();
    if (g.screen === 'ribbon') return actions['ribbon-cut'](g.ribbon?.biome);
    if (g.screen === 'tip') return actions['tip-ok']();
    if (g.screen === 'animal-name') return g.naming?.variant === 'baby' ? saveAnimalName() : show(g.animal != null ? 'animal' : 'hud');
    if (g.screen === 'death') return actions['death-ok']();
    if (g.screen === 'remembered') return show('pause');
    if (g.screen === 'controls') return show(g.controlsBack);
    if (g.screen === 'slots') return g.previewing ? null : show('pause');
    if (g.screen === 'settings') return show(g.settingsBack === 'hud' ? 'hud' : 'pause');
    if (g.screen === 'species') return show(g.zp.back);
    if (g.screen === 'zoopedia') return show('hud');
    if (g.screen === 'photo') return show(g.photo.back === 'species' ? 'species' : 'hud');
    if (g.screen === 'name') return g.firstZoo ? null : show('slots');
    show('hud');
  }

  function setMode(mode) {
    g.mode = mode;
    if (mode !== 'place' && mode !== 'move') view.setGhost(null);
    if (mode !== 'select' && mode !== 'move' && mode !== 'join') view.setSelected(null);
    if (mode !== 'join') view.setJoinTarget(null);
    if (mode !== 'plots') view.setPlots(null);
    if (mode === 'play') {
      g.item = null;
      g.selected = null;
    }
    render();
  }

  /** Starts placing a shop item: the ghost appears near the middle of the view, in the overview. */
  function startPlacing(item) {
    if (!isBuildItem(item)) return false;
    g.item = item;
    g.spot = { ...g.spot, rot: g.spot.rot ?? 0 };
    g.ghostFrom = 'centre';
    g.screen = 'hud';
    const near = nearbySpot((s) => session.checkPlace(item, s), cam.rig.goal.target);
    g.spot = near;
    const c = centreOf(candidateFor(item, near));
    cam.focus(c.x, c.z, BUILD_DIST);
    g.mode = 'place';
    refreshGhost(true);
    render();
    return true;
  }

  function startMoving() {
    const p = selectedPlacement();
    // A part of a joined enclosure stays put until it's split.
    if (!canMove(p) || partsOf(session.state, p).length > 1) return;
    g.spot = { x: p.x, z: p.z, rot: p.rot };
    g.ghostFrom = 'pointer';
    g.mode = 'move';
    refreshGhost(true);
    render();
  }

  const selectedPlacement = () => session.state.placements.find((p) => p.id === g.selected) ?? null;

  // ---- Joining enclosures (PRD §5) --------------------------------------------------------------------------------

  /** Whether an enclosure could ever join another (houses and the aviary can't). */
  const joinable = (p) => p?.kind === 'enclosure' && !isHouse(p) && p.biome !== 'aviary';

  /** The enclosures touching the selected one along a side, valid or not, for the Next key. */
  function joinCandidates() {
    const st = session.state;
    const p = selectedPlacement();
    if (!p) return [];
    return st.placements.filter((q) => q.kind === 'enclosure' && q.joined == null && q !== headOf(st, p) && joinSide(st, p, q).length > 0);
  }

  /** Points Join at a neighbour (or nothing): it shows green when it can join, red when not. */
  function setJoinTarget(id) {
    const st = session.state;
    const t = id == null ? null : headOf(st, st.placements.find((q) => q.id === id) ?? null);
    if (t && g.joinTo === t.id) return;
    g.joinTo = t?.id ?? null;
    g.joinCheck = t ? session.checkJoin(g.selected, t.id) : null;
    view.setJoinTarget(t, !!g.joinCheck?.ok);
    render();
  }

  /** Starts joining the selected enclosure: the first neighbour that can join is picked already. */
  function startJoining() {
    const p = selectedPlacement();
    if (!joinable(p)) return;
    g.mode = 'join';
    g.joinTo = null;
    g.joinCheck = null;
    const list = joinCandidates();
    const first = list.find((q) => session.checkJoin(p.id, q.id).ok) ?? list[0];
    if (first) setJoinTarget(first.id);
    else render();
  }

  function nextJoinTarget() {
    const list = joinCandidates();
    if (!list.length) return;
    const i = list.findIndex((q) => q.id === g.joinTo);
    setJoinTarget(list[(i + 1) % list.length].id);
  }

  function commitJoin() {
    if (!g.joinCheck?.ok) return;
    const r = session.join(g.selected, g.joinTo);
    g.joinTo = null;
    g.joinCheck = null;
    view.setJoinTarget(null);
    if (!r.ok) return select(g.selected);
    flash(strings.t('toast.joined', { place: placeName(ctx(), describe(selectedPlacement())) }), 'check');
    select(r.head);
  }

  function splitSelected() {
    const r = session.split(g.selected);
    if (!r.ok) return flash(reasonText(ctx(), r.reason), 'close');
    flash(strings.t('toast.split', { count: r.parts.length }), 'check');
    select(g.selected);
  }

  function select(id) {
    g.selected = id;
    const p = selectedPlacement();
    view.setSelected(p);
    g.mode = p ? 'select' : 'play';
    render();
  }

  /** The candidate placement at the ghost's spot. */
  function ghostCandidate() {
    if (g.mode === 'place') return candidateFor(g.item, g.spot);
    const p = selectedPlacement();
    return p ? { ...p, ...g.spot } : null;
  }

  /** Re-checks the ghost where it stands; re-renders the bar when the verdict changes. */
  function refreshGhost(force = false) {
    const c = ghostCandidate();
    if (!c) return;
    const check = g.mode === 'place' ? session.checkPlace(g.item, g.spot) : session.checkMove(g.selected, g.spot);
    const changed = force || !g.check || g.check.ok !== check.ok || g.check.reason !== check.reason;
    g.check = check;
    view.setGhost(c, check.ok);
    if (changed) render();
  }

  /** The footprint's size in tiles at a rotation. */
  function footprintSize(rot) {
    const r = footprintRect(g.mode === 'place' ? { ...candidateFor(g.item, g.spot), rot } : { ...selectedPlacement(), rot });
    return { w: r.w, d: r.d };
  }

  /** Moves the ghost so its middle is at a point (metres). Returns whether the spot changed. */
  function ghostTo(px, pz) {
    const { w, d } = footprintSize(g.spot.rot);
    const x = Math.round(px / TILE - w / 2);
    const z = Math.round(pz / TILE - d / 2);
    if (x === g.spot.x && z === g.spot.z) return false;
    g.spot = { ...g.spot, x, z };
    refreshGhost();
    return true;
  }

  function rotateGhost() {
    const c = centreOf(ghostCandidate());
    g.spot = { ...g.spot, rot: /** @type {0|1|2|3} */ ((g.spot.rot + 1) % 4) };
    const { w, d } = footprintSize(g.spot.rot);
    g.spot.x = Math.round(c.x / TILE - w / 2);
    g.spot.z = Math.round(c.z / TILE - d / 2);
    refreshGhost(true);
  }

  /** The nearest spot (spiralling out from a point in metres) that passes `test`, or the point itself. */
  function nearbySpot(test, at) {
    const f = g.item?.kind === 'piece' ? FOOTPRINTS[g.item.id] : null;
    const size = f ? Math.max(f.w, f.d) : g.item ? ENCLOSURE_SIZES[g.item.size] : 6;
    const cx = Math.round(at.x / TILE - size / 2);
    const cz = Math.round(at.z / TILE - size / 2);
    for (let r = 0; r <= 40; r += 2) {
      for (let dz = -r; dz <= r; dz += 2) {
        for (let dx = -r; dx <= r; dx += 2) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const s = { x: cx + dx, z: cz + dz, rot: /** @type {0} */ (0) };
          if (test(s).ok) return s;
        }
      }
    }
    return { x: cx, z: cz, rot: 0 };
  }

  const centreOf = (p) => {
    const r = footprintRect(p);
    return { x: ((r.x0 + r.x1) / 2) * TILE, z: ((r.z0 + r.z1) / 2) * TILE };
  };

  function commitGhost() {
    if (!g.check?.ok) return;
    if (g.mode === 'place') {
      const r = session.place(g.item, g.spot);
      if (!r.ok) return refreshGhost(true);
      const p = r.placement;
      flash(strings.t('toast.built', { place: placeName(ctx(), describe(p)) }), 'check');
      audio.ui('place');
      // Another of the same, if it's affordable; otherwise back to playing.
      setMode('play');
    } else if (g.mode === 'move') {
      const r = session.move(g.selected, g.spot);
      if (!r.ok) return refreshGhost(true);
      flash(strings.t('toast.moved'), 'move');
      select(g.selected);
    }
  }

  const enclosureNumberOf = (id) => {
    const p = session.state.placements.find((q) => q.id === id);
    return session.state.placements.filter((q) => q.kind === 'enclosure' && q.biome === p.biome && q.id <= id).length;
  };
  const describe = (part) => {
    const p = headOf(session.state, part);
    return p.kind === 'enclosure' ? { biome: p.biome, n: enclosureNumberOf(p.id) } : { building: p.kind };
  };

  function startPlots() {
    g.screen = 'hud';
    g.mode = 'plots';
    view.setPlots(plotsModel(session.state));
    const s = session.map.start;
    cam.focus(((s.x0 + s.x1) / 2) * TILE, ((s.z0 + s.z1) / 2 - 12) * TILE, OVERVIEW_VIEW + 60);
    render();
  }

  function toggleOverview() {
    if (cam.overview) cam.followKeeper(NEAR_DIST);
    else cam.setDist(OVERVIEW_VIEW);
    g.badge = null;
    render();
  }

  // ---- Work areas (PRD §9): the sheet over the overview, the area being edited outlined in the world --------------

  /** Outlines the areas in the world when they or the one being edited change. */
  function syncAreas() {
    const on = g.screen === 'areas';
    const list = on ? session.state.areas.map((a) => ({ id: a.id, color: AREA_COLORS[a.color], enclosures: [...a.enclosures] })) : null;
    const key = on ? JSON.stringify([list, g.areaEdit]) : '';
    if (key === g.areasKey) return;
    g.areasKey = key;
    view.setAreas(list, g.areaEdit);
  }

  function leaveAreas() {
    g.areasKey = '';
    view.setAreas(null);
    if (g.areasFromNear && cam.overview) cam.followKeeper(NEAR_DIST);
    g.areasFromNear = false;
  }

  /**
   * Looks at an area's enclosures from above, far enough to see them all. On phones the sheet covers the lower part
   * of the screen, so the view shifts to show them above it.
   */
  function focusArea() {
    const a = editedArea();
    const list = (a?.enclosures ?? []).map((id) => session.state.placements.find((p) => p.id === id)).filter(Boolean).flatMap((p) => partsOf(session.state, p));
    if (!list.length) return;
    const r = list.map(footprintRect).reduce((m, q) => ({ x0: Math.min(m.x0, q.x0), z0: Math.min(m.z0, q.z0), x1: Math.max(m.x1, q.x1), z1: Math.max(m.z1, q.z1) }));
    const dist = THREE.MathUtils.clamp(Math.max(r.x1 - r.x0, r.z1 - r.z0) * TILE * 2.4, 130, OVERVIEW_VIEW + 60);
    const phone = g.layout === 'phone' || g.layout === 'phone-land';
    const shift = phone ? dist * 0.28 : 0;
    const yaw = cam.rig.yaw;
    cam.focus(((r.x0 + r.x1) / 2) * TILE + Math.sin(yaw) * shift, ((r.z0 + r.z1) / 2) * TILE + Math.cos(yaw) * shift, dist);
  }

  /** The area being edited: the one picked, or the first. */
  const editedArea = () => session.state.areas.find((a) => a.id === g.areaEdit) ?? session.state.areas[0] ?? null;

  /** A name for a new area: "Area 1", "Area 2"… the first one not taken. */
  function newAreaName() {
    const names = new Set(session.state.areas.map((a) => a.name));
    for (let n = 1; ; n++) {
      const name = strings.t('area.default', { n });
      if (!names.has(name)) return name;
    }
  }

  // ---- Actions from buttons ---------------------------------------------------------------------------------------

  const actions = {
    speed: (s) => {
      session.setSpeed(Number(s));
      render();
    },
    'skip-night': () => {
      if (session.state.clock.skipNight) session.setSpeed(session.state.clock.speed || 1);
      else session.skipNight();
      render();
    },
    biome: (id) => {
      g.biome = id;
      render();
    },
    build: (size) => startPlacing({ kind: 'enclosure', size, biome: g.biome }),
    /** A facility, decoration or landmark from the shop: build mode places it (refused ones say why). */
    'build-piece': (id) => {
      const p = piecesModel(session.state, g.shopSection, session.holiday);
      const row = [...p.facilities, ...p.decorations, ...p.seasonal, ...p.landmarks].find((x) => x.id === id);
      if (!row || row.locked || row.owned) return flash(strings.t(row?.owned ? 'build.reason.owned' : 'build.reason.level'), 'info');
      startPlacing({ kind: 'piece', id });
    },
    // ---- Staff (PRD §9) ----
    staff: () => show('staff'),
    'staff-tab': (tab) => {
      g.staffTab = tab;
      render();
    },
    hire: (id) => {
      const r = session.hire(id);
      if (r.ok) {
        flash(strings.t('toast.hired', { name: r.staff.name, role: strings.t(`role.${r.staff.role}.one`) }), 'people');
        g.staffTab = 'team';
      } else flash(strings.t(r.reason === 'level' ? 'staff.locked' : 'build.reason.coins', { level: r.level }), 'info');
      render();
    },
    fire: (id) => {
      const r = session.fire(Number(id));
      if (r.ok) flash(strings.t('toast.fired', { name: r.staff.name }), 'people');
      render();
    },
    zone: (id) => {
      g.zoneFor = Number(id);
      show('zones');
    },
    'zone-toggle': (arg) => {
      const m = session.state.staff.find((x) => x.id === g.zoneFor);
      if (!m) return;
      if (arg === 'all') session.setZone(m.id, null);
      else {
        const id = Number(arg);
        const zone = m.zone ?? [];
        session.setZone(m.id, zone.includes(id) ? zone.filter((e) => e !== id) : [...zone, id]);
      }
      render();
    },
    'zone-done': () => {
      g.staffTab = 'team';
      show('staff');
    },
    /** In someone's zone sheet: work in this area (again: back to the whole zoo). */
    'zone-area': (arg) => {
      const m = session.state.staff.find((x) => x.id === g.zoneFor);
      if (!m) return;
      const id = Number(arg);
      session.setArea(m.id, m.area === id ? null : id);
      render();
    },
    areas: () => {
      g.areaEdit = editedArea()?.id ?? null;
      g.areasFromNear = !cam.overview;
      if (!cam.overview) cam.setDist(OVERVIEW_VIEW);
      setMode('play');
      show('areas');
      focusArea();
    },
    'area-pick': (arg) => {
      g.areaEdit = Number(arg);
      render();
      focusArea();
    },
    'area-new': () => {
      const r = session.createArea({ name: newAreaName() });
      if (r.ok) g.areaEdit = r.area.id;
      render();
      /** @type {HTMLInputElement | null} */ (ui.querySelector('#area-name'))?.select();
    },
    'area-color': (arg) => {
      const a = editedArea();
      if (a) session.setAreaColor(a.id, Number(arg));
      render();
    },
    'area-staff': (arg) => {
      const a = editedArea();
      const m = session.state.staff.find((x) => x.id === Number(arg));
      if (!a || !m) return;
      session.setArea(m.id, m.area === a.id ? null : a.id);
      render();
    },
    'area-enclosure': (arg) => {
      const a = editedArea();
      if (a) session.toggleAreaEnclosure(a.id, Number(arg));
      render();
    },
    'area-delete': (arg) => {
      const a = session.state.areas.find((x) => x.id === Number(arg));
      if (!a) return;
      const r = session.deleteArea(a.id);
      if (r.ok) flash(strings.t('toast.areaDeleted', { name: a.name, count: r.moved.length }), 'map');
      g.areaEdit = editedArea()?.id ?? null;
      render();
    },
    'areas-done': () => {
      g.staffTab = 'team';
      show('staff');
    },
    shift: (id) => {
      const m = session.state.staff.find((x) => x.id === Number(id));
      if (!m) return;
      const r = session.setShift(m.id, !m.night);
      if (!r.ok) flash(strings.t(r.reason === 'beds' ? 'staff.noBeds' : 'staff.needsQuarters'), 'moon');
      render();
    },
    plots: () => startPlots(),
    plot: (index) => {
      g.plot = Number(index);
      show('plot');
    },
    'plot-confirm': () => {
      const r = session.buyPlot(g.plot);
      if (r.ok) {
        flash(strings.t('toast.land'), 'map');
        view.setPlots(plotsModel(session.state));
      }
      show('hud');
    },
    stars: (n) => {
      session.addStars(Number(n));
      flash(strings.t('toast.stars', { count: Number(n) }), 'sparkle');
      if (g.mode === 'place') refreshGhost(true);
      show(g.back === 'plot' ? 'plot' : 'hud');
    },
    // ---- Economy and progression ----
    'exchange-step': (d) => {
      g.exchange = Math.max(1, Math.min(session.state.stars, g.exchange + Number(d)));
      render();
    },
    exchange: () => {
      const r = session.exchange(Math.min(g.exchange, session.state.stars));
      if (r.ok) flash(strings.t('toast.exchanged', { coins: num(ctx(), r.coins) }), 'tag');
      g.exchange = Math.max(1, Math.min(g.exchange, session.state.stars));
      render();
    },
    listing: (id) => {
      g.listing = id;
      const l = listingModel(session.state, id, g.animalsFor);
      g.listingPlace = l?.place ?? null;
      show('market');
    },
    'listing-place': (id) => {
      g.listingPlace = Number(id);
      render();
    },
    'buy-animal': () => {
      const l = listingModel(session.state, g.listing, g.listingPlace);
      if (!l || l.place == null) return;
      const r = session.buyAnimal(l.id, l.place);
      if (!r.ok) return flash(strings.t(`market.reason.${r.reason}`), 'info');
      onEvents(r.events);
      flash(strings.t('toast.boughtAnimal', { name: r.animal.name, place: placeText(l.place) }), 'heart');
      g.animalsFor = null;
      show('shop');
    },
    part: (arg) => {
      const [how, id] = arg.split(':');
      g.part = { how, id: Number(id) };
      g.back = g.screen;
      show('part');
    },
    'move-animal': (id) => {
      g.moving = { id: Number(id), place: null };
      show('move-animal');
    },
    'move-place': (id) => {
      if (g.moving) g.moving.place = Number(id);
      render();
    },
    'move-confirm': () => {
      const m = g.moving && moveModel(ctx(), session.state, g.moving.id, g.moving.place);
      if (!m || m.place == null) return;
      const r = session.moveAnimal(m.id, m.place);
      if (!r.ok) return flash(strings.t(`move.reason.${r.reason}`), 'info');
      flash(strings.t('toast.movedAnimal', { name: m.name, place: placeText(m.place) }), 'move');
      g.moving = null;
      openAnimal(m.id);
    },
    'part-confirm': () => {
      const { how, id } = g.part ?? {};
      const a = session.state.animals.find((b) => b.id === id);
      const name = animalName(ctx(), a);
      const r = how === 'sell' ? session.sellAnimal(id) : session.transferAnimal(id);
      if (!r.ok) return flash(strings.t(`part.reason.${r.reason}`), 'info');
      onEvents(r.events);
      flash(how === 'sell' ? strings.t('toast.soldAnimal', { coins: num(ctx(), r.coins) }) : strings.t('toast.transferred', { name, stars: r.stars }), how === 'sell' ? 'sell' : 'heart');
      if (g.animal === id) g.animal = null;
      g.part = null;
      show(g.back === 'shop' ? 'shop' : 'hud');
    },
    'stats-tab': (tab) => {
      g.statsTab = tab;
      render();
    },
    'goals-tab': (tab) => {
      g.goalsTab = tab;
      render();
    },
    prices: (tab) => {
      g.feeStep = session.state.prices.entrance;
      g.priceDraft = { stands: { ...session.state.prices.stands }, tickets: { ...session.state.prices.tickets } };
      g.pricesTab = PRICES_TABS.includes(tab) ? tab : 'entrance';
      g.back = g.screen;
      show('prices');
    },
    'prices-tab': (tab) => {
      g.pricesTab = tab;
      render();
    },
    'set-price': () => {
      for (const which of ['stands', 'tickets']) for (const [kind, step] of Object.entries(g.priceDraft[which])) session.setPrice(step, which, kind);
      const r = session.setPrice(g.feeStep);
      if (r.ok) flash(strings.t('toast.priceSet', { fee: num(ctx(), r.fee) }), 'ticket');
      onEvents(r.events ?? []);
      show(g.back === 'stats' ? 'stats' : 'hud');
    },
    borrow: () => {
      const r = session.borrow(ECONOMY.loanStep);
      if (r.ok) flash(strings.t('toast.borrowed', { amount: num(ctx(), ECONOMY.loanStep) }), 'tag');
      render();
    },
    repay: () => {
      const r = session.repay(Math.min(session.state.loan, Math.max(0, Math.floor(session.state.coins))));
      if (r.ok) flash(strings.t('toast.repaid', { left: num(ctx(), r.loan) }), 'tag');
      render();
    },
    fund: (id) => {
      const r = session.fund(id);
      if (r.ok) {
        flash(strings.t('toast.funded'), 'shield');
        onEvents(r.events);
      } else flash(strings.t(`care.reason.${r.reason === 'locked' ? 'locked' : 'coins'}`), 'info');
      render();
    },
    'upgrade-store': () => {
      const r = session.upgradeStore();
      if (r.ok) flash(strings.t('toast.storeUpgraded', { count: num(ctx(), r.capacity) }), 'storage');
      else flash(strings.t(`care.reason.${r.reason === 'locked' ? 'locked' : r.reason}`), 'info');
      render();
    },
    'shop-food': () => {
      g.shopSection = 'food';
      show('shop');
    },
    'skip-tutorial': () => {
      const events = session.skipTutorial();
      onEvents(events);
      render();
    },
    'tip-ok': () => {
      if (g.tip) session.seeTip(g.tip.id);
      g.tip = null;
      show('hud');
    },
    'levelup-ok': () => {
      g.levelUp = null;
      show('hud');
    },
    'inspection-ok': () => {
      g.inspection = null;
      show('hud');
    },
    ribbon: () => {
      const biome = g.levelUp?.unlocks.find((u) => u.kind === 'biome')?.id;
      g.ribbon = biome ? { biome, species: SPECIES.filter((sp) => sp.biome === biome && isBuilt(sp.id) && speciesLevel(sp.id) <= session.state.level).map((sp) => sp.id) } : null;
      g.levelUp = null;
      show(g.ribbon ? 'ribbon' : 'hud');
    },
    'ribbon-cut': (biome) => {
      g.ribbon = null;
      if (biome) g.biome = biome;
      g.shopSection = 'enclosures';
      show('shop');
    },
    rotate: () => {
      if (g.mode === 'select') startMoving();
      if (g.mode === 'place' || g.mode === 'move') rotateGhost();
    },
    move: () => startMoving(),
    join: () => startJoining(),
    'join-next': () => nextJoinTarget(),
    'join-confirm': () => commitJoin(),
    split: () => splitSelected(),
    sell: () => show('sell'),
    'sell-confirm': () => {
      const r = session.sell(g.selected);
      if (r.ok) flash(strings.t('toast.sold', { coins: num(ctx(), r.refund) }), 'sell');
      g.screen = 'hud';
      setMode('play');
    },
    place: () => commitGhost(),
    cancel: () => (g.mode === 'move' || g.mode === 'join' ? select(g.selected) : (setMode('play'), show('shop'))),
    done: () => setMode('play'),
    back: () => close(),
    turn: (d) => cam.turn(Number(d)),
    overview: () => toggleOverview(),
    save: () => {
      save({ quiet: false });
      show('hud');
    },
    new: () => {
      g.firstZoo = false;
      g.name = DEFAULT_ZOO_NAME;
      show('name');
    },
    'name-idea': () => {
      const input = /** @type {HTMLInputElement} */ (ui.querySelector('#zoo-name'));
      const ideas = Array.from({ length: NAME_IDEAS }, (_, i) => strings.t(`name.zoo.idea.${i + 1}`));
      // A different idea each time, picked from the clock (this is input, not game logic).
      const now = ideas.indexOf(input.value);
      input.value = ideas[(now + 1 + (hashString(String(performance.now())) % (NAME_IDEAS - 1))) % NAME_IDEAS];
      g.name = input.value;
      updateCount();
    },
    'new-zoo': () => {
      const input = /** @type {HTMLInputElement} */ (ui.querySelector('#zoo-name'));
      const name = (input?.value ?? g.name).trim() || DEFAULT_ZOO_NAME;
      // The zoo shown behind the dialog is the one named; a zoo being played is saved before it goes.
      const seed = g.previewing && g.newSeed ? g.newSeed : randomSeed();
      saveCurrent();
      g.firstZoo = false;
      g.screen = 'hud';
      newZoo(seed, name);
    },
    'slot-load': (id) => {
      saveCurrent();
      if (load(Number(id))) show('hud');
      else render();
    },
    'slot-export': (id) => {
      // The zoo being played goes out as it is now, not as the last autosave left it.
      if (Number(id) === slotId) saveCurrent();
      const text = saves.store.exportSlot(Number(id));
      const meta = saves.store.list().find((s) => s.id === Number(id));
      if (text) {
        download(text, `${(meta?.name ?? 'zoo').replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.pawprint.json`);
        flash(strings.t('toast.exported'), 'download');
      }
    },
    'slot-ask': (id) => {
      g.slotConfirm = Number(id);
      render();
    },
    'slot-keep': () => {
      g.slotConfirm = null;
      render();
    },
    'slot-delete': (id) => {
      saves.store.remove(Number(id));
      g.slotConfirm = null;
      render();
    },
    // ---- Animals and care ----
    action: () => {
      // A held action button (or chore prompt) already started (and stopped) its chore.
      if (g.heldAction || performance.now() < g.skipClickUntil) return;
      fromPanel();
      doAction();
    },
    /** The vet with a tranquilliser for a dangerous animal on the loose (PRD §13.2). */
    'call-tranq': (id) => {
      const r = session.callTranquilliser(Number(id));
      if (r.ok) flash(strings.t('vet.called', { count: Math.ceil((r.arrive - session.state.clock.minute) / 60) }), 'cross');
      else flash(strings.t(`vet.reason.${r.reason}`), 'info');
      render();
    },
    'go-alert': (id) => {
      const al = session.alerts.find((a) => a.id === id);
      if (al && al.enclosure != null) travel({ enclosure: al.enclosure, animal: al.animal });
    },
    'go-enclosure': (id) => travel({ enclosure: Number(id) }),
    'go-animal': (id) => travel({ animal: Number(id) }),
    'travel-stop': () => {
      session.stopWalking();
      render();
    },
    'open-animal': (id) => {
      g.badge = null;
      openAnimal(Number(id));
    },
    /** An overview badge: its animal list opens over the enclosure (tap again to close it). */
    badge: (id) => {
      g.badge = g.badge === Number(id) ? null : Number(id);
      render();
    },
    'badge-close': () => {
      g.badge = null;
      render();
    },
    'animal-tab': (tab) => {
      g.animalTab = tab;
      render();
    },
    'open-enclosure': (id) => {
      g.enclosure = Number(id);
      show('enclosure');
    },
    details: () => {
      g.enclosure = g.selected;
      setMode('play');
      show('enclosure');
    },
    care: (arg) => {
      const [kind, id] = arg.split(':');
      const c = session.chores().find((x) => x.kind === kind && x.animal === Number(id));
      if (!c) return travel({ animal: Number(id) });
      startChore(c);
    },
    'call-vet': (id) => {
      const r = session.callVet(Number(id));
      const a = session.state.animals.find((b) => b.id === Number(id));
      if (r.ok) flash(strings.t('vet.called', { count: Math.ceil((r.arrive - session.state.clock.minute) / 60) }), 'cross');
      else flash(strings.t(`vet.reason.${r.reason}`), 'info');
      if (a) render();
    },
    breeding: (id) => {
      const box = /** @type {HTMLInputElement | null} */ (ui.querySelector(`input[data-act="breeding"][data-arg="${id}"]`));
      session.setBreeding(Number(id), !!box?.checked);
      render();
    },
    rename: (id) => {
      const a = session.state.animals.find((b) => b.id === Number(id));
      if (!a) return;
      g.naming = { id: a.id, variant: 'animal', value: a.name ?? suggestName(session.state, `rename:${a.id}`) };
      show('animal-name');
    },
    'animal-name-idea': () => {
      const input = /** @type {HTMLInputElement} */ (ui.querySelector('#animal-name'));
      // Another suggestion each time, picked from the clock (input, not game logic).
      input.value = suggestName(session.state, `idea:${hashString(String(performance.now()))}`);
      g.naming.value = input.value;
    },
    'animal-name-save': () => saveAnimalName(),
    'death-ok': () => {
      g.death = null;
      show('hud');
    },
    remembered: () => show('remembered'),
    'shop-section': (id) => {
      g.shopSection = id;
      render();
    },
    'equip-for': (id) => {
      g.equipFor = Number(id);
      render();
    },
    // Add animals in an enclosure's panel: the market, with that enclosure picked for whatever is bought.
    'shop-animals': (id) => {
      g.animalsFor = Number(id);
      g.shopSection = 'animals';
      show('shop');
    },
    'shop-equipment': (id) => {
      g.equipFor = Number(id);
      g.shopSection = 'equipment';
      show('shop');
    },
    'buy-food': (arg) => {
      const [food, n] = arg.split(':');
      const r = session.buyFood(food, Number(n));
      if (r.ok) flash(strings.t('shop.bought', { count: Number(n), item: strings.t(`food.${food}`) }), 'food');
      else if (r.reason === 'store-full') flash(strings.t('shop.storeFull'), 'storage');
      render();
    },
    'buy-medicine': (id) => {
      const r = session.buyMedicine(id, 1);
      if (r.ok) flash(strings.t('shop.bought', { count: 1, item: strings.t(`medicine.${id}`) }), 'pill');
      render();
    },
    'buy-equipment': (id) => {
      g.equipFor = equipTarget();
      if (g.equipFor == null) return flash(strings.t('shop.equipment.none'), 'info');
      const r = session.addEquipment(g.equipFor, id);
      if (r.ok) flash(strings.t('shop.installed', { item: strings.t(`equipment.${id}`), place: placeText(g.equipFor) }), 'wrench');
      else flash(strings.t(`care.reason.${r.reason}`), 'info');
      render();
    },
    upgrade: (id) => {
      const r = session.upgrade(Number(id));
      if (r.ok) flash(strings.t('shop.upgraded', { place: placeText(Number(id)), level: r.level }), 'sparkle');
      else flash(strings.t(`care.reason.${r.reason}`), 'info');
      render();
    },
    // ---- Zoopedia (PRD §14) ----
    species: (id) => {
      if (g.screen !== 'species') g.zp.back = g.screen === 'zoopedia' ? 'zoopedia' : g.screen === 'photo' ? 'photo' : g.screen === 'animal' ? 'animal' : 'zoopedia';
      g.zp.species = id;
      g.zp.photo = null;
      show('species');
      ui.querySelector('.layer .sheet-body')?.scrollTo(0, 0);
    },
    'zp-tab': (tab) => {
      g.zp.tab = tab === 'owned' ? 'owned' : 'all';
      audio.ui('toggle');
      render();
    },
    'zp-biome': (b) => {
      g.zp.biome = b;
      audio.ui('toggle');
      render();
    },
    'zp-photo': (id) => {
      g.zp.photo = g.zp.photo === Number(id) ? null : Number(id);
      render();
    },
    'zp-market': () => {
      g.shopSection = 'animals';
      show('shop');
    },
    listen: (id) => audio.play(id),
    // ---- Photo mode (PRD §14) ----
    photo: () => {
      if (g.mode !== 'play') setMode('play');
      g.photo.back = g.screen === 'species' ? 'species' : 'hud';
      show('photo');
    },
    'photo-exit': () => close(),
    'photo-turn': (d) => cam.turnBy((Number(d) * Math.PI) / 4),
    'photo-time': () => {
      const i = g.photo.time;
      g.photo.time = i === null ? 0 : i + 1 < PHOTO_TIMES.length ? i + 1 : null;
      audio.ui('toggle');
      render();
    },
    'photo-grid': () => {
      g.photo.grid = !g.photo.grid;
      audio.ui('toggle');
      render();
    },
    'photo-take': () => takeShot(),
    'photo-gallery': () => {
      const last = g.photo.last;
      const species = (last?.kept ? last.species : null) ?? session.state.progress.photos?.at(-1)?.species;
      if (species) actions.species(species);
    },
    'photo-download': (arg) => {
      const pic = photoPicture(arg);
      if (pic) downloadDataUrl(pic.src, pic.name);
    },
    'photo-share': async (arg) => {
      const pic = photoPicture(arg);
      if (!pic) return;
      const how = await sharePicture({ dataUrl: pic.src, filename: pic.name, title: session.state.name });
      if (how === 'downloaded') flash(strings.t('photo.downloaded'), 'download');
    },
    'photo-delete': (id) => {
      const n = Number(id);
      // The picture goes once the zoo without it is saved (a failed save keeps both as they were stored).
      if (deletePhoto(session.state, n) && save().ok && slotId !== null) saves.store.removePhoto(slotId, n);
      g.zp.photo = null;
      render();
    },
    // ---- Settings (PRD §19) ----
    settings: () => {
      g.settingsBack = g.screen === 'hud' ? 'hud' : 'pause';
      show('settings');
    },
    'set-quality': (q) => {
      const s = settings.set({ quality: q });
      const tier = qualityOf(s, env.autoQuality ?? env.quality);
      if (tier !== env.quality) {
        env.quality = tier;
        env.setQuality?.(tier);
        view?.setQuality(tier);
      }
      render();
    },
    'set-mute': () => {
      audio.setVolumes(volumesOf(settings.set({ muted: !settings.get().muted })));
      render();
    },
    'set-language': (lang) => {
      settings.set({ language: lang });
      setLanguage(lang);
    },
    'set-motion': () => {
      const s = settings.set({ reducedMotion: !settings.get().reducedMotion });
      view?.setReduced(!!env.reduced || s.reducedMotion);
      render();
    },
    /** The tutorial runs in a new zoo: naming one starts it. */
    'replay-tutorial': () => {
      save();
      actions.new();
    },
    import: async () => {
      const text = await pickFile();
      if (text === null) return;
      const r = saves.store.importSlot(text, Date.now());
      g.slotError = r.ok ? null : r.error === 'format' ? 'slots.importFormat' : r.error === 'save' ? 'slots.importSave' : 'slots.saveFailed';
      if (r.ok) flash(strings.t('toast.imported'), 'upload');
      render();
    },
  };

  const placeText = (id) => placeName(ctx(), placeOf(session.state, id));

  // ---- Language, photo mode ---------------------------------------------------------------------------------------

  /** Switches the UI language (PRD §19): every text, species name and Zoopedia fact comes from the strings table. */
  function setLanguage(lang) {
    strings = createStrings(lang, undefined, { long: !!env.long });
    if (typeof document !== 'undefined') document.documentElement.lang = lang;
    view?.setLanguage(lang);
    render();
  }

  function enterPhoto() {
    g.mode = 'play';
    g.photo.time = null;
    g.photo.last = null;
    g.photo.toastUntil = 0;
    cam.setFree(true);
  }

  function leavePhoto() {
    for (const k of Object.keys(PHOTO_HELD)) held.delete(k);
    cam.setFree(false);
    g.photo.toastUntil = 0;
  }

  /** The view as it is now, scaled to fit `w`×`h` (cropped to fill), as a JPEG data URL; null without a renderer. */
  function capture(w, h, quality = 0.86) {
    if (!renderer || isLost(renderer)) return null;
    try {
      renderer.render(scene, camera);
      const src = renderer.domElement;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const k = Math.max(w / src.width, h / src.height);
      c.getContext('2d').drawImage(src, (w - src.width * k) / 2, (h - src.height * k) / 2, src.width * k, src.height * k);
      return c.toDataURL('image/jpeg', quality);
    } catch {
      return null;
    }
  }

  /**
   * Takes a photo (PRD §14): its subject is the animal nearest the middle of the frame; the photo goes into the
   * Zoopedia (a small picture kept with the zoo's slot), and its species earns the gold mark. The full-size picture
   * stays for Download and Share until the next one.
   */
  function takeShot() {
    // A moment between shots (each one encodes two pictures and saves the zoo).
    if (performance.now() < (g.photo.nextShot ?? 0)) return;
    g.photo.nextShot = performance.now() + 600;
    // With the WebGL context lost the picture would be black: no photo and no gold mark.
    if (!renderer || isLost(renderer)) return flash(strings.t('photo.lost'), 'info');
    const st = session.state;
    const dir = camera.getWorldDirection(new THREE.Vector3());
    const subject = photoSubject(view.visibleAnimals(), { eye: camera.position, dir, fov: THREE.MathUtils.degToRad(camera.fov), aspect: camera.aspect });
    const full = capture(Math.min(1920, Math.round(canvas.clientWidth * 1.5)) || 1280, Math.min(1200, Math.round(canvas.clientHeight * 1.5)) || 800, 0.9);
    const small = capture(PHOTOS.width, PHOTOS.height, 0.8);
    // Only photos of an animal go into the Zoopedia; any photo can still be downloaded or shared.
    const r = subject ? takePhoto(st, subject.species) : null;
    if (r) {
      // The new picture is written first (one the save doesn't list is pruned on loading); the pictures it pushed out
      // go only once the zoo without them is saved, so a failed save leaves the stored zoo and its pictures in step.
      if (slotId === null) save();
      if (slotId !== null && small && !saves.store.savePhoto(slotId, r.photo.id, small).ok) flash(strings.t('slots.saveFailed'), 'info');
      if (save().ok && slotId !== null) for (const id of r.dropped) saves.store.removePhoto(slotId, id);
    }
    g.photo.last = { id: r?.photo.id ?? Date.now() % 100000, species: subject?.species ?? null, gold: !!r?.gold, kept: !!r, src: full ?? small, small };
    g.photo.toastUntil = performance.now() + 6000;
    g.photo.flashUntil = performance.now() + 400;
    audio.ui('shutter');
    if (r?.gold) audio.ui('chore');
    render();
  }

  /** A photo's picture and file name: `last` (the one just taken, full size) or a Zoopedia photo's id. */
  function photoPicture(arg) {
    const st = session.state;
    const stamp = (minute) => {
      const d = Math.floor(minute / 1440) + 1;
      return `day${d}`;
    };
    const slug = (species) => (species ? speciesName(ctx(), species).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-') : 'zoo');
    if (arg === 'last') {
      const l = g.photo.last;
      return l?.src ? { src: l.src, name: `pawprint-park-${slug(l.species)}-${l.id}.jpg` } : null;
    }
    const id = Number(arg);
    const p = (st.progress.photos ?? []).find((x) => x.id === id);
    const src = p && slotId !== null ? saves.store.photo(slotId, id) : null;
    return src ? { src, name: `pawprint-park-${slug(p.species)}-${stamp(p.minute)}-${id}.jpg` } : null;
  }

  /** The Zoopedia's entries as the player filtered them (tab, biome, search in the player's language). */
  const zpEntries = () => filterEntries(zoopediaOf(session.state), { tab: g.zp.tab, biome: g.zp.biome, query: g.zp.query, name: (id) => speciesName(ctx(), id) });

  function openAnimal(id) {
    if (!session.state.animals.some((a) => a.id === id)) return;
    g.animal = id;
    g.animalTab = 'overview';
    show('animal');
  }

  /** Quick-travel (PRD §4): a fast walk there with the camera following. */
  function travel(to) {
    const len = session.travelTo(to);
    if (len < 0) return flash(strings.t('chore.reason.gone'), 'info');
    g.screen = 'hud';
    if (g.mode !== 'play') setMode('play');
    cam.followKeeper(NEAR_DIST);
    render();
  }

  function startChore(c) {
    const r = session.startChore(c);
    if (!r.ok) flash(choreReason(r.chore ?? null, r.reason), 'info');
    g.screen = 'hud';
    render();
  }

  /** Screens the keeper still walks under, where the action button and E work too (they close the panel first). */
  const ACTION_SCREENS = ['hud', 'animal', 'enclosure', 'alerts', 'travel'];
  /** The action button over a side panel does what E does there: closes the panel, then the chore. */
  function fromPanel() {
    if (g.mode === 'play' && g.screen !== 'hud' && ACTION_SCREENS.includes(g.screen)) show('hud');
  }

  /** The action button, E or Space: the chore in reach. */
  function doAction() {
    if (g.mode !== 'play' || g.screen !== 'hud') return;
    if (session.chore) return;
    const c = session.bestChore();
    if (!c) return flash(strings.t('chore.none'), 'hand');
    startChore(c);
  }

  /** Letting go of the action button stops a chore that must be held (catching an animal, PRD §13.2). */
  function releaseAction() {
    const ch = session.chore;
    if (!ch || !CHORES[ch.chore.kind].hold || ch.t >= ch.seconds) return;
    session.cancelChore();
    flash(strings.t('chore.catch.hold'), CHORES[ch.chore.kind].icon);
  }

  /** A chore's label for the prompt: "Fill the feeder", "Pet Daisy", "Catch Daisy · Hold to catch". */
  function choreLabel(c) {
    const a = c.animal != null ? session.state.animals.find((b) => b.id === c.animal) : null;
    const label = strings.t(c.kind === 'feed' && c.extra ? 'chore.feed.extra' : `chore.${c.kind}`, { name: animalName(ctx(), a) });
    return CHORES[c.kind].hold && c.ok ? `${label} · ${strings.t('chore.catch.hold')}` : label;
  }
  function choreReason(c, reason) {
    if (reason === 'no-food' && c) {
      const p = session.state.placements.find((q) => q.id === c.enclosure);
      const food = p ? Object.keys(dailyNeed(session.state, p)).find((f) => !(session.state.store.food[f] > 0)) : null;
      return strings.t('chore.reason.no-food', { food: food ? strings.t(`food.${food}`) : '' });
    }
    return strings.t(`chore.reason.${reason ?? 'nothing'}`);
  }

  function saveAnimalName() {
    const input = /** @type {HTMLInputElement | null} */ (ui.querySelector('#animal-name'));
    const n = g.naming;
    if (n) session.rename(n.id, input?.value ?? n.value);
    const baby = n?.variant === 'baby';
    g.naming = null;
    if (baby || g.animal == null) show('hud');
    else show('animal');
  }

  /** What happened in the simulation this frame, turned into toasts, hearts, prompts and notices. */
  function onEvents(list) {
    const st = session.state;
    const name = (id) => animalName(ctx(), st.animals.find((a) => a.id === id) ?? st.remembered.find((r) => r.id === id));
    for (const e of list) {
      if (e.type === 'chore') {
        const c = e.chore;
        if (e.result.ok) {
          const short = e.result.short?.length ? ` · ${strings.t('chore.short', { food: strings.t(`food.${e.result.short[0]}`) })}` : '';
          const xp = e.result.xp ? ` · ${strings.t('toast.xp', { xp: e.result.xp })}` : '';
          flash(strings.t(`chore.done.${c.kind}`, { name: name(c.animal) }) + short + xp, CHORES[c.kind].icon);
          audio.ui('chore');
        } else flash(choreReason(c, e.result.reason), 'info');
      } else if (e.type === 'hearts') pop(`animal:${e.animal}`);
      else if (e.type === 'mated') {
        pop(`animal:${e.animal}`);
        pop(`animal:${e.mate}`);
        flash(strings.t('event.mated', { name: name(e.animal), mate: name(e.mate) }), 'hearts');
      } else if (e.type === 'born') {
        const mother = st.animals.find((a) => a.id === e.mother);
        flash(strings.t('event.born', { count: e.babies.length, species: speciesName(ctx(), mother?.species ?? '').toLowerCase() }), 'baby');
        g.nameQueue.push({ id: e.babies[0], mother: mother?.name ?? '' });
      } else if (e.type === 'died') {
        const r = st.remembered.find((x) => x.id === e.animal);
        g.deathQueue.push({ name: name(e.animal), species: e.species, cause: e.cause, ageYears: r ? Math.floor(ageYears(r, r.died)) : 0 });
        if (g.animal === e.animal) g.animal = null;
      } else if (e.type === 'ill') flash(strings.t('event.ill', { name: name(e.animal), illness: strings.t(`illness.${e.illness}`) }), 'cross');
      else if (e.type === 'worse') flash(strings.t('event.worse', { name: name(e.animal), illness: strings.t(`illness.${e.illness}`), severity: strings.t(`severity.${e.severity}`) }), 'cross');
      else if (e.type === 'recovered') flash(strings.t('event.recovered', { name: name(e.animal) }), 'check');
      else if (e.type === 'vet' && (e.by == null || e.cured)) flash(strings.t(e.cured ? 'vet.cured' : 'vet.visit', { name: name(e.animal) }), 'cross');
      // ---- Staff and visitors ----
      else if (e.type === 'incident') flash(strings.t(`event.incident.${e.kind}`, { name: name(e.animal) }), 'info');
      // ---- Events (PRD §13) ----
      else if (e.type === 'escape') flash(e.left ? strings.t('event.escapeLeft', { name: name(e.animal), count: e.left }) : strings.t('event.escape', { name: name(e.animal) }), 'fence');
      else if (e.type === 'caught') {
        const m = (st.staff ?? []).find((x) => x.id === e.staff);
        if (e.by !== 'keeper') flash(strings.t(`event.caught.${e.by}`, { name: name(e.animal), staff: m?.name ?? '' }), 'check');
      } else if (e.type === 'inspector') flash(strings.t('event.inspector'), 'shield');
      else if (e.type === 'inspection') g.inspectionQueue.push(e);
      else if (e.type === 'unpaid') flash(strings.t('toast.unpaid', { count: e.count }), 'info');
      else if (e.type === 'quit') flash(strings.t('toast.quit', { count: e.count, names: e.names.join(', ') }), 'people');
      else if (e.type === 'vandalism') flash(strings.t(`event.vandalism.${e.what ?? e.kind ?? 'fence'}`, { place: placeText(e.enclosure) }), 'fence');
      else if (e.type === 'fence-broke') flash(strings.t('event.fenceBroke', { place: placeText(e.enclosure) }), 'fence');
      else if (e.type === 'fight') flash(strings.t('event.fight', { name: name(e.animal) }), 'cross');
      else if (e.type === 'arrived' && e.animal != null && st.animals.some((a) => a.id === e.animal)) openAnimal(e.animal);
      // ---- Economy and progression ----
      else if (e.type === 'level') g.levelQueue.push(e);
      else if (e.type === 'goal-done') flash(strings.t('toast.goal', { stars: e.stars, xp: num(ctx(), e.xp) }), 'flag');
      else if (e.type === 'achievement') flash(strings.t('toast.achievement', { name: strings.t(`achievement.${e.id}`) }), 'trophy');
      else if (e.type === 'award') flash(strings.t('toast.award', { zoo: st.name, award: strings.t(`award.${e.id}`), grade: strings.t(`award.grade.${e.grade}`), stars: e.stars }), 'trophy');
      else if (e.type === 'happy-star') flash(strings.t('toast.happyStar'), 'sparkle');
      else if (e.type === 'first-birth') flash(strings.t('toast.firstBirth', { species: speciesName(ctx(), e.species).toLowerCase(), stars: e.stars }), 'baby');
      else if (e.type === 'new-species') flash(strings.t('toast.newSpecies', { xp: num(ctx(), e.xp) }), 'sparkle');
      else if (e.type === 'tutorial-step') flash(strings.t('toast.tutorialStep', { step: strings.t(`goal.tutorial.${e.step}`) }), 'check');
      else if (e.type === 'tutorial-done') flash(strings.t(e.how === 'done' ? 'toast.tutorialDone' : 'toast.tutorialSkipped', { coins: num(ctx(), e.coins) }), 'gift');
    }
  }

  /** A new day's heat wave, snow or rain gets a toast once (PRD §13.4). */
  function announceWeather() {
    const day = Math.floor(session.state.clock.minute / 1440);
    if (day === g.weatherDay) return;
    g.weatherDay = day;
    const w = session.weather();
    if (w !== 'sun' && !tutorialActive(session.state)) flash(strings.t(`event.weather.${w}`), w);
  }

  /**
   * Today's real-world holiday (PRD §13.5): the shop's holiday decorations and the visitors' outfits; a toast the first
   * time this holiday comes round each year.
   */
  function setHoliday(h) {
    const id = session.setHoliday(h);
    view?.setHoliday(id);
    const key = holidaySeasonKey(new Date(), id);
    if (id && session.state.flags.holidaySeen !== key) {
      session.state.flags.holidaySeen = key;
      flash(strings.t(`toast.holiday.${id}`), 'gift');
    }
    return id;
  }

  function pop(anchor) {
    g.hearts.push({ anchor, until: performance.now() + 1600 });
    render();
  }

  /** Newborns to name and deaths to note, one at a time, when nothing else is open. */
  function nextNotice() {
    if (g.screen !== 'hud' || g.mode !== 'play') return;
    if (g.deathQueue.length) {
      g.death = g.deathQueue.shift();
      return show('death');
    }
    while (g.nameQueue.length) {
      const b = g.nameQueue.shift();
      const a = session.state.animals.find((x) => x.id === b.id);
      if (!a) continue;
      g.naming = { id: a.id, variant: 'baby', value: a.name ?? '', species: a.species, mother: b.mother };
      return show('animal-name');
    }
    if (g.inspectionQueue.length) {
      g.inspection = g.inspectionQueue.shift();
      return show('inspection');
    }
    if (g.levelQueue.length) {
      // Several level-ups at once show as one card: the last level, all the stars and every unlock.
      const list = g.levelQueue.splice(0);
      g.levelUp = { level: list.at(-1).level, stars: list.reduce((n, e) => n + e.stars, 0), unlocks: list.flatMap((e) => e.unlocks) };
      show('levelup');
      // The level-up fanfare (PRD §16) with the card's confetti.
      audio.fanfare();
      return;
    }
    // One-off tips, when a feature unlocks (not over the tutorial's first steps, nor while the keeper is busy).
    if (!session.chore && !session.travel && !g.previewing && performance.now() > (g.tipAfter ?? 0)) {
      const tip = pendingTip(session.state);
      if (tip) {
        g.tip = tip;
        show('tip');
      }
    }
  }

  ui.addEventListener('click', (e) => {
    const el = /** @type {HTMLElement} */ (e.target).closest('[data-act], [data-go]');
    if (!el || el.hasAttribute('disabled')) return;
    if (el.dataset.act && !el.dataset.go) audio.ui(el.matches('[role=tab], [role=radio], [aria-pressed], input[type=checkbox]') ? 'toggle' : 'click');
    if (el.dataset.act) {
      // Anything bought (coins or stars spent) rings the till.
      const before = session ? session.state.coins + session.state.stars : 0;
      actions[el.dataset.act]?.(el.dataset.arg);
      if (session && session.state.coins + session.state.stars < before) audio.ui('buy');
    } else {
      let to = el.dataset.go;
      if (to === 'stars') {
        g.back = g.screen;
        g.exchange = Math.max(1, Math.min(5, session.state.stars));
      }
      // The HUD's level button opens the goals' achievements.
      if (to === 'levelup') {
        to = 'goals';
        g.goalsTab = 'achievements';
      }
      if (to === 'goals' && el.closest('.goals-head')) g.goalsTab = 'goals';
      show(to);
    }
  });
  const isPriceSlider = (el) => el.id === 'fee-step' || !!el.dataset?.price;
  ui.addEventListener('change', (e) => {
    const el = /** @type {HTMLInputElement} */ (e.target);
    if (el.id === 'area-name') render();
    // A price slider let go of: the whole dialog catches up (the slider keeps the focus).
    else if (g.screen === 'prices' && isPriceSlider(el)) {
      render();
      /** @type {HTMLElement | null} */ (ui.querySelector(`[id="${el.id}"]`))?.focus({ preventScroll: true });
    }
  });
  ui.addEventListener('compositionend', (e) => {
    if (/** @type {HTMLElement} */ (e.target).dataset?.input === 'zp-search') searchZoopedia(/** @type {HTMLInputElement} */ (e.target));
  });
  /** The Zoopedia's grid follows the search as it's typed; the field keeps its focus and caret. */
  function searchZoopedia(el) {
    if (g.zp.query === el.value) return;
    g.zp.query = el.value;
    const caret = [el.selectionStart, el.selectionEnd];
    render();
    const again = /** @type {HTMLInputElement | null} */ (ui.querySelector('[data-input="zp-search"]'));
    again?.focus({ preventScroll: true });
    again?.setSelectionRange(caret[0], caret[1]);
  }
  /**
   * A price slider being dragged: its price, the prediction and the step marks change in place (drawing the dialog
   * anew under the pointer would end the drag); `change` draws it all when it's let go.
   */
  function slidePrice(el) {
    if (el.id === 'fee-step') g.feeStep = Number(el.value);
    else g.priceDraft[el.dataset.price][el.dataset.kind] = Number(el.value);
    const body = ui.querySelector('.layer .prices .tab-body');
    if (!body) return render();
    const tpl = document.createElement('template');
    tpl.innerHTML = pricesDialog({ ...ctx(), data: hudData() }, pricesModel(session.state), g.feeStep, g.priceDraft, g.pricesTab);
    const fresh = tpl.content.querySelector('.prices .tab-body');
    if (fresh) patchInPlace(body, fresh, el);
    else render();
  }
  /**
   * Makes `a` look like `b` (the same markup drawn anew) by changing only the text and attributes that differ; a part
   * whose shape changed is replaced, but never one holding `keep` (the slider being dragged), whose value stays.
   */
  function patchInPlace(a, b, keep) {
    if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) {
      if (!a.contains?.(keep)) a.replaceWith(b.cloneNode(true));
      return;
    }
    if (a.nodeType === Node.TEXT_NODE) {
      if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue;
      return;
    }
    if (a.nodeType !== Node.ELEMENT_NODE) return;
    for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && !(a === keep && name === 'value')) a.removeAttribute(name);
    for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value && !(a === keep && name === 'value')) a.setAttribute(name, value);
    const ak = [...a.childNodes];
    const bk = [...b.childNodes];
    if (ak.length !== bk.length && !a.contains(keep)) {
      a.replaceChildren(...bk.map((n) => n.cloneNode(true)));
      return;
    }
    for (let i = 0; i < Math.min(ak.length, bk.length); i++) patchInPlace(ak[i], bk[i], keep);
  }
  ui.addEventListener('input', (e) => {
    const el = /** @type {HTMLInputElement} */ (e.target);
    if (g.screen === 'prices' && isPriceSlider(el)) return slidePrice(el);
    // An area's name changes as it's typed; the list catches up when the field is left (an empty name is ignored).
    if (el.id === 'area-name' && g.areaEdit != null) session.renameArea(g.areaEdit, el.value);
    if (/** @type {HTMLElement} */ (e.target).id === 'animal-name' && g.naming) g.naming.value = /** @type {HTMLInputElement} */ (e.target).value;
    if (/** @type {HTMLElement} */ (e.target).id === 'zoo-name') {
      g.name = /** @type {HTMLInputElement} */ (e.target).value;
      updateCount();
    }
    const key = el.dataset?.input;
    if (key === 'zp-search') {
      // Not while an input method is composing a character (it would be broken off): compositionend searches.
      if (!/** @type {InputEvent} */ (e).isComposing) searchZoopedia(el);
    } else if (key === 'photo-zoom') {
      const k = Number(el.value) / 100;
      cam.setDist(Math.exp(Math.log(PHOTO_CAM.maxDist) + (Math.log(PHOTO_CAM.minDist) - Math.log(PHOTO_CAM.maxDist)) * k));
    } else if (key === 'photo-tilt') cam.setTilt(PHOTO_CAM.minPitch + (PHOTO_CAM.maxPitch - PHOTO_CAM.minPitch) * (Number(el.value) / 100));
    else if (key === 'set-music' || key === 'set-sound') {
      const v = Number(el.value);
      const now = settings.set(key === 'set-music' ? { music: v } : { sound: v });
      audio.setVolumes(volumesOf(now));
      const out = ui.querySelector(`[data-out="${key}"]`);
      if (out) out.textContent = strings.t('ui.percent', { value: v });
      if (key === 'set-sound') audio.ui('click');
    }
  });
  function updateCount() {
    const el = ui.querySelector('[data-count]');
    if (el) el.textContent = strings.t('name.count', { n: g.name.length, max: NAME_MAX });
  }

  // ---- Rendering the DOM ------------------------------------------------------------------------------------------

  /**
   * The enclosure the shop's Equipment section is for: the one picked (its head, if it has been joined since), else
   * the one the keeper stands in, else the first. Null without an enclosure that takes equipment.
   */
  function equipTarget() {
    const st = session.state;
    const ok = (p) => !!p && p.kind === 'enclosure' && p.joined == null && !isHouse(p);
    const picked = headOf(st, st.placements.find((p) => p.id === g.equipFor) ?? null);
    if (ok(picked)) return picked.id;
    const here = enclosureAt(st, st.keeper.x, st.keeper.z);
    if (ok(here)) return here.id;
    return st.placements.find(ok)?.id ?? null;
  }

  function flash(text, ic, ms = 2600) {
    g.toast = { text, icon: ic };
    g.toastUntil = performance.now() + ms;
    if (ic === 'info') audio.ui('error');
    render();
  }

  /** Picks the layout from the stage's size, as approved in milestone 3. */
  function fitLayout() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    g.layout = w < 600 ? 'phone' : h < 500 ? 'phone-land' : w < 1280 ? 'tablet' : 'desktop';
    g.touch = env.touch === 'on' || (env.touch === 'auto' && (env.isTouchDevice || g.layout !== 'desktop'));
    stage.dataset.layout = g.layout;
    stage.dataset.touch = g.touch ? '1' : '0';
  }

  const hudData = () => ({ zoo: hudModel(session.state), alerts: session.alerts, goals: { active: goalsModel(session.state).active } });
  const DISABLED = [];

  /** The tutorial's pointer: over the sheep's pen, her feeder, the sheep, or a dock button. */
  function tutorialPointer() {
    const t = tutorialTarget(session.state);
    if (!t) return null;
    if (t.kind === 'button') return null;
    const step = tutorialStep(session.state)?.id;
    const label = step === 'clean' ? 'tutorial.hereClean' : { enclosure: 'tutorial.herePen', feeder: 'tutorial.here', animal: 'tutorial.hereSheep' }[t.kind];
    return { anchor: `${t.kind === 'feeder' ? 'feeder' : t.kind}:${t.id}`, label };
  }

  /** The world-anchored bits of play: warning icons, hearts, the chore ring and prompt, the quick-travel banner. */
  function playLayer(c) {
    const st = session.state;
    let out = '';
    const w = warningsOf(st, st.clock.minute, session.alerts);
    const list = [];
    if (cam.overview && g.mode === 'play') {
      // The overview (PRD §17.1): no animal models, a badge per enclosure with its species, count and warnings; tap
      // one for its animals.
      under += overviewBadges(c, badgesModel(st, st.clock.minute, session.alerts), g.badge);
      if (g.badge != null) out += badgePopover(c, badgeListModel(c, st, g.badge, st.clock.minute, session.alerts));
    } else {
      if (!cam.overview) for (const [id, x] of w.animals) list.push({ anchor: `animal:${id}`, ...x });
      for (const [id, xs] of w.enclosures) list.push({ anchor: `enclosure:${id}`, ...xs.sort((a, b) => Number(b.level === 'critical') - Number(a.level === 'critical'))[0] });
      out += floatingWarnings(c, list);
    }
    const now = performance.now();
    g.hearts = g.hearts.filter((h) => h.until > now);
    out += hearts(g.hearts);
    const ch = session.chore;
    if (ch) out += choreRing(c, { progress: ch.t / ch.seconds, chore: CHORES[ch.chore.kind] });
    else if (g.mode === 'play' && !cam.overview && g.screen === 'hud') {
      const best = session.bestChore();
      if (best) out += chorePrompt(c, { ok: best.ok, label: choreLabel(best), reason: best.ok ? '' : choreReason(best, best.reason), icon: CHORES[best.kind].icon });
    }
    const tr = session.travel;
    if (tr) out += travelBanner(c, { place: placeOf(st, tr.enclosure), seconds: session.travelSeconds(routeLength()) });
    return out;
  }

  const routeLength = () => {
    let len = 0;
    let at = session.state.keeper;
    for (const w of session.route) {
      len += Math.hypot(w.x - at.x, w.z - at.z);
      at = w;
    }
    return len;
  };

  /** World-anchored bits drawn under the HUD (the overview's badges), gathered while rendering. */
  let under = '';

  function render() {
    if (!session) return;
    under = '';
    fitLayout();
    const c = { ...ctx(), data: hudData() };
    const st = session.state;
    g.overview = cam.overview;
    const night = isNight(st.clock.minute) || st.clock.skipNight;
    g.skipShown = night ? st.clock.skipNight : null;
    const hudOpts = { disabled: DISABLED, skipNight: g.skipShown };
    let hud = '';
    let layer = '';
    const building = g.mode !== 'play';
    const cams = cameraButtons(c, { overview: g.overview });
    const OVER_HUD = ['hud', 'sell', 'plot', 'stars', 'part', 'tip', 'levelup', 'ribbon', 'inspection', 'move-animal'];
    if (OVER_HUD.includes(g.screen)) {
      if (building) {
        hud = renderHud(c, { parts: 'top', ...hudOpts }) + cams;
        const m = { mode: g.mode, item: g.item, check: g.check };
        if (g.mode === 'place') m.cost = itemCost(st, g.item);
        if (g.mode === 'move' || g.mode === 'select' || g.mode === 'join') {
          const p = selectedPlacement();
          const joined = !!p && partsOf(st, p).length > 1;
          m.place = p ? describe(p) : null;
          m.canMove = canMove(p) && !joined;
          m.canSell = p?.kind === 'enclosure' || isPiece(p?.kind);
          m.details = p?.kind === 'enclosure';
          m.canJoin = joinable(p);
          m.joined = joined;
        }
        if (g.mode === 'join') {
          const t = st.placements.find((q) => q.id === g.joinTo);
          m.target = t ? describe(t) : null;
          m.check = g.joinCheck;
          m.candidates = joinCandidates().length > 0;
        }
        layer = buildScreen(c, m);
        if (g.mode === 'plots') layer += plotTags(c, plotsModel(st));
      } else {
        const full = g.screen === 'hud' || g.screen === 'tip';
        hud = renderHud(c, { parts: full ? 'full' : 'top', ...hudOpts, action: actionFace() }) + (full ? cams : '');
        if (g.overview && g.screen === 'hud') layer = overviewHint(c);
        layer += playLayer(c);
        // The tutorial's panel and pointer (PRD §15.1).
        if (full && tutorialActive(st)) layer += tutorialPanel(c, goalsModel(st), cam.overview ? null : tutorialPointer());
      }
      if (g.screen === 'sell') {
        const info = session.sellInfo(g.selected);
        layer += sellDialog(c, { place: describe(selectedPlacement()), refund: info.refund, reason: info.ok ? null : info.reason });
      } else if (g.screen === 'plot') {
        const m = plotsModel(st).find((p) => p.index === g.plot);
        layer += plotDialog(c, { cost: m?.stars ?? 0, short: m?.short ?? 'not-buyable' });
      } else if (g.screen === 'stars') layer += starsDialog(c, { packs: ECONOMY.starPacks, stars: st.stars, exchange: g.exchange, rate: ECONOMY.starToCoins });
      else if (g.screen === 'part' && g.part) {
        const m = partModel(c, st, g.part.id, g.part.how);
        layer += m ? partDialog(c, m) : '';
      } else if (g.screen === 'tip' && g.tip) layer += tipCard(c, g.tip);
      else if (g.screen === 'move-animal' && g.moving) {
        const m = moveModel(c, st, g.moving.id, g.moving.place);
        layer += m ? moveDialog(c, m) : '';
      }
      else if (g.screen === 'levelup' && g.levelUp) layer += levelUpDialog(c, g.levelUp);
      else if (g.screen === 'ribbon' && g.ribbon) layer += ribbonDialog(c, g.ribbon);
      else if (g.screen === 'inspection' && g.inspection) layer += inspectionDialog(c, g.inspection);
    } else if (g.screen === 'shop') layer = shopScreen(c, shopModel(st, g.biome), g.shopSection, careShopModel(st, equipTarget()), { market: marketModel(st, g.animalsFor), conservation: conservationModel(st), pieces: piecesModel(st, g.shopSection, session.holiday) });
    else if (g.screen === 'market') {
      const l = listingModel(st, g.listing, g.listingPlace);
      layer = l ? marketDialog(c, l) : '';
    } else if (g.screen === 'stats') {
      hud = renderHud(c, { parts: 'top', ...hudOpts });
      layer = statsScreen(c, statsModel(st), g.statsTab);
    } else if (g.screen === 'prices') {
      hud = renderHud(c, { parts: 'top', ...hudOpts });
      layer = pricesDialog(c, pricesModel(st), g.feeStep, g.priceDraft, g.pricesTab);
    } else if (g.screen === 'staff') {
      hud = renderHud(c, { parts: 'top', ...hudOpts });
      layer = staffScreen(c, staffModel(st), g.staffTab);
    } else if (g.screen === 'zones') {
      hud = renderHud(c, { parts: 'top', ...hudOpts });
      const z = zonesModel(st, g.zoneFor);
      layer = z ? zonesSheet(c, z) : '';
    } else if (g.screen === 'areas') {
      hud = renderHud(c, { parts: 'top', ...hudOpts });
      const m = areasModel(st, g.areaEdit);
      g.areaEdit = m.selected?.id ?? null;
      layer = areasSheet(c, m);
    }
    else if (['alerts', 'animal', 'enclosure', 'travel', 'goals'].includes(g.screen)) {
      // Side panels keep the world and its HUD in view (bottom sheets on phones).
      hud = renderHud(c, { parts: 'full', active: g.screen === 'alerts' || g.screen === 'travel' ? g.screen : '', ...hudOpts, action: actionFace() });
      layer = playLayer(c);
      if (g.screen === 'alerts') layer += alertsScreen(c, alertRows(c, session));
      else if (g.screen === 'goals') layer += goalsSheet(c, goalsModel(st), recordsModel(st), g.goalsTab);
      else if (g.screen === 'travel') layer += travelScreen(c, travelRows(session));
      else if (g.screen === 'enclosure') {
        const m = enclosureModel(c, session, g.enclosure);
        layer += m ? enclosureScreen(c, m) : '';
      } else {
        const m = animalModel(c, session, g.animal);
        layer += m ? animalScreen(c, m, g.animalTab) : '';
      }
    } else if (g.screen === 'animal-name') {
      const a = st.animals.find((x) => x.id === g.naming?.id);
      layer = a ? animalNameScreen(c, { variant: g.naming.variant, value: g.naming.value, max: ANIMAL_NAME_MAX, species: a.species, mother: g.naming.mother ?? '' }) : '';
    } else if (g.screen === 'death' && g.death) layer = deathDialog(c, g.death);
    else if (g.screen === 'remembered') {
      layer = rememberedScreen(c, [...st.remembered].reverse().map((r) => ({ name: animalName(c, r), species: r.species, cause: r.cause, daysAgo: Math.floor((st.clock.minute - r.died) / 1440) })));
    }
    else if (g.screen === 'pause') layer = pauseScreen(c, { name: st.name, autosavedAgo: lastSaveMinute === null ? null : Math.round(st.clock.minute - lastSaveMinute), nearlyFull: saves.store.usage().nearlyFull });
    else if (g.screen === 'settings') layer = settingsSheet(c, settings.get(), { auto: env.autoQuality ?? env.quality, version: pkg.version });
    else if (g.screen === 'zoopedia') {
      const all = zoopediaOf(st);
      layer = zoopediaSheet(c, { entries: zpEntries(), totals: zoopediaTotals(all), tab: g.zp.tab, biome: g.zp.biome, query: g.zp.query });
    } else if (g.screen === 'species') {
      const entry = zoopediaOf(st).find((e) => e.id === g.zp.species);
      if (entry) {
        const list = g.zp.back === 'zoopedia' ? zpEntries().map((e) => e.id) : [];
        const i = list.indexOf(entry.id);
        const photos = photosOf(st, entry.id).map((p) => ({ id: p.id, minute: p.minute, src: slotId !== null ? saves.store.photo(slotId, p.id) : null }));
        layer = speciesPage(c, { entry, back: g.zp.back, facts: speciesFacts(entry.id), photos, photo: g.zp.photo, prev: i > 0 ? list[i - 1] : null, next: i >= 0 && i < list.length - 1 ? list[i + 1] : null });
      }
    } else if (g.screen === 'photo') {
      const now = performance.now();
      const pr = st.progress;
      const lastRec = pr.photos?.at(-1);
      const l = g.photo.last;
      layer = photoLayer(c, {
        grid: g.photo.grid,
        zoom: Math.round(100 - ((Math.log(cam.rig.goal.dist) - Math.log(PHOTO_CAM.minDist)) / (Math.log(PHOTO_CAM.maxDist) - Math.log(PHOTO_CAM.minDist))) * 100),
        tilt: Math.round(((cam.rig.pitch - PHOTO_CAM.minPitch) / (PHOTO_CAM.maxPitch - PHOTO_CAM.minPitch)) * 100),
        time: g.photo.time === null ? 'clock' : PHOTO_TIMES[g.photo.time].id,
        goal: goldNeeded(st),
        last: l ? { species: l.species, src: l.small ?? l.src } : lastRec ? { species: lastRec.species, src: slotId !== null ? saves.store.photo(slotId, lastRec.id) : null } : null,
        count: pr.photos?.length ?? 0,
        taken: l && now < g.photo.toastUntil ? { species: l.species, gold: l.gold, src: l.small ?? l.src } : null,
        flash: now < g.photo.flashUntil,
      });
    }
    else if (g.screen === 'slots') {
      const rows = slotRows(saves.store.list(), { now: Date.now(), current: slotId, thumb: (id) => saves.store.thumbnail(id) });
      layer = slotsScreen(c, { slots: rows, usage: saves.store.usage(), confirm: g.slotConfirm, error: g.slotError, canClose: slotId !== null });
    } else if (g.screen === 'controls') {
      hud = renderHud(c, { parts: 'top', ...hudOpts });
      layer = controlsScreen(c, { back: g.controlsBack });
    } else if (g.screen === 'name') layer = nameScreen(c, { value: g.name, max: NAME_MAX, first: g.firstZoo });
    if (g.toast && performance.now() < g.toastUntil) layer += toast(c, g.toast.text, g.toast.icon);
    const hudCls = hud ? (building ? 'top' : g.screen === 'hud' || g.screen === 'tip' ? 'full' : 'top') : 'none';
    // A sheet rendered again for the same screen keeps its scroll (switching things in a long list).
    const scrolled = g.screen === g.renderedScreen ? ui.querySelector('.layer .sheet-body')?.scrollTop ?? 0 : 0;
    const focus = g.screen === g.renderedScreen ? keptFocus() : null;
    ui.innerHTML = `<div class="layer under">${under}</div><div class="hud ${hudCls}">${hud}</div><div class="layer screen-${g.screen} mode-${g.mode}">${layer}</div>`;
    for (const el of [stage, ui]) el.scrollTop = el.scrollLeft = 0;
    if (scrolled) ui.querySelector('.layer .sheet-body')?.scrollTo(0, scrolled);
    if (focus) refocus(focus);
    g.renderedScreen = g.screen;
    syncAreas();
    // The tutorial's button steps light up the dock button to press (the shop for the goat, statistics for the fee).
    const tt = tutorialActive(st) ? tutorialTarget(st) : null;
    if (tt?.kind === 'button') ui.querySelector(`.dock-btn[data-go="${tt.id}"]`)?.classList.add('tutorial-target');
    portraits.fill(renderer, ui);
    g.promptKey = promptKey();
    g.careKey = careKey();
    g.choreKey = session.chore ? 'on' : '';
    g.travelKey = travelKey();
    placeAnchors();
  }

  /**
   * The control with the keyboard focus, to focus again once the UI is drawn anew: how to find it (its selector and
   * which of the matches, else its place among the screen's controls) and a text field's caret. Only a focus the
   * keyboard put there (or a text field's); a button clicked with the mouse lets go of it, as before.
   */
  function keptFocus() {
    const el = /** @type {HTMLElement | null} */ (document.activeElement);
    if (!el || el === document.body || !ui.contains(el)) return null;
    const text = el.matches('input[type=text], input[type=search], textarea');
    if (!text && !focusVisible(el)) return null;
    const selector = focusSelector(el);
    const nth = selector ? [...ui.querySelectorAll(selector)].indexOf(el) : focusables(ui).indexOf(el);
    const input = /** @type {HTMLInputElement} */ (el);
    return { selector, nth, caret: text ? [input.selectionStart, input.selectionEnd] : null };
  }
  function refocus({ selector, nth, caret }) {
    const list = selector ? /** @type {HTMLElement[]} */ ([...ui.querySelectorAll(selector)]) : focusables(ui);
    const el = list[nth] ?? (selector ? list[0] : null);
    if (!el) return;
    el.focus({ preventScroll: true });
    if (caret && caret[0] !== null) /** @type {HTMLInputElement} */ (el).setSelectionRange?.(caret[0], caret[1]);
  }

  /** The action button's face and ring on touch screens. */
  function actionFace() {
    const ch = session.chore;
    if (ch) return { ring: ch.t / ch.seconds, label: CHORES[ch.chore.kind].icon };
    const best = g.mode === 'play' && !cam.overview ? session.bestChore() : null;
    return { ring: -1, label: best?.ok ? CHORES[best.kind].icon : '' };
  }

  /** What the chore prompt would say now; a change re-renders the HUD. */
  function promptKey() {
    if (session.chore || g.mode !== 'play' || cam.overview) return '';
    const b = session.bestChore();
    return b ? `${b.kind}|${b.ok}|${b.reason}|${b.animal}|${b.extra}` : '';
  }
  const careKey = () => {
    const st = session.state;
    const pr = st.progress;
    return `${session.careRev}|${session.rev}|${session.alerts.length}|${st.level}|${Math.floor(st.xp)}|${Math.round(st.reputation)}|${st.tutorial?.done.length ?? 0}|${st.flags.tutorial}|${pr.goalsDone}|${pr.goals.map((x) => x.id).join(',')}`;
  };
  const travelKey = () => (session.travel ? `${session.travel.enclosure}|${Math.ceil(session.travelSeconds(routeLength()))}` : '');

  /** Keeps the HUD's clock, money and speed current without rebuilding it. */
  function updateHud() {
    const st = session.state;
    const night = isNight(st.clock.minute) || st.clock.skipNight;
    if ((night ? st.clock.skipNight : null) !== g.skipShown || cam.overview !== g.overview) return render();
    if (g.toast && performance.now() > g.toastUntil) {
      g.toast = null;
      return render();
    }
    if (g.hearts.length && g.hearts[0].until < performance.now()) return render();
    const panel = ['hud', 'alerts', 'animal', 'enclosure', 'travel', 'goals', 'tip'].includes(g.screen);
    if (panel && (careKey() !== g.careKey || (session.chore ? 'on' : '') !== g.choreKey || promptKey() !== g.promptKey || travelKey() !== g.travelKey)) return render();
    // The chore ring fills in place.
    const ch = session.chore;
    if (ch) {
      const k = Math.min(1, ch.t / ch.seconds);
      ui.querySelectorAll('.ring-fill').forEach((el) => {
        const len = Number(el.getAttribute('stroke-dasharray'));
        el.setAttribute('stroke-dashoffset', (len * (1 - k)).toFixed(1));
      });
    }
    const c = ctx();
    const { date, time } = clockText(c, st.clock.minute);
    const set = (k, v) => {
      const el = ui.querySelector(`[data-hud="${k}"]`);
      if (el && el.textContent !== v) el.textContent = v;
    };
    set('date', date);
    set('time', time);
    set('coins', num(c, st.coins));
    set('stars', num(c, st.stars));
    ui.querySelectorAll('.speed[data-arg]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.arg) === st.clock.speed && !st.clock.skipNight)));
  }

  const projected = new THREE.Vector3();
  /** Puts world-anchored elements over what they point at. */
  function placeAnchors() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    ui.querySelectorAll('[data-anchor]').forEach((el) => {
      const p = view.anchorAt(el.dataset.anchor);
      if (!p) return el.classList.add('hidden-anchor');
      projected.copy(p).project(camera);
      const visible = projected.z < 1 && Math.abs(projected.x) < 1.1 && Math.abs(projected.y) < 1.1;
      el.style.left = `${Math.round((projected.x * 0.5 + 0.5) * w)}px`;
      el.style.top = `${Math.round((-projected.y * 0.5 + 0.5) * h)}px`;
      el.classList.toggle('hidden-anchor', !visible);
    });
  }

  // ---- Input ------------------------------------------------------------------------------------------------------

  const held = new Set();
  const joy = { id: null, x: 0, y: 0, cx: 0, cy: 0, r: 50 };
  const MOVE_KEYS = { w: [0, 1], arrowup: [0, 1], s: [0, -1], arrowdown: [0, -1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0] };

  const typing = (e) => /** @type {HTMLElement} */ (e.target).matches?.('input[type=text], input[type=search]');
  /** Photo mode's held keys: turn (Q/E), tilt (R/F), zoom (+/−). */
  const PHOTO_HELD = { q: 'turn', e: 'turn', r: 'tilt', f: 'tilt', '+': 'zoom', '=': 'zoom', '-': 'zoom', _: 'zoom' };
  /** Screens where the keeper walks by keys (the side panels); in every other dialog the arrows move the focus. */
  const WALK_SCREENS = ['hud', 'alerts', 'animal', 'enclosure', 'travel', 'photo'];

  addEventListener('keydown', (e) => {
    if (!session || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    // Tab stays inside a modal dialog: the HUD behind it can't be reached (Enter there would confirm the dialog).
    if (k === 'tab' && modal()) {
      // The dialog itself where it sits over other controls (a sell dialog over the build bar), else the screen.
      const layer = ui.lastElementChild;
      const boxes = layer ? layer.querySelectorAll('[role=dialog], [role=alertdialog]') : [];
      const list = focusables(boxes.length ? boxes[boxes.length - 1] : layer);
      const next = tabStep(list.length, list.indexOf(/** @type {HTMLElement} */ (document.activeElement)), e.shiftKey);
      if (next >= 0) list[next].focus();
      e.preventDefault();
      return;
    }
    if (typing(e)) {
      if (k === 'enter' && g.screen === 'areas') {
        /** @type {HTMLElement} */ (e.target).blur();
        render();
      } else if (k === 'enter' && g.screen === 'zoopedia') {
        /** @type {HTMLElement} */ (e.target).blur();
        /** @type {HTMLElement | null} */ (ui.querySelector('.sp-card'))?.focus();
      } else if (k === 'enter') actions[g.screen === 'animal-name' ? 'animal-name-save' : 'new-zoo']();
      else if (k === 'escape') close();
      else if (k === 'arrowdown' && g.screen === 'zoopedia') {
        e.preventDefault();
        /** @type {HTMLElement | null} */ (ui.querySelector('.biome-chip, .sp-card'))?.focus();
      }
      return;
    }
    // Photo mode (PRD §14): a free camera by keys; Space or Enter takes the photo, G the grid, T the light.
    if (g.screen === 'photo') {
      if (k in PHOTO_HELD || k in MOVE_KEYS) held.add(k);
      if (k === ' ' || k === 'enter') {
        if (/** @type {HTMLElement} */ (e.target).closest?.('button')) return;
        // One photo per press: holding the key doesn't fire a burst.
        if (!e.repeat) takeShot();
      } else if (k === 'escape' || k === 'c') close();
      else if (k === 'g') actions['photo-grid']();
      else if (k === 't') actions['photo-time']();
      else if (k === 'z') actions['photo-gallery']();
      else if (!(k in PHOTO_HELD) && !(k in MOVE_KEYS)) return;
      e.preventDefault();
      return;
    }
    // Keyboard access to every dialog (PRD §19): the arrows move the focus by screen position, Enter or Space press.
    if (k.startsWith('arrow') && !WALK_SCREENS.includes(g.screen)) {
      if (/** @type {HTMLElement} */ (e.target).matches?.('input[type=range]')) return;
      moveFocus(k.slice(5));
      e.preventDefault();
      return;
    }
    // The price slider takes the arrow keys itself; Enter sets the fee.
    if (/** @type {HTMLElement} */ (e.target).matches?.('input[type=range]') && k.startsWith('arrow')) return;
    if (k in MOVE_KEYS) {
      held.add(k);
      e.preventDefault();
      return;
    }
    const dialog = g.screen !== 'hud';
    // Enter or Space on a focused control presses that control, never the screen's or the mode's default (Cancel stays
    // Cancel, in build mode too). Over the world (the HUD, a side panel) only when the keyboard put the focus there: a
    // button clicked with the mouse keeps the focus, and Space must still do the chore. Enter on a slider sets it.
    const target = /** @type {HTMLElement} */ (e.target);
    const control = target instanceof HTMLElement && ui.contains(target) ? /** @type {HTMLElement | null} */ (target.closest(FOCUSABLE)) : null;
    if ((k === 'enter' || k === ' ') && control && !(k === 'enter' && control.matches('input[type=range]'))) {
      if ((dialog && !WALK_SCREENS.includes(g.screen)) || focusVisible(control)) return;
      control.blur();
    }
    if (k === 'escape') {
      if (g.badge != null && !dialog) actions['badge-close']();
      else if (dialog) close();
      else if (g.mode === 'move' || g.mode === 'join') select(g.selected);
      else if (g.mode !== 'play') actions[g.mode === 'place' ? 'cancel' : 'done']();
      else show('pause');
    } else if (k === 'p' && (g.screen === 'hud' || g.screen === 'pause')) show(g.screen === 'pause' ? 'hud' : 'pause');
    else if (k === 'enter') {
      if (g.screen === 'sell') actions['sell-confirm']();
      else if (g.screen === 'plot') actions['plot-confirm']();
      else if (g.screen === 'prices') actions['set-price']();
      else if (g.screen === 'part') actions['part-confirm']();
      else if (g.screen === 'move-animal') actions['move-confirm']();
      else if (g.screen === 'market') actions['buy-animal']();
      else if (g.screen === 'levelup') actions[g.levelUp?.unlocks.some((u) => u.kind === 'biome') ? 'ribbon' : 'levelup-ok']();
      else if (g.screen === 'ribbon') actions['ribbon-cut'](g.ribbon?.biome);
      else if (g.screen === 'inspection') actions['inspection-ok']();
      else if (g.screen === 'tip') actions['tip-ok']();
      else if (g.screen === 'zones') actions['zone-done']();
      else if (g.screen === 'areas') actions['areas-done']();
      else if (dialog) return;
      else if (g.mode === 'place' || g.mode === 'move') commitGhost();
      else if (g.mode === 'join') commitJoin();
      else if (g.mode === 'select') setMode('play');
      else if (g.mode === 'plots') {
        const tile = { x: Math.floor(cam.rig.goal.target.x / TILE), z: Math.floor(cam.rig.goal.target.z / TILE) };
        const index = plotOfTile(tile.x, tile.z);
        if (buyablePlots(session.state.plots).includes(index)) actions.plot(index);
      } else if (cam.overview) {
        const hit = placementAt(cam.rig.goal.target.x / TILE, cam.rig.goal.target.z / TILE);
        if (hit) select(hit.id);
      } else return;
    } else if (k === 'n' && (g.screen === 'hud' || g.screen === 'alerts')) show(g.screen === 'alerts' ? 'hud' : 'alerts');
    else if (k === 't' && (g.screen === 'hud' || g.screen === 'travel')) show(g.screen === 'travel' ? 'hud' : 'travel');
    else if (k === 'g' && (g.screen === 'hud' || g.screen === 'goals') && g.mode === 'play') show(g.screen === 'goals' ? 'hud' : 'goals');
    else if (k === 'i' && (g.screen === 'hud' || g.screen === 'stats') && g.mode === 'play') show(g.screen === 'stats' ? 'hud' : 'stats');
    else if (k === 'k' && (g.screen === 'hud' || g.screen === 'staff' || g.screen === 'stats') && g.mode === 'play') show(g.screen === 'staff' ? 'hud' : 'staff');
    else if (k === 'z' && ['hud', 'zoopedia', 'species'].includes(g.screen) && g.mode === 'play') show(g.screen === 'hud' ? 'zoopedia' : 'hud');
    else if (k === 'c' && g.screen === 'hud' && g.mode === 'play') actions.photo();
    else if ((k === ' ' || (k === 'e' && g.mode === 'play')) && ACTION_SCREENS.includes(g.screen) && g.mode === 'play') {
      fromPanel();
      doAction();
    } else if (dialog) return;
    else if (k >= '0' && k <= '3') actions.speed(k);
    else if (k === 'f') {
      if (isNight(session.state.clock.minute) || session.state.clock.skipNight) actions['skip-night']();
    } else if (k === 'b') show('shop');
    else if (k === 'q') cam.turn(-1);
    else if (k === 'r') {
      if (g.mode === 'place' || g.mode === 'move' || g.mode === 'select') actions.rotate();
      else cam.turn(1);
    } else if (k === 'e' && g.mode !== 'play') cam.turn(1);
    else if (k === 'm' && g.mode === 'select') startMoving();
    else if (k === 'j' && g.mode === 'select') startJoining();
    else if (k === 'j' && g.mode === 'join') nextJoinTarget();
    else if (k === 'u' && g.mode === 'select' && partsOf(session.state, selectedPlacement()).length > 1) splitSelected();
    else if (k === 'i' && g.mode === 'select' && selectedPlacement()?.kind === 'enclosure') actions.details();
    else if (k === 'x' && g.mode === 'select') show('sell');
    else if (k === 'v' || (k === 'm' && g.mode === 'play')) toggleOverview();
    else if (k === '+' || k === '=') cam.zoomBy(0.8);
    else if (k === '-' || k === '_') cam.zoomBy(1.25);
    else return;
    e.preventDefault();
  });
  /** The controls the keyboard can reach in an element (shown ones only). */
  const focusables = (root) => (root ? /** @type {HTMLElement[]} */ ([...root.querySelectorAll(FOCUSABLE)]).filter((el) => el.offsetParent !== null) : []);
  /** Whether the open screen is a modal dialog (everything but play and the side panels that keep the world in use). */
  const modal = () => g.screen !== 'hud' && !WALK_SCREENS.includes(g.screen) && g.screen !== 'goals';
  /** Whether a focused control shows its focus (the keyboard put it there); true where the browser can't tell. */
  const focusVisible = (el) => {
    try {
      return el.matches(':focus-visible');
    } catch {
      return true;
    }
  };

  /** Moves the keyboard focus to the nearest control in a direction, within the open screen. */
  function moveFocus(dir) {
    const list = /** @type {HTMLElement[]} */ ([...ui.querySelectorAll('.layer button:not([disabled]), .layer input:not([type=hidden]), .layer select, .layer a[href], .layer [tabindex="0"]')]).filter((el) => el.offsetParent !== null);
    if (!list.length) return;
    const rects = list.map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    });
    const from = list.indexOf(/** @type {HTMLElement} */ (document.activeElement));
    const next = spatialStep(rects, from, /** @type {'up' | 'down' | 'left' | 'right'} */ (dir));
    if (next >= 0) {
      list[next].focus();
      list[next].scrollIntoView?.({ block: 'nearest' });
    }
  }
  /** Keys whose character changes with Shift (pressed as one, let go as the other). */
  const PAIRED = { '+': '=', '=': '+', '-': '_', _: '-' };
  addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    held.delete(k);
    if (k in PAIRED) held.delete(PAIRED[k]);
    if (k === 'e' || k === ' ') releaseAction();
  });
  // The touch action button and the chore prompt: a chore that must be held starts when one is pressed and stops when
  // that pointer lets go.
  ui.addEventListener('pointerdown', (e) => {
    if (!/** @type {HTMLElement} */ (e.target).closest('.action, .key-prompt') || g.heldAction || e.button > 0) return;
    const best = g.mode === 'play' && ACTION_SCREENS.includes(g.screen) && !session.chore ? session.bestChore() : null;
    if (!best || !CHORES[best.kind].hold) return;
    g.heldAction = true;
    g.heldPointer = e.pointerId;
    fromPanel();
    doAction();
  });
  /** Lets go of a held action: its click (which may never come, the button being drawn anew) is ignored a moment. */
  const letGoHeld = () => {
    if (!g.heldAction) return;
    g.heldAction = false;
    g.heldPointer = null;
    g.skipClickUntil = performance.now() + 400;
    releaseAction();
  };
  const letGo = (e) => {
    if (g.heldAction && e.pointerId === g.heldPointer) letGoHeld();
  };
  addEventListener('pointerup', letGo);
  addEventListener('pointercancel', letGo);
  // Leaving the window (or the app going to the background) lets go of every key and of a held chore.
  const letGoAll = () => {
    held.clear();
    letGoHeld();
    releaseAction();
  };
  addEventListener('blur', letGoAll);
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => document.hidden && letGoAll());

  // The joystick: drag from its middle; the stick follows the finger and the keeper walks that way.
  ui.addEventListener('pointerdown', (e) => {
    const el = /** @type {HTMLElement} */ (e.target).closest('.joystick');
    if (!el) return;
    const r = el.getBoundingClientRect();
    Object.assign(joy, { id: e.pointerId, cx: r.left + r.width / 2, cy: r.top + r.height / 2, r: r.width / 2, x: 0, y: 0 });
    el.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerId !== joy.id) return;
    let x = (e.clientX - joy.cx) / joy.r;
    let y = (e.clientY - joy.cy) / joy.r;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    joy.x = x;
    joy.y = y;
  });
  const joyEnd = (e) => {
    if (e.pointerId !== joy.id) return;
    Object.assign(joy, { id: null, x: 0, y: 0 });
  };
  addEventListener('pointerup', joyEnd);
  addEventListener('pointercancel', joyEnd);

  // The canvas: tap or click, drag to pan, pinch or wheel to zoom, hover to move the ghost.
  const pointers = new Map();
  let pinch = 0;
  let moved = 0;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  /** The ground point under a screen position, in metres, or null. */
  function groundAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObject(view.terrain.group, true).find((h) => h.object.name !== 'water');
    if (hit) return hit.point;
    // Off the terrain mesh (water, beyond the edge): the plane at the camera's target height.
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -cam.rig.target.y);
    return raycaster.ray.intersectPlane(plane, new THREE.Vector3());
  }

  /** The placement covering a tile, if any. */
  function placementAt(tx, tz) {
    return session.state.placements.find((p) => {
      const r = footprintRect(p);
      return tx >= r.x0 && tx < r.x1 && tz >= r.z0 && tz < r.z1;
    });
  }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = 0;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  /** Where the mouse points on the ground (metres), for the visitors' moods; looked up at most every 100 ms. */
  let hoverAt = null;
  let hoverTime = 0;
  canvas.addEventListener('pointerleave', () => {
    hoverAt = null;
  });
  canvas.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev && e.pointerType === 'mouse' && g.mode === 'play' && g.screen === 'hud' && e.timeStamp - hoverTime > 100) {
      hoverTime = e.timeStamp;
      const p = groundAt(e.clientX, e.clientY);
      hoverAt = p ? { x: p.x, z: p.z } : null;
    }
    if (!prev) {
      // A mouse hovering in build mode carries the ghost.
      if (e.pointerType === 'mouse' && (g.mode === 'place' || g.mode === 'move') && g.screen === 'hud') {
        const p = groundAt(e.clientX, e.clientY);
        if (p) {
          g.ghostFrom = 'pointer';
          ghostTo(p.x, p.z);
        }
      }
      // Joining: the enclosure under the mouse is the one to join (and shows if it can).
      if (e.pointerType === 'mouse' && g.mode === 'join' && g.screen === 'hud') {
        const p = groundAt(e.clientX, e.clientY);
        const hit = p && placementAt(p.x / TILE, p.z / TILE);
        if (hit?.kind === 'enclosure' && headOf(session.state, hit) !== headOf(session.state, selectedPlacement())) setJoinTarget(hit.id);
      }
      return;
    }
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    prev.x = e.clientX;
    prev.y = e.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    if (pointers.size === 1 && moved > 8 && g.screen === 'photo' && (e.buttons & 2 || e.shiftKey)) {
      // Photo mode: the right mouse button (or Shift and drag) turns and tilts the free camera.
      cam.turnBy(dx * 0.006);
      cam.tiltBy(dy * 0.004);
      syncPhotoSliders();
    } else if (pointers.size === 1 && moved > 8) {
      cam.panBy(dx, dy, canvas.clientHeight);
      if (e.pointerType !== 'mouse') g.ghostFrom = 'centre';
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 0 && d > 0) cam.zoomBy(pinch / d);
      pinch = d;
      if (g.screen === 'photo') syncPhotoSliders();
    }
  });
  const release = (e) => {
    const tap = pointers.size === 1 && moved < 8 && e.type === 'pointerup';
    pointers.delete(e.pointerId);
    pinch = 0;
    if (tap) onTap(e.clientX, e.clientY, e.pointerType);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    cam.zoomBy(Math.exp(e.deltaY * 0.0015));
    if (g.screen === 'photo') syncPhotoSliders();
  }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  function onTap(x, y, type) {
    if (['alerts', 'animal', 'enclosure', 'travel'].includes(g.screen)) g.screen = 'hud';
    if (g.screen === 'areas') {
      // Tapping an enclosure puts it into the area being edited or takes it out.
      const at = groundAt(x, y);
      const hit = at && placementAt(at.x / TILE, at.z / TILE);
      if (hit?.kind === 'enclosure' && editedArea()) actions['area-enclosure'](headOf(session.state, hit).id);
      return;
    }
    if (g.screen !== 'hud') return;
    const p = groundAt(x, y);
    if (!p) return;
    const tx = p.x / TILE;
    const tz = p.z / TILE;
    if (g.mode === 'place' || g.mode === 'move') {
      ghostTo(p.x, p.z);
      // A mouse click places; a tap only moves the ghost (the Place button confirms).
      if (type === 'mouse') commitGhost();
      else g.ghostFrom = 'tap';
    } else if (g.mode === 'plots') {
      const index = plotOfTile(Math.floor(tx), Math.floor(tz));
      if (buyablePlots(session.state.plots).includes(index)) actions.plot(index);
    } else if (g.mode === 'join') {
      // A tap picks the neighbour (the Join button confirms); a mouse click joins it when it can.
      const hit = placementAt(tx, tz);
      if (hit?.kind !== 'enclosure' || headOf(session.state, hit) === headOf(session.state, selectedPlacement())) return;
      setJoinTarget(hit.id);
      if (type === 'mouse') commitJoin();
    } else if (cam.overview || g.mode === 'select') {
      const hit = placementAt(tx, tz);
      if (hit) select(hit.id);
      else if (g.mode === 'select') setMode('play');
    } else {
      // An animal under the pointer opens its panel; anywhere else, the keeper walks there.
      const r = canvas.getBoundingClientRect();
      ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const id = view.animalAt(raycaster.ray);
      if (id != null) return openAnimal(id);
      if (session.walkTo(tx, tz)) cam.followKeeper();
    }
  }

  // ---- The frame --------------------------------------------------------------------------------------------------

  const keeperPos = () => {
    const k = session.state.keeper;
    const x = k.x * TILE;
    const z = k.z * TILE;
    return new THREE.Vector3(x, groundY(session.map, x, z), z);
  };

  const paused = () => PAUSING.includes(g.screen) || (FULL_ON_PHONE.includes(g.screen) && (g.layout === 'phone' || g.layout === 'phone-land'));

  /** Photo mode's zoom and tilt sliders follow the keys and the wheel. */
  function syncPhotoSliders() {
    const z = /** @type {HTMLInputElement | null} */ (ui.querySelector('[data-input="photo-zoom"]'));
    const tl = /** @type {HTMLInputElement | null} */ (ui.querySelector('[data-input="photo-tilt"]'));
    if (z) z.value = String(Math.round(100 - ((Math.log(cam.rig.goal.dist) - Math.log(PHOTO_CAM.minDist)) / (Math.log(PHOTO_CAM.maxDist) - Math.log(PHOTO_CAM.minDist))) * 100));
    if (tl) tl.value = String(Math.round(((cam.rig.pitch - PHOTO_CAM.minPitch) / (PHOTO_CAM.maxPitch - PHOTO_CAM.minPitch)) * 100));
  }

  /** How often the animals' calls are checked (seconds), and how far from the keeper a call is still worth playing (metres). */
  const CALL_CHECK = 0.25;
  const CALL_REACH = 70;
  /** Whether an animal calls in the last `span` seconds (calls.js: from a hash of its seed, so each animal has its own rhythm). */
  const callsNow = (a, t, span, night) => callIn(a.species, a.seed ?? a.id, t - span, t, { night }) !== null;
  let callClock = 0;
  const forward = new THREE.Vector3();
  let lastCritical = Infinity;
  /**
   * The audio of a frame (PRD §16): the listener at the keeper, facing the way the camera looks; the day's or the
   * night's music; and the calls of the animals drawn in full (PRD §17.1: sounds only from drawn animals).
   */
  function sound(dt) {
    const k = keeperPos();
    camera.getWorldDirection(forward);
    const fl = Math.hypot(forward.x, forward.z) || 1;
    audio.setListener({ x: k.x, y: k.y + 1.6, z: k.z, fx: forward.x / fl, fz: forward.z / fl });
    const st = session.state;
    audio.music(isNight(st.clock.minute) ? 'night' : 'day');
    // A new critical alert chimes once.
    const critical = session.alerts.filter((a) => a.level === 'critical').length;
    if (critical > lastCritical && !tutorialActive(st)) audio.ui('alert');
    lastCritical = critical;
    callClock += dt;
    if (callClock < CALL_CHECK) return;
    const span = callClock;
    callClock = 0;
    if (cam.overview || paused()) return;
    const audible = new Set(view.audibleAnimals());
    if (!audible.size) return;
    const night = isNight(st.clock.minute);
    for (const a of view.visibleAnimals()) {
      if (!audible.has(a.id) || Math.hypot(a.x - k.x, a.z - k.z) > CALL_REACH) continue;
      const animal = st.animals.find((x) => x.id === a.id);
      if (!animal || !callsNow(animal, g.t, span, night)) continue;
      audio.call(a.species, { x: a.x, y: a.y + a.r, z: a.z, seed: animal.seed ?? animal.id });
    }
  }

  function frame(dt, t) {
    if (!session) return;
    g.t = t;
    // Keys and the joystick, turned by the camera: walk the keeper close up, pan the view in the overview and in
    // build mode.
    let ix = 0;
    let iy = 0;
    for (const k of held) {
      // Photo mode also holds its turn, tilt and zoom keys here.
      if (!(k in MOVE_KEYS)) continue;
      ix += MOVE_KEYS[k][0];
      iy += MOVE_KEYS[k][1];
    }
    if (joy.id !== null) {
      ix += joy.x;
      iy -= joy.y;
    }
    const len = Math.hypot(ix, iy);
    if (len > 1) {
      ix /= len;
      iy /= len;
    }
    // Side panels (alerts, an animal, an enclosure, "Go to") leave the keeper free to walk.
    const walkMode = g.mode === 'play' && !cam.overview && ['hud', 'alerts', 'animal', 'enclosure', 'travel'].includes(g.screen);
    const ax = cam.axes();
    let move;
    if (len > 0.05 && walkMode) {
      move = { x: ax.fx * iy + ax.rx * ix, z: ax.fz * iy + ax.rz * ix };
      cam.followKeeper();
    } else if (len > 0.05 && (g.screen === 'hud' || g.screen === 'photo')) {
      cam.panBy(-ix * (g.screen === 'photo' ? 500 : 900) * dt, iy * (g.screen === 'photo' ? 500 : 900) * dt, canvas.clientHeight);
      if (g.mode === 'place' || g.mode === 'move') g.ghostFrom = 'centre';
    }
    if (g.screen === 'photo') {
      // Photo mode's free camera: Q/E turn, R/F tilt, +/− zoom while held.
      const has = (k) => held.has(k);
      const turn = (has('e') ? 1 : 0) - (has('q') ? 1 : 0);
      const tilt = (has('f') ? 1 : 0) - (has('r') ? 1 : 0);
      const zoom = (has('-') || has('_') ? 1 : 0) - (has('+') || has('=') ? 1 : 0);
      if (turn) cam.turnBy(turn * 1.4 * dt);
      if (tilt) cam.tiltBy(tilt * 0.8 * dt);
      if (zoom) cam.zoomBy(Math.exp(zoom * 1.2 * dt));
      if ((turn || tilt || zoom) && g.t - (g.photo.synced ?? 0) > 0.2) {
        g.photo.synced = g.t;
        syncPhotoSliders();
      }
      if (g.photo.toastUntil && performance.now() > g.photo.toastUntil) {
        g.photo.toastUntil = 0;
        render();
      }
    }
    const out = session.step(dt, { move, paused: paused() });
    if (out.walking && g.mode === 'play' && !cam.overview && g.screen !== 'photo') cam.rig.follow = true;
    if (out.happened.length) onEvents(out.happened);
    announceWeather();
    nextNotice();
    if (out.days.length) save();
    cam.update(dt, keeperPos());
    if ((g.mode === 'place' || g.mode === 'move') && g.ghostFrom === 'centre') ghostTo(cam.rig.goal.target.x, cam.rig.goal.target.z);
    // The animal whose details are open is drawn first (PRD §17.1's priority).
    view.update(camera, cam.rig, t, {
      walking: out.walking,
      dt,
      grid: g.mode === 'place' || g.mode === 'move',
      plotLines: g.mode === 'plots',
      selectedAnimal: ['animal', 'animal-name', 'move-animal', 'part'].includes(g.screen) ? g.animal : null,
      hour: g.screen === 'photo' && g.photo.time !== null ? PHOTO_TIMES[g.photo.time].hour : undefined,
      // Photo mode hides the HUD, and with it the visitors' emotion icons.
      photo: g.screen === 'photo',
      pointer: g.mode === 'play' && g.screen === 'hud' ? hoverAt : null,
    });
    sound(dt);
    updateHud();
    placeAnchors();
    // The joystick's stick follows the finger.
    const stick = /** @type {HTMLElement | null} */ (ui.querySelector('.joystick .stick'));
    if (stick) stick.style.translate = `calc(-50% + ${(joy.x * 34).toFixed(1)}px) calc(-50% + ${(joy.y * 34).toFixed(1)}px)`;
  }

  return {
    frame,
    render,
    setHoliday,
    save,
    newZoo,
    preview,
    load,
    open,
    saves,
    show,
    startPlacing,
    startPlots,
    select,
    setMode,
    commitGhost,
    startJoining,
    setJoinTarget,
    toggleOverview,
    openAnimal,
    travel,
    doAction,
    /** Handles simulation events as the frame does (dev helpers that change the state by hand). */
    events: (list) => onEvents(list),
    /** The buttons' actions, for dev helpers that press them. */
    actions,
    /** Settings, language and audio (PRD §16, §19). */
    settings,
    setLanguage,
    get strings() {
      return strings;
    },
    audio,
    /** Photo mode's shot (dev helpers and screenshots). */
    takeShot,
    capture,
    /** Puts the camera where it is heading straight away (screenshots, loading). */
    snapCamera: () => cam.snap(keeperPos()),
    attach(r) {
      renderer = r;
    },
    /** Starts the game: the last zoo played, or naming a new one over a preview of its world. */
    boot({ seed = null } = {}) {
      const last = seed === null ? saves.lastSlot() : null;
      if (last !== null && load(last)) return;
      g.name = DEFAULT_ZOO_NAME;
      preview(seed ?? randomSeed());
      if (last !== null) {
        // The last zoo didn't load: the slots say so (another can be loaded, imported or started), over a preview.
        g.firstZoo = false;
        show('slots');
        g.slotError = 'slots.importSave';
        render();
        return;
      }
      g.firstZoo = true;
      show('name');
    },
    get g() {
      return g;
    },
    get session() {
      return session;
    },
    get view() {
      return view;
    },
    get cam() {
      return cam;
    },
    get slotId() {
      return slotId;
    },
    /** The save text of the zoo being played (for checking that a reload is identical). */
    snapshot: () => serialize(session.state),
    get isPaused() {
      return paused();
    },
  };
}
