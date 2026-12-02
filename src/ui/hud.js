// The HUD (PRD §15.2), as approved in the UI mockup (milestone 3): resources top left, weather, date, time and speed
// top right, the button dock, the goals, and the touch controls. Pure HTML builders shared by the game and the
// mockup. Elements the game updates in place carry `data-hud` (so the HUD isn't rebuilt every in-game minute).

import { calendarOf } from '../core/time.js';
import { coinIcon, icon, pawIcon, starIcon } from './icons.js';
import { kbd, num, speciesName } from './widgets.js';

/**
 * Game hotkeys shown on the HUD (desktop). The keeper's movement keys (WASD, arrows), E/Space for the action and
 * Q/R for turning the camera are taken.
 */
export const HOTKEYS = { n: 'alerts', b: 'shop', i: 'stats', z: 'zoopedia', escape: 'pause', p: 'pause', t: 'travel', c: 'photo', k: 'staff', g: 'goals', m: 'badges' };
export const keyOf = (screen) => Object.keys(HOTKEYS).find((k) => HOTKEYS[k] === screen && k !== 'escape');

/** The date and time on the HUD clock. */
export function clockText(ctx, minute) {
  const cal = calendarOf(minute);
  return {
    date: ctx.t('calendar.dateShort', { day: cal.day, month: ctx.t(`calendar.monthShort.${cal.month}`) }),
    time: ctx.t('calendar.time', { hour: cal.hour, minute: String(cal.minute).padStart(2, '0') }),
  };
}

/** Reputation as five paws (0–100). */
export const repPaws = (reputation) => Array.from({ length: 5 }, (_, i) => pawIcon(17, Math.max(0, Math.min(1, reputation / 20 - i)), `r${i}`)).join('');

/**
 * The HUD.
 * @param {import('./widgets.js').Ctx} ctx `ctx.data` holds `zoo` (level, xp, xpNext, coins, stars, reputation, minute,
 *   weather, temperature, speed), `alerts` and `goals.active`.
 * @param {{ parts?: 'full' | 'dock' | 'top', active?: string, disabled?: string[], skipNight?: boolean | null,
 *   action?: { ring: number, label: string } }} [o]
 *   `disabled` lists dock buttons whose screens don't exist yet; `skipNight` shows the night fast-forward button
 *   (pressed while it runs); `action` is the action button's chore ring and icon (touch).
 */
