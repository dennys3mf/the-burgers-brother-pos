/**
 * Flat product illustrations for The Burgers Brother, one per catalog product.
 * Each drawing is built from the product's real recipe (layers, sauce, garnish,
 * glassware) so two products never look the same. Pure string output, no ids,
 * no fonts except the combo count, so the same SVG works inline or as a file.
 *
 * `npm run build:illustrations` writes public/illustrations/products/<id>.svg
 * from this module; the public menu and the POS both load those files.
 */

const W = 320;
const H = 200;

const C = {
  shadow: '#000000',
  bun: '#d9863a',
  bunHi: '#f2b766',
  bunLow: '#bf6f2c',
  seed: '#fff0cb',
  patty: '#6a3d2a',
  pattyHi: '#8e5434',
  pattyDark: '#4e2b1e',
  cheese: '#f3bb3a',
  cheeseHi: '#ffd76a',
  lettuce: '#7aa83f',
  lettuceDark: '#5d8a2d',
  tomato: '#d8452f',
  tomatoHi: '#f07a5c',
  onion: '#f4ecf2',
  onionLine: '#d9c6d4',
  bacon: '#b8452f',
  baconFat: '#f1b39a',
  egg: '#fbf4df',
  yolk: '#f3a72a',
  crispy: '#e7a54e',
  crispyDark: '#c27a2b',
  jam: '#7d2a1f',
  jamHi: '#b24a33',
  potato: '#f1c457',
  potatoDark: '#d99f2d',
  potatoPurple: '#7b3e74',
  potatoSkin: '#a8662f',
  paper: '#fbf4e4',
  red: '#c8372d',
  redDark: '#9c2a22',
  basket: '#3b2a20',
  sausage: '#b65237',
  sausageIn: '#e08a68',
  sausageArq: '#c23b2e',
  chicken: '#e2b273',
  chickenDark: '#b7803f',
  shredded: '#efd3a3',
  cheeseSauce: '#f5c542',
  glass: '#e6eef2',
  glassLine: '#b9c7cf',
  ice: '#f4fbff',
  mint: '#4f9a4a',
  mintDark: '#3a7a36',
  lime: '#9cc83c',
  limeDark: '#6f9a24',
  lemon: '#f2dd4a',
  orange: '#f39a2b',
  cream: '#fbf1dc',
  cinnamon: '#9a5a2e',
};

const svg = body =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img">${body}</svg>`;

const shadow = (cx, rx, cy = 184, ry = 9) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${C.shadow}" opacity=".28"/>`;

/* ------------------------------------------------------------------ */
/* Burgers                                                             */
/* ------------------------------------------------------------------ */

const BURGER_L = 46;
const BURGER_R = 226;
const BURGER_CX = (BURGER_L + BURGER_R) / 2;

function wave(x0, x1, y, amp, step) {
  let d = `M${x0} ${y}`;
  let up = true;
  for (let x = x0; x < x1; x += step) {
    const nx = Math.min(x + step, x1);
    d += ` Q${(x + nx) / 2} ${y + (up ? -amp : amp)} ${nx} ${y}`;
    up = !up;
  }
  return d;
}

const LAYERS = {
  patty: { h: 22, draw: (y, h, o = {}) => {
    const t = o.thick ? 4 : 0;
    const hh = h + t;
    return `<rect x="${BURGER_L + 4}" y="${y}" width="${BURGER_R - BURGER_L - 8}" height="${hh}" rx="${hh / 2}" fill="${C.patty}"/>` +
      `<path d="M${BURGER_L + 14} ${y + hh * 0.42}h${BURGER_R - BURGER_L - 28}" stroke="${C.pattyHi}" stroke-width="4" stroke-dasharray="11 7" stroke-linecap="round"/>` +
      `<path d="M${BURGER_L + 10} ${y + hh - 4}h${BURGER_R - BURGER_L - 20}" stroke="${C.pattyDark}" stroke-width="3" stroke-linecap="round" opacity=".6"/>`;
  } },
  cheese: { h: 8, draw: y => {
    const L = BURGER_L - 4;
    const R = BURGER_R + 4;
    let d = `M${L} ${y}H${R}L${R - 6} ${y + 6}`;
    const drips = [R - 22, R - 50, BURGER_CX + 18, BURGER_CX - 22, L + 46, L + 18];
    for (const x of drips) d += `L${x + 7} ${y + 6}Q${x} ${y + 20} ${x - 7} ${y + 6}`;
    d += `L${L + 6} ${y + 6}Z`;
    return `<path d="${d}" fill="${C.cheese}"/><path d="M${L + 8} ${y + 2}H${R - 30}" stroke="${C.cheeseHi}" stroke-width="2" stroke-linecap="round"/>`;
  } },
  bacon: { h: 10, draw: y => {
    const d = wave(BURGER_L - 6, BURGER_R + 6, y + 5, 6, 22);
    return `<path d="${d}" fill="none" stroke="${C.bacon}" stroke-width="9" stroke-linecap="round"/>` +
      `<path d="${d}" fill="none" stroke="${C.baconFat}" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="14 10" transform="translate(0 -1)"/>`;
  } },
  lettuce: { h: 10, draw: y => {
    const L = BURGER_L - 8;
    const R = BURGER_R + 8;
    let d = `M${L} ${y + 8}`;
    for (let x = L; x <= R - 16; x += 16) d += ` Q${x + 4} ${y - 4} ${x + 8} ${y + 2} Q${x + 12} ${y + 12} ${x + 16} ${y + 6}`;
    d += ` L${R - 4} ${y + 10} Q${BURGER_CX} ${y + 12} ${L + 4} ${y + 10} Z`;
    return `<path d="${d}" fill="${C.lettuce}"/>` +
      `<path d="${wave(L + 6, R - 6, y + 7, 2, 14)}" fill="none" stroke="${C.lettuceDark}" stroke-width="2" opacity=".8"/>`;
  } },
  tomato: { h: 9, draw: y => {
    let out = '';
    const n = 4;
    const span = (BURGER_R - BURGER_L - 4) / n;
    for (let i = 0; i < n; i++) {
      const x = BURGER_L + 2 + i * span;
      out += `<rect x="${x}" y="${y}" width="${span - 3}" height="9" rx="4.5" fill="${C.tomato}"/>` +
        `<path d="M${x + 7} ${y + 4.5}h${span - 17}" stroke="${C.tomatoHi}" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="3 5"/>`;
    }
    return out;
  } },
  onion: { h: 7, draw: y => {
    let out = `<rect x="${BURGER_L + 2}" y="${y + 1}" width="${BURGER_R - BURGER_L - 4}" height="5" rx="2.5" fill="${C.onion}"/>`;
    for (let x = BURGER_L + 14; x < BURGER_R - 8; x += 26) {
      out += `<ellipse cx="${x}" cy="${y + 3.5}" rx="10" ry="3.2" fill="none" stroke="${C.onionLine}" stroke-width="1.6"/>`;
    }
    return out;
  } },
  egg: { h: 12, draw: y =>
    `<path d="M${BURGER_L + 8} ${y + 9}C${BURGER_L + 10} ${y - 2} ${BURGER_CX - 30} ${y - 1} ${BURGER_CX} ${y}C${BURGER_CX + 40} ${y - 3} ${BURGER_R - 6} ${y} ${BURGER_R - 10} ${y + 9}Q${BURGER_CX} ${y + 15} ${BURGER_L + 8} ${y + 9}Z" fill="${C.egg}"/>` +
    `<ellipse cx="${BURGER_CX + 12}" cy="${y + 5}" rx="17" ry="7.5" fill="${C.yolk}"/>` +
    `<ellipse cx="${BURGER_CX + 7}" cy="${y + 3}" rx="5" ry="2" fill="#ffd27a"/>` },
  crispy: { h: 13, draw: y => {
    let out = `<path d="M${BURGER_L} ${y + 10}Q${BURGER_CX} ${y - 2} ${BURGER_R} ${y + 10}Z" fill="${C.crispyDark}" opacity=".55"/>`;
    const strands = [
      [0, 9, 26, 2], [18, 4, 46, 10], [40, 11, 70, 3], [64, 5, 92, 12], [86, 10, 114, 2], [108, 3, 138, 11],
      [130, 10, 158, 4], [150, 5, 176, 10], [10, 6, 34, 12], [98, 6, 124, 9], [56, 2, 80, 8], [142, 1, 170, 7],
    ];
    for (const [a, ay, b, by] of strands) {
      out += `<path d="M${BURGER_L + a} ${y + ay}Q${BURGER_L + (a + b) / 2} ${y + (ay + by) / 2 - 7} ${BURGER_L + b} ${y + by}" fill="none" stroke="${C.crispy}" stroke-width="3.4" stroke-linecap="round"/>`;
    }
    return out;
  } },
  jam: { h: 9, draw: y =>
    `<path d="M${BURGER_L - 2} ${y + 2}Q${BURGER_CX} ${y - 3} ${BURGER_R + 2} ${y + 2}L${BURGER_R - 4} ${y + 8}Q${BURGER_CX + 30} ${y + 15} ${BURGER_CX} ${y + 9}Q${BURGER_L + 30} ${y + 14} ${BURGER_L + 4} ${y + 8}Z" fill="${C.jam}"/>` +
    `<path d="M${BURGER_L + 20} ${y + 3}h40M${BURGER_CX + 10} ${y + 2}h34" stroke="${C.jamHi}" stroke-width="2.4" stroke-linecap="round"/>` },
};

