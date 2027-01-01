// The game's economy and progression screens (milestone 6), in the approved mockup's markup and classes: the shop's
// Animals and Conservation sections, a market listing, selling and transferring an animal, "Get stars" with the
// exchange, the statistics page, the entrance fee's slider, the goals with achievements and awards, the tutorial
// with its pointer, one-off tips, and the level-up card with its ribbon cutting. Pure HTML builders over view models
// (model.js), so each renders under bun test. Buttons carry `data-act` (src/game/game.js) or `data-go`.

import { ECONOMY } from '../data/economy.js';
import { barChart, hBars, legend, lineChart } from './charts.js';
import { goalRow } from './hud.js';
import { icon, pawIcon, starIcon, warningIcon } from './icons.js';
import { btn, coins, esc, num, placeName, sheet, speciesName, stars } from './widgets.js';

const portrait = (id, { size = 56, silhouette = false } = {}) =>
  `<img class="portrait ${silhouette ? 'silhouette' : ''}" data-portrait="${id}" ${silhouette ? 'data-silhouette="1"' : ''} width="${size}" height="${size}" alt="">`;
const sexMark = (ctx, sex) => `<span class="sex ${sex}" title="${ctx.t(`sex.${sex}`)}">${sex === 'male' ? '♂' : '♀'}</span>`;
const lockTag = (ctx, level) => `<span class="lock">${icon('lock', { size: 14 })}${ctx.t('ui.unlocksAt', { level })}</span>`;
const tile = (label, value) => `<div class="tile"><small>${label}</small><b>${value}</b></div>`;
const signed = (ctx, n) => `${n > 0 ? '+' : ''}${num(ctx, n)}`;

function statBar(ctx, label, value, ic = '') {
  const tone = value < 25 ? 'bad' : value < 50 ? 'low' : 'good';
  return `<div class="stat ${tone}"><span class="stat-label">${ic}${label}</span><span class="stat-track"><span class="stat-fill" style="width:${value}%"></span></span><span class="stat-value">${ctx.t('ui.percent', { value })}</span></div>`;
}

/** Tabs that call an action with their id. */
const tabs = (ctx, act, list, current, labelKey) =>
  `<nav class="tabs" role="tablist">${list.map((id) => `<button type="button" role="tab" class="tab" data-act="${act}" data-arg="${id}" aria-selected="${id === current}">${ctx.t(`${labelKey}.${id}`)}</button>`).join('')}</nav>`;

// ---- The shop ------------------------------------------------------------------------------------------------------

/** The Animals section (PRD §11.5): this week's market, locked silhouettes, and animals born here that can leave. */
export function animalsSection(ctx, m) {
  const item = ({ title, sub = '', art, price, locked = 0, extra = '', act = '', arg = '', cls = '' }) =>
    `<li class="item ${locked ? 'locked' : ''} ${cls}"><button type="button" class="item-btn" ${act ? `data-act="${act}" data-arg="${arg}"` : ''} ${locked || !act ? 'aria-disabled="true"' : ''}>
      <span class="item-art">${art}</span><span class="item-text"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}${extra}</span>
      <span class="item-price">${locked ? lockTag(ctx, locked) : price}</span></button></li>`;
  const listings = m.listings
    .map((l) =>
      item({
        title: `${esc(l.name)} ${sexMark(ctx, l.sex)}`,
        sub: `${speciesName(ctx, l.species)} · ${ctx.t(`stage.${l.stage}`)}`,
        art: portrait(l.species),
        price: l.bought ? `<span class="owned">${icon('check', { size: 14 })}${ctx.t('shop.market.bought')}</span>` : coins(ctx, l.price),
        extra: `<small class="from">${ctx.t('shop.market.from', { zoo: ctx.t(l.from) })}</small>`,
        act: l.bought ? '' : 'listing',
        arg: l.id,
        cls: l.bought ? 'bought' : l.short ? 'short' : '',
      }),
    )
    .join('');
  const locked = m.locked
    .map((x) => item({ title: speciesName(ctx, x.species), sub: ctx.t(x.coming ? 'shop.market.comingSoon' : 'shop.market.locked'), art: portrait(x.species, { silhouette: true }), locked: x.level }))
    .join('');
  const bred = m.bred.length
    ? `<h4>${icon('baby', { size: 16 })}${ctx.t('shop.market.bred')}</h4><ul class="items">${m.bred
        .map(
          (b) => `<li class="item"><div class="item-btn"><span class="item-art">${portrait(b.species, { size: 48 })}</span><span class="item-text"><b>${esc(b.name ?? speciesName(ctx, b.species))} ${sexMark(ctx, b.sex)}</b><small>${speciesName(ctx, b.species)} · ${ctx.t(`stage.${b.stage}`)}</small></span>
          <span class="item-price">${btn(ctx.t('animal.sell'), { icon: 'sell', act: 'part', arg: `sell:${b.id}`, cls: 'small' })}${btn(ctx.t('animal.transfer'), { icon: 'heart', act: 'part', arg: `transfer:${b.id}`, cls: 'small good' })}</span></div></li>`,
        )
        .join('')}</ul>`
    : '';
  const forPlace = m.forPlace ? `<div class="callout">${icon('heart')}<span>${ctx.t('shop.market.for', { place: placeName(ctx, m.forPlace) })}</span></div>` : '';
  return `${forPlace}<p class="hint">${icon('clock', { size: 14 })}${ctx.t('shop.market.refresh', { count: m.refreshDays })}</p><ul class="items grid">${listings}${locked}</ul>${bred}`;
}

