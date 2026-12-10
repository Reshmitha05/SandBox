// All the shop's artwork is drawn here in code, as small pixel sprites rendered to SVG.
// To use your own drawings later, replace these functions so they return an <img> tag instead.

const INK = '#2e1f1a';
const SKINS = ['#f2c9a0', '#e0a878', '#c68a5c', '#9a6440', '#6e4328'];
const HAIRS = ['#2b1d14', '#5a3820', '#8a5a2b', '#c9a050', '#b04a2a', '#d8d4cc', '#3b5a8a'];
const CLOTHES = ['#c4452d', '#3e7cb1', '#5a9a5e', '#d9a21b', '#8a5aa8', '#e07a8a', '#2f8f8f', '#7a6a58'];
const ACCENTS = ['#fff3d6', '#f2dca0', '#a8d0e0', '#e8b0b0'];

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const HAIR_TOP = {
  short: ['___HHHHHH___', '__HHHHHHHH__', '__HHSSSSHH__', '__HSSSSSSH__'],
  long:  ['___HHHHHH___', '__HHHHHHHH__', '_HHHSSSSHHH_', '_HHSSSSSSHH_'],
  bun:   ['_____HH_____', '___HHHHHH___', '__HHHHHHHH__', '__HHSSSSHH__'],
  hat:   ['___AAAAAA___', '_AAAAAAAAAA_', '__HHSSSSHH__', '__HSSSSSSH__'],
  bald:  ['____SSSS____', '___SSSSSS___', '__SSSSSSSS__', '__SSSSSSSS__']
};
const FACE = {
  short: ['__SSESSESS__', '__SSSSSSSS__', '___SSMMSS___', '____SSSS____'],
  long:  ['_HHSESSESHH_', '_HHSSSSSSHH_', '_HH_SMMS_HH_', '_HH__SS__HH_'],
  bun:   ['__SSESSESS__', '__SSSSSSSS__', '___SSMMSS___', '____SSSS____'],
  hat:   ['__SSESSESS__', '__SSSSSSSS__', '___SSMMSS___', '____SSSS____'],
  bald:  ['__SSESSESS__', '__SSSSSSSS__', '___SSMMSS___', '____SSSS____']
};
const BODY = {
  plain:  ['__CCCCCCCC__', '_CCCCCCCCCC_', '_CCCCDDCCCC_', 'SCCCCCDCCCCS'],
  apron:  ['__CCCCCCCC__', '_CCAAAAAACC_', '_CCAAAAAACC_', 'SCCAAAAAACCS'],
  straps: ['__CCCCCCCC__', '_CCDCCCCDCC_', '_CCDCCCCDCC_', 'SCCDDDDDDCCS']
};

function sprite(rows, colors, scale, label) {
  const h = rows.length, w = rows[0].length;
  const filled = (x, y) => x >= 0 && y >= 0 && x < w && y < h && rows[y][x] !== '_';
  const parts = [];
  for (let y = -1; y <= h; y++) {
    let run = null;
    for (let x = -1; x <= w + 1; x++) {
      let col = null;
      if (x < w && x >= 0 && y >= 0 && y < h && rows[y][x] !== '_') col = colors[rows[y][x]];
      else if (x <= w && x >= -1 && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))) col = INK;
      if (run && run.col === col) run.len++;
      else { if (run && run.col) parts.push(run); run = { x, y, col, len: 1 }; }
    }
    if (run && run.col) parts.push(run);
  }
  const rects = parts.map(r => `<rect x="${r.x + 1}" y="${r.y + 1}" width="${r.len}" height="1" fill="${r.col}"/>`).join('');
  return `<svg class="sprite" viewBox="0 0 ${w + 2} ${h + 2}" width="${(w + 2) * scale}" height="${(h + 2) * scale}" shape-rendering="crispEdges" role="img" aria-label="${label}">${rects}</svg>`;
}

