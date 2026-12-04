import { ILLUSTRATED_PRODUCT_IDS, productIllustrationPath } from './product-illustrations.js?v=20261204-ilustraciones';

export const PUBLIC_ILLUSTRATION_IDS = ILLUSTRATED_PRODUCT_IDS;

/**
 * Custom The Burgers Brother menu icons (40 products + 6 category navigation icons).
 * Pairs fixed gold SVGs (`./icons/svg-dorado/...`) for dark menu cards with
 * inline `currentColor` SVGs (`64x64`, stroke `2.6`) for theme-adaptive navigation & POS UI.
 */

export const MENU_ICON_BY_ID = Object.freeze({
  m1: 'hamburguesas/burger-classic.svg',
  m2: 'hamburguesas/classic-2-0.svg',
  m3: 'hamburguesas/burger-cheese.svg',
  m4: 'hamburguesas/burger-royal.svg',
  m5: 'hamburguesas/big-bacon.svg',
  m6: 'hamburguesas/burger-brother.svg',
  m7: 'alitas-y-combos/alitas-brothers-crispy.svg',
  m8: 'alitas-y-combos/ala-bbq-y-mas.svg',
  m9: 'alitas-y-combos/alitas-la-gringa.svg',
  m10: 'alitas-y-combos/alitas-vuela-y-pica.svg',
  m11: 'alitas-y-combos/alitas-honey-mustard.svg',
  m12: 'alitas-y-combos/alitas-maracumango-habanero.svg',
  m13: 'alitas-y-combos/combo-la-sabrosa-6.svg',
  m14: 'alitas-y-combos/combo-alas-risas-y-salsas-12.svg',
  m15: 'alitas-y-combos/combo-brothers-18.svg',
  m16: 'alitas-y-combos/combo-vuelo-y-sazon-24.svg',
  m17: 'salchipapas-y-broster/cononuggets.svg',
  m18: 'salchipapas-y-broster/salchipapa.svg',
  m19: 'salchipapas-y-broster/pollo-broster.svg',
  m20: 'salchipapas-y-broster/salchipollo.svg',
  m21: 'salchipapas-y-broster/salchipapa-cheese.svg',
  m22: 'salchipapas-y-broster/chanchipapa.svg',
  m23: 'salchipapas-y-broster/salchipapa-especial.svg',
  m24: 'bebidas/bebida-600-ml.svg',
  m25: 'bebidas/bebida-600-ml.svg',
  m26: 'bebidas/bebida-600-ml.svg',
  m45: 'bebidas/bebida-600-ml.svg',
  m27: 'bebidas/agua-botella.svg',
  m28: 'bebidas/jarra-1-l.svg',
  m29: 'bebidas/infusion.svg',
  m30: 'bebidas/frappe.svg',
  m42: 'bebidas/frost.svg',
  m43: 'bebidas/frost.svg',
  m44: 'bebidas/frost.svg',
  m31: 'cocteles/the-brothers.svg',
  m32: 'cocteles/pina-colada.svg',
  m33: 'cocteles/mojito-clasico-maracuya.svg',
  m34: 'cocteles/mojito-de-jagger.svg',
  m35: 'cocteles/chilcano-clasico-maracuya.svg',
  m36: 'cocteles/pantera-rosa.svg',
  m37: 'cocteles/pisco-sour.svg',
  m38: 'cocteles/cuba-libre.svg',
  m39: 'cocteles/tequila-sunrise.svg',
  m40: 'cocteles/algarrobina.svg',
  m41: 'cocteles/ruleta-shot.svg',
});