/** The Conservation section (PRD §11.9): projects to fund with coins, for reputation. */
export function conservationSection(ctx, m) {
  if (m.locked) return `<div class="callout">${icon('lock')}<span>${ctx.t('shop.conservation.locked', { level: m.locked })}</span></div>`;
  return `<p class="hint">${ctx.t('shop.conservation.hint', { count: m.funded })}</p><ul class="projects">${m.projects
    .map(
      (p) => `<li class="project">${portrait(p.species, { size: 64, silhouette: true })}<div><b>${ctx.t(`project.${p.id}`)}</b><p>${ctx.t(`project.${p.id}.fact`)}</p>
      <small>${p.funded ? ctx.t('shop.conservation.funded', { count: p.funded }) : ctx.t('shop.conservation.new')} · ${ctx.t('shop.conservation.reward')}</small></div>
      ${btn(ctx.t('shop.conservation.fund', { price: num(ctx, m.cost) }), { cls: 'primary', act: 'fund', arg: p.id, disabled: m.short })}</li>`,
    )
    .join('')}</ul>`;
}

/** "Get stars" (PRD §11.6): the free packs, and the one-way exchange to coins (economy.md §4.3). */
export function starsDialog(ctx, { packs, stars: have, exchange, rate }) {
  const n = Math.max(0, Math.min(exchange, have));
  const list = packs
    .map((p, i) => `<li><button type="button" class="pack p${i}" data-act="stars" data-arg="${p}"><span class="pack-stars">${starIcon(i === 2 ? 48 : i ? 40 : 32)}</span><b>${ctx.t('stars.pack', { count: num(ctx, p) })}</b><span class="pack-name">${ctx.t(`stars.pack.${i}`)}</span><span class="btn primary">${ctx.t('stars.free.button')}</span></button></li>`)
    .join('');
  const body = `<div class="callout">${icon('info')}<span>${ctx.t('stars.free')}</span></div><ul class="packs">${list}</ul>
  <h4>${ctx.t('stars.exchange')}</h4>
  <div class="exchange"><span>${stars(ctx, 1)} = ${coins(ctx, rate)}</span><span class="stepper">${btn(ctx.t('ui.less'), { icon: 'minus', iconOnly: true, cls: 'round small', act: 'exchange-step', arg: -1, disabled: n <= 1 })}<b>${stars(ctx, n)}</b>${btn(ctx.t('ui.more'), { icon: 'plus', iconOnly: true, cls: 'round small', act: 'exchange-step', arg: 1, disabled: n >= have })}</span>${btn(ctx.t('stars.exchange.button', { coins: num(ctx, n * rate) }), { cls: 'primary', act: 'exchange', disabled: n < 1 })}</div>
  <p class="hint">${ctx.t('stars.exchange.oneWay')}</p>`;
  return `<div class="modal-back"></div>${sheet(ctx, { title: ctx.t('stars.title'), cls: 'center stars-dialog', icon: starIcon(24), body })}`;
}

// ---- A market listing, and an animal leaving --------------------------------------------------------------------------

const FIT_TONE = { good: 'good', biome: 'low', never: 'bad', house: 'bad' };

/** The enclosures an animal could go into, each with how well it fits; `act` picks one. */
function placeList(ctx, places, picked, act) {
  return places.length
    ? places
        .map((p) => {
          const why = p.fit === 'never' ? ctx.t('market.fit.never', { species: speciesName(ctx, p.with) }) : ctx.t(`market.fit.${p.fit}`);
          const off = p.fit === 'never' || p.fit === 'house';
          return `<li><button type="button" class="place" data-act="${act}" data-arg="${p.id}" aria-pressed="${p.id === picked}" ${off ? 'disabled' : ''}>${p.species ? portrait(p.species, { size: 32 }) : `<span class="swatch b-${p.biome}"></span>`}<span>${placeName(ctx, p.place)}</span><small class="${FIT_TONE[p.fit]}">${off ? warningIcon('escape', 'critical', { size: 18 }) : ''}${why}</small></button></li>`;
        })
        .join('')
    : `<li><p class="hint">${ctx.t('market.noPlace')}</p></li>`;
}

/** Moving an animal to another enclosure (the details panel's Move). */
export function moveDialog(ctx, m) {
  return `<div class="modal-back"></div>${sheet(ctx, {
    title: ctx.t('move.title', { name: esc(m.name) }),
    cls: 'center market',
    icon: icon('move'),
    close: 'animal',
    body: `<p class="hint">${ctx.t('move.hint')}</p><ul class="places">${placeList(ctx, m.places, m.place, 'move-place')}</ul>`,
    footer: `${btn(ctx.t('ui.cancel'), { act: 'back', key: 'escape' })}${btn(ctx.t('move.confirm'), { cls: 'primary', icon: 'move', act: 'move-confirm', key: 'enter', disabled: m.place == null })}`,
  })}`;
}

