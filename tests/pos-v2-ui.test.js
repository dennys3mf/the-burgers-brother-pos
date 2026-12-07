import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

import {
  preparationStartedAt,
  parseLimaDateTime,
  formatElapsedMinutesLabel
} from '../public/preparation.js';
import { createPosSounds } from '../public/pos-sounds.js';
import {
  NP_CATEGORIES,
  filterPosProducts,
  renderNuevoPedidoShellHtml,
  renderNuevoPedidoProductsHtml,
  renderNuevoPedidoCartItemsHtml
} from '../public/pos/order-entry.js';
import { MENU } from '../public/catalog.js';
import { CATEGORY_ICON_PATHS, CATEGORY_SVG_INNER, resolveProductIconRelPath, resolvePublicIllustrationPath } from '../public/menu-icons.js';
import { automaticTaperCount } from '../public/order-pricing.js';
import { thermalReceiptText } from '../public/bixolon.js';

import {
  resolveActiveNavId,
  getRailItems,
  getMobileBottomItems,
  getDesktopSidebarGroups,
  getMoreDrawerGroups,
  getNavGroups,
  getPrimaryNavAction,
  navBadgeTone,
  getHeaderMeta,
  renderNavBadgeText
} from '../public/pos/shell.js';

import { preparationEntry } from '../public/staff-entry.js';
import { computeReportInsights, renderReportsChartsGridHtml } from '../public/pos/report-charts.js';
import {
  computeDashboardModel,
  renderDashboardHtml,
  renderAdminOrderListHtml,
  renderAdminOrderDetailHtml,
  getOrderStatusMeta,
  filterIngredients,
  renderInventoryKpisHtml,
  renderInventoryRowsAndCards,
  filterKardexMovements,
  renderKardexRowsAndCards,
  formatElapsedFromOrder,
  formatOrderDateParts
} from '../public/pos/views.js';

import {
  renderSuppliersDirectoryHtml,
  renderPurchasesViewHtml,
  renderCajaMovementsHtml,
  renderBoletasListHtml,
  renderQrTablesGridHtml,
  renderRolesCardsHtml
} from '../public/pos/admin-views.js';

test('navigation shell strictly enforces Admin vs Cocina role permissions without leaking admin modules', () => {
  const adminRail = getRailItems('admin').map(i => i.id);
  assert.deepEqual(adminRail, ['inicio', 'pedidos', 'cocina', 'barra', 'caja']);

  const chefRail = getRailItems('chef').map(i => i.id);
  assert.deepEqual(chefRail, ['inicio', 'cocina', 'barra', 'carta', 'configuracion']);
  assert.ok(!chefRail.includes('pedidos') && !chefRail.includes('caja'));

  const chefBottom = getMobileBottomItems('chef').map(i => i.id);
  assert.deepEqual(chefBottom, ['inicio', 'cocina', 'barra']);

  const chefSidebarIds = getDesktopSidebarGroups('chef').flatMap(g => g.items.map(i => i.id));
  for (const forbidden of ['pedidos', 'nuevo-pedido', 'caja', 'inventario', 'kardex', 'proveedores', 'qr', 'roles']) {
    assert.ok(!chefSidebarIds.includes(forbidden), `chef sidebar must not expose ${forbidden}`);
  }

  const adminMoreIds = getMoreDrawerGroups('admin').flatMap(g => g.items.map(i => i.id));
  assert.ok(adminMoreIds.includes('inventario') && adminMoreIds.includes('qr') && adminMoreIds.includes('roles'));

  assert.equal(resolveActiveNavId({ role: 'admin' }), 'pedidos');
  assert.equal(resolveActiveNavId({ role: 'nuevo-pedido' }), 'nuevo-pedido');
  assert.equal(resolveActiveNavId({ role: 'cliente', staffOrderEntry: true }), 'nuevo-pedido');
  assert.equal(resolveActiveNavId({ role: 'cliente', staffOrderEntry: false }), 'carta');
  assert.equal(resolveActiveNavId({ role: 'chef', prepStation: 'BARRA', prepFilter: 'pending' }), 'barra');
  assert.equal(resolveActiveNavId({ role: 'gestion', gestionSubtab: 'kardex' }), 'kardex');
  assert.equal(resolveActiveNavId({ role: 'qr' }), 'qr');
  assert.equal(resolveActiveNavId({ role: 'carta-admin' }), 'carta');
  assert.equal(renderNavBadgeText('pedidos', { pendingCount: 3 }), '3');
  assert.equal(getHeaderMeta('cocina', { prepFilter: 'ready' }).title, 'Cocina · Terminados');
  const beforeMidnightMeta = getHeaderMeta('inicio', { now: new Date('2026-11-26T23:59:00-05:00') });
  const afterMidnightMeta = getHeaderMeta('inicio', { now: new Date('2026-11-27T00:01:00-05:00') });
  assert.notEqual(beforeMidnightMeta.contextText, afterMidnightMeta.contextText);
  const htmlSrc = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(htmlSrc, /function rolloverPosBusinessDay/);
  assert.match(htmlSrc, /function checkMidnightRollover/);
  assert.match(htmlSrc, /function pruneExpiredTrackedOrders/);
});

test('dashboard model orders real queue accurately and scopes financial cards strictly to Admin', () => {
  const sampleState = {
    orders: [
      { id: '1', code: 'BB-1', status: 'EN_COCINA', channel: 'MESA', table: 'Mesa 1', customer: 'Ana', total: 20, items: [{ station: 'COCINA', menuId: 'm1', qty: 1 }], approvedAt: '27/11/2026 10:00' },
      { id: '2', code: 'BB-2', status: 'POR_APROBAR', channel: 'DELIVERY', table: '-', customer: 'Luis', total: 35, items: [{ station: 'BARRA', menuId: 'm8', qty: 1 }] },
      { id: '3', code: 'BB-3', status: 'LISTO_CHEF', channel: 'RECOJO', table: 'Para llevar', customer: 'Eva', total: 15, items: [{ station: 'COCINA', menuId: 'm2', qty: 1 }], stationCompletedAt: { COCINA: '2026-11-27T15:00:00Z' } }
    ],
    ingredients: [
      { id: 'i1', code: 'IN-01', name: 'Carne', station: 'COCINA', unit: 'g', stock: -250, minStock: 2000, cost: 0.03 }
    ],
    caja: { opening: 100, movements: [{ type: 'VENTA', method: 'Efectivo', amount: 25 }, { type: 'EGRESO', method: 'Efectivo', amount: -10 }] }
  };

  const adminModel = computeDashboardModel(sampleState, { staffArea: 'admin', activeShift: { status: 'OPEN', expectedCash: 115 } });
  assert.equal(adminModel.pendingCount, 1);
  assert.equal(adminModel.cocinaPending, 1);
  assert.equal(adminModel.barraPending, 0);
  assert.equal(adminModel.readyCount, 1);
  assert.equal(adminModel.lowStockCount, 1);
  assert.equal(adminModel.expectedCash, 115);
  assert.deepEqual(adminModel.activeOrders.map(o => o.status), ['POR_APROBAR', 'LISTO_CHEF', 'EN_COCINA']);

  const adminHtml = renderDashboardHtml(adminModel, { staffArea: 'admin' });
  assert.match(adminHtml, /Caja del día/);
  assert.match(adminHtml, /Alertas de inventario/);

  const chefModel = computeDashboardModel(sampleState, { staffArea: 'chef' });
  const chefHtml = renderDashboardHtml(chefModel, { staffArea: 'chef' });
  assert.ok(!chefHtml.includes('Caja del día'));
  assert.ok(!chefHtml.includes('Alertas de inventario'));
  assert.ok(!chefHtml.includes('Por aprobar'));
});

test('inventory KPI preserves negative valuation S/ -35.60 with semantic error styling (never green) and filters work', () => {
  const prodLikeIngredients = [
    { id: 'ing_carne', code: 'IN-01', name: 'Carne Asado de Tira', station: 'COCINA', unit: 'g', stock: -250, minStock: 2000, cost: 0.03 },
    { id: 'ing_pan', code: 'IN-02', name: 'Pan Brioche', station: 'COCINA', unit: 'und', stock: -1, minStock: 15, cost: 1.5 },
    { id: 'ing_papas', code: 'IN-03', name: 'Papas Nativas', station: 'COCINA', unit: 'porc', stock: -3, minStock: 18, cost: 2.2 },
    { id: 'ing_alitas', code: 'IN-04', name: 'Alitas de Pollo', station: 'COCINA', unit: 'und', stock: -6, minStock: 36, cost: 1.1 },
    { id: 'ing_salchicha', code: 'IN-05', name: 'Salchicha Ahumada', station: 'COCINA', unit: 'porc', stock: -1, minStock: 12, cost: 2.8 },
    { id: 'ing_cheddar', code: 'IN-06', name: 'Queso Cheddar', station: 'COCINA', unit: 'und', stock: -5, minStock: 15, cost: 1.2 },
    { id: 'ing_tocino', code: 'IN-07', name: 'Tocino Ahumado', station: 'COCINA', unit: 'porc', stock: -2, minStock: 10, cost: 2.0 },
    { id: 'ing_huevo', code: 'IN-08', name: 'Huevo', station: 'COCINA', unit: 'und', stock: -1, minStock: 12, cost: 0.6 },
    { id: 'ing_gaseosa', code: 'IN-10', name: 'Gaseosas / Agua', station: 'BARRA', unit: 'bot', stock: 0, minStock: 18, cost: 2.3 }
  ];

  const kpiHtml = renderInventoryKpisHtml(prodLikeIngredients);
  assert.match(kpiHtml, /S\/\s*-35\.60/);
  assert.match(kpiHtml, /data-tone="error"/);
  assert.match(kpiHtml, /data-negative="true"/);
  assert.ok(!kpiHtml.includes('text-emerald-600'));

  assert.equal(filterIngredients(prodLikeIngredients, { station: 'BARRA' }).length, 1);
  assert.equal(filterIngredients(prodLikeIngredients, { status: 'faltante' }).length, 8);
  assert.equal(filterIngredients(prodLikeIngredients, { status: 'bajo' }).length, 1);
  assert.equal(filterIngredients(prodLikeIngredients, { search: 'cheddar' }).length, 1);
  const withOptimo = [...prodLikeIngredients, { id: 'ing_extra', code: 'IN-99', name: 'Agua Mineral', station: 'BARRA', unit: 'bot', stock: 30, minStock: 18, cost: 2.0 }];
  assert.equal(filterIngredients(withOptimo, { status: 'optimo' }).length, 1);
});