const MENU_ICON_BY_SLUG = Object.freeze({
  'burger-classic': 'hamburguesas/burger-classic.svg',
  'classic-2-0': 'hamburguesas/classic-2-0.svg',
  'burger-cheese': 'hamburguesas/burger-cheese.svg',
  'burger-royal': 'hamburguesas/burger-royal.svg',
  'big-bacon': 'hamburguesas/big-bacon.svg',
  'burger-brother': 'hamburguesas/burger-brother.svg',
  'alitas-brothers-crispy': 'alitas-y-combos/alitas-brothers-crispy.svg',
  'ala-bbq-y-mas': 'alitas-y-combos/ala-bbq-y-mas.svg',
  'alitas-la-gringa-acevichadas': 'alitas-y-combos/alitas-la-gringa.svg',
  'alitas-la-gringa': 'alitas-y-combos/alitas-la-gringa.svg',
  'alitas-vuela-y-pica-buffalo': 'alitas-y-combos/alitas-vuela-y-pica.svg',
  'alitas-vuela-y-pica': 'alitas-y-combos/alitas-vuela-y-pica.svg',
  'alitas-honey-mustard': 'alitas-y-combos/alitas-honey-mustard.svg',
  'alitas-maracumango-habanero': 'alitas-y-combos/alitas-maracumango-habanero.svg',
  'combo-la-sabrosa-6-alitas': 'alitas-y-combos/combo-la-sabrosa-6.svg',
  'combo-alas-risas-y-salsas-12': 'alitas-y-combos/combo-alas-risas-y-salsas-12.svg',
  'combo-brothers-18-alitas': 'alitas-y-combos/combo-brothers-18.svg',
  'combo-vuelo-y-sazon-24-alitas': 'alitas-y-combos/combo-vuelo-y-sazon-24.svg',
  cononuggets: 'salchipapas-y-broster/cononuggets.svg',
  salchipapa: 'salchipapas-y-broster/salchipapa.svg',
  'pollo-broster': 'salchipapas-y-broster/pollo-broster.svg',
  salchipollo: 'salchipapas-y-broster/salchipollo.svg',
  'salchipapa-cheese': 'salchipapas-y-broster/salchipapa-cheese.svg',
  chanchipapa: 'salchipapas-y-broster/chanchipapa.svg',
  'salchipapa-especial': 'salchipapas-y-broster/salchipapa-especial.svg',
  'bebida-600-ml': 'bebidas/bebida-600-ml.svg',
  'agua-botella': 'bebidas/agua-botella.svg',
  'jarra-1l-maracuya-limonada-chicha': 'bebidas/jarra-1-l.svg',
  'infusion-maracuya-mango-cherry-emoliente': 'bebidas/infusion.svg',
  'frappe-oreo-fresa-cafe': 'bebidas/frappe.svg',
  frost: 'bebidas/frost.svg',
  'the-brothers-especialidad': 'cocteles/the-brothers.svg',
  'pina-colada': 'cocteles/pina-colada.svg',
  'mojito-clasico-maracuya': 'cocteles/mojito-clasico-maracuya.svg',
  'mojito-de-jagger': 'cocteles/mojito-de-jagger.svg',
  'chilcano-clasico-maracuya': 'cocteles/chilcano-clasico-maracuya.svg',
  'pantera-rosa': 'cocteles/pantera-rosa.svg',
  'pisco-sour': 'cocteles/pisco-sour.svg',
  'cuba-libre': 'cocteles/cuba-libre.svg',
  'tequila-sunrise': 'cocteles/tequila-sunrise.svg',
  algarrobina: 'cocteles/algarrobina.svg',
  'ruleta-shot': 'cocteles/ruleta-shot.svg',
});

