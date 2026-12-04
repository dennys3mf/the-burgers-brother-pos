import React from 'react';
import { productIllustrationPath } from '../../../public/product-illustrations.js';

/**
 * Flat SVG illustration per catalog product, built from its own recipe text so each item is
 * recognisable at a glance (layers of a burger, wing sauce colour, drink glass and colour).
 * Products without a known spec fall back to their category drawing.
 */

const C = {
  bun: '#d98a3d',
  bunLight: '#f3b968',
  seed: '#fff1cf',
  bottom: '#c9772f',
  patty: '#6b3f2a',
  pattyLine: '#8f5636',
  lettuce: '#7da444',
  tomato: '#d2452f',
  cheese: '#f2bf3a',
  bacon: '#b2442e',
  egg: '#fbf3dc',
  yolk: '#f0a52b',
  onion: '#efe3f0',
  crispy: '#e2a55b',
  fries: '#f4c24d',
  friesDark: '#e3a531',
  box: '#c8372d',
  sausage: '#b4523a',
  sausageDark: '#8a3a28',
  chicken: '#e2b073',
  glass: '#dfe7ec',
  glassLine: '#b8c5cd',
  mint: '#4f9a4a',
  lime: '#9cc83c',
};

const BURGERS = {
  m1: { lettuce: true, tomato: true, onion: true },
  m2: { lettuce: true, tomato: true, cheese: 1, onion: true },
  m3: { lettuce: true, tomato: true, cheese: 1, bacon: 1 },
  m4: { lettuce: true, tomato: true, cheese: 1, bacon: 1, egg: true },
  m5: { tomato: true, cheese: 2, bacon: 2, egg: true },
  m6: { lettuce: true, cheese: 2, bacon: 2, crispy: true, double: true },
};

const WINGS = {
  m7: { sauce: '#d9902f' },
  m8: { sauce: '#7a3417' },
  m9: { sauce: '#e9cf7c', dots: '#4f9a4a' },
  m10: { sauce: '#d1491f' },
  m11: { sauce: '#e2b02f' },
  m12: { sauce: '#f08a24', dots: '#c62f2f' },
  m13: { sauce: '#d9902f', alt: '#7a3417', count: 3, combo: true },
  m14: { sauce: '#d1491f', alt: '#e2b02f', count: 4, combo: true },
  m15: { sauce: '#7a3417', alt: '#f08a24', count: 5, combo: true },
  m16: { sauce: '#d1491f', alt: '#7a3417', count: 6, combo: true },
};

const SALCHI = {
  m17: { nuggets: true },
  m18: {},
  m19: { drumstick: true },
  m20: { shredded: true },
  m21: { cheese: true },
  m22: { eggs: 2, bacon: true },
  m23: { egg: true, shredded: true, second: true },
};

const DRINKS = {
  m45: { kind: 'bottle', liquid: '#3a1f14', label: '#c62f2f' },
  m24: { kind: 'bottle', liquid: '#f2c31c', label: '#1f4fa3' },
  m25: { kind: 'bottle', liquid: '#3a1f14', label: '#c62f2f' },
  m26: { kind: 'bottle', liquid: '#f08a24', label: '#2c8c3c' },
  m27: { kind: 'water' },
  m28: { kind: 'jar', liquid: '#f2c84b' },
  m29: { kind: 'mug', liquid: '#c8602f' },
  m30: { kind: 'frappe', liquid: '#8a5a3c' },
  m44: { kind: 'frost', liquid: '#7b3f8f' },
  m42: { kind: 'frost', liquid: '#7b3f8f' },
  m43: { kind: 'frost', liquid: '#d9e86a' },
};

const COCKTAILS = {
  m31: { glass: 'coupe', liquid: '#f2c84b', foam: true },
  m32: { glass: 'hurricane', liquid: '#f6ecc8', garnish: 'pineapple' },
  m33: { glass: 'highball', liquid: '#e6f0d0', garnish: 'mint' },
  m34: { glass: 'highball', liquid: '#7a4a1c', garnish: 'mint' },
  m35: { glass: 'highball', liquid: '#f1e3a6', garnish: 'lime' },
  m36: { glass: 'coupe', liquid: '#f2a0b8' },
  m37: { glass: 'rocks', liquid: '#efe6b8', foam: true, drops: true },
  m38: { glass: 'highball', liquid: '#4a2516', garnish: 'lime' },
  m39: { glass: 'highball', liquid: '#f39a2b', bottom: '#d23a3a' },
  m40: { glass: 'coupe', liquid: '#9b6a45' },
  m41: { glass: 'shots' },
};