/** A customer, drawn from a seed so the same order always shows the same person. */
export function customerSVG(seed, scale = 7) {
  const r = rng(seed);
  const pick = a => a[Math.floor(r() * a.length)];
  const style = pick(Object.keys(HAIR_TOP));
  const body = pick(Object.keys(BODY));
  const rows = [...HAIR_TOP[style], ...FACE[style], ...BODY[body]];
  const clothes = pick(CLOTHES);
  const colors = { S: pick(SKINS), H: pick(HAIRS), C: clothes, D: shade(clothes, -40), A: style === 'hat' ? pick(CLOTHES) : pick(ACCENTS), E: INK, M: '#8a3b2b' };
  return sprite(rows, colors, scale, 'A customer');
}

/** The shop helper: a little robot-apron figure, shown at the workbench. */
export function helperSVG(scale = 5) {
  const rows = ['___AAAAAA___', '__AHHHHHHA__', '__HSSSSSSH__', '__SSESSESS__', '___SSMMSS___', '__CCCCCCCC__', '_CCAAAAAACC_', 'SCCAAAAAACCS'];
  return sprite(rows, { S: '#f2c9a0', H: '#5a3820', C: '#3e7cb1', A: '#fff3d6', E: INK, M: '#8a3b2b' }, scale, 'Your helper');
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const c = v => Math.max(0, Math.min(255, v + amt));
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => c(v).toString(16).padStart(2, '0')).join('');
}

/** A paint tin for the leftovers shelf. */
export function tinSVG(hex, scale = 5, empty = false) {
  const rows = [
    '_LLLLLLLL_', 'LGGGGGGGGL', '_GGGGGGGG_',
    '_BBBBBBBB_', '_BCCCCCCB_', '_BCCCCCCB_', '_BCCCCCCB_', '_BBBBBBBB_', '_GGGGGGGG_'
  ];
  if (empty) return sprite(rows, { L: '#c9bca4', G: '#bfb299', B: '#d8ccb4', C: '#e9dfc8' }, scale, 'Empty shelf space').replace('class="sprite"', 'class="sprite ghost"');
  return sprite(rows, { L: '#d9d9d9', G: '#9a9a9a', B: '#5d5d5d', C: hex }, scale, 'A tin of mixed paint');
}

/** A pigment bottle, with its fill level (0..1) drawn on the side. */
export function bottleSVG(hex, fill = 1, scale = 5) {
  const rows = ['____BB____', '___CCCC___', '___GGGG___', '__GGGGGG__', '_GPPPPPPG_', '_GPPPPPPG_', '_GPPPPPPG_', '_GPPPPPPG_', '_GPPPPPPG_', '_GGGGGGGG_'];
  const lvl = Math.max(0, Math.min(5, Math.round(fill * 5)));
  const rowsF = rows.map((row, y) => {
    if (y < 4) return row;
    const fromBottom = 8 - y; // 0..4
    return fromBottom < lvl || (y === 8 && lvl > 0) ? row : row.replace(/P/g, 'E');
  });
  return sprite(rowsF, { B: '#8a5a2b', C: '#c9a050', G: '#9fd0d8', P: hex, E: '#e6f1f2' }, scale, 'Pigment bottle');
}

/** The mixing bucket, drawn in pixels: liquid fills its rows from the bottom, `level` is 0..1. */
export function bucketSVG(hex, level) {
  const liq = Math.max(0, Math.min(1, level));
  const body = ['_MPPPPPPPPPPPPM_', '_MPPPPPPPPPPPPM_', '_MPPPPPPPPPPPPM_', '_MPPPPPPPPPPPPM_', '__MPPPPPPPPPPM__', '__MPPPPPPPPPPM__', '__MPPPPPPPPPPM__', '__MPPPPPPPPPPM__'];
  const lit = Math.round(liq * body.length);
  const rows = ['___HHHHHHHHHH___', '__H__________H__', '__H__________H__', 'RRRRRRRRRRRRRRRR',
    ...body.map((r, i) => (body.length - 1 - i < lit ? r : r.replace(/P/g, 'E'))), '__MMMMMMMMMMMM__'];
  const svg = sprite(rows, { H: '#7a6a58', R: '#dfe6e8', M: '#a9b6bb', P: hex || '#cccccc', E: '#6f7d84' }, 8, `Mixing bucket, ${Math.round(liq * 100)} percent full`);
  return svg.replace('class="sprite"', 'class="sprite bucket"');
}

