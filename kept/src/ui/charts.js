// Dependency-free charts: SVG for the ring, plain CSS grids for heatmap & bars.
import { esc } from '../lib/util.js';
import { heatLevel } from '../lib/stats.js';
import { formatDate } from '../lib/dates.js';

export function ring(pct, { size = 68, stroke = 7, color = 'var(--accent)', text = '' } = {}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const h = size / 2;
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${Math.round(pct * 100)}% of goal">
    <circle class="ring-bg" cx="${h}" cy="${h}" r="${r}" stroke-width="${stroke}" />
    <circle class="ring-fg" cx="${h}" cy="${h}" r="${r}" stroke-width="${stroke}" stroke="${color}"
      stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - pct)).toFixed(2)}" transform="rotate(-90 ${h} ${h})" stroke-linecap="round" />
    <text x="${h}" y="${h}" text-anchor="middle" dominant-baseline="central">${esc(text)}</text>
  </svg>`;
}

/** @param {{date:string,count:number}[]} days */
export function bars(days, { color = 'var(--accent)' } = {}) {
  const max = Math.max(1, ...days.map(d => d.count));
  return `<div class="bars" style="--c:${color}" role="img" aria-label="Activity over the last ${days.length} days">
    ${days.map(d => `<div class="bar-col" title="${esc(formatDate(d.date))}: ${d.count}">
      <div class="bar ${d.count ? 'on' : ''}" style="height:${d.count ? Math.max(8, (d.count / max) * 100) : 4}%"></div>
    </div>`).join('')}
  </div>`;
}

export function heatmap({ cells, max }, { color = 'var(--accent)' } = {}) {
  return `<div class="heat" style="--c:${color}" role="img" aria-label="Activity heatmap for the last ${cells.length / 7} weeks">
    ${cells.map(c => c.future
      ? '<span class="heat-cell future"></span>'
      : `<span class="heat-cell l${heatLevel(c.count, max)}" title="${esc(formatDate(c.date, { month: 'short', day: 'numeric', year: 'numeric' }))}: ${c.count || 'no'} ${c.count === 1 ? 'entry' : 'entries'}"></span>`
    ).join('')}
  </div>`;
}

/** Seven small dots for the last 7 days (oldest first). */
export function weekDots(days) {
  return `<span class="dots" aria-hidden="true">${days.map(d =>
    `<i class="dot ${d.count ? 'on' : ''}" title="${esc(formatDate(d.date))}"></i>`).join('')}</span>`;
}