function Burger({ s }) {
  const layers = [];
  let y = 64;
  const push = el => layers.push(el);
  // bottom bun
  push(<path key="bb" d={`M22 ${y}h76v4c0 7-6 10-13 10H35c-7 0-13-3-13-10Z`} fill={C.bottom} />);
  y -= 9;
  push(<rect key="p1" x="20" y={y} width="80" height="10" rx="5" fill={C.patty} />);
  if (s.double) {
    y -= 3;
    if (s.cheese) push(<path key="c0" d={`M21 ${y}h78l-12 7-15-4-13 5-13-5-14 4Z`} fill={C.cheese} />);
    y -= 9;
    push(<rect key="p2" x="20" y={y} width="80" height="10" rx="5" fill={C.patty} />);
  }
  for (let i = 0; i < (s.cheese || 0) && !(s.double && i > 0); i += 1) {
    y -= 4;
    push(<path key={`c${i + 1}`} d={`M20 ${y}h80l-13 8-14-5-13 6-14-6-13 5Z`} fill={C.cheese} />);
  }
  if (s.cheese === 2 && !s.double) {
    y -= 3;
    push(<path key="c9" d={`M22 ${y}h76l-12 6-14-4-12 5-13-5-13 4Z`} fill="#e6a92a" />);
  }
  for (let i = 0; i < (s.bacon || 0); i += 1) {
    y -= 4;
    push(<path key={`b${i}`} d={`M19 ${y + 2}c9-5 14 3 21-1s13 4 20 0 13 4 20 0 12 3 20-1`} stroke={C.bacon} strokeWidth="4" fill="none" strokeLinecap="round" />);
  }
  if (s.egg) {
    y -= 6;
    push(<ellipse key="e" cx="60" cy={y + 3} rx="30" ry="5" fill={C.egg} />);
    push(<ellipse key="ey" cx="63" cy={y + 2} rx="8" ry="3.5" fill={C.yolk} />);
  }
  if (s.tomato) {
    y -= 4;
    push(<rect key="t" x="24" y={y} width="72" height="5" rx="2.5" fill={C.tomato} />);
  }
  if (s.onion) {
    y -= 3;
    push(<path key="o" d={`M28 ${y + 2}h64`} stroke={C.onion} strokeWidth="3" strokeLinecap="round" strokeDasharray="10 4" />);
  }
  if (s.crispy) {
    y -= 4;
    push(<path key="cr" d={`M24 ${y + 3}l6-4 5 4 6-4 5 4 6-4 5 4 6-4 5 4 6-4 5 4 6-4 5 4`} stroke={C.crispy} strokeWidth="3" fill="none" strokeLinejoin="round" />);
  }
  if (s.lettuce) {
    y -= 4;
    push(<path key="l" d={`M18 ${y + 3}q5-6 10 0t10 0 10 0 10 0 10 0 10 0 10 0 10 0 6 0`} stroke={C.lettuce} strokeWidth="5" fill="none" strokeLinecap="round" />);
  }
  y -= 2;
  // top bun
  const top = y;
  push(<path key="tb" d={`M20 ${top}c0-20 18-32 40-32s40 12 40 32c0 2-2 3-4 3H24c-2 0-4-1-4-3Z`} fill={C.bun} />);
  push(<path key="tbl" d={`M30 ${top - 12}c6-10 16-15 30-15`} stroke={C.bunLight} strokeWidth="4" fill="none" strokeLinecap="round" />);
  push(
    <g key="seeds" fill={C.seed}>
      <ellipse cx="48" cy={top - 16} rx="3" ry="1.4" />
      <ellipse cx="62" cy={top - 21} rx="3" ry="1.4" />
      <ellipse cx="74" cy={top - 14} rx="3" ry="1.4" />
      <ellipse cx="58" cy={top - 9} rx="3" ry="1.4" />
    </g>
  );
  // Tall stacks (double patty, double bacon) are scaled down so the bun never leaves the frame.
  const height = 79 - (top - 33);
  const k = Math.min(1, 80 / height);
  return <g transform={`translate(60 83) scale(${k.toFixed(3)}) translate(-60 -79)`}>{layers}</g>;
}

