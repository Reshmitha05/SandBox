// Renders a shareable "my progress" image on a <canvas>. Everything is drawn on
// the device; nothing is uploaded anywhere.
import { activityMap, streaks, dailyCounts } from './stats.js';
import { addDays, formatDate } from './dates.js';

const W = 1200, H = 675;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** @returns {Promise<Blob>} PNG */
export function buildShareCard({ trackers, entries, now, appName = 'Kept', tagline = 'Track anything. Keep going.' }) {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');

  const rows = trackers.filter(t => t.mode !== 'tasks').map(t => {
    const map = activityMap(t, entries[t.id]);
    return { t, map, s: streaks(map, now), days: dailyCounts(t, entries[t.id], 7, now) };
  }).sort((a, b) => b.s.current - a.s.current);

  const week = rows.reduce((n, r) => n + r.days.reduce((m, d) => m + d.count, 0), 0);
  const active30 = new Set(rows.flatMap(r => [...r.map.keys()].filter(d => d <= now && d > addDays(now, -30)))).size;
  const best = rows[0]?.s.current || 0;

  // background
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#f7f6f1'); g.addColorStop(1, '#e6efe9');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  // brand
  ctx.fillStyle = '#2f6f5e'; roundRect(ctx, 64, 56, 52, 52, 14); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(78, 83); ctx.lineTo(87, 92); ctx.lineTo(104, 72); ctx.stroke();
  ctx.fillStyle = '#1c1c1a'; ctx.font = `600 34px ${SERIF}`; ctx.textBaseline = 'middle';
  ctx.fillText(appName, 132, 83);
  ctx.textAlign = 'right'; ctx.fillStyle = '#55574f'; ctx.font = `500 24px ${FONT}`;
  ctx.fillText(formatDate(now, { month: 'long', day: 'numeric', year: 'numeric' }), W - 64, 83);
  ctx.textAlign = 'left';

  // headline stats
  const stats = [[`${best}`, 'day best streak'], [`${week}`, 'entries this week'], [`${active30}/30`, 'days active']];
  stats.forEach(([v, label], i) => {
    const x = 64 + i * 370;
    ctx.fillStyle = '#fff'; roundRect(ctx, x, 150, 340, 140, 22); ctx.fill();
    ctx.fillStyle = '#1c1c1a'; ctx.font = `600 64px ${SERIF}`; ctx.textBaseline = 'alphabetic';
    ctx.fillText(v, x + 28, 230);
    ctx.fillStyle = '#55574f'; ctx.font = `500 22px ${FONT}`;
    ctx.fillText(label, x + 28, 266);
  });

  // tracker rows
  const shown = rows.slice(0, 4);
  shown.forEach((r, i) => {
    const y = 330 + i * 70;
    ctx.fillStyle = '#fff'; roundRect(ctx, 64, y, W - 128, 58, 16); ctx.fill();
    ctx.textBaseline = 'middle';
    ctx.font = `28px ${FONT}`; ctx.fillStyle = '#1c1c1a'; ctx.fillText(r.t.icon, 88, y + 30);
    ctx.font = `600 26px ${FONT}`; ctx.fillText(r.t.name.slice(0, 28), 136, y + 30);
    ctx.font = `600 24px ${FONT}`; ctx.fillStyle = '#b7791f'; ctx.textAlign = 'right';
    ctx.fillText(r.s.current ? `🔥 ${r.s.current}` : '—', 760, y + 30);
    ctx.textAlign = 'left';
    r.days.forEach((d, k) => {
      ctx.beginPath(); ctx.arc(830 + k * 40, y + 29, 10, 0, Math.PI * 2);
      ctx.fillStyle = d.count ? r.t.color : '#e4e2d8'; ctx.fill();
    });
  });
  if (!shown.length) {
    ctx.fillStyle = '#55574f'; ctx.font = `500 26px ${FONT}`; ctx.fillText('Start a tracker to see your progress here.', 64, 360);
  }

  // footer
  ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#2f6f5e'; ctx.font = `italic 500 26px ${SERIF}`;
  ctx.fillText(tagline, 64, H - 40);

  return new Promise(res => canvas.toBlob(res, 'image/png'));
}