export const CATEGORY_ICON_PATHS = Object.freeze({
  todos: 'categorias/todos-los-productos.svg',
  hamburguesas: 'categorias/hamburguesas.svg',
  alitas: 'categorias/alitas-y-combos.svg',
  'alitas y combos': 'categorias/alitas-y-combos.svg',
  bebidas: 'categorias/bebidas.svg',
  'bebidas y frappes': 'categorias/bebidas.svg',
  salchipapas: 'categorias/salchipapas-y-broster.svg',
  'salchipapas y broster': 'categorias/salchipapas-y-broster.svg',
  cocteles: 'categorias/cocteles.svg',
  'cocteles (barra)': 'categorias/cocteles.svg',
});

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function resolveProductIconRelPath(product) {
  if (!product) return 'categorias/todos-los-productos.svg';
  const idMatch = MENU_ICON_BY_ID[product.id];
  if (idMatch) return idMatch;

  const nameSlug = slugify(product.name);
  if (MENU_ICON_BY_SLUG[nameSlug]) return MENU_ICON_BY_SLUG[nameSlug];

  const catKey = String(product.cat || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  if (CATEGORY_ICON_PATHS[catKey]) return CATEGORY_ICON_PATHS[catKey];
  return product.station === 'BARRA' ? 'categorias/bebidas.svg' : 'categorias/hamburguesas.svg';
}

export function resolveProductIconPath(product, { variant = 'svg-dorado' } = {}) {
  const rel = resolveProductIconRelPath(product);
  return `./icons/${variant}/${rel}`;
}

export const PUBLIC_ILLUSTRATION_BY_ID = Object.freeze({
  m1: 'burger-classic.svg',
  m2: 'burger-classic-2.svg',
  m3: 'burger-cheese.svg',
  m4: 'burger-royal.svg',
  m5: 'big-bacon.svg',
  m6: 'burger-brother.svg',
});

const PUBLIC_ILLUSTRATION_BY_SLUG = Object.freeze({
  'burger-classic': 'burger-classic.svg',
  'classic-2-0': 'burger-classic-2.svg',
  'burger-cheese': 'burger-cheese.svg',
  'burger-royal': 'burger-royal.svg',
  'big-bacon': 'big-bacon.svg',
  'burger-brother': 'burger-brother.svg',
});

export function resolvePublicIllustrationPath(product) {
  if (!product) return './illustrations/burger-classic.svg';
  // One drawing per catalog product, built from its recipe (public/product-illustrations.js).
  const own = productIllustrationPath(product.id);
  if (own) return own;
  if (PUBLIC_ILLUSTRATION_BY_ID[product.id]) {
    return `./illustrations/${PUBLIC_ILLUSTRATION_BY_ID[product.id]}`;
  }
  const nameSlug = slugify(product.name);
  if (PUBLIC_ILLUSTRATION_BY_SLUG[nameSlug]) {
    return `./illustrations/${PUBLIC_ILLUSTRATION_BY_SLUG[nameSlug]}`;
  }
  const catKey = String(product.cat || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  if (catKey.includes('hamburg')) return './illustrations/burger-classic.svg';
  if (catKey.includes('alita')) return './illustrations/wings.svg';
  if (catKey.includes('salchipapa') || catKey.includes('broster')) return './illustrations/fries.svg';
  if (catKey.includes('coctel')) return './illustrations/cocktail.svg';
  if (catKey.includes('bebida') || product.station === 'BARRA') return './illustrations/drink.svg';
  return resolveProductIconPath(product);
}

export const CATEGORY_SVG_INNER = Object.freeze({
  'todos-los-productos':
    '<rect x="9" y="9" width="19" height="19" rx="4"/><rect x="36" y="9" width="19" height="19" rx="4"/><rect x="9" y="36" width="19" height="19" rx="4"/><rect x="36" y="36" width="19" height="19" rx="4"/>',
  hamburguesas:
    '<g transform="translate(0 5)"><path d="M8 27 C8 14 18 8 32 8 S56 14 56 27 Z"/><circle cx="19" cy="18" r="0.6"/><circle cx="26" cy="13" r="0.6"/><circle cx="33" cy="19" r="0.6"/><circle cx="40" cy="14" r="0.6"/><circle cx="47" cy="20" r="0.6"/></g><path d="M8 34 Q12 30 16 34 T24 34 T32 34 T40 34 T48 34 T56 34"/><rect x="7" y="39" width="50" height="7" rx="3"/><path d="M8 49 H56 V51 Q56 58 48 58 H16 Q8 58 8 51 Z"/>',
  'alitas-y-combos':
    '<path d="M13 49 C8 50 6 45 10 41 L17 34 C12 27 18 18 25 16 C30 7 42 6 48 13 C56 13 59 22 53 29 C54 36 48 41 41 41 C34 48 24 45 20 42 L15 49 Z"/><path d="M24 34 Q29 39 36 35 M37 18 Q44 15 48 21"/>',
  bebidas:
    '<path d="M13 17 H51 L45 57 H19 Z M10 13 H54 V18 H10 Z M34 13 L39 4 H47 M17 37 Q27 31 36 36 T48 35"/>',
  'salchipapas-y-broster':
    '<path d="M6 33 H58 L51 56 H13 Z M9 39 H55 M18 49 H46"/><path d="M10 33 L7 19 L14 17 L19 33 M19 33 L18 12 L25 11 L28 33"/><g transform="translate(31 26) rotate(-8)"><rect x="0" y="0" width="22" height="8" rx="4"/><path d="M6 1 L6 7 M15 1 L15 7"/></g><path d="M33 24 L34 12 L41 13 L41 23 M45 24 L49 15 L55 18 L52 24"/>',
  cocteles:
    '<path d="M10 10 H54 L48 28 Q44 39 32 39 Q20 39 16 28 Z M32 39 V55 M20 56 H44 M16 24 Q24 21 32 24 T48 24"/><circle cx="24" cy="28" r="0.6"/><circle cx="31" cy="29" r="0.6"/><circle cx="39" cy="27" r="0.6"/>',
});

export function renderCategorySvg(key, { size = 22, className = '' } = {}) {
  const inner = CATEGORY_SVG_INNER[key] || CATEGORY_SVG_INNER['todos-los-productos'];
  const cls = className ? ` class="${className}"` : '';
  return `<svg${cls} width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" data-tbb-category-icon="${key}" aria-hidden="true">${inner}</svg>`;
}