/** One listing, opened from the shop (PRD §11.5, §11.7): the animal, and which enclosure it goes into. */
export function marketDialog(ctx, l) {
  const places = placeList(ctx, l.places, l.place, 'listing-place');
  const body = `<div class="listing">
    <div class="listing-art">${portrait(l.species, { size: 160 })}</div>
    <div class="listing-info">
      <h3>${esc(l.name)} ${sexMark(ctx, l.sex)}</h3>
      <div class="sub">${speciesName(ctx, l.species)} · ${ctx.t(`stage.${l.stage}`)} · ${ctx.t('animal.age', { count: Math.floor(l.years) })}</div>
      ${statBar(ctx, ctx.t('stat.health'), l.health, icon('cross', { size: 16 }))}
      <div class="chips">${l.traits.map((t) => `<span class="trait">${ctx.t(`trait.${t}`)}</span>`).join('')}</div>
      <dl class="facts">
        <dt>${ctx.t('market.from')}</dt><dd>${ctx.t(l.from)}</dd>
        <dt>${ctx.t('market.bloodline')}</dt><dd class="good">${ctx.t(l.newBloodline ? 'market.newBloodline' : 'market.knownBloodline')}</dd>
        <dt>${ctx.t('market.needs')}</dt><dd>${ctx.t(`biome.${l.biome}`)} · ${ctx.t('market.group', { min: l.group[0], max: l.group[1] })}</dd>
        <dt>${ctx.t('market.space')}</dt><dd>${ctx.t('market.tiles', { count: l.space })}</dd>
      </dl>
    </div>
  </div>
  <h4>${ctx.t('market.where')}</h4><ul class="places">${places}</ul>`;
  return `<div class="modal-back"></div>${sheet(ctx, {
    title: ctx.t('market.title'),
    cls: 'center market',
    back: 'shop',
    body,
    footer: `<span class="price-big">${coins(ctx, l.price)}</span>${l.short ? `<small class="short-of">${ctx.t('build.reason.coins')}</small>` : ''}${btn(ctx.t('market.buy'), { cls: 'primary', icon: 'check', act: 'buy-animal', key: 'enter', disabled: l.place == null || l.short })}`,
  })}`;
}

/** Selling or transferring an animal (PRD §11.7): what it brings, or why it can't leave yet. */
export function partDialog(ctx, m) {
  const sell = m.how === 'sell';
  const title = ctx.t(sell ? 'part.sell.title' : 'part.transfer.title', { name: esc(m.name) });
  const gain = sell ? `<p class="refund">${ctx.t('part.sell.gain')} ${coins(ctx, m.price)}</p>` : `<p class="refund">${ctx.t('part.transfer.gain')} ${stars(ctx, m.stars)} <span class="money">${pawIcon(16, 1, 'part')}+${m.rep}</span></p>`;
  const body = m.ok ? `<p>${ctx.t(sell ? 'part.sell.body' : 'part.transfer.body', { name: esc(m.name) })}</p>${gain}` : `<p>${ctx.t(`part.reason.${m.reason}`)}</p>`;
  return `<div class="modal-back"></div><section class="dialog" role="alertdialog" aria-label="${title}"><h2>${title}</h2>${portrait(m.species, { size: 72 })}${body}
    <div class="dialog-actions">${btn(ctx.t('ui.cancel'), { act: 'back', key: 'escape' })}${m.ok ? btn(ctx.t(sell ? 'part.sell.confirm' : 'part.transfer.confirm'), { cls: sell ? 'bad' : 'primary', act: 'part-confirm', icon: sell ? 'sell' : 'heart', key: 'enter' }) : ''}</div></section>`;
}

// ---- Statistics (PRD §11.8) --------------------------------------------------------------------------------------------

export const STATS_TABS = ['money', 'visitors', 'reputation', 'staff', 'food', 'welfare'];