/** A round blob of paint, in pixels. Used for pigment buttons and lists. */
export function blobSVG(hex, scale = 4) {
  const rows = ['__PPPP__', '_PWPPPP_', 'PWPPPPPP', 'PPPPPPPP', 'PPPPPPPP', 'PPPPPPDP', '_PPPPDP_', '__PPPP__'];
  return sprite(rows, { P: hex, W: '#ffffff', D: '#00000040' }, scale, '').replace('role="img" aria-label=""', 'aria-hidden="true"').replace('class="sprite"', 'class="sprite blobs"');
}

/** The test-dish bowl: a pixel circle whose fill follows the CSS variable --mix. */
export function bowlSVG() {
  const R = 7, n = R * 2 + 1, on = (x, y) => (x - R) ** 2 + (y - R) ** 2 <= (R + 0.5) ** 2;
  let out = '';
  for (let y = -1; y <= n; y++) for (let x = -1; x <= n; x++) {
    const inside = x >= 0 && y >= 0 && x < n && y < n && on(x, y);
    const edge = !inside && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const a = x + dx, b = y + dy; return a >= 0 && b >= 0 && a < n && b < n && on(a, b); });
    if (inside) out += `<rect class="liq" x="${x + 1}" y="${y + 1}" width="1" height="1"/>`;
    else if (edge) out += `<rect x="${x + 1}" y="${y + 1}" width="1" height="1" fill="${INK}"/>`;
  }
  for (const [x, y] of [[3, 3], [4, 3], [3, 4], [5, 2], [2, 5]]) out += `<rect x="${x + 1}" y="${y + 1}" width="1" height="1" fill="#fff" opacity=".45"/>`;
  return `<svg class="bowl-art" viewBox="0 0 ${n + 2} ${n + 2}" shape-rendering="crispEdges" aria-hidden="true">${out}</svg>`;
}

const ICONS = {
  shop: [['RWRWRWRWRW', 'RWRWRWRWRW', '_WWWWWWWW_', '_WBBWWDDW_', '_WBBWWDDW_', '_WWWWWWWW_'], { R: '#d4553a', W: '#f6e7c8', B: '#6fb0d8', D: '#7a4a2a' }],
  lab: [['___GGG___', '___GWG___', '___GWG___', '__GWWWG__', '_GWPPPWG_', 'GWPPPPPWG', 'GPPPPPPPG', 'GGGGGGGGG'], { G: '#cfe8ee', W: '#ffffff', P: '#8a5aa8' }],
  supplies: [['_R__Y__B__', '_R__Y__B__', 'TTTTTTTTTT', 'TDDDDDDDDT', 'TTTTTTTTTT', 'TDDDDDDDDT', 'TTTTTTTTTT'], { R: '#d4553a', Y: '#f2c230', B: '#3e7cb1', T: '#c9885a', D: '#8a5232' }],
  book: [['RRRRRRRRR', 'RWWWWWWWR', 'RWKKKKKWR', 'RWWWWWWWR', 'RWKKKKWWR', 'RWWWWWWWR', 'RRRRRRRRR'], { R: '#b8503a', W: '#f6e7c8', K: '#8a5232' }],
  upgrades: [['____G____', '___GGG___', '__GGGGG__', '_GGGGGGG_', '___GGG___', '___GGG___', '___GGG___'], { G: '#6aa84f' }],
  gear: [['_K__K__K_', '__KKKKK__', '_KKGGGKK_', 'KKKG_GKKK', '_KKGGGKK_', '__KKKKK__', '_K__K__K_'], { K: '#9a8a78', G: '#d9ccb4' }],
  loan: [['GGGGGGGGGG', 'GLLYYYYLLG', 'GLYYGGYYLG', 'GLLYYYYLLG', 'GGGGGGGGGG'], { G: '#4f9a4a', L: '#9fd68e', Y: '#f2d27a' }],
  star: [['____Y____', '___YYY___', 'YYYYYYYYY', '_YYYYYYY_', '__YYYYY__', '_YYY_YYY_', '_YY___YY_'], { Y: '#f2c230' }],
  palette: [['__WWWWWW__', '_WWRWWYWW_', 'WWBWWWWWWW', 'WWWWWWGWW_', '_WWWWWWWW_', '__WWW_WW__'], { W: '#e8c9a0', R: '#d4553a', Y: '#f2c230', B: '#3e7cb1', G: '#5a9a5e' }]
};
/** Small pixel icons for the tabs and counters. */
export function iconSVG(name, size = 18) {
  const [rows, colors] = ICONS[name];
  return sprite(rows, colors, size / (rows[0].length + 2), '').replace('role="img" aria-label=""', 'aria-hidden="true"').replace('class="sprite"', 'class="sprite icon"');
}