function topBun(y, tall = false) {
  const h = tall ? 62 : 56;
  const top = y - h;
  const L = BURGER_L - 4;
  const R = BURGER_R + 4;
  let seeds = '';
  const pts = [[-56, 22], [-28, 12], [4, 18], [34, 10], [60, 24], [-40, 34], [18, 32], [-6, 6]];
  for (const [dx, dy] of pts) {
    seeds += `<ellipse cx="${BURGER_CX + dx}" cy="${top + dy}" rx="4.6" ry="2" fill="${C.seed}" transform="rotate(${dx % 3 === 0 ? -14 : 10} ${BURGER_CX + dx} ${top + dy})"/>`;
  }
  return `<path d="M${L} ${y - 4}C${L} ${top + 6} ${BURGER_CX - 60} ${top} ${BURGER_CX} ${top}S${R} ${top + 6} ${R} ${y - 4}Q${R} ${y + 2} ${R - 8} ${y + 2}H${L + 8}Q${L} ${y + 2} ${L} ${y - 4}Z" fill="${C.bun}"/>` +
    `<path d="M${L + 12} ${top + 26}C${L + 30} ${top + 8} ${BURGER_CX - 30} ${top + 6} ${BURGER_CX + 10} ${top + 7}" fill="none" stroke="${C.bunHi}" stroke-width="6" stroke-linecap="round"/>` +
    seeds;
}

function bottomBun(y) {
  return `<path d="M${BURGER_L} ${y}H${BURGER_R}V${y + 10}C${BURGER_R} ${y + 22} ${BURGER_R - 12} ${y + 24} ${BURGER_R - 26} ${y + 24}H${BURGER_L + 26}C${BURGER_L + 12} ${y + 24} ${BURGER_L} ${y + 22} ${BURGER_L} ${y + 10}Z" fill="${C.bunLow}"/>` +
    `<path d="M${BURGER_L + 10} ${y + 5}H${BURGER_R - 10}" stroke="${C.bun}" stroke-width="3" stroke-linecap="round"/>`;
}

/** Papas nativas: yellow and purple-skinned wedges in a red paper box, beside every burger. */
function nativeFries(x = 244, y = 112, scale = 1) {
  const wedges = [
    [8, 14, -14, C.potato], [18, 6, -4, C.potatoPurple], [28, 10, 8, C.potato], [38, 4, 16, C.potato],
    [14, 0, -8, C.potato], [32, -2, 6, C.potatoPurple], [24, -4, 0, C.potato],
  ];
  let w = '';
  for (const [dx, dy, r, fill] of wedges) {
    w += `<rect x="${dx}" y="${dy}" width="9" height="34" rx="3" fill="${fill}" transform="rotate(${r} ${dx + 4} ${dy + 30})"/>`;
    if (fill === C.potato) w += `<rect x="${dx + 6}" y="${dy + 2}" width="3" height="28" rx="1.5" fill="${C.potatoSkin}" opacity=".55" transform="rotate(${r} ${dx + 4} ${dy + 30})"/>`;
  }
  return `<g transform="translate(${x} ${y}) scale(${scale})">${w}` +
    `<path d="M0 26H56L50 72H6Z" fill="${C.red}"/><path d="M3 26H53L51 36H5Z" fill="${C.redDark}"/>` +
    `<path d="M18 46h20M20 56h16" stroke="#f6d9d2" stroke-width="3" stroke-linecap="round" opacity=".7"/></g>`;
}

const BURGER_RECIPES = {
  // bottom → top, as listed on the menu
  m1: { layers: ['patty', 'onion', 'tomato', 'lettuce'], fries: true },
  m2: { layers: ['patty', 'cheese', 'onion', 'tomato', 'lettuce'], fries: true },
  m3: { layers: ['patty', 'cheese', 'bacon', 'tomato', 'lettuce'], fries: true },
  m4: { layers: ['patty', 'cheese', 'bacon', 'egg', 'tomato', 'lettuce'], fries: true, thick: true },
  m5: { layers: ['patty', 'cheese', 'cheese', 'jam', 'bacon', 'egg', 'tomato'], fries: true, thick: true, tallBun: true },
  m6: { layers: ['patty', 'cheese', 'bacon', 'patty', 'cheese', 'bacon', 'lettuce', 'crispy'], fries: true, tallBun: true },
};