/** The statistics page: money, visitors, reputation, staff workload, food stock, animal welfare. */
export function statsScreen(ctx, m, tab = 'money') {
  const t = STATS_TABS.includes(tab) ? tab : 'money';
  const monthLabels = m.months.map((x) => ctx.t(`calendar.monthShort.${x.month}`));
  let body = '';
  if (t === 'money') {
    const now = m.months.at(-1);
    const names = [ctx.t('stats.income'), ctx.t('stats.expenses')];
    const profit = now.in - now.out;
    const cats = (o, kind) => {
      const rows = Object.entries(o).filter(([, v]) => v > 0);
      const top = Math.max(1, ...rows.map(([, v]) => v));
      return rows.length ? hBars(rows.sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: ctx.t(`money.${kind}.${k}`), value: (v / top) * 100, text: num(ctx, Math.round(v)) }))) : `<p class="hint">${ctx.t('stats.nothingYet')}</p>`;
    };
    body = `<div class="tiles">${tile(names[0], coins(ctx, Math.round(now.in)))}${tile(names[1], coins(ctx, Math.round(now.out)))}${tile(ctx.t('stats.profit'), `<span class="${profit < 0 ? 'bad' : 'good'}">${signed(ctx, Math.round(profit))}</span>`)}</div>
    <h4>${ctx.t('stats.last12')}</h4>${legend(names)}${barChart(ctx, m.months.map((x) => [Math.round(x.in), Math.round(x.out)]), { labels: monthLabels, names })}
    <div class="two"><div><h4>${ctx.t('stats.incomeBy')}</h4>${cats(now.income, 'income')}</div><div><h4>${ctx.t('stats.expensesBy')}</h4>${cats(now.expenses, 'expense')}</div></div>
    <div class="callout">${icon('ticket')}<span>${ctx.t('stats.fee', { fee: num(ctx, Math.max(1, Math.round(m.fee.fair * ECONOMY.priceSteps[m.fee.step].price))), step: ctx.t(`price.step.${m.fee.step}`) })}</span>${btn(ctx.t('stats.setPrices'), { cls: 'small primary', act: 'prices', key: '' })}</div>
    <div class="callout">${icon('info')}<span>${ctx.t('stats.loan', { amount: num(ctx, m.loan.amount), limit: num(ctx, m.loan.limit) })}</span>${btn(ctx.t('stats.borrowAmount', { amount: num(ctx, m.loan.step) }), { cls: 'small', act: 'borrow', disabled: m.loan.amount + m.loan.step > m.loan.limit })}${m.loan.amount ? btn(ctx.t('stats.repay'), { cls: 'small', act: 'repay', disabled: m.coins <= 0 }) : ''}</div>`;
  } else if (t === 'visitors') {
    const days = m.days;
    const vis = days.map((d) => d.visitors);
    const done = days.filter((d) => !d.today);
    const week = done.slice(-7);
    const avg = week.length ? Math.round(week.reduce((a, d) => a + d.visitors, 0) / week.length) : 0;
    const happy = done.at(-1)?.happiness ?? null;
    const v = m.visitors;
    body = `<div class="tiles">${tile(ctx.t('stats.visitorsWeek'), num(ctx, avg))}${tile(ctx.t('stats.visitorHappiness'), happy == null ? ctx.t('ui.percent', { value: v.happiness }) : ctx.t('ui.percent', { value: happy }))}${tile(ctx.t('stats.inPark'), num(ctx, v.inPark))}</div>
    <h4>${ctx.t('stats.visitorsPerDay')}</h4>${vis.length > 1 ? lineChart(ctx, [vis], { labels: days.map((d, i) => (d.today ? ctx.t('stats.today') : ctx.t('stats.dayN', { n: i + 1 }))), names: [ctx.t('stats.visitors')] }) : `<p class="hint">${ctx.t('stats.nothingYet')}</p>`}
    <h4>${ctx.t('stats.visitorNeeds')}</h4>${hBars(Object.entries(v.needs).map(([id, value]) => ({ label: ctx.t(`visitorNeed.${id}`), value, text: ctx.t('ui.percent', { value }), tone: value < 50 ? 'bad' : value < 70 ? 'low' : 'good', note: value < 70 ? ctx.t(`visitorNeed.${id}.fix`) : '' })))}
    ${v.litter >= 3 ? `<div class="callout warn">${icon('trash')}<span>${ctx.t('stats.litter', { points: v.litter })}</span></div>` : ''}
    ${v.fear ? `<div class="callout bad">${warningIcon('escape', 'critical', { size: 22 })}<span>${ctx.t('stats.escape', { points: v.fear })}</span></div>` : ''}
    ${v.landmarks || v.decorations ? `<div class="callout good">${icon('trophy')}<span>${ctx.t('stats.sights', { points: v.landmarks + v.decorations })}</span></div>` : ''}
    <p class="hint">${icon('info', { size: 14 })}${ctx.t('stats.visitorsHint')}</p>`;
  } else if (t === 'reputation') {
    const rep = m.months.map((x) => x.reputation ?? m.reputation);
    body = `<div class="tiles">${tile(ctx.t('hud.reputationShort'), `${m.reputation}<small>/100</small>`)}${tile(ctx.t('stats.repTarget'), `${m.target}<small>/100</small>`)}</div>
    <h4>${ctx.t('stats.last12')}</h4>${rep.length > 1 ? lineChart(ctx, [rep], { labels: monthLabels, names: [ctx.t('hud.reputationShort')], max: 100 }) : `<p class="hint">${ctx.t('stats.nothingYet')}</p>`}
    <h4>${ctx.t('stats.repDrivers')}</h4>${hBars(m.drivers.map((d) => ({ label: ctx.t(`repDriver.${d.id}`), value: d.value, text: ctx.t('ui.percent', { value: d.value }), tone: d.value < 60 ? 'low' : '' })))}`;
  } else if (t === 'staff') {
    // Workload against capacity per role, with the hint (PRD §9): the bar fills to 150%.
    body = `<p class="hint">${ctx.t('stats.workloadHint')}</p>${hBars(
      m.workload.map((w) => {
        const pct = w.capacity ? Math.round((w.work / w.capacity) * 100) : 0;
        const work = w.unit ? ctx.t(`stats.work.${w.unit}`, { count: w.work }) : ctx.t('stats.workPoints', { count: w.work });
        return {
          label: `${ctx.t(`role.${w.role}.plural`)} <small>${ctx.t('stats.staffCount', { count: w.staff })}</small>`,
          value: w.capacity ? Math.min(100, (pct / 150) * 100) : 100,
          text: w.capacity ? ctx.t('stats.workload', { percent: pct }) : ctx.t('stats.noStaff'),
          tone: !w.capacity ? (w.work ? 'low' : 'good') : pct > 100 ? 'bad' : pct > 85 ? 'low' : 'good',
          note: `${work} · ${
            !w.unlocked ? ctx.t('ui.unlocksAt', { level: ECONOMY.staffUnlock[w.role] }) : w.hire ? ctx.t('stats.hireHint', { count: w.hire, role: ctx.t(`role.${w.role}.${w.hire > 1 ? 'plural' : 'one'}`) }) : w.capacity ? ctx.t('stats.coping') : w.work ? ctx.t('stats.keeperDoes') : ctx.t('stats.coping')
          }`,
        };
      }),
    )}${btn(ctx.t('staff.hire'), { icon: 'people', act: 'staff', cls: 'primary', key: 'k' })}`;
  } else if (t === 'food') {
    body = `<p class="hint">${ctx.t('stats.foodHint')} ${ctx.t('shop.food.storehouse', { used: num(ctx, m.store.used), count: num(ctx, m.store.capacity) })}</p>${
      m.food.length
        ? hBars(
            m.food.map((f) => {
              const days = Math.floor(f.stock / f.perDay);
              return { label: ctx.t(`food.${f.id}`), value: Math.min(100, (days / 10) * 100), text: ctx.t('stats.daysLeft', { count: days }), tone: days < 2 ? 'bad' : days < 4 ? 'low' : 'good' };
            }),
          )
        : `<p class="hint">${ctx.t('stats.nothingYet')}</p>`
    }${btn(ctx.t('stats.buyFood'), { icon: 'shop', act: 'shop-food' })}`;
  } else {
    const w = m.welfare;
    const total = w.happy + w.ok + w.unhappy;
    body = `<div class="tiles">${tile(ctx.t('stats.animals'), num(ctx, total))}${tile(ctx.t('welfare.sick'), num(ctx, w.sick))}${tile(ctx.t('welfare.pregnant'), num(ctx, w.pregnant))}</div>
    <h4>${ctx.t('stats.happinessSpread')}</h4>
    <div class="stack" role="img">${['happy', 'ok', 'unhappy'].map((k, i) => `<span class="seg s${i}" style="flex:${w[k]}" title="${ctx.t(`welfare.${k}`)}: ${w[k]}"></span>`).join('')}</div>
    <div class="chart-legend">${['happy', 'ok', 'unhappy'].map((k, i) => `<span><i class="s${i}"></i>${ctx.t(`welfare.${k}`)} <b>${w[k]}</b></span>`).join('')}</div>
    <div class="callout good">${starIcon(18)}<span>${ctx.t('stats.happyStar')}</span></div>`;
  }
  return sheet(ctx, { title: ctx.t('hud.stats'), cls: 'full stats', icon: icon('stats'), body: `${tabs(ctx, 'stats-tab', STATS_TABS, t, 'stats.tab')}<div class="tab-body">${body}</div>` });
}