function Wing({ x, y, color, rot = 0, dots }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <rect x="-3" y="6" width="6" height="12" rx="3" fill="#f2e2c4" />
      <ellipse cx="0" cy="0" rx="11" ry="13" fill={color} />
      <ellipse cx="-4" cy="-4" rx="3" ry="4" fill="#fff" opacity=".25" />
      {dots && (
        <g fill={dots}>
          <circle cx="3" cy="-2" r="1.6" />
          <circle cx="-3" cy="4" r="1.6" />
          <circle cx="5" cy="5" r="1.3" />
        </g>
      )}
    </g>
  );
}

function FriesBox({ x = 0, small = false }) {
  const k = small ? 0.75 : 1;
  return (
    <g transform={`translate(${x} ${small ? 18 : 0}) scale(${k})`}>
      {[0, 7, 14, 21, 28].map((dx, i) => (
        <rect key={dx} x={42 + dx} y={22 + (i % 2) * 5} width="6" height="32" rx="2" fill={i % 2 ? C.friesDark : C.fries} />
      ))}
      <path d="M36 44h48l-6 34H42Z" fill={C.box} />
      <path d="M36 44h48" stroke="#a52a22" strokeWidth="3" />
    </g>
  );
}

function Wings({ s }) {
  if (s.combo) {
    const n = s.count;
    const items = [];
    for (let i = 0; i < n; i += 1) {
      const col = Math.floor(i / 2);
      const row = i % 2;
      items.push(
        <Wing key={i} x={20 + col * 14 + row * 6} y={42 + row * 20} color={i % 2 ? s.alt : s.sauce} rot={row ? 20 : -15} />
      );
    }
    return (
      <g>
        <ellipse cx="60" cy="80" rx="52" ry="5" fill="#000" opacity=".08" />
        <g transform="translate(28 -4)">
          <FriesBox small />
        </g>
        {items}
        <g transform="translate(78 64)">
          <rect x="0" y="0" width="26" height="8" rx="4" fill={C.sausage} />
          <path d="M5 2v4M11 2v4M17 2v4" stroke={C.sausageDark} strokeWidth="1.5" />
        </g>
      </g>
    );
  }
  return (
    <g>
      <ellipse cx="60" cy="72" rx="46" ry="9" fill="#f1ede6" />
      <ellipse cx="60" cy="70" rx="40" ry="6" fill="#fff" />
      <g transform="translate(46 -10)">
        <FriesBox small />
      </g>
      <Wing x={34} y={52} color={s.sauce} rot={-25} dots={s.dots} />
      <Wing x={52} y={58} color={s.sauce} rot={10} dots={s.dots} />
      <Wing x={44} y={36} color={s.sauce} rot={-5} dots={s.dots} />
    </g>
  );
}

