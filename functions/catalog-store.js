import { MENU, withWingPicks } from '../public/catalog.js';

const catalogInitializationByDatabase = new WeakMap();

/**
 * Seeds the editable catalog once from the bundled catalog. Existing edits are
 * preserved because every seed row uses INSERT OR IGNORE.
 */
export async function ensureCatalogInitialized(db) {
  let initialization = catalogInitializationByDatabase.get(db);
  if (!initialization) {
    initialization = (async () => {
      const row = await db.prepare('SELECT COUNT(*) AS count FROM pos_catalog_products').first();
      if (Number(row?.count) > 0) return;
      await db.batch(MENU.map(product => db.prepare(
        'INSERT OR IGNORE INTO pos_catalog_products (id, product_json) VALUES (?, ?)'
      ).bind(product.id, JSON.stringify(product))));
    })();
    catalogInitializationByDatabase.set(db, initialization);
  }
  try {
    await initialization;
  } catch (error) {
    catalogInitializationByDatabase.delete(db);
    throw error;
  }
}

export async function loadCatalogProducts(db, { includeRetired = true } = {}) {
  const { results } = await db.prepare('SELECT product_json FROM pos_catalog_products ORDER BY rowid ASC').all();
  const products = results.map(row => {
    try { return withWingPicks(JSON.parse(row.product_json)); } catch { return null; }
  }).filter(product => product && typeof product.id === 'string');
  return includeRetired ? products : products.filter(product => !product.retired);
}

export async function findCatalogProduct(db, id) {
  const row = await db.prepare('SELECT product_json FROM pos_catalog_products WHERE id = ?').bind(id).first();
  if (!row) return null;
  try { return withWingPicks(JSON.parse(row.product_json)); } catch { return null; }
}