export function renderHud(ctx, { parts = 'full', active = '', disabled = [], skipNight = null, action = undefined } = {}) {
  const { zoo, alerts, goals } = ctx.data;
  const xpShare = Math.round((zoo.xp / zoo.xpNext) * 100);
  const { date, time } = clockText(ctx, zoo.minute);
  const speeds = [0, 1, 2, 3]
    .map((s) => `<button type="button" class="speed" data-act="speed" data-arg="${s}" aria-pressed="${s === zoo.speed}" aria-label="${ctx.t(`hud.speed.${s}`)}" title="${ctx.t(`hud.speed.${s}`)}">${s === 0 ? icon('pause', { size: 16 }) : `<span class="chev">${'›'.repeat(s)}</span>`}${kbd(String(s))}</button>`)
    .join('');
  const skip = skipNight === null ? '' : `<button type="button" class="speed skip" data-act="skip-night" data-hud="skip" aria-pressed="${skipNight}" aria-label="${ctx.t('hud.skipNight')}" title="${ctx.t('hud.skipNight')}">${icon('moon', { size: 16 })}${kbd('f')}</button>`;
  const top = `<header class="hud-top">
    <div class="hud-res">
      <button type="button" class="level" data-go="levelup" aria-label="${ctx.t('hud.levelAria', { level: zoo.level, xp: num(ctx, zoo.xp), next: num(ctx, zoo.xpNext) })}">
        <span class="level-num">${zoo.level}</span>
        <span class="xp"><span class="xp-fill" style="width:${xpShare}%"></span></span>
        <span class="xp-text">${ctx.t('hud.xp', { xp: num(ctx, zoo.xp), next: num(ctx, zoo.xpNext) })}</span>
      </button>
      <span class="chip" title="${ctx.t('hud.coins')}">${coinIcon(18)}<b data-hud="coins">${num(ctx, zoo.coins)}</b></span>
      <button type="button" class="chip" data-go="stars" title="${ctx.t('hud.stars')}">${starIcon(18)}<b data-hud="stars">${num(ctx, zoo.stars)}</b><span class="plus">${icon('plus', { size: 14 })}</span></button>
      <span class="chip rep" title="${ctx.t('hud.reputation', { value: zoo.reputation })}"><span class="paws">${repPaws(zoo.reputation)}</span><span class="rep-one">${pawIcon(17, 1, 'one')}<b>${zoo.reputation}</b></span></span>
    </div>
    <div class="hud-time">
      <span class="chip clock" title="${ctx.t(`weather.${zoo.weatherId ?? 'sun'}`)}">${icon(zoo.weather, { size: 18 })}<span>${ctx.t('hud.temperature', { degrees: zoo.temperature })}</span><b data-hud="date">${date}</b><b class="time" data-hud="time">${time}</b></span>
      <span class="speeds" role="group" aria-label="${ctx.t('hud.speed')}">${speeds}${skip}</span>
    </div>
  </header>`;
  if (parts === 'top') return top;
  const warn = alerts.filter((a) => a.level === 'critical').length;
  const dock = `<nav class="hud-dock" aria-label="${ctx.t('hud.menu')}">
    ${[
      ['alerts', 'bell', alerts.length ? `<span class="count ${warn ? 'hot' : ''}">${alerts.length}</span>` : ''],
      ['travel', 'pin', ''],
      ['shop', 'shop', ''],
      ['stats', 'stats', ''],
      ['zoopedia', 'book', ''],
      ['pause', 'menu', ''],
    ]
      .map(([go, ic, extra]) => {
        const label = ctx.t(`hud.${go === 'pause' ? 'menu' : go}`);
        const off = disabled.includes(go);
        return `<button type="button" class="dock-btn" data-go="${go}" aria-pressed="${active === go}" aria-label="${label}"${off ? ` disabled title="${ctx.t('hud.comingSoon')}"` : ''}>${icon(ic, { size: 24 })}${extra}<span class="dock-label">${label}</span>${kbd(keyOf(go) ?? (go === 'pause' ? 'escape' : ''))}</button>`;
      })
      .join('')}
  </nav>`;
  const g = goals.active;
  const goalList = g.length
    ? `<aside class="hud-goals" aria-label="${ctx.t('goals.title')}">
    <button type="button" class="goals-head" data-go="goals">${icon('flag', { size: 16 })}<span>${ctx.t('goals.title')}</span>${kbd('g')}</button>
    ${g.map((x) => goalRow(ctx, x, true)).join('')}
  </aside>`
    : '';
  return `${top}${parts === 'full' ? goalList : ''}${dock}${ctx.touch && (parts === 'full' || parts === 'dock') ? touchControls(ctx, action) : ''}`;
}

/** One goal: its text, progress and (outside the HUD) its reward. */
export function goalRow(ctx, g, compact = false) {
  const [a, b] = g.progress ?? [0, 1];
  const params = { ...g.params };
  if (params.species) params.species = speciesName(ctx, params.species);
  if (params.biome) params.biome = ctx.t(`biome.${params.biome}`);
  if (params.count !== undefined) params.count = num(ctx, params.count);
  return `<div class="goal ${g.done ? 'done' : ''} ${compact ? 'compact' : ''}">
    <span class="goal-check">${g.done ? icon('check', { size: 14 }) : ''}</span>
    <span class="goal-text">${ctx.t(g.key, params)}</span>
    ${b > 1 && !g.done ? `<span class="goal-prog"><span style="width:${Math.round((a / b) * 100)}%"></span></span><span class="goal-num">${num(ctx, a)}/${num(ctx, b)}</span>` : ''}
    ${g.stars && !compact ? `<span class="goal-reward"><span class="money">${starIcon(16)}${num(ctx, g.stars)}</span><span class="xp-chip">${ctx.t('ui.xp', { xp: g.xp })}</span></span>` : ''}
  </div>`;
}

/** The on-screen joystick and action button (PRD §4); `ring` 0–1 draws the chore progress ring on the button. */
export function touchControls(ctx, { ring = -1, label = '' } = {}) {
  const r = 46;
  const c = 2 * Math.PI * r;
  const ringSvg = ring >= 0 ? `<svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="${r}" class="ring-track"/><circle cx="50" cy="50" r="${r}" class="ring-fill" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - ring)).toFixed(1)}"/></svg>` : '';
  return `<div class="joystick" role="img" aria-label="${ctx.t('controls.joystick')}"><span class="stick"></span></div>
  <button type="button" class="action" data-act="action" aria-label="${ctx.t('controls.action')}">${ringSvg}<span class="action-face">${icon(label || 'hand', { size: 30 })}</span></button>`;
}
