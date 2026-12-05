import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { MENU } from '../public/catalog.js';
import { PHOTO_WIDTHS, PRODUCT_PHOTO_SOURCES, productPhoto } from '../public/product-photos.js';

test('cada producto activo de la carta pública tiene su foto en todos los tamaños', () => {
  for (const product of MENU.filter(item => !item.retired)) {
    const photo = productPhoto(product.id);
    assert.ok(photo, `falta foto para ${product.id} (${product.name})`);
    for (const width of PHOTO_WIDTHS) {
      const file = new URL(`../public/fotos/carta/${product.id}-${width}.webp`, import.meta.url);
      assert.equal(existsSync(file), true, `falta ${product.id}-${width}.webp`);
      const bytes = readFileSync(file);
      assert.equal(bytes.subarray(8, 12).toString('ascii'), 'WEBP', `${product.id}-${width} no es WebP`);
      assert.ok(bytes.length < 120_000, `${product.id}-${width}.webp pesa demasiado (${bytes.length} bytes)`);
    }
  }
});

test('productPhoto arma src y srcset, y devuelve null para productos sin foto', () => {
  assert.deepEqual(productPhoto('m1'), {
    src: './fotos/carta/m1-800.webp',
    srcset: './fotos/carta/m1-320.webp 320w, ./fotos/carta/m1-800.webp 800w'
  });
  assert.equal(productPhoto('no-existe'), null);
  assert.equal(productPhoto('toString'), null);
  for (const source of Object.values(PRODUCT_PHOTO_SOURCES)) {
    assert.match(source, /^photo-\d+-[0-9a-f]+$/);
  }
});