export const PRICES_TABS = ['entrance', 'stands', 'rides'];
const STAND_ICONS = { drinks: 'water', coffee: 'food', 'ice-cream': 'snow', hotdog: 'food', restaurant: 'food', souvenir: 'gift' };

/**
 * One stand type's or attraction's slider with its prediction: the price at the step shown, about how many buy or
 * ride a day, the change against today's step, and (stands) the happiness it makes.
 */
function kindSlider(ctx, which, row, step) {
  const x = row.steps[step];
  const id = `${which === 'stands' ? 'stand' : 'ticket'}-${row.kind}`;
  const name = ctx.t(`facility.${row.kind}`);
  const change = x.change === 0 ? '' : ` · ${ctx.t(x.change > 0 ? 'price.moreOf' : 'price.fewerOf', { percent: Math.abs(x.change) })}`;
  const happy = x.happiness ? ` · ${ctx.t('price.happiness', { change: signed(ctx, x.happiness) })}` : '';
  return `<li class="kind-price">
    <label class="slider price-slider">${icon(which === 'stands' ? STAND_ICONS[row.kind] ?? 'food' : 'sparkle', { size: 18 })}<span>${name}</span><input type="range" id="${id}" data-price="${which}" data-kind="${row.kind}" min="0" max="4" step="1" value="${step}" aria-valuetext="${ctx.t(`price.step.${step}`)}, ${coins(ctx, x.price).replace(/<[^>]+>/g, '')}"><b>${coins(ctx, x.price)}</b></label>
    <small class="${x.change < 0 ? 'warn' : x.change > 0 ? 'good' : ''}" data-predict="${id}">${ctx.t(`price.step.${step}`)} · ${ctx.t(which === 'stands' ? 'price.buyers' : 'price.riders', { count: num(ctx, x.perDay) })}${change}${happy}</small>
  </li>`;
}