function Salchi({ s }) {
  return (
    <g>
      <path d="M14 52h92l-8 26H22Z" fill={C.box} />
      <path d="M14 52h92" stroke="#a52a22" strokeWidth="3" />
      <g>
        {[18, 26, 34, 42, 50, 58, 66, 74, 82, 90].map((x, i) => (
          <rect key={x} x={x} y={36 + (i % 3) * 4} width="6" height="22" rx="2" transform={`rotate(${(i % 2 ? 1 : -1) * 12} ${x + 3} 50)`} fill={i % 2 ? C.friesDark : C.fries} />
        ))}
      </g>
      {[30, 52, 74].map(x => (
        <g key={x}>
          <ellipse cx={x} cy="44" rx="7" ry="5" fill={C.sausage} />
          <ellipse cx={x} cy="43" rx="4" ry="2.4" fill="#d9775b" />
        </g>
      ))}
      {s.second && [41, 63].map(x => <ellipse key={x} cx={x} cy="38" rx="6" ry="4.5" fill="#d98f5f" />)}
      {s.nuggets && [38, 62, 84].map(x => <rect key={x} x={x - 6} y="30" width="13" height="10" rx="4" fill="#c98a3d" />)}
      {s.drumstick && (
        <g transform="translate(70 22) rotate(25)">
          <rect x="-2" y="10" width="5" height="14" rx="2.5" fill="#f2e2c4" />
          <ellipse cx="0" cy="4" rx="11" ry="13" fill="#c98a3d" />
          <ellipse cx="-4" cy="0" rx="3" ry="4" fill="#fff" opacity=".25" />
        </g>
      )}
      {s.shredded && (
        <path d="M26 36l10-3M44 32l12 2M62 31l9-2M78 35l10 1M36 38l8 1" stroke={C.chicken} strokeWidth="3" strokeLinecap="round" />
      )}
      {s.cheese && <path d="M20 40c10 8 18-6 28 2s16-6 26 0 14-4 26 2" stroke={C.cheese} strokeWidth="5" fill="none" strokeLinecap="round" />}
      {s.bacon && <path d="M24 32c6-4 10 3 16 0s10 3 16 0" stroke={C.bacon} strokeWidth="4" fill="none" strokeLinecap="round" />}
      {(s.egg || s.eggs) &&
        Array.from({ length: s.eggs || 1 }, (_, i) => (
          <g key={i} transform={`translate(${s.eggs ? 46 + i * 26 : 60} ${s.egg && s.shredded ? 26 : 30})`}>
            <ellipse cx="0" cy="0" rx="12" ry="7" fill={C.egg} />
            <circle cx="1" cy="-1" r="4" fill={C.yolk} />
          </g>
        ))}
    </g>
  );
}

function Drink({ s }) {
  const shadow = <ellipse cx="60" cy="82" rx="26" ry="3.5" fill="#000" opacity=".08" />;
  if (s.kind === 'bottle' || s.kind === 'water') {
    const water = s.kind === 'water';
    return (
      <g>
        {shadow}
        <path d="M52 8h16v10c0 4 8 8 8 18v40c0 4-3 6-6 6H50c-3 0-6-2-6-6V36c0-10 8-14 8-18Z" fill={water ? '#cfe8f5' : s.liquid} />
        <rect x="51" y="4" width="18" height="7" rx="2" fill={water ? '#3c8fd0' : '#d63a2f'} />
        <rect x="44" y="44" width="32" height="18" fill={water ? '#3c8fd0' : s.label} />
        <path d="M50 30v40" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".35" />
      </g>
    );
  }
  if (s.kind === 'jar') {
    return (
      <g>
        {shadow}
        <path d="M36 14h44l-4 64c0 3-3 4-6 4H44c-3 0-6-1-6-4Z" fill={C.glass} />
        <path d="M38 30h40l-3 48c0 2-2 3-4 3H45c-2 0-4-1-4-3Z" fill={s.liquid} />
        <path d="M80 26c12 0 14 26 2 28" stroke={C.glassLine} strokeWidth="5" fill="none" />
        <path d="M34 14h12l-4 6h-8Z" fill={C.glassLine} />
        <circle cx="50" cy="40" r="3" fill="#fff" opacity=".6" />
        <circle cx="64" cy="52" r="2.5" fill="#fff" opacity=".6" />
      </g>
    );
  }
  if (s.kind === 'mug') {
    return (
      <g>
        {shadow}
        <path d="M50 10c-4 6 4 8 0 14M62 8c-4 6 4 8 0 14M74 10c-4 6 4 8 0 14" stroke="#c9c2b8" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        <path d="M38 30h48v36c0 8-6 14-14 14H52c-8 0-14-6-14-14Z" fill="#f4efe7" />
        <path d="M86 38c12 0 12 20 0 20" stroke="#e4dccf" strokeWidth="5" fill="none" />
        <ellipse cx="62" cy="32" rx="22" ry="4" fill={s.liquid} />
      </g>
    );
  }
  if (s.kind === 'frappe') {
    return (
      <g>
        {shadow}
        <path d="M66 4l-6 30" stroke="#d2452f" strokeWidth="4" strokeLinecap="round" />
        <path d="M40 30c0-10 10-14 20-14s20 4 20 14Z" fill="#fbf6ee" />
        <circle cx="52" cy="22" r="2" fill="#5a3a26" />
        <circle cx="66" cy="20" r="2" fill="#5a3a26" />
        <path d="M40 30h40l-6 48c0 2-2 4-4 4H50c-2 0-4-2-4-4Z" fill={C.glass} />
        <path d="M42 36h36l-5 40c0 2-2 3-3 3H50c-1 0-3-1-3-3Z" fill={s.liquid} />
      </g>
    );
  }
  // frost
  return (
    <g>
      {shadow}
      <path d="M42 16h36l-4 62c0 2-2 4-4 4H50c-2 0-4-2-4-4Z" fill={C.glass} />
      <path d="M44 30h32l-3 46c0 2-1 3-3 3H50c-2 0-3-1-3-3Z" fill={s.liquid} />
      <rect x="50" y="34" width="9" height="9" rx="2" fill="#fff" opacity=".7" />
      <rect x="61" y="44" width="9" height="9" rx="2" fill="#fff" opacity=".7" />
      <rect x="52" y="54" width="9" height="9" rx="2" fill="#fff" opacity=".7" />
    </g>
  );
}

