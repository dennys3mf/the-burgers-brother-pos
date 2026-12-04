// Writes public/illustrations/products/<id>.svg from public/product-illustrations.js.
import { mkdirSync, writeFileSync } from 'node:fs';
import { ILLUSTRATED_PRODUCT_IDS, productIllustrationSvg } from '../public/product-illustrations.js';

const outDir = new URL('../public/illustrations/products/', import.meta.url);
mkdirSync(outDir, { recursive: true });
for (const id of ILLUSTRATED_PRODUCT_IDS) {
  writeFileSync(new URL(`${id}.svg`, outDir), productIllustrationSvg(id) + '\n');
}
console.log(`${ILLUSTRATED_PRODUCT_IDS.length} ilustraciones escritas`);