/**
 * Prices (PRD §11.2), on three tabs: the entrance fee on a 5-step slider (touch, mouse and the arrow keys) with a
 * live prediction of how the visitor numbers change; a slider per stand type built; and one per attraction built,
 * for its tickets. The steps shown are `step` and `draft` (not yet set); Set makes them the prices.
 * @param {{ stands?: Record<string, number>, tickets?: Record<string, number> }} draft
 */
export function pricesDialog(ctx, m, step, draft = {}, tab = 'entrance') {
  const t = PRICES_TABS.includes(tab) ? tab : 'entrance';
  let body;
  if (t === 'entrance') {
    const s = m.steps[step];
    const rows = m.steps
      .map((x) => `<li class="${x.step === step ? 'now' : ''}"><span>${ctx.t(`price.step.${x.step}`)}</span><b>${coins(ctx, x.fee)}</b><small>${ctx.t('price.visitors', { count: num(ctx, x.visitors) })}</small></li>`)
      .join('');
    const change = s.change === 0 ? ctx.t('price.same') : ctx.t(s.change > 0 ? 'price.more' : 'price.fewer', { percent: Math.abs(s.change) });
    const neglect = m.neglect?.length ? ` ${ctx.t('price.neglect', { reasons: m.neglect.map((r) => ctx.t(`price.neglect.${r.id}`)).join(', ') })}` : '';
    body = `<p class="hint">${ctx.t('price.hint', { fair: num(ctx, m.fair) })}${neglect}</p>
  <label class="slider price-slider">${icon('ticket', { size: 18 })}<span>${ctx.t('price.entrance')}</span><input type="range" id="fee-step" min="0" max="4" step="1" value="${step}" aria-valuetext="${ctx.t(`price.step.${step}`)}"><b>${coins(ctx, s.fee)}</b></label>
  <div class="price-steps" aria-hidden="true">${m.steps.map((x) => `<span class="${x.step === step ? 'now' : ''}">${ctx.t(`price.step.${x.step}`)}</span>`).join('')}</div>
  <div class="callout ${s.change < 0 ? 'warn' : s.change > 0 ? 'good' : ''}" data-predict>${icon('people')}<span>${change} ${ctx.t('price.visitorsNow', { count: num(ctx, s.visitors) })}${s.happiness ? ` · ${ctx.t('price.happiness', { change: signed(ctx, s.happiness) })}` : ''}</span></div>
  <ul class="price-table">${rows}</ul>`;
  } else {
    const which = t === 'stands' ? 'stands' : 'tickets';
    const list = which === 'stands' ? m.stands : m.tickets;
    const steps = (which === 'stands' ? draft.stands : draft.tickets) ?? {};
    body = `<p class="hint">${ctx.t(which === 'stands' ? 'price.standsHint' : 'price.ridesHint')}</p>
  ${list.length ? `<ul class="kind-prices">${list.map((r) => kindSlider(ctx, which, r, steps[r.kind] ?? r.step)).join('')}</ul>` : `<p class="hint empty">${icon('info', { size: 16 })}${ctx.t(which === 'stands' ? 'price.noStands' : 'price.noRides')}</p>`}`;
  }
  return `<div class="modal-back"></div>${sheet(ctx, {
    title: ctx.t('price.title'),
    cls: 'center prices',
    icon: icon('ticket'),
    close: 'stats',
    body: `${tabs(ctx, 'prices-tab', PRICES_TABS, t, 'price.tab')}<div class="tab-body">${body}</div>`,
    footer: `${btn(ctx.t('ui.cancel'), { act: 'back', key: 'escape' })}${btn(ctx.t('price.set'), { cls: 'primary', icon: 'check', act: 'set-price', key: 'enter' })}`,
  })}`;
}

// ---- Goals, achievements, awards (PRD §12.2–§12.4) ------------------------------------------------------------------

export const GOALS_TABS = ['goals', 'achievements', 'awards'];

/** The goals sheet (G): the three active goals, the permanent achievements list, and the trophies won. */
export function goalsSheet(ctx, goals, records, tab = 'goals') {
  const t = GOALS_TABS.includes(tab) ? tab : 'goals';
  let body = '';
  if (t === 'goals') {
    body = goals.tutorial
      ? `<p class="hint">${ctx.t('goals.afterTutorial')}</p>`
      : `<p class="hint">${ctx.t('goals.hint')}</p><div class="goal-cards">${goals.active.map((x) => `<div class="goal-card">${goalRow(ctx, x)}</div>`).join('')}</div><p class="hint">${ctx.t('goals.done', { count: records.goalsDone })}</p>`;
  } else if (t === 'achievements') {
    const earned = records.achievements.filter((a) => a.earned).length;
    body = `<p class="hint">${ctx.t('achievements.hint', { n: earned, total: records.achievements.length })}</p><ul class="achievements">${records.achievements
      .map(
        (a) => `<li class="${a.earned ? 'earned' : ''}"><span class="ach-icon">${icon(a.earned ? 'trophy' : 'lock', { size: 20 })}</span><span><b>${ctx.t(`achievement.${a.id}`)}</b><small>${a.earned ? ctx.t('achievements.earned') : a.count > 1 ? ctx.t('achievements.progress', { have: num(ctx, a.have), count: num(ctx, a.count) }) : ctx.t('achievements.notYet')}</small></span></li>`,
      )
      .join('')}</ul>`;
  } else {
    body = records.awards.length
      ? `<p class="hint">${ctx.t('awards.hint')}</p><ul class="awards">${records.awards
          .map((a) => `<li class="award g${a.grade}"><span class="trophy">${icon('trophy', { size: 26 })}</span><span><b>${ctx.t(`award.${a.id}`)}</b><small>${ctx.t('awards.year', { year: a.year, zoo: esc(records.zoo ?? '') })} · ${ctx.t(`award.grade.${a.grade}`)}</small></span></li>`)
          .join('')}</ul>`
      : `<p class="hint">${ctx.t('awards.none')}</p>`;
  }
  return sheet(ctx, { title: ctx.t('goals.title'), cls: 'side small goals', icon: icon('flag'), body: `${tabs(ctx, 'goals-tab', GOALS_TABS, t, 'goals.tab')}<div class="tab-body">${body}</div>` });
}