function Cocktail({ s }) {
  const shadow = <ellipse cx="60" cy="82" rx="26" ry="3.5" fill="#000" opacity=".08" />;
  if (s.glass === 'shots') {
    const colors = ['#e9d9a6', '#5a2e14', '#2f5d34', '#dfe7ec', '#f1e3a6', '#c8d9e8'];
    return (
      <g>
        {shadow}
        <ellipse cx="60" cy="70" rx="48" ry="12" fill="#2b2b2b" />
        <ellipse cx="60" cy="68" rx="44" ry="10" fill="#c62f2f" />
        {colors.map((c, i) => {
          const x = 24 + (i % 3) * 26 + (i > 2 ? 12 : 0);
          const y = i > 2 ? 50 : 34;
          return (
            <g key={i}>
              <path d={`M${x} ${y}h16l-2 18h-12Z`} fill={C.glass} />
              <path d={`M${x + 1} ${y + 5}h14l-1.5 12h-11Z`} fill={c} />
            </g>
          );
        })}
      </g>
    );
  }
  const garnish = {
    mint: <path d="M66 18c6-6 14-4 14-4s-2 8-10 8M60 16c-2-8 4-12 4-12s4 6 0 12" fill={C.mint} />,
    lime: <g><circle cx="74" cy="22" r="9" fill={C.lime} /><circle cx="74" cy="22" r="6" fill="#d6ec95" /></g>,
    pineapple: <g><path d="M70 12l12 12H70Z" fill="#f2c84b" /><path d="M72 12l-2-8M76 14l3-7" stroke={C.mint} strokeWidth="2.5" strokeLinecap="round" /></g>,
  }[s.garnish];
  if (s.glass === 'coupe') {
    return (
      <g>
        {shadow}
        <path d="M30 22h60c0 18-14 30-30 30S30 40 30 22Z" fill={C.glass} />
        <path d="M33 26h54c-2 14-14 22-27 22S35 40 33 26Z" fill={s.liquid} />
        {s.foam && <path d="M33 26h54v4H33Z" fill="#fff8e6" />}
        <path d="M58 52h4v24h-4Z" fill={C.glassLine} />
        <ellipse cx="60" cy="78" rx="16" ry="4" fill={C.glassLine} />
      </g>
    );
  }
  if (s.glass === 'rocks') {
    return (
      <g>
        {shadow}
        <path d="M36 34h48l-4 44c0 2-2 4-4 4H44c-2 0-4-2-4-4Z" fill={C.glass} />
        <path d="M38 46h44l-3 30c0 2-2 3-3 3H44c-1 0-3-1-3-3Z" fill={s.liquid} />
        {s.foam && <path d="M38 40h44v8H38Z" fill="#fffaf0" />}
        {s.drops && (
          <g fill="#8a2f1f">
            <circle cx="52" cy="44" r="1.8" />
            <circle cx="62" cy="43" r="1.8" />
            <circle cx="70" cy="45" r="1.8" />
          </g>
        )}
      </g>
    );
  }
  if (s.glass === 'hurricane') {
    return (
      <g>
        {shadow}
        {garnish}
        <path d="M42 18h36c0 14-8 18-8 30s6 14 6 22H44c0-8 6-10 6-22s-8-16-8-30Z" fill={C.glass} />
        <path d="M45 28h30c-2 10-7 13-7 20s5 12 5 18H47c0-6 5-10 5-18s-5-10-7-20Z" fill={s.liquid} />
        <ellipse cx="60" cy="78" rx="14" ry="4" fill={C.glassLine} />
      </g>
    );
  }
  // highball
  return (
    <g>
      {shadow}
      <path d="M68 6l-6 30" stroke="#2b2b2b" strokeWidth="3" strokeLinecap="round" />
      {garnish}
      <path d="M44 20h32l-2 58c0 2-2 4-4 4H50c-2 0-4-2-4-4Z" fill={C.glass} />
      <path d="M46 30h28l-2 46c0 2-1 3-3 3H51c-2 0-3-1-3-3Z" fill={s.liquid} />
      {s.bottom && <path d="M47 62h26l-1 14c0 2-1 3-3 3H51c-2 0-3-1-3-3Z" fill={s.bottom} />}
      <rect x="52" y="36" width="8" height="8" rx="2" fill="#fff" opacity=".55" />
      <rect x="60" y="46" width="8" height="8" rx="2" fill="#fff" opacity=".55" />
    </g>
  );
}