function burgerSvg(recipe) {
  const parts = [];
  let y = 150; // top of bottom bun
  for (const key of recipe.layers) {
    const layer = LAYERS[key];
    const h = layer.h + (key === 'patty' && recipe.thick ? 4 : 0);
    y -= h - (key === 'cheese' ? 2 : 0);
    parts.push(layer.draw(y, layer.h, { thick: recipe.thick }));
  }
  const bunH = recipe.tallBun ? 62 : 56;
  const total = 174 - (y - bunH);
  const scale = Math.min(1, 164 / total);
  // Layers are pushed bottom-first; draw them top-last so upper layers overlap lower ones.
  const ordered = bottomBun(150) + parts.join('') + topBun(y - 1, recipe.tallBun);
  const pivotY = 174;
  const stack = scale < 1
    ? `<g transform="translate(${BURGER_CX} ${pivotY}) scale(${scale.toFixed(3)}) translate(${-BURGER_CX} ${-pivotY})">${ordered}</g>`
    : ordered;
  return svg(shadow(BURGER_CX + 30, 128) + stack + (recipe.fries ? nativeFries() : ''));
}

/* ------------------------------------------------------------------ */
/* Wings                                                               */
/* ------------------------------------------------------------------ */

function wing(x, y, rot, sauce, { crispy = false, scale = 1 } = {}) {
  const tex = crispy
    ? `<g fill="#b8752a" opacity=".7"><circle cx="-10" cy="-3" r="2"/><circle cx="-2" cy="3" r="2.2"/><circle cx="6" cy="-4" r="1.8"/><circle cx="12" cy="2" r="2"/><circle cx="-14" cy="4" r="1.6"/><circle cx="2" cy="-7" r="1.5"/></g>`
    : `<ellipse cx="-2" cy="-5" rx="11" ry="3" fill="#ffffff" opacity=".28"/>`;
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${scale})">` +
    `<path d="M-24 0C-24 -13 6 -16 18 -7C25 -2 25 6 18 9C6 16 -24 13 -24 0Z" fill="${sauce}"/>` +
    `<path d="M-24 0C-24 7 -10 12 6 11" fill="none" stroke="#000" stroke-width="3" opacity=".12"/>` +
    `<circle cx="-27" cy="-2" r="4.2" fill="#f2e2c1"/><circle cx="-27" cy="3" r="4.2" fill="#f2e2c1"/>${tex}</g>`;
}

function basket(cx = 160, wide = false) {
  const hw = wide ? 132 : 104;
  return `<path d="M${cx - hw} 118H${cx + hw}L${cx + hw - 16} 176Q${cx + hw - 18} 182 ${cx + hw - 26} 182H${cx - hw + 26}Q${cx - hw + 18} 182 ${cx - hw + 16} 176Z" fill="${C.basket}"/>` +
    `<path d="M${cx - hw + 10} 118L${cx - hw + 30} 96H${cx + hw - 30}L${cx + hw - 10} 118Z" fill="${C.paper}"/>` +
    `<path d="M${cx - hw + 30} 96L${cx - hw + 22} 108M${cx - 40} 96L${cx - 44} 118M${cx + 20} 96L${cx + 22} 118M${cx + hw - 30} 96L${cx + hw - 20} 110" stroke="${C.red}" stroke-width="5" opacity=".5"/>` +
    `<path d="M${cx - hw + 6} 128H${cx + hw - 6}" stroke="#5a4232" stroke-width="3" stroke-dasharray="8 6"/>`;
}

function sauceCup(x, y, fill) {
  return `<g transform="translate(${x} ${y})"><path d="M-14 0H14L11 16H-11Z" fill="#f4f1ea"/><ellipse cx="0" cy="0" rx="14" ry="4.5" fill="${fill}"/></g>`;
}

function sausageSlices(points) {
  return points.map(([x, y, r = 7]) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${C.sausage}"/><circle cx="${x}" cy="${y}" r="${r - 2.6}" fill="${C.sausageIn}"/><path d="M${x - r + 3} ${y - 1}h${2 * r - 6}" stroke="${C.sausage}" stroke-width="1.4" opacity=".6"/>`
  ).join('');
}

const WING_FLAVORS = {
  crispy: { sauce: '#d99a3e', crispy: true, garnish: (cx) => sauceCup(cx + 92, 150, '#f4f1ea') },
  bbq: { sauce: '#6e2c14', garnish: (cx) => `<g fill="#f5e9c9">${[[-30, 112], [-6, 104], [20, 116], [40, 106], [-50, 120]].map(([dx, y]) => `<ellipse cx="${cx + dx}" cy="${y}" rx="2.6" ry="1.2"/>`).join('')}</g>` + sauceCup(cx + 92, 150, '#5a2410') },
  acevichada: { sauce: '#efd58c', garnish: (cx) =>
    `<g stroke="#9b2c63" stroke-width="3" fill="none" stroke-linecap="round"><path d="M${cx - 40} 104q8 -8 16 0"/><path d="M${cx + 8} 98q8 -8 16 0"/><path d="M${cx + 30} 112q8 -8 16 0"/></g>` +
    `<g fill="${C.mint}"><circle cx="${cx - 18}" cy="110" r="3.4"/><circle cx="${cx + 26}" cy="104" r="3"/><circle cx="${cx - 52}" cy="116" r="2.8"/></g>` + sauceCup(cx + 92, 150, '#f2e4b0') },
  buffalo: { sauce: '#d4461f', garnish: (cx) =>
    `<g transform="translate(${cx + 86} 120) rotate(-18)"><rect x="0" y="0" width="12" height="44" rx="5" fill="#8fbf5a"/><path d="M4 4v36" stroke="#b7dd86" stroke-width="2"/></g>` + sauceCup(cx - 96, 152, '#eef0e6') },
  honey: { sauce: '#e2a92a', garnish: (cx) =>
    `<path d="M${cx - 50} 100q20 10 40 0t40 0t40 0" fill="none" stroke="#f6d25a" stroke-width="3.5" stroke-linecap="round"/>` + sauceCup(cx + 92, 150, '#e8c23c') },
  maracumango: { sauce: '#f0862a', garnish: (cx) =>
    `<g fill="#f7b733"><rect x="${cx - 46}" y="98" width="9" height="9" rx="2"/><rect x="${cx + 14}" y="94" width="9" height="9" rx="2" transform="rotate(14 ${cx + 18} 98)"/><rect x="${cx + 40}" y="108" width="8" height="8" rx="2"/></g>` +
    `<path d="M${cx - 8} 104q6 -14 14 -10q-2 8 -14 10z" fill="#d42a2a"/><path d="M${cx + 4} 95l4 -5" stroke="${C.mint}" stroke-width="2.4" stroke-linecap="round"/>` + sauceCup(cx + 92, 150, '#f39a2b') },
};