/** The tutorial's panel (PRD §15.1): its seven steps, the reward, Skip, and a pointer at what to do now. */
export function tutorialPanel(ctx, goals, pointer) {
  const steps = goals.tutorial;
  const current = steps.findIndex((x) => !x.done);
  const ptr = pointer ? `<div class="pointer" data-anchor="${pointer.anchor}"><span class="pointer-ring"></span><span class="pointer-label">${ctx.t(pointer.label)}</span></div>` : '';
  return `<section class="tutorial" aria-label="${ctx.t('tutorial.title')}">
    <header><span class="tut-step">${ctx.t('tutorial.step', { n: current + 1, total: steps.length })}</span><h2>${ctx.t('tutorial.title')}</h2>${btn(ctx.t('tutorial.skip'), { cls: 'ghost small', act: 'skip-tutorial' })}</header>
    <ol class="tut-list">${steps.map((x, i) => `<li class="${x.done ? 'done' : i === current ? 'now' : ''}">${goalRow(ctx, x)}</li>`).join('')}</ol>
    <footer>${ctx.t('tutorial.reward')} ${coins(ctx, goals.tutorialReward)}</footer>
  </section>${ptr}`;
}

/** A one-off tip when a feature unlocks (PRD §15.1). */
export const tipCard = (ctx, tip) => `<section class="tip" role="dialog" aria-label="${ctx.t('tip.title')}">
    <span class="tip-icon">${icon(tip.icon, { size: 28 })}</span>
    <div><small>${ctx.t('tip.title')}</small><h3>${ctx.t(`tip.${tip.id}.title`)}</h3><p>${ctx.t(`tip.${tip.id}`)}</p></div>
    <div class="tip-actions">${btn(ctx.t('tip.gotIt'), { cls: 'primary', act: 'tip-ok', key: 'enter' })}</div>
  </section>`;

// ---- Level-up (PRD §12.1) ---------------------------------------------------------------------------------------------

const confetti = () => Array.from({ length: 36 }, (_, i) => `<i style="--x:${(i * 37) % 100};--d:${(i * 13) % 10};--c:${i % 5}"></i>`).join('');

/** The level-up card: confetti, the stars it paid and what it unlocked. */
export function levelUpDialog(ctx, lu) {
  const unlock = (u) => {
    const art = u.kind === 'species' ? portrait(u.id, { size: 48 }) : u.kind === 'biome' ? `<span class="swatch big b-${u.id}"></span>` : `<span class="art">${icon({ equipment: 'wrench', storehouse: 'storage', cart: 'cart', conservation: 'shield', facility: 'home', staff: 'people', staffQuality: 'people', decoration: 'leaf', landmark: 'trophy' }[u.kind] ?? 'sparkle', { size: 24 })}</span>`;
    const name =
      u.kind === 'species' ? speciesName(ctx, u.id)
      : u.kind === 'biome' ? ctx.t(`biome.${u.id}`)
      : u.kind === 'storehouse' ? ctx.t('levelup.storehouse', { n: u.id })
      : u.kind === 'cart' || u.kind === 'conservation' ? ctx.t(`levelup.${u.kind}`)
      : u.kind === 'staff' ? ctx.t(`role.${u.id}.plural`)
      : u.kind === 'staffQuality' ? ctx.t('levelup.staffQuality', { quality: u.id })
      : ctx.t(`${u.kind}.${u.id}`);
    return `<li>${art}<span><small>${ctx.t(`levelup.kind.${u.kind}`)}</small><b>${name}</b></span></li>`;
  };
  const ribbon = lu.unlocks.some((u) => u.kind === 'biome');
  return `<div class="confetti" aria-hidden="true">${confetti()}</div><div class="modal-back light"></div>
  <section class="dialog levelup" role="dialog" aria-label="${ctx.t('levelup.title', { level: lu.level })}">
    <div class="burst"><span>${lu.level}</span></div>
    <h2>${ctx.t('levelup.title', { level: lu.level })}</h2>
    <p class="reward">${ctx.t('levelup.reward')} ${stars(ctx, lu.stars)}</p>
    ${lu.unlocks.length ? `<h4>${ctx.t('levelup.unlocked')}</h4><ul class="unlocks">${lu.unlocks.map(unlock).join('')}</ul>` : `<p class="hint">${ctx.t(lu.level >= ECONOMY.levelCap ? 'levelup.cap' : 'levelup.nothing')}</p>`}
    <div class="dialog-actions">${btn(ctx.t('levelup.continue'), { cls: 'primary', act: ribbon ? 'ribbon' : 'levelup-ok', key: 'enter' })}</div>
  </section>`;
}