test('inventory and Kardex expose editable catalog records, recoverable archives, and traceable corrections', () => {
  const ingredients = [
    { id: 'i1', code: 'IN-01', name: 'Pan', station: 'COCINA', unit: 'und', stock: 0, minStock: 2, cost: 1.2 },
    { id: 'i2', code: 'IN-02', name: 'Pan antiguo', station: 'COCINA', unit: 'und', stock: 0, minStock: 2, cost: 1.2, archivedAt: '2026-11-27T12:00:00Z' }
  ];
  assert.deepEqual(filterIngredients(ingredients).map(item => item.id), ['i1']);
  assert.deepEqual(filterIngredients(ingredients, { lifecycle: 'archived' }).map(item => item.id), ['i2']);
  assert.match(renderInventoryRowsAndCards(filterIngredients(ingredients)).tbodyHtml, /data-ingredient-edit="i1"/);
  assert.match(renderInventoryRowsAndCards([ingredients[1]]).mobileHtml, /data-ingredient-restore="i2"/);

  const kardex = [
    { id: 'k1', date: '2026-11-27 12:00', ingId: 'i1', ingredientId: 'i1', ingName: 'Pan', station: 'COCINA', type: 'ENTRADA', doc: 'Compra A', prev: 0, qty: 5, next: 5, unit: 'und', corrected: true },
    { id: 'k2', date: '2026-11-27 12:05', ingId: 'i1', ingredientId: 'i1', ingName: 'Pan', station: 'COCINA', type: 'CORRECCION', correctionOf: 'k1', prev: 5, qty: -5, next: 0, unit: 'und' }
  ];
  assert.equal(filterKardexMovements(kardex, ingredients, { type: 'CORRECCION' }).length, 1);
  assert.match(renderKardexRowsAndCards([{ ...kardex[0], corrected: false }], ingredients).tbodyHtml, /data-kardex-correct="k1"/);
  assert.match(renderKardexRowsAndCards(kardex, ingredients).tbodyHtml, /Corregido/);
  assert.match(renderKardexRowsAndCards(kardex, ingredients).mobileHtml, /Movimiento corregido/);
});

test('kardex filters and master-detail + QR grid + roles render safely without XSS or mixed channels', () => {
  const kardex = [
    { date: '27/11/26, 11:27 a. m.', ingId: 'ing_huevo', ingName: 'Huevo', type: 'SALIDA', doc: 'Aprobación BB-3F76', prev: 0, qty: -1, next: -1, unit: 'und' },
    { date: '2026-11-26 14:12', ingId: 'ing_gaseosa', ingName: 'Gaseosas', type: 'ENTRADA', doc: 'Compra F001', prev: 10, qty: 20, next: 30, unit: 'bot' }
  ];
  const ings = [
    { id: 'ing_huevo', station: 'COCINA' },
    { id: 'ing_gaseosa', station: 'BARRA' }
  ];
  assert.equal(filterKardexMovements(kardex, ings, { station: 'BARRA' }).length, 1);
  assert.equal(filterKardexMovements(kardex, ings, { date: '2026-11-27' }).length, 1);
  assert.equal(filterKardexMovements(kardex, ings, { type: 'SALIDA' }).length, 1);

  const listHtml = renderAdminOrderListHtml([
    { id: 'o1', code: 'BB-1', channel: 'MESA', table: 'Mesa 2', customer: '<script>x</script>', status: 'POR_APROBAR', total: 20, createdIso: new Date(Date.now() - 180000).toISOString() }
  ], 'o1');
  assert.ok(!listHtml.includes('<script>'));
  assert.match(listHtml, /&lt;script&gt;x&lt;\/script&gt;/);

  const detailHtml = renderAdminOrderDetailHtml(
    { id: 'o1', code: 'BB-1', channel: 'MESA', table: 'Mesa 2', customer: 'Carlos', status: 'POR_APROBAR', paymentStatus: 'PENDIENTE', total: 20, items: [{ name: 'Burger', qty: 1, unitPrice: 20, station: 'COCINA' }] },
    { canEdit: true, canCancel: true, stationLabelFn: s => s, stationReadyFn: () => false, orderStationsFn: () => ['COCINA'] }
  );
  assert.match(detailHtml, /Aprobar e imprimir/);
  assert.match(detailHtml, /Cancelar pedido/);

  const qrHtml = renderQrTablesGridHtml({ baseUrl: 'https://theburgersbrother.com', makeQrSvgFn: p => `<svg data-qr="${p}"></svg>` });
  for (let n = 1; n <= 6; n++) {
    assert.ok(qrHtml.includes(`https://theburgersbrother.com#mesa=${n}`));
  }
  assert.ok(qrHtml.includes('https://theburgersbrother.com#delivery=1'));

  const rolesHtml = renderRolesCardsHtml();
  assert.match(rolesHtml, /Admin · Nicol/);
  assert.match(rolesHtml, /Cocina/);
  assert.match(rolesHtml, /Cliente/);
  assert.match(renderSuppliersDirectoryHtml([]).tableHtml, /Nuevo proveedor/);
  assert.match(renderPurchasesViewHtml([]).tableHtml, /Registrar compra/);
  assert.match(renderCajaMovementsHtml([]).tableHtml, /Sin movimientos/);
  assert.match(renderBoletasListHtml([]), /Sin boletas internas/);
  assert.equal(formatElapsedFromOrder({ approvedAt: '27/11/2026 10:00' }, Date.parse('2026-11-27T10:15:00-05:00')), '15 min');
});

