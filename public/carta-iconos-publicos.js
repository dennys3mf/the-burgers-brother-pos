import { PHOSPHOR_ICONS, phosphorIconSvg } from './carta-icons.js?v=20261127-black-gold';

const KIT_ICONS = Object.freeze({
  burger: '<path d="M3 10a9 7 0 0 1 18 0H3Z"/><path d="M3 14c2-3 4 3 6 0s4-3 6 0 4 0 6 0M3 17h18v1a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z"/><path d="m8 6 1-1m5 2 1-1"/>',
  wings: '<path d="M5 13c-3-3-2-7 1-9 3-2 7 0 9 3l2 3c2 0 4 1 4 3s-2 3-4 2c0 3-2 5-4 4l-3-4c-2 0-4 0-5-2Z"/><path d="m8 8 3 3m-4 0 2 2"/>',
  drink: '<path d="M6 8h12l-2 13H8L6 8ZM5 8h14M12 8l2-6h5M9 13h6"/>',
  fries: '<path d="m5 11 2 10h10l2-10H5Z"/><path d="M6 11 5 4h4l1 7M10 11V2h4v9m0 0 2-7 4 1-2 6M10 15h4"/>',
  cocktail: '<path d="M3 4h18l-9 10L3 4Zm9 10v7m-5 0h10M6 8h12m-2-4 3-2"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  book: '<path d="M12 5c-3-3-7-3-10-2v16c4-1 7-1 10 2 3-3 6-3 10-2V3c-3-1-7-1-10 2Zm0 0v16"/>',
  bag: '<path d="M4 7h16l1 14H3L4 7Z"/><path d="M8 9V6a4 4 0 0 1 8 0v3"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  'chevron-left': '<path d="m15 5-7 7 7 7"/>',
  'chevron-right': '<path d="m9 5 7 7-7 7"/>',
  'arrow-right': '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  location: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
  sidebar: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9.5 4v16M16 10l-2 2 2 2"/>'
});

const KIT_NAME_ALIASES = Object.freeze({
  'book-open': 'book',
  'book-open-duotone': 'book',
  'layout-grid': 'grid',
  'squares-four-duotone': 'grid',
  'shopping-bag': 'bag',
  'shopping-bag-duotone': 'bag',
  'shopping-bag-fill': 'bag',
  'magnifying-glass-duotone': 'search',
  'caret-left': 'chevron-left',
  'caret-right': 'chevron-right',
  drumstick: 'wings',
  'cup-soda': 'drink',
  utensils: 'fries',
  martini: 'cocktail'
});

export function kitIconSvg(name, { size = 24, className = '' } = {}) {
  const key = KIT_NAME_ALIASES[name] || name;
  const inner = KIT_ICONS[key];
  if (!inner) return '';
  const cls = className ? ` class="${className}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false"${cls}><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${inner}</g></svg>`;
}

export function publicIcon(name, { size = 20, className = '' } = {}) {
  const kitSvg = kitIconSvg(name, { size, className });
  if (kitSvg) return kitSvg;
  return phosphorIconSvg(name, { size, className });
}

export function syncPublicCartIcon(hasItems) {
  const icon = document.querySelector('#btn-mobile-cart [data-public-menu-icon]');
  if (!icon) return;
  const variant = hasItems ? 'bag-filled' : 'bag';
  if (icon.dataset.menuVariant === variant) return;
  icon.innerHTML = `<g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${KIT_ICONS.bag}</g>`;
  icon.dataset.menuVariant = variant;
}

const namedIcons = {
  'book-open': 'book',
  search: 'search',
  'layout-grid': 'grid',
  'shopping-bag': 'bag',
  drumstick: 'wings',
  'cup-soda': 'drink',
  utensils: 'fries',
  martini: 'cocktail',
  'chevron-left': 'chevron-left',
  'chevron-right': 'chevron-right',
  'arrow-right': 'arrow-right',
  'trash-2': 'trash',
  'locate-fixed': 'crosshair',
  'external-link': 'arrow-square-out',
  'map-pin': 'location',
  send: 'paper-plane-tilt',
  bike: 'bicycle',
  'calendar-x': 'calendar-x',
  'calendar-off': 'calendar-x',
  clock: 'clock',
  'clipboard-list': 'receipt',
  'circle-check': 'check-circle',
  'check-circle-2': 'check-circle',
  'credit-card': 'credit-card',
  'alert-circle': 'warning-circle',
  'triangle-alert': 'warning-circle',
  plus: 'plus',
  minus: 'minus',
  check: 'check',
  x: 'x',
  'zoom-in': 'magnifying-glass-duotone'
};

const scope = ':is(.menu-browser, #carta-mobile-nav, #carta-category-sheet, #client-cart, #modal-customize, #client-tracker-modal, #business-closed-modal, #public-mobile-cart-bar)';
const initialIcons = new WeakMap();

export function syncPublicMenuIcons(isPublic) {
  const mark = document.getElementById('carta-brand-icon');
  if (mark) {
    if (isPublic && !Object.hasOwn(mark.dataset, 'publicMark')) {
      initialIcons.set(mark, mark.firstElementChild);
      // Logo real del local (el mismo del login).
      mark.innerHTML = '<img src="./logo-burgers-brother.webp" alt="Logo The Burgers Brother" width="40" height="40" decoding="async">';
      mark.dataset.publicMark = '';
    } else if (!isPublic && Object.hasOwn(mark.dataset, 'publicMark')) {
      const prev = initialIcons.get(mark);
      if (prev) mark.replaceChildren(prev);
      delete mark.dataset.publicMark;
    }
  }

  if (!isPublic) {
    for (const svg of document.querySelectorAll(`${scope} [data-public-menu-icon]`)) {
      const prev = initialIcons.get(svg);
      if (prev) svg.replaceWith(prev);
    }
    return;
  }
  for (const icon of document.querySelectorAll(`${scope} [data-lucide]`)) {
    const key = icon.getAttribute('data-lucide');
    const name = key ? namedIcons[key] : null;
    if (!name) continue;
    const size = icon.closest('#carta-mobile-nav, .carta-cat-icon') ? 24 : 20;
    const wrapping = document.createElement('template');
    const className = Array.from(icon.classList).filter(cls => cls !== 'lucide' && !cls.startsWith('lucide-')).join(' ');
    wrapping.innerHTML = publicIcon(name, { size, className });
    const svg = wrapping.content.firstElementChild;
    if (!svg) continue;
    svg.dataset.publicMenuIcon = '';
    initialIcons.set(svg, icon);
    icon.replaceWith(svg);
  }
  void PHOSPHOR_ICONS;
}