/** Wall decorations for the shop. */
export function windowSVG(scale = 6) {
  const rows = ['WWWWWWWWWWWW', 'WSSSSWSSSSLW', 'WSSSSWSSSLSW', 'WSSSSWSSLSSW', 'WWWWWWWWWWWW', 'WSSSSWSSSSSW', 'WSSSSWSSSSSW', 'WSSSSWSSSSSW', 'WWWWWWWWWWWW', 'TTTTTTTTTTTT'];
  return sprite(rows, { W: '#c9885a', S: '#a9d8ee', L: '#e4f4fa', T: '#8a5232' }, scale, 'A sunny window');
}
export function plantSVG(scale = 6) {
  const rows = ['_G__G_G__', 'GGG_GGGG_', '_GGGGGG_G', '__GGGGGGG', '___GGG___', '__PPPPP__', '__PDDDP__', '___PDP___'];
  return sprite(rows, { G: '#5a9a5e', P: '#c4673a', D: '#8f4624' }, scale, 'A potted plant');
}
export function clockSVG(scale = 5) {
  const rows = ['__WWWWW__', '_WCCCCCW_', 'WCCCKCCCW', 'WCCCKCCCW', 'WCCCKKKCW', 'WCCCCCCCW', '_WCCCCCW_', '__WWWWW__'];
  return sprite(rows, { W: '#c9885a', C: '#f6e7c8', K: '#2e1f1a' }, scale, 'A wall clock');
}
export function catSVG(scale = 5) {
  const rows = ['_KK__KK_____', 'KKKKKKK_____', 'KWKKKWK_____', 'KKKPKKKKKKK_', 'KKKKKKKKKKKK', 'KKKKKKKKKKKT', '_KKKKKKKKKT_'];
  return sprite(rows, { K: '#6f5a4a', W: '#e4f4a0', P: '#e8a0a0', T: '#6f5a4a' }, scale, 'The shop cat, asleep');
}

/** The shop sign logo: a pixel paint palette. */
export function logoSVG() {
  const rows = ['____WWWWWW____', '__WWWWWWWWWW__', '_WWRRWWWYYWWW_', 'WWWRRWWWYYWWWW', 'WWWWWWWWWWWWWW', 'WWBBWWWWWWGGWW', 'WWBBWWWWWWGGWW', '_WWWWWWWWWWWW_', '__WWWWW_WWWW__', '____WWWWWW____'];
  return sprite(rows, { W: '#e8c9a0', R: '#d4553a', Y: '#f2c230', B: '#3e7cb1', G: '#5a9a5e' }, 3.5, 'Pigment & Co. logo').replace('class="sprite"', 'class="sprite logo-art"');
}

/** A little pixel coin, used wherever an amount of money is shown. */
export function coinSVG(size = 14) {
  const rows = ['__YYYYYY__', '_YLLLLGGY_', 'YLGGGGGGDY', 'YLGGGGGGDY', 'YLGGGGGGDY', 'YLGGGGGGDY', 'YGGGGGGDDY', '_YGGGGDDY_', '__YYYYYY__'];
  return sprite(rows, { Y: '#e08a00', L: '#ffe27a', G: '#ffb81c', D: '#e8860a' }, size / 11, 'coins').replace('class="sprite"', 'class="sprite coin"');
}