const WING_SINGLE = { m7: 'crispy', m8: 'bbq', m9: 'acevichada', m10: 'buffalo', m11: 'honey', m12: 'maracumango' };

function wingsSvg(flavorKey) {
  const f = WING_FLAVORS[flavorKey];
  const cx = 150;
  const wings = [
    [-52, 132, -18], [-12, 128, 12], [30, 134, -8], [-34, 112, 24], [8, 110, -22], [48, 114, 16],
  ].map(([dx, y, r]) => wing(cx + dx, y, r, f.sauce, { crispy: f.crispy })).join('');
  const fries = nativeFries(226, 104, 0.78);
  return svg(shadow(cx + 10, 130) + fries + basket(cx) + wings + f.garnish(cx));
}

function countTag(x, y, n) {
  return `<g transform="translate(${x} ${y})"><circle r="19" fill="#18181b"/><circle r="16" fill="#f3bb3a"/>` +
    `<text x="0" y="5.5" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="800" font-size="15" fill="#18181b">${n}</text></g>`;
}

const COMBOS = {
  m13: { n: 6, flavors: ['crispy', 'bbq'] },
  m14: { n: 12, flavors: ['buffalo', 'honey', 'bbq', 'acevichada'] },
  m15: { n: 18, flavors: ['maracumango', 'crispy', 'buffalo', 'honey'] },
  m16: { n: 24, flavors: ['crispy', 'bbq', 'acevichada', 'buffalo', 'honey', 'maracumango'] },
};

function comboSvg({ n, flavors }) {
  const cx = 160;
  const shown = Math.min(n, 12);
  const cols = shown <= 6 ? 3 : shown <= 8 ? 4 : 6;
  let wings = '';
  for (let i = 0; i < shown; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const span = cols === 6 ? 34 : 44;
    const x = cx - ((cols - 1) * span) / 2 + col * span + (row % 2 ? 10 : 0);
    const y = 146 - row * 18;
    const fl = WING_FLAVORS[flavors[i % flavors.length]];
    wings += wing(x, y, (i * 37) % 50 - 25, fl.sauce, { crispy: fl.crispy, scale: cols === 6 ? 0.78 : 0.9 });
  }
  const side = sausageSlices([[cx - 110, 104], [cx - 96, 112], [cx + 104, 108], [cx + 116, 100]]);
  const cups = flavors.slice(0, 4).map((k, i) => sauceCup(cx - 54 + i * 36, 186, WING_FLAVORS[k].sauce)).join('');
  return svg(shadow(cx, 146, 186) + nativeFries(cx - 150, 88, 0.72) + basket(cx, true) + side + wings + cups + countTag(cx + 124, 52, n));
}

/* ------------------------------------------------------------------ */
/* Salchipapas & broster                                               */
/* ------------------------------------------------------------------ */

function tray(cx = 160) {
  return `<path d="M${cx - 120} 120Q${cx} 106 ${cx + 120} 120L${cx + 104} 178Q${cx} 190 ${cx - 104} 178Z" fill="${C.paper}"/>` +
    `<path d="M${cx - 120} 120Q${cx} 106 ${cx + 120} 120" fill="none" stroke="${C.red}" stroke-width="6"/>` +
    `<path d="M${cx - 104} 178Q${cx} 190 ${cx + 104} 178" fill="none" stroke="#e4d6bc" stroke-width="4"/>`;
}

function potatoPile(cx = 160) {
  const pieces = [
    [-80, 112, -30, C.potato], [-56, 104, 20, C.potatoPurple], [-30, 100, -10, C.potato], [-6, 98, 34, C.potato],
    [18, 100, -26, C.potatoPurple], [44, 102, 12, C.potato], [70, 108, -18, C.potato], [-66, 124, 50, C.potato],
    [-40, 118, -48, C.potato], [-12, 116, 8, C.potatoPurple], [14, 118, 60, C.potato], [40, 120, -40, C.potato], [64, 124, 26, C.potatoPurple],
  ];
  return pieces.map(([dx, y, r, fill]) =>
    `<rect x="${cx + dx}" y="${y}" width="30" height="11" rx="4" fill="${fill}" transform="rotate(${r} ${cx + dx + 15} ${y + 5})"/>` +
    (fill === C.potato ? `<rect x="${cx + dx + 2}" y="${y + 7}" width="26" height="3" rx="1.5" fill="${C.potatoSkin}" opacity=".5" transform="rotate(${r} ${cx + dx + 15} ${y + 5})"/>` : '')
  ).join('');
}

function sausageChunks(cx, pts, color = C.sausage) {
  return pts.map(([dx, y, r]) =>
    `<g transform="translate(${cx + dx} ${y}) rotate(${r})"><rect x="-14" y="-6" width="28" height="12" rx="6" fill="${color}"/>` +
    `<path d="M-6 -6v12M4 -6v12" stroke="#000" stroke-width="1.6" opacity=".2"/><ellipse cx="14" cy="0" rx="3" ry="5.6" fill="${C.sausageIn}"/></g>`
  ).join('');
}

const nugget = (x, y, r) =>
  `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M-14 -4C-14 -12 4 -13 12 -8C18 -3 16 9 6 10C-6 12 -14 6 -14 -4Z" fill="${C.chicken}"/>` +
  `<g fill="${C.chickenDark}" opacity=".6"><circle cx="-6" cy="-3" r="1.6"/><circle cx="3" cy="2" r="1.8"/><circle cx="8" cy="-4" r="1.4"/></g></g>`;

