import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { MENU } from '../public/catalog.js';
import { ILLUSTRATED_PRODUCT_IDS, productIllustrationPath, productIllustrationSvg } from '../public/product-illustrations.js';

test('every product on the menu has its own illustration, generated and on disk', () => {
  const svgs = new Map();
  for (const product of MENU) {
    const svg = productIllustrationSvg(product.id);
    assert.ok(svg, `missing drawing for ${product.id}`);
    assert.match(svg, /^<svg[^>]*viewBox="0 0 320 200"/);
    const rel = productIllustrationPath(product.id);
    assert.equal(rel, `./illustrations/products/${product.id}.svg`);
    const disk = new URL(`../public/${rel.slice(2)}`, import.meta.url);
    assert.ok(existsSync(disk), `run scripts/build-illustrations.mjs: ${rel}`);
    assert.equal(readFileSync(disk, 'utf8').trim(), svg.trim(), `stale file for ${product.id}`);
    svgs.set(product.id, svg);
  }
  const unique = new Set(svgs.values());
  assert.equal(unique.size, svgs.size, 'two products share the same drawing');
  assert.equal(productIllustrationPath('no-existe'), '');
  assert.ok(MENU.every(p => ILLUSTRATED_PRODUCT_IDS.includes(p.id)));
  const files = readdirSync(new URL('../public/illustrations/products/', import.meta.url));
  assert.equal(files.length, ILLUSTRATED_PRODUCT_IDS.length);
});

test('POS and public menu share the 12/14/16/20/24 type scale', () => {
  const theme = readFileSync(new URL('../src/pos/theme.js', import.meta.url), 'utf8');
  assert.match(theme, /POS_FONT_FAMILY = '"Plus Jakarta Sans"/);
  for (const [k, v] of [['xs', 12], ['sm', 14], ['md', 16], ['lg', 20], ['xl', 24]]) assert.match(theme, new RegExp(`${k}: '${v}px'`));
  for (const file of ['carta-publica.css', 'carta-publica-pedido.css']) {
    const css = readFileSync(new URL(`../public/${file}`, import.meta.url), 'utf8');
    const sizes = [...css.matchAll(/font-size:\s*([^;]+);/g)].map(m => m[1].trim());
    const off = sizes.filter(s => !/^(0\.75rem|0\.875rem|1rem|1\.25rem|1\.5rem|12px|14px|16px|20px|24px|inherit|0|var\(.+\))$/.test(s));
    assert.deepEqual(off, [], `${file} uses sizes outside the scale`);
  }
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  // Las fuentes se sirven desde el propio sitio (la CSP ya no permite Google Fonts).
  assert.match(html, /href="\/fonts\/fonts\.css"/);
  assert.doesNotMatch(html, /fonts\.googleapis\.com/);
  const fontsCss = readFileSync(new URL('../public/fonts/fonts.css', import.meta.url), 'utf8');
  assert.match(fontsCss, /font-family: 'Plus Jakarta Sans'/);
});