function fallbackSpec(product) {
  const cat = String(product?.cat || '').toLowerCase();
  const desc = String(product?.desc || '').toLowerCase();
  if (cat.includes('hamburg')) {
    return ['burger', { lettuce: desc.includes('lechuga'), tomato: desc.includes('tomate'), cheese: desc.includes('queso') || desc.includes('cheddar') ? 1 : 0, bacon: desc.includes('tocino') ? 1 : 0, egg: desc.includes('huevo') }];
  }
  if (cat.includes('alita')) return ['wings', { sauce: '#d9902f' }];
  if (cat.includes('salchi') || cat.includes('broster')) return ['salchi', {}];
  if (cat.includes('coctel') || cat.includes('cóctel')) return ['cocktail', { glass: 'highball', liquid: '#f1e3a6', garnish: 'lime' }];
  return ['drink', { kind: 'frost', liquid: '#f2c84b' }];
}

export function productArtSpec(product) {
  const id = product?.id;
  if (BURGERS[id]) return ['burger', BURGERS[id]];
  if (WINGS[id]) return ['wings', WINGS[id]];
  if (SALCHI[id]) return ['salchi', SALCHI[id]];
  if (DRINKS[id]) return ['drink', DRINKS[id]];
  if (COCKTAILS[id]) return ['cocktail', COCKTAILS[id]];
  return fallbackSpec(product);
}

/**
 * Catalog products use the shared drawing from public/product-illustrations.js (the same file the
 * public menu shows). The inline sketch below only covers products added later without one.
 */
export function ProductArt({ product, height = 72 }) {
  const src = productIllustrationPath(product?.id);
  if (src) {
    return (
      <img
        src={src}
        alt=""
        aria-hidden="true"
        height={height}
        width={Math.round((height * 320) / 200)}
        loading="lazy"
        decoding="async"
        draggable="false"
        className="pos-product-art"
      />
    );
  }
  return <SketchArt product={product} height={height} />;
}

function SketchArt({ product, height }) {
  const [kind, spec] = productArtSpec(product);
  const Comp = { burger: Burger, wings: Wings, salchi: Salchi, drink: Drink, cocktail: Cocktail }[kind];
  return (
    <svg viewBox="0 0 120 88" height={height} width={(height * 120) / 88} aria-hidden="true" focusable="false" className="pos-product-art">
      <Comp s={spec} />
    </svg>
  );
}