test('public QR Carta defaults and strict App Shell isolation remain preserved in index.html and brand.css', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../public/brand.css', import.meta.url), 'utf8');
  const posUiCss = readFileSync(new URL('../public/pos/pos-ui.css', import.meta.url), 'utf8');
  const publicCss = readFileSync(new URL('../public/carta-publica.css', import.meta.url), 'utf8');
  const publicOrderCss = readFileSync(new URL('../public/carta-publica-pedido.css', import.meta.url), 'utf8');
  const buildAssets = readFileSync(new URL('../scripts/build-assets.mjs', import.meta.url), 'utf8');
  const gsapBundle = readFileSync(new URL('../public/vendor/gsap.min.js', import.meta.url), 'utf8');
  assert.match(html, /<body data-public-menu/);
  assert.match(html, /pos\/pos-ui\.css\?v=/);
  assert.match(posUiCss, /body\[data-staff-shell\]/);
  assert.match(posUiCss, /\.pos-responsive-cards-mobile\s*\{\s*display:\s*flex\s*!important/s);
  assert.match(posUiCss, /\.pos-kpi-grid\.is-3\s*\{\s*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/s);
  assert.match(css, /body:not\(\[data-staff-shell\]\)\s*\.pos-shell-chrome\s*\{\s*display:\s*none\s*!important;\s*\}/);
  assert.match(publicCss, /body\[data-public-menu\]\s+\.carta-book-stage\s*\{[^}]*touch-action:\s*pan-x\s+pan-y\s+pinch-zoom;/s);
  assert.match(html, /carta-publica\.css\?v=20261205-tabbar/);
  assert.match(html, /function createCartaPageTurn/);
  assert.match(html, /function playCartaPageTurn/);
  assert.match(html, /duration: 420/);
  assert.match(html, /showCartaPage\(target, \{ announce: true, turnDirection: delta \}\)/);
  assert.match(publicCss, /\.carta-page-turn--forward\s*\{[^}]*transform-origin:\s*left center/s);
  assert.match(publicCss, /\.carta-page-turn-face--back\s*\{[^}]*rotateY\(180deg\)/);
  assert.match(publicCss, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.carta-page-turn \{ display: none; \}/);
  assert.match(html, /id="business-closed-modal"/);
  // Aviso de cerrado: un título, una línea y una sola acción (sin X ni etiqueta repetida).
  const closedModalHtml = html.match(/<dialog id="business-closed-modal"[\s\S]*?<\/dialog>/)?.[0] || '';
  assert.match(closedModalHtml, /id="closed-modal-title"[^>]*autofocus/);
  assert.doesNotMatch(closedModalHtml, /business-closed-x|business-closed-pill/);
  assert.equal((closedModalHtml.match(/<button\b/g) || []).length, 1);
  assert.match(html, /function nextOpeningLabel\(bs\)/);
  assert.match(html, /Abrimos \$\{reopen\} a las \$\{BUSINESS_OPEN_TIME\}/);
  assert.match(html, /carta-publica-pedido\.css\?v=20261205-pie/);
  assert.match(publicOrderCss, /\.business-closed-modal\[open\]\s*\{[^}]*carta-closed-rise/s);
  // Pie de página por bloques: ubicación, contacto y enlaces SEO de categoría.
  assert.match(html, /class="carta-footer-contact"[\s\S]*wa\.me[\s\S]*instagram[\s\S]*tiktok/);
  // Las páginas de categoría se descubren por el sitemap (el pie ya no repite las categorías).
  const sitemap = readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8');
  for (const slug of ['hamburguesas', 'alitas', 'salchipapas', 'cocteles', 'delivery']) {
    assert.match(sitemap, new RegExp(`theburgersbrother\\.com/${slug}/`));
  }
  assert.match(publicCss, /\.carta-mobile-nav\s*\{[^}]*grid-template-columns:\s*none/s);
  assert.match(html, /id="client-tracker-modal"/);
  assert.match(html, /id="carta-mobile-nav"/);
  assert.match(html, /id="modal-confirm"/);
  assert.match(html, /vendor\/gsap\.min\.js\?v=/);
  assert.match(html, /brand\.css\?v=[^"']+/);
  assert.match(html, /const cartaButtonSelector = '[^']*#client-cart button/);
  assert.match(html, /gsap\.to\(button, \{ \.\.\.values, overwrite: 'auto' \}\)/);
  assert.match(html, /reducedMotionQuery\.matches\) return;/);
  assert.match(html, /document\.addEventListener\('pointerdown'/);
  assert.match(html, /document\.addEventListener\('keydown'/);
  assert.match(buildAssets, /node_modules\/gsap\/dist\/gsap\.min\.js/);
  assert.match(gsapBundle.slice(0, 180), /GSAP 3\.15\.1/);
  assert.doesNotMatch(html, /triggerBookFlip|cartaBookFlip|gsap\.timeline/);
  assert.doesNotMatch(publicCss, /carta-book-flip|carta-flip/);
});

test('order elapsed timers parse es-PE 12h/24h Lima timestamps accurately and emit live timer attributes', () => {
  assert.equal(parseLimaDateTime('27/11/26, 1:30 p. m.'), Date.parse('2026-11-27T13:30:00-05:00'));
  assert.equal(parseLimaDateTime('27/11/26, 12:15 p. m.'), Date.parse('2026-11-27T12:15:00-05:00'));
  assert.equal(parseLimaDateTime('27/11/26, 12:15 a. m.'), Date.parse('2026-11-27T00:15:00-05:00'));
  assert.equal(parseLimaDateTime('24/11/2026 18:56'), Date.parse('2026-11-24T18:56:00-05:00'));

  const nowMs = Date.parse('2026-11-27T17:05:00-05:00');
  assert.equal(preparationStartedAt({ approvedAt: '27/11/26, 4:45 p. m.' }), Date.parse('2026-11-27T16:45:00-05:00'));
  assert.equal(formatElapsedFromOrder({ createdAt: '27/11/26, 4:50 p. m.' }, nowMs), '15 min');
  assert.equal(formatElapsedMinutesLabel(Date.parse('2026-11-27T17:04:30-05:00'), nowMs), '< 1 min');

  const dashHtml = renderDashboardHtml({
    pendingCount: 1,
    cocinaPending: 0,
    barraPending: 0,
    readyCount: 0,
    lowStockCount: 0,
    expectedCash: 0,
    shiftOpen: true,
    activeOrders: [{ id: 'o1', code: 'BB-1', channel: 'MESA', table: 'Mesa 1', customer: 'Ana', status: 'POR_APROBAR', total: 14, createdIso: '2026-11-27T21:55:00.000Z' }],
    nowMs
  }, { staffArea: 'admin' });
  assert.match(dashHtml, /data-order-elapsed-ref="\d+"/);
  assert.match(dashHtml, /10 min/);

  const routeSrc = readFileSync(new URL('../functions/api/[[route]].js', import.meta.url), 'utf8');
  assert.match(routeSrc, /serverTimeIso:\s*clock\.iso/);

  // Ensure transitive ES module imports carry matching cache-busting query versions
  const viewsSrc = readFileSync(new URL('../public/pos/views.js', import.meta.url), 'utf8');
  const adminViewsSrc = readFileSync(new URL('../public/pos/admin-views.js', import.meta.url), 'utf8');
  const htmlSrc = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const htmlPrepTag = /from '\.\/preparation\.js\?v=([^']+)'/.exec(htmlSrc)?.[1];
  const htmlViewsTag = /from '\.\/pos\/views\.js\?v=([^']+)'/.exec(htmlSrc)?.[1];
  const orderEntrySrc = readFileSync(new URL('../public/pos/order-entry.js', import.meta.url), 'utf8');
  assert.ok(htmlPrepTag && htmlViewsTag);
  assert.equal(/from '\.\.\/preparation\.js\?v=([^']+)'/.exec(viewsSrc)?.[1], htmlPrepTag);
  assert.equal(/from '\.\/views\.js\?v=([^']+)'/.exec(adminViewsSrc)?.[1], htmlViewsTag);
  assert.equal(/from '\.\/views\.js\?v=([^']+)'/.exec(orderEntrySrc)?.[1], htmlViewsTag);
});

test('automatic takeaway packaging counts food units only and is not customer-editable', () => {
  assert.equal(automaticTaperCount([
    { menuId: 'm1', station: 'COCINA', qty: 1 },
    { menuId: 'm7', station: 'COCINA', qty: 1 },
    { menuId: 'm45', station: 'BARRA', qty: 3 },
    { menuId: 'taper', station: 'SERVICIO', qty: 5 },
    { menuId: 'delivery-card-fee', station: 'SERVICIO', qty: 1 }
  ]), 2);

  const clientUi = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const orderEntryUi = renderNuevoPedidoShellHtml();
  assert.ok(!clientUi.includes('id="client-tapers"'));
  assert.ok(!orderEntryUi.includes('id="np-tapers"'));
  assert.match(clientUi, /Táperes automáticos/);
  assert.match(orderEntryUi, /Táperes automáticos/);
});

test('cashbox reopening is separate from reopening the digital menu', () => {
  const clientUi = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(clientUi, /id="btn-reopen-shift"[^>]*>Reabrir Caja/);
  assert.match(clientUi, /Activar carta para clientes/);
  assert.match(clientUi, /api\/shifts\/reopen/);
});