/**
 * The welfare inspector's report (PRD §13.3), built from the approved level-up card and stat bars: the letter, the
 * three grades, what cost safety points, and the stars, reputation and XP or the fine.
 * @param {{ grade: string, score: number, welfare: number, cleanliness: number, safety: number, safetyNotes: { id: string, count: number }[],
 *   stars: number, rep: number, xp: number, fine: number }} r
 */
export function inspectionDialog(ctx, r) {
  const good = r.stars > 0 || r.rep > 0;
  const bad = r.fine > 0;
  const notes = r.safetyNotes.length
    ? `<h4>${ctx.t('inspection.notes')}</h4><ul class="inspection-notes">${r.safetyNotes.map((n) => `<li>${warningIcon(n.id === 'out' || n.id === 'escapes' ? 'escape' : n.id === 'incidents' || n.id === 'guards' ? 'info' : 'fence', 'warn', { size: 20 })}<span>${ctx.t(`inspection.note.${n.id}`, { count: n.count })}</span></li>`).join('')}</ul>`
    : '';
  const rep = r.rep ? `<span class="gain ${r.rep < 0 ? 'loss' : ''}">${pawIcon(18)}${ctx.t('inspection.rep', { sign: r.rep > 0 ? '+' : '−', rep: Math.abs(r.rep) })}</span>` : '';
  const xp = r.xp ? `<span class="gain">${ctx.t('inspection.xp', { xp: num(ctx, r.xp) })}</span>` : '';
  const outcome = bad
    ? `<div class="callout bad">${icon('tag', { size: 20 })}<span>${ctx.t('inspection.fine', { coins: num(ctx, r.fine) })}</span></div><p class="reward">${rep}</p>`
    : good
      ? `<p class="hint">${ctx.t('inspection.reward')}</p><p class="reward">${stars(ctx, r.stars)}${rep}${xp}</p>`
      : `<p class="hint">${ctx.t('inspection.pass')}</p>${xp ? `<p class="reward">${xp}</p>` : ''}`;
  return `${good ? `<div class="confetti" aria-hidden="true">${confetti()}</div>` : ''}<div class="modal-back light"></div>
  <section class="dialog levelup inspection grade-${r.grade.toLowerCase()}" role="dialog" aria-label="${ctx.t('inspection.title')}">
    <div class="burst"><span>${r.grade}</span></div>
    <h2>${ctx.t('inspection.title')}</h2>
    <p class="hint">${ctx.t('inspection.lead')} ${ctx.t('inspection.score', { score: r.score })}</p>
    <div class="stat-bars">
      ${statBar(ctx, ctx.t('inspection.welfare'), r.welfare, icon('heart', { size: 16 }))}
      ${statBar(ctx, ctx.t('inspection.cleanliness'), r.cleanliness, icon('sparkle', { size: 16 }))}
      ${statBar(ctx, ctx.t('inspection.safety'), r.safety, icon('shield', { size: 16 }))}
    </div>
    ${notes}
    ${outcome}
    <div class="dialog-actions">${btn(ctx.t('inspection.ok'), { cls: 'primary', act: 'inspection-ok', key: 'enter' })}</div>
  </section>`;
}

/** A new biome's ribbon cutting: the species that can move in, and on to the shop. */
export function ribbonDialog(ctx, { biome, species }) {
  const names = species.slice(0, 3).map((id) => speciesName(ctx, id));
  return `<div class="confetti" aria-hidden="true">${confetti()}</div><div class="modal-back light"></div>
    <section class="dialog ribbon-card" role="dialog" aria-label="${ctx.t('levelup.ribbon.title', { biome: ctx.t(`biome.${biome}`) })}">
      <div class="ribbon" aria-hidden="true"><span class="ribbon-l"></span><span class="scissors">✂</span><span class="ribbon-r"></span></div>
      <small>${ctx.t('levelup.ribbon.kicker')}</small>
      <h2>${ctx.t('levelup.ribbon.title', { biome: ctx.t(`biome.${biome}`) })}</h2>
      <p>${names.length ? ctx.t('levelup.ribbon.bodyFor', { species: names.join(', '), biome: ctx.t(`biome.${biome}`) }) : ctx.t('levelup.ribbon.later', { biome: ctx.t(`biome.${biome}`) })}</p>
      <div class="dialog-actions">${btn(ctx.t('levelup.ribbon.cut'), { cls: 'primary', act: 'ribbon-cut', arg: biome, icon: 'sparkle', key: 'enter' })}</div>
    </section>`;
}