const drumstick = (x, y, r, s = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M-30 0C-30 -20 6 -24 18 -10C24 -3 22 8 14 12C2 20 -30 18 -30 0Z" fill="${C.chickenDark}"/>` +
  `<path d="M-26 -2C-26 -16 2 -19 12 -9" fill="none" stroke="${C.crispy}" stroke-width="5" stroke-linecap="round"/>` +
  `<g fill="#8a5a24" opacity=".6"><circle cx="-14" cy="0" r="2"/><circle cx="-4" cy="6" r="2.2"/><circle cx="4" cy="-4" r="1.8"/><circle cx="-20" cy="8" r="1.8"/></g>` +
  `<rect x="16" y="-3" width="20" height="7" rx="3.5" fill="#f2e2c1"/><circle cx="37" cy="-2" r="4.2" fill="#f2e2c1"/><circle cx="37" cy="4" r="4.2" fill="#f2e2c1"/></g>`;

function shreddedChicken(cx, y) {
  let out = '';
  const strands = [[-40, 0, -20], [-26, -6, 14], [-12, 2, -8], [4, -6, 22], [18, 0, -14], [32, -4, 10], [-30, 8, 30], [10, 8, -30]];
  for (const [dx, dy, r] of strands) out += `<rect x="${cx + dx}" y="${y + dy}" width="20" height="5" rx="2.5" fill="${C.shredded}" transform="rotate(${r} ${cx + dx + 10} ${y + dy + 2})"/>`;
  return out;
}

const friedEgg = (x, y, s = 1) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-26 0C-28 -14 -6 -18 6 -14C22 -18 30 -4 24 6C18 16 -20 16 -26 0Z" fill="${C.egg}"/><circle cx="0" cy="-2" r="9" fill="${C.yolk}"/><circle cx="-3" cy="-5" r="2.6" fill="#ffd27a"/></g>`;

const baconStrip = (x, y, r) =>
  `<g transform="translate(${x} ${y}) rotate(${r})"><path d="${wave(-28, 28, 0, 4, 14)}" fill="none" stroke="${C.bacon}" stroke-width="8" stroke-linecap="round"/>` +
  `<path d="${wave(-26, 26, -1, 4, 14)}" fill="none" stroke="${C.baconFat}" stroke-width="2" stroke-linecap="round" stroke-dasharray="10 8"/></g>`;

const cheeseDrizzle = cx =>
  `<path d="M${cx - 70} 104C${cx - 50} 92 ${cx - 30} 118 ${cx - 6} 102S${cx + 40} 92 ${cx + 66} 106C${cx + 50} 116 ${cx + 30} 112 ${cx + 10} 118S${cx - 50} 120 ${cx - 70} 104Z" fill="${C.cheeseSauce}"/>` +
  `<path d="M${cx - 40} 104q20 -8 40 0" stroke="#ffe08a" stroke-width="3" fill="none" stroke-linecap="round"/>`;

const SALCHI = {
  m17: cx => sausageChunks(cx, [[-50, 98, -20], [30, 96, 24]]) + nugget(cx - 14, 92, -10) + nugget(cx + 14, 104, 18) + nugget(cx + 62, 100, -6) + nugget(cx - 78, 104, 12),
  m18: cx => sausageChunks(cx, [[-56, 100, -22], [-20, 92, 10], [16, 98, -14], [52, 94, 18], [-36, 110, 30], [34, 110, -26]]),
  m19: cx => sausageChunks(cx, [[-66, 104, -20], [60, 106, 22]]) + drumstick(cx - 6, 92, -12, 1.05),
  m20: cx => sausageChunks(cx, [[-62, 102, -18], [58, 104, 20], [-4, 110, 6]]) + shreddedChicken(cx - 4, 92),
  m21: cx => sausageChunks(cx, [[-56, 100, -18], [4, 94, 12], [50, 100, -10]]) + cheeseDrizzle(cx),
  m22: cx => sausageChunks(cx, [[-64, 104, -16], [62, 106, 18]]) + baconStrip(cx - 4, 112, -6) + friedEgg(cx - 32, 94, 0.9) + friedEgg(cx + 30, 92, 0.9),
  m23: cx => sausageChunks(cx, [[-66, 106, -16], [-36, 112, 20]]) + sausageChunks(cx, [[52, 108, 14], [74, 100, -22]], C.sausageArq) + shreddedChicken(cx + 6, 100) + friedEgg(cx - 6, 88, 0.9),
};

function salchiSvg(id) {
  const cx = 160;
  const zoom = (k, body) => `<g transform="translate(${cx} 112) scale(${k}) translate(${-cx} -112)">${body}</g>`;
  return svg(shadow(cx, 128) + tray(cx) + zoom(1.12, potatoPile(cx)) + zoom(1.35, SALCHI[id](cx)));
}

/* ------------------------------------------------------------------ */
/* Drinks                                                              */
/* ------------------------------------------------------------------ */

function bottle(x, liquid, label, cap, { s = 1, labelText = '' } = {}) {
  return `<g transform="translate(${x} 0) scale(${s}) translate(0 ${(1 - s) * 180 / s})">` +
    `<path d="M-10 24H10V48C10 56 26 62 26 80V170Q26 180 16 180H-16Q-26 180 -26 170V80C-26 62 -10 56 -10 48Z" fill="${liquid}"/>` +
    `<path d="M-18 84C-18 74 -14 68 -8 64" stroke="#ffffff" stroke-width="4" fill="none" opacity=".35" stroke-linecap="round"/>` +
    `<rect x="-12" y="14" width="24" height="12" rx="3" fill="${cap}"/>` +
    `<rect x="-26" y="104" width="52" height="40" fill="${label}"/>` +
    (labelText ? `<path d="M-18 124h36" stroke="#ffffff" stroke-width="5" stroke-linecap="round" opacity=".85"/><path d="M-12 134h24" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity=".6"/>` : '') +
    `<path d="M-20 160V172" stroke="#ffffff" stroke-width="3" opacity=".3" stroke-linecap="round"/></g>`;
}

function iceCubes(x, y, n = 3) {
  let out = '';
  for (let i = 0; i < n; i++) out += `<rect x="${x + (i % 2) * 14 - 7}" y="${y + i * 12}" width="14" height="13" rx="3" fill="${C.ice}" opacity=".75" transform="rotate(${i * 17 - 12} ${x} ${y + i * 12})"/>`;
  return out;
}

function limeWedge(x, y, r = 0, color = C.lime, rind = C.limeDark) {
  return `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M-16 0A16 16 0 0 1 16 0Z" fill="${rind}"/><path d="M-13 0A13 13 0 0 1 13 0Z" fill="${color}"/>` +
    `<path d="M0 0V-12M0 0L-9 -8M0 0L9 -8" stroke="#ffffff" stroke-width="1.4" opacity=".7"/></g>`;
}

function mintLeaves(x, y) {
  return `<g transform="translate(${x} ${y})"><path d="M0 0C-12 -6 -14 -20 -2 -24C6 -16 6 -6 0 0Z" fill="${C.mint}"/><path d="M2 0C10 -10 24 -10 26 0C16 6 8 6 2 0Z" fill="${C.mintDark}"/><path d="M-1 -2C-6 -12 -14 -14 -14 -22" stroke="${C.mintDark}" stroke-width="1.2" fill="none"/></g>`;
}

const straw = (x1, y1, x2, y2, color = '#e9483a') =>
  `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${color}" stroke-width="5" stroke-linecap="round"/><path d="M${x1} ${y1}L${x2} ${y2}" stroke="#ffffff" stroke-width="5" stroke-dasharray="4 6" stroke-linecap="butt" opacity=".6"/>`;

function highball(cx, liquid, { top = 50, extra = '', fizz = false } = {}) {
  return `<path d="M${cx - 32} 40H${cx + 32}L${cx + 27} 172Q${cx + 26} 180 ${cx + 18} 180H${cx - 18}Q${cx - 26} 180 ${cx - 27} 172Z" fill="${C.glass}" opacity=".55"/>` +
    `<path d="M${cx - 30} ${top}H${cx + 30}L${cx + 26} 170Q${cx + 25} 176 ${cx + 18} 176H${cx - 18}Q${cx - 25} 176 ${cx - 26} 170Z" fill="${liquid}"/>` +
    (fizz ? `<g fill="#ffffff" opacity=".6"><circle cx="${cx - 12}" cy="${top + 40}" r="2"/><circle cx="${cx + 6}" cy="${top + 70}" r="2.4"/><circle cx="${cx + 14}" cy="${top + 30}" r="1.6"/><circle cx="${cx - 4}" cy="${top + 100}" r="1.8"/></g>` : '') +
    extra +
    `<path d="M${cx - 32} 40H${cx + 32}L${cx + 27} 172Q${cx + 26} 180 ${cx + 18} 180H${cx - 18}Q${cx - 26} 180 ${cx - 27} 172Z" fill="none" stroke="${C.glassLine}" stroke-width="3"/>` +
    `<path d="M${cx - 22} 56V150" stroke="#ffffff" stroke-width="4" opacity=".4" stroke-linecap="round"/>`;
}

function rocks(cx, liquid, { top = 112, extra = '' } = {}) {
  return `<path d="M${cx - 38} 96H${cx + 38}L${cx + 34} 174Q${cx + 33} 180 ${cx + 26} 180H${cx - 26}Q${cx - 33} 180 ${cx - 34} 174Z" fill="${C.glass}" opacity=".55"/>` +
    `<path d="M${cx - 36} ${top}H${cx + 36}L${cx + 33} 172Q${cx + 32} 176 ${cx + 26} 176H${cx - 26}Q${cx - 32} 176 ${cx - 33} 172Z" fill="${liquid}"/>` + extra +
    `<path d="M${cx - 38} 96H${cx + 38}L${cx + 34} 174Q${cx + 33} 180 ${cx + 26} 180H${cx - 26}Q${cx - 33} 180 ${cx - 34} 174Z" fill="none" stroke="${C.glassLine}" stroke-width="3"/>` +
    `<path d="M${cx - 28} 108V160" stroke="#ffffff" stroke-width="4" opacity=".4" stroke-linecap="round"/>`;
}

function coupe(cx, liquid, { extra = '' } = {}) {
  return `<path d="M${cx - 56} 56Q${cx} 140 ${cx + 56} 56Z" fill="${C.glass}" opacity=".5"/>` +
    `<path d="M${cx - 50} 64Q${cx} 134 ${cx + 50} 64Z" fill="${liquid}"/>` + extra +
    `<path d="M${cx - 56} 56Q${cx} 140 ${cx + 56} 56Z" fill="none" stroke="${C.glassLine}" stroke-width="3"/>` +
    `<path d="M${cx} 98V170" stroke="${C.glassLine}" stroke-width="5"/><ellipse cx="${cx}" cy="174" rx="30" ry="6" fill="${C.glass}" stroke="${C.glassLine}" stroke-width="3"/>`;
}

function hurricane(cx, liquid, { extra = '' } = {}) {
  const outline = `M${cx - 30} 30C${cx - 34} 60 ${cx - 16} 80 ${cx - 22} 110C${cx - 30} 140 ${cx - 14} 152 ${cx - 6} 156V170H${cx + 6}V156C${cx + 14} 152 ${cx + 30} 140 ${cx + 22} 110C${cx + 16} 80 ${cx + 34} 60 ${cx + 30} 30Z`;
  return `<path d="${outline}" fill="${C.glass}" opacity=".5"/>` +
    `<path d="M${cx - 29} 44C${cx - 30} 62 ${cx - 15} 82 ${cx - 20} 110C${cx - 27} 138 ${cx - 12} 150 ${cx} 152C${cx + 12} 150 ${cx + 27} 138 ${cx + 20} 110C${cx + 15} 82 ${cx + 30} 62 ${cx + 29} 44Z" fill="${liquid}"/>` + extra +
    `<path d="${outline}" fill="none" stroke="${C.glassLine}" stroke-width="3"/><ellipse cx="${cx}" cy="174" rx="26" ry="6" fill="${C.glass}" stroke="${C.glassLine}" stroke-width="3"/>`;
}

const DRINKS = {
  m24: () => svg(shadow(160, 50) + bottle(160, '#f4c51c', '#1f4fa3', '#1f4fa3', { labelText: true })),
  m25: () => svg(shadow(160, 50) + bottle(160, '#2f1810', '#d0262d', '#d0262d', { labelText: true })),
  m26: () => svg(shadow(160, 90) + bottle(128, '#f38a1f', '#1e5fb0', '#1e5fb0', { s: 0.94, labelText: true }) + bottle(194, '#cfe8b4', '#2e8b3d', '#2e8b3d', { s: 0.94, labelText: true })),
  m45: () => svg(shadow(160, 120) +
    bottle(88, '#f4c51c', '#1f4fa3', '#1f4fa3', { s: 0.8, labelText: true }) + bottle(136, '#2f1810', '#d0262d', '#d0262d', { s: 0.8, labelText: true }) +
    bottle(184, '#f38a1f', '#1e5fb0', '#1e5fb0', { s: 0.8, labelText: true }) + bottle(232, '#cfe8b4', '#2e8b3d', '#2e8b3d', { s: 0.8, labelText: true })),
  m27: () => svg(shadow(160, 46) + bottle(160, '#d8eef8', '#ffffff', '#2a7fc0', { labelText: false }).replace('fill="#ffffff"/>', 'fill="#5aa9dc"/>') +
    `<path d="M144 124q16 -10 32 0" stroke="#ffffff" stroke-width="3" fill="none"/>`),
  m28: () => svg(shadow(150, 92) +
    `<path d="M98 50H192L198 70C224 74 232 110 210 130L204 128C220 110 214 86 198 84L194 170Q192 180 182 180H108Q98 180 96 170Z" fill="${C.glass}" opacity=".55"/>` +
    `<path d="M102 74H190L186 168Q184 174 176 174H114Q106 174 104 168Z" fill="#f2c13a"/>` +
    `<g fill="#ffffff" opacity=".55"><circle cx="124" cy="110" r="3"/><circle cx="160" cy="130" r="2.4"/><circle cx="140" cy="150" r="2"/></g>` +
    iceCubes(150, 82, 2) +
    `<path d="M98 50H192L198 70C224 74 232 110 210 130L204 128C220 110 214 86 198 84L194 170Q192 180 182 180H108Q98 180 96 170Z" fill="none" stroke="${C.glassLine}" stroke-width="3"/>` +
    `<g transform="translate(250 150)"><circle r="22" fill="#f0c23a"/><circle r="17" fill="#f6e27a"/><g fill="#3a2a1a"><circle cx="-6" cy="-4" r="2"/><circle cx="5" cy="-6" r="2"/><circle cx="7" cy="5" r="2"/><circle cx="-4" cy="7" r="2"/><circle cx="0" cy="0" r="2"/></g></g>`),
  m29: () => svg(shadow(160, 82) +
    `<path d="M106 92H198V150Q198 178 170 178H134Q106 178 106 150Z" fill="#f6efe6"/>` +
    `<path d="M198 104C224 104 226 146 198 146" fill="none" stroke="#f6efe6" stroke-width="10"/>` +
    `<ellipse cx="152" cy="96" rx="44" ry="8" fill="#c35a2a"/><ellipse cx="140" cy="94" rx="12" ry="3" fill="#e08a4a"/>` +
    `<path d="M132 80q-8 -14 0 -26t0 -26M156 78q-8 -14 0 -26t0 -26M180 80q-8 -14 0 -26" fill="none" stroke="#c9c2b8" stroke-width="4" stroke-linecap="round" opacity=".8"/>` +
    `<path d="M112 120h80" stroke="#d65a3a" stroke-width="6" opacity=".5"/>` +
    `<g transform="translate(240 156)"><circle r="18" fill="#f2b632"/><path d="M-10 -10L10 10M10 -10L-10 10M0 -14V14M-14 0H14" stroke="#c98a1a" stroke-width="1.6"/></g>`),
  m30: () => svg(shadow(160, 52) +
    `<path d="M126 70H194L184 176Q183 180 178 180H142Q137 180 136 176Z" fill="${C.glass}" opacity=".6"/>` +
    `<path d="M128 84H192L183 174H137Z" fill="#a8744c"/><path d="M130 110H190M132 140H188" stroke="#d9b48c" stroke-width="5" opacity=".7"/>` +
    `<path d="M122 76C118 56 136 52 146 56C148 40 172 40 176 54C190 50 200 64 196 76Z" fill="${C.cream}"/>` +
    `<g fill="#2a1a12"><circle cx="146" cy="60" r="3"/><circle cx="166" cy="54" r="2.6"/><circle cx="178" cy="66" r="3"/><circle cx="156" cy="70" r="2.4"/></g>` +
    straw(176, 70, 196, 16, '#2a1a12') +
    `<path d="M126 70H194L184 176Q183 180 178 180H142Q137 180 136 176Z" fill="none" stroke="${C.glassLine}" stroke-width="3"/>`),
};

function frostCup(cx, liquid, garnish = '') {
  return `<path d="M${cx - 34} 84H${cx + 34}L${cx + 24} 178Q${cx + 23} 182 ${cx + 18} 182H${cx - 18}Q${cx - 23} 182 ${cx - 24} 178Z" fill="${liquid}"/>` +
    `<path d="M${cx - 38} 84C${cx - 38} 50 ${cx + 38} 50 ${cx + 38} 84Z" fill="${liquid}" opacity=".85"/>` +
    `<g fill="#ffffff" opacity=".45"><circle cx="${cx - 14}" cy="${74}" r="4"/><circle cx="${cx + 10}" cy="${66}" r="3"/><circle cx="${cx + 4}" cy="${110}" r="3"/><circle cx="${cx - 10}" cy="${140}" r="2.6"/></g>` +
    `<path d="M${cx - 38} 84C${cx - 38} 50 ${cx + 38} 50 ${cx + 38} 84" fill="none" stroke="${C.glassLine}" stroke-width="3"/>` +
    `<path d="M${cx - 38} 84H${cx + 38}" stroke="${C.glassLine}" stroke-width="4"/>` +
    `<path d="M${cx - 34} 84H${cx + 34}L${cx + 24} 178Q${cx + 23} 182 ${cx + 18} 182H${cx - 18}Q${cx - 23} 182 ${cx - 24} 178Z" fill="none" stroke="${C.glassLine}" stroke-width="3"/>` +
    straw(cx + 8, 70, cx + 26, 18, '#3a3a3a') + garnish;
}

const CHICHA = '#6d2a6e';
const LEMONADE = '#d6e66a';
DRINKS.m42 = () => svg(shadow(160, 52) + frostCup(160, CHICHA, `<g transform="translate(222 158)"><ellipse rx="14" ry="20" fill="#4a1a4c"/><path d="M-8 -14q8 -10 16 0" stroke="#7aa83f" stroke-width="3" fill="none"/></g>`));
DRINKS.m43 = () => svg(shadow(160, 52) + frostCup(160, LEMONADE, limeWedge(222, 168, 0, C.lemon, '#c9b52a')));
DRINKS.m44 = () => svg(shadow(160, 100) + `<g transform="translate(-44 0)">${frostCup(160, CHICHA)}</g><g transform="translate(44 0)">${frostCup(160, LEMONADE)}</g>`);

/* ------------------------------------------------------------------ */
/* Cocktails                                                           */
/* ------------------------------------------------------------------ */

const COCKTAILS = {
  m31: () => svg(shadow(160, 60) + coupe(160, '#f2c84a', { extra:
    `<g fill="#3a2a1a"><circle cx="146" cy="76" r="2.2"/><circle cx="160" cy="80" r="2.2"/><circle cx="174" cy="74" r="2.2"/><circle cx="152" cy="88" r="2"/></g>` +
    `<path d="M126 68q34 14 68 0" stroke="#fbf1dc" stroke-width="5" fill="none" opacity=".9"/>` }) +
    `<g transform="translate(226 70)"><circle r="20" fill="#7b3e74"/><circle r="15" fill="#f2c84a"/><g fill="#3a2a1a"><circle cx="-5" cy="-3" r="2"/><circle cx="5" cy="-4" r="2"/><circle cx="2" cy="6" r="2"/></g></g>`),
  m32: () => svg(shadow(160, 50) + hurricane(160, '#fbf3df', { extra:
    `<g transform="translate(186 40)"><path d="M-18 0L18 0L0 26Z" fill="#f2c13a"/><path d="M-12 0L-8 -16M0 0L0 -20M10 0L8 -16" stroke="${C.mint}" stroke-width="4" stroke-linecap="round"/></g>` +
    `<circle cx="142" cy="46" r="6" fill="#d21f3c"/><path d="M142 40q4 -12 12 -14" stroke="#5a8a2a" stroke-width="2" fill="none"/>` }) + straw(170, 60, 196, 8, '#f2c13a')),
  m33: () => svg(shadow(160, 50) + highball(160, '#e9f3d8', { top: 54, fizz: true, extra:
    mintLeaves(146, 150) + mintLeaves(170, 110) + mintLeaves(150, 84) + limeWedge(170, 160, 180) + iceCubes(160, 64, 3) }) +
    mintLeaves(176, 44) + straw(170, 60, 190, 12, '#4f9a4a')),
  m34: () => svg(shadow(160, 50) + highball(160, '#5a2f17', { top: 58, fizz: true, extra:
    mintLeaves(148, 150) + mintLeaves(170, 112) + limeWedge(150, 92, 180) + iceCubes(160, 66, 3) }) +
    mintLeaves(174, 46) + `<rect x="98" y="120" width="22" height="58" rx="4" fill="#1f3a22"/><rect x="104" y="106" width="10" height="16" fill="#1f3a22"/><rect x="100" y="138" width="18" height="16" fill="#e7b04a"/>`),
  m35: () => svg(shadow(160, 50) + highball(160, '#f1e3a8', { top: 52, fizz: true, extra: iceCubes(160, 62, 4) + limeWedge(158, 150, 200) }) +
    limeWedge(190, 44, -30) + `<path d="M184 30v20" stroke="#6f9a24" stroke-width="3"/>`),
  m36: () => svg(shadow(160, 60) + coupe(160, '#f2a6c4', { extra:
    `<path d="M124 68q36 16 72 0" stroke="#fde3ee" stroke-width="6" fill="none"/>` }) +
    `<circle cx="196" cy="56" r="7" fill="#d21f3c"/><path d="M196 50q2 -12 10 -14" stroke="#5a8a2a" stroke-width="2" fill="none"/>`),
  m37: () => svg(shadow(160, 56) + rocks(160, '#e9e6b6', { top: 120, extra:
    `<path d="M124 100H196V122H124Z" fill="#fbf7ea"/><g fill="#a8322a"><circle cx="148" cy="108" r="3"/><circle cx="162" cy="112" r="2.6"/><circle cx="176" cy="106" r="3"/></g>` }) +
    limeWedge(214, 94, -24)),
  m38: () => svg(shadow(160, 50) + highball(160, '#3a1a10', { top: 56, fizz: true, extra: iceCubes(160, 66, 4) }) +
    limeWedge(188, 46, -20) + straw(168, 62, 186, 14, '#e9483a')),
  m39: () => svg(shadow(160, 50) + highball(160, '#f39a2b', { top: 54, extra:
    `<path d="M134 136H186L183 170Q182 176 176 176H144Q138 176 137 170Z" fill="#d9302a"/><path d="M134 128H186V140H134Z" fill="#ee5f2b" opacity=".85"/>` + iceCubes(160, 62, 2) }) +
    `<g transform="translate(192 46)"><circle r="18" fill="#f39a2b"/><circle r="14" fill="#f8c35a"/><path d="M0 -12V12M-12 0H12M-9 -9L9 9M9 -9L-9 9" stroke="#f39a2b" stroke-width="1.6"/></g>` +
    `<circle cx="146" cy="50" r="6" fill="#d21f3c"/>`),
  m40: () => svg(shadow(160, 56) + rocks(160, '#9b6a44', { top: 110, extra:
    `<path d="M124 110H196V122H124Z" fill="#c99a72"/><g fill="${C.cinnamon}"><circle cx="140" cy="114" r="1.8"/><circle cx="152" cy="116" r="1.6"/><circle cx="166" cy="113" r="1.8"/><circle cx="180" cy="117" r="1.6"/><circle cx="158" cy="119" r="1.4"/></g>` }) +
    `<rect x="210" y="112" width="34" height="8" rx="4" fill="${C.cinnamon}" transform="rotate(-20 227 116)"/><rect x="214" y="124" width="30" height="8" rx="4" fill="#7a4220" transform="rotate(-20 229 128)"/>`),
  m41: () => {
    const colors = ['#e9d8a6', '#c9772f', '#5a2f17', '#f4f6f8', '#efe3b0', '#d6f0e8', '#b87a2a', '#2f1810'];
    let shots = '';
    colors.forEach((col, i) => {
      const a = (i / colors.length) * Math.PI * 2 - Math.PI / 2;
      const x = 160 + Math.cos(a) * 62;
      const y = 110 + Math.sin(a) * 52;
      shots += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><path d="M-9 -14H9L7 12H-7Z" fill="${C.glass}" stroke="${C.glassLine}" stroke-width="1.6"/><path d="M-8 -6H8L7 11H-7Z" fill="${col}"/></g>`;
    });
    return svg(shadow(160, 96, 182, 10) +
      `<ellipse cx="160" cy="114" rx="92" ry="74" fill="#18181b"/><ellipse cx="160" cy="110" rx="86" ry="68" fill="#2c2c30"/>` +
      `<g stroke="#f3bb3a" stroke-width="2" opacity=".6">${[0, 1, 2, 3, 4, 5, 6, 7].map(i => { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; return `<path d="M160 110L${(160 + Math.cos(a) * 84).toFixed(1)} ${(110 + Math.sin(a) * 66).toFixed(1)}"/>`; }).join('')}</g>` +
      `<circle cx="160" cy="110" r="18" fill="#c8372d"/><circle cx="160" cy="110" r="7" fill="#f3bb3a"/>` + shots);
  },
};

/* ------------------------------------------------------------------ */

const BUILDERS = {
  ...Object.fromEntries(Object.entries(BURGER_RECIPES).map(([id, r]) => [id, () => burgerSvg(r)])),
  ...Object.fromEntries(Object.entries(WING_SINGLE).map(([id, f]) => [id, () => wingsSvg(f)])),
  ...Object.fromEntries(Object.entries(COMBOS).map(([id, c]) => [id, () => comboSvg(c)])),
  ...Object.fromEntries(Object.keys(SALCHI).map(id => [id, () => salchiSvg(id)])),
  ...DRINKS,
  ...COCKTAILS,
};

export const ILLUSTRATED_PRODUCT_IDS = Object.freeze(Object.keys(BUILDERS));

/** Returns the SVG markup for a catalog product id, or '' when it has no drawing. */
export function productIllustrationSvg(id) {
  const build = BUILDERS[id];
  return build ? build() : '';
}

export function productIllustrationPath(id) {
  return BUILDERS[id] ? `./illustrations/products/${id}.svg` : '';
}