test('Nuevo pedido dedicated Split View isolates light POS presentation, single category source, and cart states', () => {
  const activeMenuCats = new Set(MENU.filter(m => !m.retired).map(m => m.cat));
  for (const cat of activeMenuCats) {
    assert.ok(NP_CATEGORIES.some(c => c.id === cat), `missing NP_CATEGORIES entry for ${cat}`);
  }
  const burgers = filterPosProducts(MENU, { category: 'Hamburguesas', search: 'royal' });
  assert.equal(burgers.length, 1);
  assert.equal(burgers[0].name, 'Burger Royal');

  const shellHtml = renderNuevoPedidoShellHtml({ mode: 'MESA', mesa: 'Mesa 4', category: 'Hamburguesas' });
  assert.match(shellHtml, /pos-np-split/);
  assert.match(shellHtml, /np-open-pdf-btn/);
  assert.match(shellHtml, /id="np-category-select"/);
  assert.match(shellHtml, /id="np-submit-order"[^>]*disabled/);
  assert.ok(!shellHtml.includes('Ver QR de mesas'));
  assert.ok(!shellHtml.includes('Volver a Pedidos'));
  assert.ok(!shellHtml.includes('carta-sidebar'));

  const cardsHtml = renderNuevoPedidoProductsHtml(burgers);
  assert.match(cardsHtml, /Burger Royal/);
  assert.match(cardsHtml, /Ver ingredientes/);
  assert.match(cardsHtml, /data-open-cust="m4"/);

  const emptyCartHtml = renderNuevoPedidoCartItemsHtml([]);
  assert.match(emptyCartHtml, /Pedido vacío/);

  const filledCartHtml = renderNuevoPedidoCartItemsHtml([
    { menuId: 'm1', name: 'Burger Classic', qty: 2, unitPrice: 18, flavors: [], extras: [{ name: 'Huevo' }], note: 'Cremas: Mayonesa' }
  ]);
  assert.match(filledCartHtml, /Editar personalización/);
  assert.match(filledCartHtml, /S\/ 36\.00/);

  const htmlSrc = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(htmlSrc, /function syncDeliveryGpsViews\(\)\s*\{\s*syncDeliveryLocationUI\(\);\s*syncNpDeliveryLocationUI\(\);/s);
});

test('staff login uses Phosphor icons, two-line accessible profile selector, and zero yellow top stripe', () => {
  const loginHtml = readFileSync(new URL('../public/personal/index.html', import.meta.url), 'utf8');
  const loginJs = readFileSync(new URL('../public/personal/login.js', import.meta.url), 'utf8');
  const phosphorSrc = readFileSync(new URL('../public/personal/phosphor-icons.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../public/brand.css', import.meta.url), 'utf8');
  const loginTokens = /\.staff-login-page\s*\{([^}]+)\}/s.exec(css)?.[1] || '';

  assert.match(loginHtml, /Acceso al POS/);
  assert.match(loginHtml, /theme-color" content="#121311"/);
  assert.match(loginTokens, /--login-bg:\s*#121311/);
  assert.match(loginTokens, /--login-surface:\s*#1A1B18/);
  assert.match(loginTokens, /--login-primary:\s*#F4BD3A/);
  assert.match(loginTokens, /--login-primary-ink:\s*#1A1A17/);
  assert.match(loginTokens, /--login-text:\s*#ECEAE3/);
  assert.match(loginTokens, /--login-text-secondary:\s*#A09D93/);
  assert.match(loginTokens, /--login-brand-accent:\s*#F7CD58/);
  assert.match(loginTokens, /--login-border:\s*#34352F/);
  assert.match(css, /\.staff-login-submit\s*\{[^}]*color:\s*var\(--login-primary-ink\)/s);
  assert.match(loginHtml, /Perfil de acceso/);
  assert.match(loginHtml, /Clave de acceso/);
  assert.match(loginHtml, /placeholder="Ingresa tu clave"/);
  assert.match(loginHtml, /Volver a la carta digital/);
  assert.match(loginHtml, /logo-burgers-brother\.webp"\s+width="88"\s+height="88"/);
  assert.ok(!loginHtml.includes('lucide') && !loginJs.includes('lucide'));

  for (const iconName of [
    'identification-badge-duotone',
    'chef-hat-duotone',
    'lock-simple',
    'eye',
    'eye-slash',
    'caret-down',
    'sign-in',
    'arrow-left',
    'warning-circle',
    'spinner-gap'
  ]) {
    assert.ok(phosphorSrc.includes(`"${iconName}"`), `missing Phosphor icon ${iconName}`);
  }
  assert.match(loginJs, /Administración/);
  assert.match(loginJs, /Cocina/);
  assert.match(loginJs, /Nicol/);
  assert.ok(!loginJs.includes('Administración · Nicol'));
  assert.ok(!css.match(/\.staff-login-card\s*\{[^}]*border-top\s*:/s));
});

test('system sound defaults to enabled, persists mute override cleanly, and handles AudioContext states safely', async () => {
  const htmlSrc = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(htmlSrc, /SOUND_PREF_KEY\s*=\s*'pos-sound-enabled'/);
  assert.match(htmlSrc, /localStorage\.getItem\(SOUND_PREF_KEY\)\s*!==\s*'0'/);
  assert.match(htmlSrc, /from '\.\/pos-sounds\.js\?v=/);

  class MockAudioContext {
    constructor() {
      this.state = 'suspended';
      this.currentTime = 0;
      this.destination = {};
    }
    async resume() { this.state = 'running'; }
    createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() { return {}; } }; }
    createOscillator() { return { type: '', frequency: { value: 0 }, connect() { return this; }, start() {}, stop() {} }; }
  }
  const sounds = createPosSounds({
    Audio: MockAudioContext,
    fetchAudio: async () => ({ ok: false })
  });
  assert.equal(sounds.isRunning(), false);
  assert.equal(await sounds.enable(), true);
  assert.equal(sounds.isRunning(), true);
  assert.equal(sounds.play('action-success', 1), true);
  sounds.mute();
  assert.equal(sounds.isRunning(), false);
});

test('delivery WhatsApp checkout removes pre-payment fields, generates TBB tracking UI, and Nicole confirms payment into En preparación', () => {
  assert.equal(getOrderStatusMeta({ channel: 'DELIVERY', status: 'POR_APROBAR' }).label, 'Pendiente de confirmación');
  assert.equal(getOrderStatusMeta({ channel: 'DELIVERY', status: 'EN_COCINA' }).label, 'En preparación');
  assert.equal(getOrderStatusMeta({ channel: 'MESA', status: 'POR_APROBAR' }).label, 'Por aprobar');

  const pendingDeliveryHtml = renderAdminOrderDetailHtml(
    {
      id: 'd1', code: 'TBB-0001', channel: 'DELIVERY', table: '-', customer: 'Lucía',
      phone: '958111222', address: 'Av. Ejército 120', status: 'POR_APROBAR',
      paymentStatus: 'PENDIENTE', paymentMethod: 'Por confirmar', total: 15,
      items: [{ name: 'Burger Classic', qty: 1, unitPrice: 14, station: 'COCINA' }]
    },
    { canEdit: true, canCancel: true, stationLabelFn: s => s, stationReadyFn: () => false, orderStationsFn: () => ['COCINA'] }
  );
  assert.match(pendingDeliveryHtml, /Pendiente de confirmación/);
  assert.match(pendingDeliveryHtml, /Confirmar pago/);
  assert.match(pendingDeliveryHtml, /Pago pendiente por confirmar/);
  assert.ok(!pendingDeliveryHtml.includes('Aprobar e imprimir'));
  assert.ok(!pendingDeliveryHtml.includes('Cobrar en caja'));

  const prepDeliveryHtml = renderAdminOrderDetailHtml(
    {
      id: 'd1', code: 'TBB-0001', channel: 'DELIVERY', table: '-', customer: 'Lucía',
      phone: '958111222', address: 'Av. Ejército 120', status: 'EN_COCINA',
      paymentStatus: 'PAGADO', paymentMethod: 'Yape', total: 15,
      items: [{ name: 'Burger Classic', qty: 1, unitPrice: 14, station: 'COCINA' }]
    },
    { canEdit: true, canCancel: true, stationLabelFn: s => s, stationReadyFn: () => false, orderStationsFn: () => ['COCINA'] }
  );
  assert.match(prepDeliveryHtml, /En preparación/);

  const htmlSrc = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const deliveryBlockMatch = htmlSrc.match(/id="client-delivery-fields"[\s\S]*?<label for="client-order-note"/);
  assert.ok(deliveryBlockMatch, 'expected #client-delivery-fields block before client-order-note');
  const deliveryBlock = deliveryBlockMatch[0];
  assert.match(deliveryBlock, /id="client-phone"/);
  assert.match(deliveryBlock, /id="btn-loc-gps"/);
  assert.match(deliveryBlock, /id="btn-loc-manual"/);
  assert.match(deliveryBlock, /id="client-address"/);
  assert.match(deliveryBlock, /id="client-address-ref"/);
  assert.ok(!deliveryBlock.includes('client-pay-ref'));
  assert.ok(!deliveryBlock.includes('client-mobile-payment'));
  assert.ok(!deliveryBlock.includes('Pago previo para delivery'));
  assert.ok(!deliveryBlock.includes('N° de operación'));

  assert.match(htmlSrc, /WHATSAPP_BUSINESS_PHONE\s*=\s*'51958656930'/);
  assert.match(htmlSrc, /function buildDeliveryWhatsAppUrl\(order\)/);
  assert.match(htmlSrc, /https:\/\/wa\.me\/\$\{WHATSAPP_BUSINESS_PHONE\}\?text=/);
  assert.match(htmlSrc, /\^\(\?:BB\|TBB\)-\[A-Z0-9\]\{1,12\}\$/);
  assert.match(htmlSrc, /id="confirm-modal-payment-method"/);
  assert.equal(preparationEntry(new URLSearchParams('chef=TBB-0001')).get('chef'), '0001');
});

test('dashboard active orders show order date, expanded workspace hierarchy, and sound toggle inside account menu', () => {
  assert.equal(formatOrderDateParts({ createdIso: '2026-12-01T23:48:00.000Z' }).date, '01/12/2026');
  assert.equal(formatOrderDateParts({ businessDate: '2026-12-01' }).date, '01/12/2026');

  const nowMs = Date.parse('2026-12-01T23:55:00.000Z');
  const model = computeDashboardModel({
    orders: [
      {
        id: 'd1',
        code: 'TBB-0001',
        channel: 'DELIVERY',
        customer: 'Gabriel',
        status: 'POR_APROBAR',
        total: 16,
        createdIso: '2026-12-01T23:53:00.000Z',
        items: [{ station: 'COCINA', qty: 1 }]
      }
    ],
    ingredients: []
  }, { staffArea: 'admin', nowMs });
  const dashHtml = renderDashboardHtml(model, { staffArea: 'admin' });
  assert.match(dashHtml, /<th>Fecha<\/th>/);
  assert.match(dashHtml, /01\/12\/2026/);
  assert.match(dashHtml, /class="pos-section-sub"/);

  const htmlSrc = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const accountMenuMatch = htmlSrc.match(/id="header-account-menu"[\s\S]*?<button type="button" role="menuitem" data-pos-route="configuracion">/);
  assert.ok(accountMenuMatch, 'expected #header-account-menu block');
  assert.match(accountMenuMatch[0], /id="header-sound-toggle"/);
  const topActionsBeforeAccount = htmlSrc.match(/class="pos-header-actions"[\s\S]*?class="pos-account-wrap"/);
  assert.ok(topActionsBeforeAccount && !topActionsBeforeAccount[0].includes('id="header-sound-toggle"'));

  const brandCss = readFileSync(new URL('../public/brand.css', import.meta.url), 'utf8');
  assert.match(brandCss, /body\[data-staff-shell\] #view-modulos\.modules-page\s*\{[^}]*max-width:\s*min\(1560px,\s*100%\)/);
  assert.match(brandCss, /\.pos-account-menu button\.pos-account-sound-item\[aria-pressed="true"\]/);
});

test('admin modules include plain-language guides and Caja labels its opening cash input clearly', () => {
  const htmlSrc = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(htmlSrc, /<h3>¿Cómo usar Caja\?<\/h3>/);
  assert.match(htmlSrc, /<label class="pos-inline-label" for="shift-opening-input">Dinero inicial en caja \(S\/\)<\/label>/);
  assert.match(htmlSrc, /Debe haber en caja/);
  assert.match(htmlSrc, /Registrar gasto \/ salida/);
  assert.match(htmlSrc, /<h3>Inventario de ingredientes e insumos<\/h3>/);
  assert.match(htmlSrc, /<h3>Historial de movimientos de stock \(Kardex\)<\/h3>/);
  assert.match(htmlSrc, /<h3>Proveedores y compras de mercadería<\/h3>/);
  assert.match(htmlSrc, /<h3>Ajustes del sistema y sonido<\/h3>/);

  const brandCss = readFileSync(new URL('../public/brand.css', import.meta.url), 'utf8');
  assert.match(brandCss, /\.pos-module-guide\s*\{/);
  assert.match(brandCss, /\.pos-inline-label\s*\{/);
});

test('reports render donut charts, hourly/timeline histograms, and top products diagram', () => {
  const sampleReport = {
    range: { period: 'day', startDate: '2026-12-02', endDate: '2026-12-02' },
    byMethod: { Efectivo: 60, Yape: 40, Plin: 0, Tarjeta: 0 },
    shifts: [{ businessDate: '2026-12-02', cashSales: 60, digitalSales: 40, expensesTotal: 15 }],
    months: [],
    orders: [
      {
        id: 'o1',
        channel: 'MESA',
        status: 'ENTREGADO',
        total: 60,
        createdIso: '2026-12-02T19:15:00-05:00',
        items: [
          { menuId: 'm1', name: 'Burger Classic', qty: 3, unitPrice: 14 },
          { menuId: 'taper', name: 'Táper', qty: 1, unitPrice: 1 }
        ]
      },
      {
        id: 'o2',
        channel: 'DELIVERY',
        status: 'EN_COCINA',
        total: 40,
        createdIso: '2026-12-02T20:10:00-05:00',
        items: [{ menuId: 'm4', name: 'Burger Royal', qty: 2, unitPrice: 20 }]
      },
      {
        id: 'o3',
        channel: 'RECOJO',
        status: 'CANCELADO',
        total: 50,
        createdIso: '2026-12-02T20:20:00-05:00',
        items: [{ menuId: 'm1', name: 'Burger Classic', qty: 4, unitPrice: 12.5 }]
      }
    ]
  };

  const insights = computeReportInsights(sampleReport);
  assert.equal(insights.methodTotal, 100);
  assert.deepEqual(insights.methodSlices.map(s => [s.key, s.pct]), [['Efectivo', 60], ['Yape', 40]]);
  assert.deepEqual(insights.channelSlices.map(s => [s.key, s.count]), [['MESA', 1], ['DELIVERY', 1]]);
  assert.equal(insights.hourlyBars.length, 2);
  assert.equal(insights.topProducts[0].name, 'Burger Classic');
  assert.equal(insights.topProducts[0].qty, 3);
  assert.ok(!insights.topProducts.some(p => p.name === 'Táper'));

  const dayChartsHtml = renderReportsChartsGridHtml(sampleReport);
  assert.match(dayChartsHtml, /¿Cómo pagan los clientes\?/);
  assert.match(dayChartsHtml, /¿Por dónde piden más\?/);
  assert.match(dayChartsHtml, /Histograma por hora \(Hoy\)/);
  assert.match(dayChartsHtml, /Productos más vendidos \(Top 5\)/);
  assert.match(dayChartsHtml, /pos-donut-svg/);
  assert.match(dayChartsHtml, /pos-histogram-svg/);

  const weekChartsHtml = renderReportsChartsGridHtml({
    ...sampleReport,
    range: { period: 'week', startDate: '2026-11-30', endDate: '2026-12-06' }
  });
  assert.match(weekChartsHtml, /Histograma: Ventas vs Gastos/);

  const htmlSrc = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(htmlSrc, /id="reports-charts-grid"/);
});

test('Mantine POS bundle compiles into public/pos-app and mounts exclusively on staff routes without touching public menu', () => {
  const bundleJsPath = new URL('../public/pos-app/pos-app.js', import.meta.url);
  const bundleCssPath = new URL('../public/pos-app/pos-app.css', import.meta.url);
  assert.equal(existsSync(bundleJsPath), true);
  assert.equal(existsSync(bundleCssPath), true);

  const bundleJs = readFileSync(bundleJsPath, 'utf8');
  assert.match(bundleJs, /mountMantinePos/);
  assert.match(bundleJs, /unmountMantinePos/);
  assert.match(bundleJs, /Pendiente de confirmación/);
  assert.match(bundleJs, /Confirmar pago/);
  // The sidebar is persistent (no global header to hold a collapse toggle); the profile sits at its foot.
  assert.match(bundleJs, /pos-sidebar-profile/);
  assert.ok(!bundleJs.includes('Avisos sonoros ON'));

  const brandCss = readFileSync(new URL('../public/brand.css', import.meta.url), 'utf8');
  assert.match(brandCss, /body\[data-mantine-pos\] #pos-app-shell/);

  const htmlSrc = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(htmlSrc, /id="mantine-pos-root"/);
  assert.match(htmlSrc, /data-mantine-pos/);
  assert.match(htmlSrc, /function activateMantinePos\(generation\)/);
  assert.match(htmlSrc, /import\('\.\/pos-app\/pos-app\.js/);
  assert.ok(!htmlSrc.includes('<link rel="stylesheet" href="./pos-app/pos-app.css'));
});

test('public site includes Restaurant SEO metadata, JSON-LD menu/FAQ, llms.txt, AI bot rules, and edge CSP security headers', () => {
  const htmlSrc = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(htmlSrc, /<meta name="description" content="[^"]*The Burgers Brother/);
  const titleMatch = htmlSrc.match(/<title>([\s\S]*?)<\/title>/i);
  const descMatch = htmlSrc.match(/<meta name="description" content="([^"]+)"/i);
  assert.ok(titleMatch && titleMatch[1].trim().length <= 65, 'SEO <title> should stay <= 65 chars for Google/Bing');
  assert.ok(descMatch && descMatch[1].length >= 120 && descMatch[1].length <= 160, 'SEO meta description should stay 120-160 chars for Google/Bing');
  assert.doesNotMatch(htmlSrc, /<img\b[^>]*\balt=""/i, 'All <img> tags should have non-empty alt attributes');
  assert.match(htmlSrc, /<meta property="og:title"/);
  assert.match(htmlSrc, /<meta name="twitter:card"/);
  assert.match(htmlSrc, /<meta name="geo\.region" content="PE-ARE"/);
  assert.match(htmlSrc, /"@type":\s*"Restaurant"/);
  assert.match(htmlSrc, /<h1>The Burgers Brother \(The Burgers Brothers\)/);
  const firstStaticH1 = htmlSrc
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  assert.ok(firstStaticH1 && firstStaticH1[1].startsWith('The Burgers Brother'), 'first static <h1> must belong to the public restaurant page, not hidden POS markup');

  const ldMatch = htmlSrc.match(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/);
  assert.ok(ldMatch, 'expected JSON-LD script block in public/index.html');
  const ld = JSON.parse(ldMatch[1]);
  const restaurant = ld['@graph'].find(n => n['@type'] === 'Restaurant');
  const faq = ld['@graph'].find(n => n['@type'] === 'FAQPage');
  assert.ok(restaurant && faq);
  assert.equal(restaurant.address.streetAddress, 'Av. José Carlos Mariátegui #201, 4 de octubre');
  assert.equal(restaurant.address.addressLocality, 'Socabaya');
  assert.equal(restaurant.address.postalCode, '04009');
  assert.equal(restaurant.logo, 'https://theburgersbrother.com/logo-burgers-brother.webp');
  assert.ok(restaurant.sameAs.includes('https://www.instagram.com/theburgersbrothersaqp/'));
  assert.ok(restaurant.sameAs.includes('https://www.tiktok.com/@theburgersbrothers'));
  assert.ok(restaurant.sameAs.includes('https://www.google.com/search?kgmid=/g/11wk6gvkvv'), 'Restaurant must link to its Google Business Profile entity');
  assert.equal(restaurant.hasMap, 'https://share.google/YtlJrrkzEi0sh7QV8');
  assert.deepEqual([restaurant.geo.latitude, restaurant.geo.longitude], [-16.451688, -71.528563]);
  assert.ok(restaurant.alternateName.includes('The Burgers Brother Aqp'), 'alternateName must include the exact Google Business Profile name');
  assert.ok(restaurant.alternateName.includes('The Burgers Brothers'));
  assert.ok(restaurant.alternateName.includes('The Burgers Brothers Aqp Sede Socabaya'));
  assert.match(htmlSrc, /id="staff-roles"[^>]*data-nosnippet/);
  assert.match(htmlSrc, /id="modal-qr"[^>]*data-nosnippet/);
  assert.match(htmlSrc, /id="client-cart"[^>]*data-nosnippet/);
  assert.equal(restaurant.openingHoursSpecification?.[0]?.opens, '15:00');
  assert.equal(restaurant.openingHoursSpecification?.[0]?.closes, '22:00');
  assert.equal(restaurant.openingHoursSpecification?.[0]?.dayOfWeek?.length, 6);
  assert.match(htmlSrc, /href="\.\/apple-touch-icon\.png"/);
  assert.match(htmlSrc, /<meta property="og:image" content="https:\/\/theburgersbrother\.com\/og-cover\.jpg"/);
  assert.equal(existsSync(new URL('../public/og-cover.jpg', import.meta.url)), true);
  assert.equal(existsSync(new URL('../public/apple-touch-icon.png', import.meta.url)), true);

  const activeItems = MENU.filter(m => !m.retired);
  const ldItemNames = new Set(
    restaurant.hasMenu.hasMenuSection.flatMap(sec => sec.hasMenuItem.map(it => it.name))
  );
  const llmsTxt = readFileSync(new URL('../public/llms.txt', import.meta.url), 'utf8');
  for (const item of activeItems) {
    assert.ok(ldItemNames.has(item.name), `missing MenuItem in JSON-LD: ${item.name}`);
    assert.ok(llmsTxt.includes(item.name), `missing item in public/llms.txt: ${item.name}`);
    assert.ok(htmlSrc.includes(item.name), `missing semantic HTML menu item: ${item.name}`);
  }
  assert.match(llmsTxt, /Av\. José Carlos Mariátegui #201/);
  assert.match(llmsTxt, /theburgersbrothersaqp/);
  assert.match(llmsTxt, /15:00 a 22:00/);
  assert.equal(
    readFileSync(new URL('../public/8c4a2f7e91d34b60a5c8e1f4d7b2903c.txt', import.meta.url), 'utf8').trim(),
    '8c4a2f7e91d34b60a5c8e1f4d7b2903c'
  );

  const personalSrc = readFileSync(new URL('../public/personal/index.html', import.meta.url), 'utf8');
  assert.match(personalSrc, /<meta name="robots" content="noindex, nofollow, noarchive">/);

  const robotsTxt = readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8');
  assert.match(robotsTxt, /Disallow: \/personal\//);
  assert.match(robotsTxt, /OAI-SearchBot/);
  assert.match(robotsTxt, /GPTBot/);
  assert.match(robotsTxt, /PerplexityBot/);
  assert.match(robotsTxt, /ClaudeBot/);
  assert.match(robotsTxt, /Google-Extended/);
  assert.match(robotsTxt, /Sitemap: https:\/\/theburgersbrother\.com\/sitemap\.xml/);

  const sitemapXml = readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8');
  assert.match(sitemapXml, /<loc>https:\/\/theburgersbrother\.com\/<\/loc>/);
  for (const slug of ['hamburguesas', 'alitas', 'salchipapas', 'cocteles', 'delivery']) {
    assert.match(sitemapXml, new RegExp(`<loc>https://theburgersbrother\\.com/${slug}/</loc>`));
    assert.match(htmlSrc, new RegExp(`href="/${slug}/"`), `index.html footer should link to /${slug}/ for Google sitelinks`);
    assert.ok(
      ld['@graph'].some(n => n['@type'] === 'SiteNavigationElement' && n.url === `https://theburgersbrother.com/${slug}/`),
      `missing SiteNavigationElement for /${slug}/`
    );
    const subHtml = readFileSync(new URL(`../public/${slug}/index.html`, import.meta.url), 'utf8');
    const subTitle = subHtml.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.trim() || '';
    const subDesc = subHtml.match(/<meta name="description" content="([^"]+)"/i)?.[1] || '';
    assert.ok(subTitle.length > 0 && subTitle.length <= 65, `${slug} title length ${subTitle.length} invalid`);
    assert.ok(subDesc.length >= 120 && subDesc.length <= 160, `${slug} desc length ${subDesc.length} invalid`);
    assert.match(subHtml, new RegExp(`<link rel="canonical" href="https://theburgersbrother\\.com/${slug}/"`));
    assert.match(subHtml, /"@type":\s*"BreadcrumbList"/);
    assert.doesNotMatch(subHtml, /<img\b[^>]*\balt=""/i);
  }
  assert.match(htmlSrc, /showMenuFormat\('list'\)/);
  assert.match(htmlSrc, /id="carta-public-footer"/);
  assert.equal(existsSync(new URL('../public/seo-pages.css', import.meta.url)), true);

  assert.equal(existsSync(new URL('../public/.well-known/security.txt', import.meta.url)), true);

  const headersCfg = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
  assert.match(headersCfg, /X-Content-Type-Options: nosniff/);
  assert.match(headersCfg, /X-Frame-Options: SAMEORIGIN/);
  assert.match(headersCfg, /Strict-Transport-Security:/);
  assert.match(headersCfg, /Content-Security-Policy: .*object-src 'none'/);
  assert.match(headersCfg, /X-Robots-Tag: noindex, nofollow/);
  assert.match(headersCfg, /\/llms\.txt/);
});

test('Mantine POS AppShell uses full screen width without legacy 90rem cap and DashboardView renders real KPI keys', () => {
  const brandCss = readFileSync(new URL('../public/brand.css', import.meta.url), 'utf8');
  assert.match(brandCss, /body:not\(\[data-public-menu\]\):not\(\[data-mantine-pos\]\):has\(#view-cliente:not\(\.hidden\)\)\s+main\s*\{\s*max-width:\s*90rem;/);
  assert.match(brandCss, /body:not\(\[data-mantine-pos\]\)\s+main\s*\{/);

  const posMantineCss = readFileSync(new URL('../src/pos/pos-mantine.css', import.meta.url), 'utf8');
  assert.match(posMantineCss, /#mantine-pos-root \.mantine-AppShell-main[\s\S]*max-width:\s*none;/);
  assert.match(posMantineCss, /#mantine-pos-root \.mantine-Table-td \.mantine-Badge-root[\s\S]*max-width:\s*none;/);

  const dashJsx = readFileSync(new URL('../src/pos/views/DashboardView.jsx', import.meta.url), 'utf8');
  assert.match(dashJsx, /model\.pendingCount/);
  assert.match(dashJsx, /model\.readyCount/);
  assert.match(dashJsx, /model\.expectedCash/);
  assert.doesNotMatch(dashJsx, /model\.(porAprobarCount|listosCount|criticalCount|todaySales)/);
});

test('Mantine POS opens in the light theme by default with a persistent Light/Dark switch in account menu', () => {
  const posAppJsx = readFileSync(new URL('../src/pos/PosApp.jsx', import.meta.url), 'utf8');
  assert.match(posAppJsx, /localStorageColorSchemeManager/);
  assert.match(posAppJsx, /tbb-pos-color-scheme/);
  assert.match(posAppJsx, /defaultColorScheme="light"/);

  const posShellJsx = readFileSync(new URL('../src/pos/components/PosShell.jsx', import.meta.url), 'utf8');
  assert.match(posShellJsx, /useMantineColorScheme/);
  assert.match(posShellJsx, /id="header-theme-toggle"/);
  assert.match(posShellJsx, /Modo oscuro/);

  const posMainJsx = readFileSync(new URL('../src/pos/main.jsx', import.meta.url), 'utf8');
  assert.match(posMainJsx, /removeAttribute\('data-mantine-color-scheme'\)/);

  const posMantineCss = readFileSync(new URL('../src/pos/pos-mantine.css', import.meta.url), 'utf8');
  assert.match(posMantineCss, /\[data-mantine-color-scheme='dark'\] #mantine-pos-root[\s\S]*#121311/);
  assert.match(posMantineCss, /\.pos-surface-subtle/);
  assert.match(posMantineCss, /\.pos-order-item-card/);
  assert.match(posMantineCss, /\.pos-cash-expected-card/);
  assert.match(posMantineCss, /\.pos-accent-text/);

  const themeJs = readFileSync(new URL('../src/pos/theme.js', import.meta.url), 'utf8');
  assert.match(themeJs, /#f4bd3a/);
  assert.match(themeJs, /#121311/);
  assert.match(themeJs, /#1a1b18/);
  assert.match(themeJs, /#eceae3/);
  assert.match(themeJs, /autoContrast:\s*true/);
  assert.match(themeJs, /primaryColor:\s*'brandGold'/);
});

test('public order notes and item notes render consistently across POS views, modals, tracker fallback, and receipts', () => {
  const dashJsx = readFileSync(new URL('../src/pos/views/DashboardView.jsx', import.meta.url), 'utf8');
  assert.match(dashJsx, /Nota del pedido:/);

  const ordersJsx = readFileSync(new URL('../src/pos/views/OrdersView.jsx', import.meta.url), 'utf8');
  assert.match(ordersJsx, /Nota del pedido:/);
  assert.match(ordersJsx, /noteSnippet/);

  const modalsJsx = readFileSync(new URL('../src/pos/components/OrderModals.jsx', import.meta.url), 'utf8');
  assert.match(modalsJsx, /Nota del pedido: \{order\.note\}/);
  assert.match(modalsJsx, /Nota: \{it\.note\}/);

  const indexHtml = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(indexHtml, /return \{ id, code, status, channel, table, total, businessDate, note: order\.note \|\| '' \}/);
  assert.match(indexHtml, /Nota del pedido: \$\{o\.note\}/);

  const receiptPdfJs = readFileSync(new URL('../public/receipt-pdf.js', import.meta.url), 'utf8');
  assert.match(receiptPdfJs, /Nota del pedido: ' \+ order\.note/);
  assert.match(receiptPdfJs, /Nota: ' \+ item\.note/);

  const receiptTxt = thermalReceiptText(
    {
      boletaNum: 'B001-0001',
      code: 'TBB-0001',
      channel: 'DELIVERY',
      customer: 'Gabriel (Prueba)',
      address: 'GPS: Puerta con rejas',
      total: 16,
      paymentMethod: 'Yape',
      paymentStatus: 'PAGADO',
      note: 'Cremas aparte',
      items: [
        {
          name: 'Alitas Vuela y Pica',
          qty: 1,
          unitPrice: 15,
          flavors: ['Buffalo'],
          extras: [],
          note: 'Cremas: Mayonesa, Aceituna',
        },
        { name: 'Táper', qty: 1, unitPrice: 1, flavors: [], extras: [], note: '' },
      ],
    },
    '02/12/2026 8:00 p. m.'
  );
  assert.match(receiptTxt, /Sabores: Buffalo/);
  assert.match(receiptTxt, /Nota: Cremas: Mayonesa, Aceituna/);
  assert.match(receiptTxt, /Nota del pedido: Cremas aparte/);
});

test('Mantine mobile layout provides thumb bottom navigation, Más drawer, card stack on Dashboard, and master-detail Orders flow', () => {
  const posShellJsx = readFileSync(new URL('../src/pos/components/PosShell.jsx', import.meta.url), 'utf8');
  assert.match(posShellJsx, /AppShell\.Footer/);
  assert.match(posShellJsx, /getMobileBottomItems/);
  // The Más drawer reuses the sidebar groups, minus what the bottom bar already shows.
  assert.match(posShellJsx, /getNavGroups\(staffArea \|\| 'admin', \{\s*exclude: mobileBottomItems/);
  assert.match(posShellJsx, /id="btn-mobile-more"/);
  assert.match(posShellJsx, /Todos los módulos/);
  assert.match(posShellJsx, /pos-drawer-sheet/);
  assert.match(posShellJsx, /pos-drawer-hero-tile/);
  assert.match(posShellJsx, /pos-drawer-tile/);

  const dashJsx = readFileSync(new URL('../src/pos/views/DashboardView.jsx', import.meta.url), 'utf8');
  // Phones reach Nuevo pedido from the bottom bar, so Inicio no longer repeats it as a big button.
  assert.doesNotMatch(dashJsx, /hiddenFrom="sm"\s+size="md"\s+h=\{48\}\s+fullWidth/);
  assert.deepEqual(getMobileBottomItems('admin').map(i => i.id), ['inicio', 'pedidos', 'nuevo-pedido']);
  assert.match(dashJsx, /<Stack hiddenFrom="sm"/);

  const ordersJsx = readFileSync(new URL('../src/pos/views/OrdersView.jsx', import.meta.url), 'utf8');
  assert.match(ordersJsx, /isMobileLayout/);
  assert.match(ordersJsx, /mobileShowDetail/);
  assert.match(ordersJsx, /Volver a pedidos/);

  const newOrderJsx = readFileSync(new URL('../src/pos/views/NewOrderView.jsx', import.meta.url), 'utf8');
  assert.match(newOrderJsx, /pos-mobile-cart-jump/);
  assert.match(newOrderJsx, /IntersectionObserver/);

  const cajaJsx = readFileSync(new URL('../src/pos/views/CajaView.jsx', import.meta.url), 'utf8');
  assert.match(cajaJsx, /pos-caja-divider-col/);
});

test('Light mode uses the Sillar palette with mustard brand and AA status colors', () => {
  const themeJs = readFileSync(new URL('../src/pos/theme.js', import.meta.url), 'utf8');
  assert.match(themeJs, /burgersWarmGray/);
  assert.match(themeJs, /posCssVariablesResolver/);
  assert.match(themeJs, /'--mantine-color-body': '#efeeea'/);
  assert.match(themeJs, /'--mantine-color-text': '#1a1a17'/);
  assert.match(themeJs, /'--pos-card': '#ffffff'/);
  assert.match(themeJs, /'--pos-border': '#e2e0d9'/);
  assert.match(themeJs, /'--mantine-primary-color-filled': '#f0ae22'/);
  assert.match(themeJs, /semanticLightColors/);
  assert.match(themeJs, /autoContrast:\s*true/);

  const posAppJsx = readFileSync(new URL('../src/pos/PosApp.jsx', import.meta.url), 'utf8');
  assert.match(posAppJsx, /cssVariablesResolver=\{posCssVariablesResolver\}/);

  const posCss = readFileSync(new URL('../src/pos/pos-mantine.css', import.meta.url), 'utf8');
  assert.match(posCss, /#efeeea/);
  assert.doesNotMatch(posCss, /#efe9df|#faf6ee|#f1ebe0|#f6ead2/);
  assert.match(posCss, /prefers-reduced-motion/);
  assert.match(posCss, /:focus-visible/);

  const shellJsx = readFileSync(new URL('../src/pos/components/PosShell.jsx', import.meta.url), 'utf8');
  assert.match(shellJsx, /Avatar color="brandGold"/);

  const cajaJsx = readFileSync(new URL('../src/pos/views/CajaView.jsx', import.meta.url), 'utf8');
  assert.match(cajaJsx, /brandGold\.4['"]\s*:\s*['"]brandGold\.6/);

  const indexHtml = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(indexHtml, /receipt-pdf\.js\?v=20261205-alitas/);
});

test('All POS modules implement unified visual hierarchy, note callouts, sticky panels, and mobile card views', () => {
  const posUi = readFileSync(new URL('../src/pos/components/PosUi.jsx', import.meta.url), 'utf8');
  assert.match(posUi, /export function ModuleHeader/);
  assert.match(posUi, /export function KpiStatCard/);
  assert.match(posUi, /export function ToolbarCard/);
  assert.match(posUi, /export function NoteCallout/);
  assert.match(posUi, /export function EmptyState/);

  const posCss = readFileSync(new URL('../src/pos/pos-mantine.css', import.meta.url), 'utf8');
  assert.match(posCss, /\.pos-well/);
  assert.match(posCss, /\.pos-kpi-card/);
  assert.match(posCss, /\.pos-note-callout/);
  assert.match(posCss, /\.pos-toolbar/);
  assert.match(posCss, /\.pos-sticky-aside/);

  for (const rel of [
    '../src/pos/views/DashboardView.jsx',
    '../src/pos/views/OrdersView.jsx',
    '../src/pos/views/NewOrderView.jsx',
    '../src/pos/views/KitchenView.jsx',
    '../src/pos/views/CatalogView.jsx',
    '../src/pos/views/CajaView.jsx',
    '../src/pos/views/InventoryView.jsx',
    '../src/pos/views/KardexView.jsx',
    '../src/pos/views/SuppliersView.jsx',
    '../src/pos/views/AttendanceView.jsx',
    '../src/pos/views/QrView.jsx',
    '../src/pos/views/SettingsAndRolesView.jsx',
  ]) {
    const src = readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.match(src, /ModuleHeader/, `${rel} should use ModuleHeader`);
    assert.doesNotMatch(src, /['"]blue['"]/, `${rel} should not emit raw blue Mantine badges`);
  }

  for (const mobileTableView of [
    '../src/pos/views/CajaView.jsx',
    '../src/pos/views/InventoryView.jsx',
    '../src/pos/views/KardexView.jsx',
    '../src/pos/views/SuppliersView.jsx',
    '../src/pos/views/AttendanceView.jsx',
  ]) {
    const src = readFileSync(new URL(mobileTableView, import.meta.url), 'utf8');
    assert.match(src, /hiddenFrom="sm"[\s\S]*visibleFrom="sm"/, `${mobileTableView} should render mobile card stack and desktop table`);
  }
});

test('Custom menu food & category SVG icons exist on disk for every catalog item and render across public menu and POS', () => {
  for (const product of MENU) {
    const relPath = resolveProductIconRelPath(product);
    assert.equal(
      existsSync(new URL(`../public/icons/svg-dorado/${relPath}`, import.meta.url)),
      true,
      `missing svg-dorado asset for ${product.id} (${relPath})`
    );
    assert.equal(
      existsSync(new URL(`../public/icons/svg-currentcolor/${relPath}`, import.meta.url)),
      true,
      `missing svg-currentcolor asset for ${product.id} (${relPath})`
    );
  }

  for (const relPath of Object.values(CATEGORY_ICON_PATHS)) {
    assert.equal(existsSync(new URL(`../public/icons/svg-dorado/${relPath}`, import.meta.url)), true);
    assert.equal(existsSync(new URL(`../public/icons/svg-currentcolor/${relPath}`, import.meta.url)), true);
  }
  assert.equal(Object.keys(CATEGORY_SVG_INNER).length, 6);

  const indexHtml = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(indexHtml, /resolveProductIconPath/);
  assert.match(indexHtml, /carta-product-icon-wrap/);
  assert.match(indexHtml, /cust-icon-img/);
  assert.match(indexHtml, /renderCategorySvg\('todos-los-productos'/);

  const cartaComp = readFileSync(new URL('../public/carta-components.js', import.meta.url), 'utf8');
  assert.match(cartaComp, /renderCategorySvg/);

  const posUi = readFileSync(new URL('../src/pos/components/PosUi.jsx', import.meta.url), 'utf8');
  assert.match(posUi, /export function PosFoodIcon/);

  const newOrderJsx = readFileSync(new URL('../src/pos/views/NewOrderView.jsx', import.meta.url), 'utf8');
  // Nuevo pedido draws a per-product SVG illustration (ProductArt) in its quick-select grid.
  assert.match(newOrderJsx, /<ProductArt product=\{product\}/);

  const catalogJsx = readFileSync(new URL('../src/pos/views/CatalogView.jsx', import.meta.url), 'utf8');
  assert.match(catalogJsx, /<PosFoodIcon product=\{p\}/);
});

test('POS modules eliminate duplicate headers, redundant nav/counters, and useless empty-state actions', () => {
  const posShell = readFileSync(new URL('../src/pos/components/PosShell.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(posShell, /\{headerMeta\.title\}/);

  const posUi = readFileSync(new URL('../src/pos/components/PosUi.jsx', import.meta.url), 'utf8');
  assert.match(posUi, /<Title order=\{1\}/);

  const kitchen = readFileSync(new URL('../src/pos/views/KitchenView.jsx', import.meta.url), 'utf8');
  assert.match(kitchen, /station === 'BARRA' \? IconCup : IconChefHat/);
  assert.match(kitchen, /Pendientes \(\$\{pendingOrders\.length\}\)/);
  assert.match(kitchen, /Terminados \(\$\{readyOrders\.length\}\)/);
  assert.match(kitchen, /\{pendingOrders\.length > 0 &&/);
  assert.doesNotMatch(kitchen, /setRouteState\(prev => \(\{ \.\.\.prev, prepStation: v \}\)\)/);

  const orders = readFileSync(new URL('../src/pos/views/OrdersView.jsx', import.meta.url), 'utf8');
  assert.match(orders, /\{filtered\.length === 0 \? \(\s*<Card p="xl">\s*<EmptyState/);

  const attendance = readFileSync(new URL('../src/pos/views/AttendanceView.jsx', import.meta.url), 'utf8');
  assert.match(attendance, /disabled=\{employees\.length === 0 \|\| !empId\}/);

  const kardex = readFileSync(new URL('../src/pos/views/KardexView.jsx', import.meta.url), 'utf8');
  assert.match(kardex, /disabled=\{filtered\.length === 0\} onClick=\{exportCsv\}/);

  const inventory = readFileSync(new URL('../src/pos/views/InventoryView.jsx', import.meta.url), 'utf8');
  assert.match(inventory, /disabled=\{activeIngredients\.length === 0\} onClick=\{openRecipes\}/);
});

test('POS modules apply Minimalist Flat UI with soft 1px borders and reserve gold for primary CTAs', () => {
  const theme = readFileSync(new URL('../src/pos/theme.js', import.meta.url), 'utf8');
  assert.match(theme, /--pos-card-shadow['"]?:\s*['"]none['"]/);
  assert.match(theme, /shadow:\s*['"]none['"]/);

  const posCss = readFileSync(new URL('../src/pos/pos-mantine.css', import.meta.url), 'utf8');
  assert.doesNotMatch(posCss, /border-left-width:\s*[34]px/);
  assert.doesNotMatch(posCss, /border-left:\s*[34]px/);

  const posUi = readFileSync(new URL('../src/pos/components/PosUi.jsx', import.meta.url), 'utf8');
  assert.match(posUi, /iconColor\s*=\s*['"]gray['"]/);
  assert.match(posUi, /<ThemeIcon[^>]*color="gray"/);

  const indexHtml = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(indexHtml, /pos-app\.css\?v=20261207-ticket-cobra/);
  assert.match(indexHtml, /pos-app\.js\?v=20261207-ticket-cobra/);
});

test('public storefront implements Dark Fast Casual Minimalist redesign with Explorar first, responsive breakpoints, and custom SVGs', () => {
  for (const product of MENU.filter(item => !item.retired)) {
    const relUrl = resolvePublicIllustrationPath(product);
    assert.match(relUrl, /^\.\/illustrations\/(products\/)?[a-z0-9-]+\.svg$/);
    const diskUrl = new URL(`../public/${relUrl.slice(2)}`, import.meta.url);
    assert.equal(existsSync(diskUrl), true, `missing illustration for ${product.id}: ${relUrl}`);
  }

  const publicCss = readFileSync(new URL('../public/carta-publica.css', import.meta.url), 'utf8');
  assert.match(publicCss, /--menu-bg:\s*#121212/);
  assert.match(publicCss, /--menu-surface:\s*#1c1c1c/);
  assert.match(publicCss, /--menu-elevated:\s*#242424/);
  assert.match(publicCss, /--menu-primary:\s*#f0b445/);
  assert.match(publicCss, /--menu-on-primary:\s*#17130b/);
  assert.match(publicCss, /--menu-text:\s*#f5f0e6/);
  assert.match(publicCss, /--menu-muted:\s*#b2aea5/);
  assert.match(publicCss, /grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(publicCss, /grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(publicCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);

  const indexHtml = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(indexHtml, /showMenuFormat\('list'\)/);
  assert.match(indexHtml, /id="public-mobile-cats"/);
  assert.match(indexHtml, /id="public-mobile-cart-bar"/);
  assert.match(indexHtml, /id="btn-carta-zoom"/);
  assert.match(indexHtml, /id="btn-reset-public-search"/);
  assert.match(indexHtml, /clientCategory:\s*'Hamburguesas'/);
  assert.match(indexHtml, /<footer id="carta-public-footer"/);
  assert.match(indexHtml, /resolvePublicIllustrationPath/);
  assert.match(indexHtml, /carta-publica\.css\?v=20261205-tabbar/);
  assert.match(indexHtml, /carta-publica-pedido\.css\?v=20261205-pie/);

  const iconMod = readFileSync(new URL('../public/carta-iconos-publicos.js', import.meta.url), 'utf8');
  assert.match(iconMod, /stroke-width="1\.7"/);
  assert.match(iconMod, /viewBox="0 0 24 24"/);
});







test('fries sauces are stored in the item note like the public menu does', async () => {
  const { FRIES_SAUCES, MENU, noteSauces, noteWithSauces, noteWithoutSauces, productHasFries } = await import('../public/catalog.js');
  assert.deepEqual(FRIES_SAUCES, ['Mayonesa', 'Kétchup', 'Mostaza', 'Ají', 'Aceituna', 'Tártara', 'Chimichurri']);
  assert.equal(productHasFries(MENU.find(p => p.id === 'm1')), true);
  assert.equal(productHasFries({ id: 'x', recipe: [{ id: 'ing_pisco', qty: 1 }] }), false);
  assert.deepEqual(noteSauces('Cremas: Mayonesa, Aceituna · sin cebolla'), ['Mayonesa', 'Aceituna']);
  assert.equal(noteWithoutSauces('Cremas: Mayonesa · sin cebolla'), 'sin cebolla');
  assert.equal(noteWithSauces('sin cebolla', ['Ají', 'Tártara']), 'Cremas: Ají, Tártara · sin cebolla');
  assert.equal(noteWithSauces('Cremas: Ají · sin cebolla', []), 'sin cebolla');
});

test('Pedidos: master-detail panels, paid-order guards and separate comanda/ticket actions', () => {
  const orders = readFileSync(new URL('../src/pos/views/OrdersView.jsx', import.meta.url), 'utf8');
  assert.match(orders, /className="pos-orders-list-scroll"/);
  assert.match(orders, /className="pos-order-detail-body"/);
  // Cancel is offered only when the server would accept it (not paid, no ticket).
  assert.match(orders, /\{policy\.canCancel && \(/);
  assert.match(orders, /Cancelar: ya está pagado/);
  assert.match(orders, /printKind: 'comanda'/);
  assert.match(orders, /printKind: 'boleta'/);
  assert.doesNotMatch(orders, /<Paper/);

  const modals = readFileSync(new URL('../src/pos/components/OrderModals.jsx', import.meta.url), 'utf8');
  assert.match(modals, /setTab\(printOrder\.printKind \|\|/);

  const shell = readFileSync(new URL('../src/pos/components/PosShell.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(shell, /grow component=\{ScrollArea\}/);
  const sideNav = readFileSync(new URL('../src/pos/components/SideNav.jsx', import.meta.url), 'utf8');
  assert.match(sideNav, /className="pos-sidebar-nav pos-sidenav-scroll"/);

  const css = readFileSync(new URL('../src/pos/pos-mantine.css', import.meta.url), 'utf8');
  assert.match(css, /\.pos-orders-split \{[^}]*grid-template-columns/);
  assert.match(css, /html:has\(body\[data-mantine-pos\]\)/);
});

test('side navigation: four groups, Nuevo pedido as primary action, compact rail with tooltips and saved preference', () => {
  assert.deepEqual(getNavGroups('admin').map(g => g.id), ['operacion', 'comercial', 'almacen', 'sistema']);
  assert.deepEqual(
    getNavGroups('admin').map(g => g.items.map(i => i.id)),
    [['inicio', 'pedidos', 'cocina', 'barra'], ['caja', 'carta', 'qr'], ['inventario', 'kardex', 'proveedores'], ['asistencia', 'configuracion', 'roles']]
  );
  const allAdminIds = getNavGroups('admin').flatMap(g => g.items.map(i => i.id));
  assert.ok(!allAdminIds.includes('nuevo-pedido'), 'Nuevo pedido is an action, not a destination');
  assert.equal(getPrimaryNavAction('admin').id, 'nuevo-pedido');
  assert.equal(getPrimaryNavAction('chef'), null);

  const chefIds = getNavGroups('chef', { exclude: ['terminados'] }).flatMap(g => g.items.map(i => i.id));
  assert.deepEqual(chefIds, ['inicio', 'cocina', 'barra', 'carta', 'configuracion']);

  // Modo simple: Inicio, Pedidos y Caja in view; every other admin module still reachable under «Más».
  const simple = getNavGroups('admin', { exclude: ['cocina', 'barra'], simple: true });
  assert.deepEqual(simple.map(g => g.id), ['operacion', 'mas']);
  assert.deepEqual(simple[0].items.map(i => i.id), ['inicio', 'pedidos', 'caja']);
  assert.equal(simple[1].collapsible, true);
  assert.deepEqual(
    [...simple.flatMap(g => g.items.map(i => i.id))].sort(),
    allAdminIds.filter(id => !['cocina', 'barra'].includes(id)).sort(),
    'simple mode regroups modules without dropping any'
  );

  assert.equal(navBadgeTone('pedidos'), 'red');
  assert.equal(navBadgeTone('cocina'), 'orange');

  const sideNav = readFileSync(new URL('../src/pos/components/SideNav.jsx', import.meta.url), 'utf8');
  assert.match(sideNav, /<nav className="pos-sidebar-nav pos-sidenav-scroll" aria-label="Módulos del POS">/);
  assert.match(sideNav, /aria-current=\{active \? 'page' : undefined\}/);
  // Only one thing can look selected: a destination is never active while the primary action is.
  assert.match(sideNav, /const active = !primaryActive && activeId === item\.id;/);
  assert.match(sideNav, /<Tooltip[^>]*position="right"/);

  const shell = readFileSync(new URL('../src/pos/components/PosShell.jsx', import.meta.url), 'utf8');
  assert.match(shell, /NAV_COMPACT_KEY = 'tbb\.pos\.nav\.compact'/);
  assert.match(shell, /width: navCompact \? NAV_WIDTH_COMPACT : NAV_WIDTH/);
  assert.match(shell, /const NAV_WIDTH = 248;/);
  assert.match(shell, /const NAV_WIDTH_COMPACT = 68;/);
  assert.doesNotMatch(shell, /headerMeta\.contextText/);
});

test('wing flavors are grouped per wing on tickets and comandas', async () => {
  const { formatWingFlavors, withWingPicks, MENU } = await import('../public/catalog.js');
  assert.equal(
    formatWingFlavors([...Array(6).fill('Crispy (Brothers)'), ...Array(6).fill('BBQ y Más')]),
    'Crispy (Brothers) ×6, BBQ y Más ×6'
  );
  assert.equal(formatWingFlavors([]), '');
  const combos = MENU.filter(product => product.flavorsRequired > 0);
  assert.deepEqual(combos.map(product => product.flavorsRequired), [6, 12, 18, 24]);
  for (const combo of combos) assert.equal(withWingPicks({ ...combo, flavorsRequired: 2 }).flavorsRequired, combo.flavorsRequired);
});

test('dashboard leaves out active orders from a previous turno (created 12 h or more ago)', () => {
  const nowMs = Date.parse('2026-12-06T01:30:00.000Z'); // 20:30 Lima
  const model = computeDashboardModel({
    orders: [
      { id: 'n1', code: 'BB-N1', status: 'POR_APROBAR', total: 27, createdIso: '2026-12-06T01:17:00.000Z', items: [{ station: 'COCINA', qty: 1 }] },
      { id: 'n2', code: 'BB-N2', status: 'EN_COCINA', total: 32, createdIso: '2026-12-06T01:05:00.000Z', items: [{ station: 'COCINA', qty: 1 }] },
      { id: 'o1', code: 'BB-O1', status: 'LISTO_CHEF', total: 53, createdIso: '2026-12-05T05:04:00.000Z', items: [{ station: 'COCINA', qty: 1 }] },
      { id: 'o2', code: 'BB-O2', status: 'LISTO_CHEF', total: 29, createdIso: '2026-12-05T02:03:00.000Z', items: [{ station: 'BARRA', qty: 1 }] },
      { id: 'o3', code: 'BB-O3', status: 'EN_COCINA', total: 80, createdAt: '04/12/26, 10:12 p. m.', items: [{ station: 'COCINA', qty: 1 }] },
      { id: 'd1', code: 'BB-D1', status: 'ENTREGADO', total: 10, createdIso: '2026-12-05T02:00:00.000Z', items: [] }
    ],
    ingredients: []
  }, { staffArea: 'admin', nowMs });
  assert.deepEqual(model.activeOrders.map(o => o.id), ['n1', 'n2']);
  assert.equal(model.staleOrderCount, 3);
  assert.equal(model.readyCount, 0);
  assert.equal(model.cookingCount, 1);
  assert.equal(model.cocinaPending, 1);
  assert.equal(model.barraPending, 0);
});

test('orderTitleText antepone el número del día', async () => {
  const { orderTitleText } = await import('../public/pos/views.js');
  assert.match(orderTitleText({ dayNumber: 7, customer: 'Mesa 2', code: 'ABC' }), /^#7 · /);
});
