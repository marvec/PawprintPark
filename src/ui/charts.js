// Charts for the statistics page (PRD §11.8), shared by the game and the UI mockup: line charts, grouped bars and
// horizontal bars, as inline SVG and HTML. One y-axis each; income is blue and expenses orange (validated in M3), and
// every series is labelled too, so colour is never the only cue.

import { num } from './widgets.js';

/** Chart size in viewBox units: narrower on phones, so text stays readable when the chart is scaled to fit. */
export const chartBox = (ctx) => (ctx.layout === 'phone' ? { w: 340, h: 190, l: 40, r: 8, t: 10, b: 24 } : { w: 560, h: 200, l: 44, r: 12, t: 12, b: 26 });
/** Categorical slots: blue, orange, aqua (validated on the panel colour; series are always labelled too). */
const SERIES = ['#2a78d6', '#eb6834', '#1baf7a'];

function axisY(ctx, max, steps = 4) {
  const { w, h, l, r, t, b } = chartBox(ctx);
  let out = '';
  for (let i = 0; i <= steps; i++) {
    const v = (max / steps) * i;
    const y = h - b - ((h - t - b) * i) / steps;
    out += `<line x1="${l}" x2="${w - r}" y1="${y}" y2="${y}" class="grid"/><text x="${l - 6}" y="${y + 4}" class="tick" text-anchor="end">${num(ctx, Math.round(v))}</text>`;
  }
  return out;
}

const niceMax = (v) => {
  if (!(v > 0)) return 10;
  const p = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / p) * p;
};

/** A line chart, one or more series, with labels at the line ends and hover titles per point. */
export function lineChart(ctx, series, { labels = [], names = [], max } = {}) {
  const { w, h, l, r, t, b } = chartBox(ctx);
  const top = max ?? niceMax(Math.max(...series.flat()));
  const n = series[0].length;
  const x = (i) => l + ((w - l - r) * i) / (n - 1);
  const y = (v) => h - b - ((h - t - b) * v) / top;
  let svg = axisY(ctx, top);
  series.forEach((s, k) => {
    const pts = s.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    svg += `<polyline points="${pts}" fill="none" stroke="${SERIES[k]}" stroke-width="2" stroke-linejoin="round"/>`;
    svg += s.map((v, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="7" class="hit"><title>${labels[i] ?? ''} ${names[k] ?? ''}: ${num(ctx, v)}</title></circle>`).join('');
    svg += `<circle cx="${x(n - 1)}" cy="${y(s[n - 1])}" r="4" fill="${SERIES[k]}" stroke="#fffaf0" stroke-width="2"/>`;
  });
  const every = Math.ceil(n / (ctx.layout === 'phone' ? 4 : 6));
  labels.forEach((lab, i) => {
    if (i % every === 0 || i === n - 1) svg += `<text x="${x(i)}" y="${h - 8}" class="tick" text-anchor="middle">${lab}</text>`;
  });
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img">${svg}</svg>`;
}

/** Grouped bars: income and expenses per month. */
export function barChart(ctx, groups, { labels = [], names = [] } = {}) {
  const { w, h, l, r, t, b } = chartBox(ctx);
  const every = (w - l - r) / groups.length < 34 ? 2 : 1;
  const top = niceMax(Math.max(...groups.flat()));
  const slot = (w - l - r) / groups.length;
  const bw = Math.min(14, (slot - 6) / groups[0].length - 2);
  let svg = axisY(ctx, top);
  groups.forEach((g, i) => {
    g.forEach((v, k) => {
      const bh = ((h - t - b) * v) / top;
      const x = l + slot * i + (slot - (bw + 2) * g.length) / 2 + k * (bw + 2);
      svg += `<path d="M${x},${h - b} v${-(bh - 4).toFixed(1)} q0,-4 4,-4 h${bw - 8} q4,0 4,4 v${(bh - 4).toFixed(1)} z" fill="${SERIES[k]}"><title>${labels[i]} ${names[k]}: ${num(ctx, v)}</title></path>`;
    });
    if (i % every === (groups.length - 1) % every) svg += `<text x="${l + slot * i + slot / 2}" y="${h - 8}" class="tick" text-anchor="middle">${labels[i]}</text>`;
  });
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img">${svg}</svg>`;
}

export const legend = (names) => `<div class="chart-legend">${names.map((n, k) => `<span><i style="background:${SERIES[k]}"></i>${n}</span>`).join('')}</div>`;

/** Horizontal bars with the value in text: shares, drivers, workloads. */
export function hBars(rows) {
  return `<ul class="hbars">${rows
    .map((r) => `<li class="${r.tone ?? ''}"><span class="hb-label">${r.label}</span><span class="hb-track"><span class="hb-fill" style="width:${Math.min(100, r.value)}%"></span>${r.over ? `<span class="hb-over" style="left:${100 / r.over}%"></span>` : ''}</span><b>${r.text}</b>${r.note ? `<small>${r.note}</small>` : ''}</li>`)
    .join('')}</ul>`;
}

