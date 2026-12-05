import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { EXTRAS, MENU, WING_FLAVORS } from '../public/catalog.js';
import { resolveProductIconRelPath } from '../public/menu-icons.js';
import { productPhoto } from '../public/product-photos.js';

const ORIGIN = 'https://theburgersbrother.com';
const ACTIVE_ITEMS = MENU.filter(item => !item.retired);

const ROUTES = [
  {
    slug: 'hamburguesas',
    heroId: 'm6',
    navLabel: 'Hamburguesas',
    title: 'Hamburguesas en Socabaya | The Burgers Brother',
    description: 'Hamburguesas artesanales de asado de tira con papas nativas y pan brioche en Socabaya, Arequipa. Pide desde S/ 14.00 en local o delivery.',
    kicker: 'Asado de tira · Pan brioche · Papas nativas',
    h1: 'Hamburguesas artesanales en Socabaya, Arequipa',
    intro: 'Preparadas al momento con asado de tira desde 150g hasta doble burger de 250g, queso cheddar, tocino y papas nativas crocantes.',
    categories: ['Hamburguesas'],
    ctaHref: '/?cat=Hamburguesas#delivery=1',
    ctaLabel: 'Pedir Hamburguesas ahora',
    showExtras: true,
    faq: [
      {
        q: '¿Con qué carne preparan las hamburguesas de The Burgers Brother?',
        a: 'Todas nuestras hamburguesas artesanales se preparan con asado de tira (150g a 250g), pan brioche y guarnición de papas nativas.'
      },
      {
        q: '¿Cuánto cuesta pedir una hamburguesa en Socabaya?',
        a: 'Desde S/ 14.00 (Burger Classic) hasta S/ 34.00 (Burger Brother doble). Puedes agregar huevo, tocino, queso cheddar o salchicha ahumada.'
      }
    ]
  },
  {
    slug: 'alitas',
    heroId: 'm10',
    navLabel: 'Alitas y combos',
    title: 'Alitas y Combos en Socabaya | The Burgers Brother',
    description: 'Alitas crispy y combos de 6, 12, 18 y 24 alitas en 6 sabores en Socabaya, Arequipa. Con papas nativas desde S/ 15.00. Delivery WhatsApp.',
    kicker: '6 sabores · Porciones y combos para compartir',
    h1: 'Alitas crispy y combos en Socabaya, Arequipa',
    intro: 'Porciones personales desde S/ 15.00 con papas nativas y combos de 6, 12, 18 y 24 alitas con salchicha ahumada para compartir.',
    categories: ['Alitas y Combos'],
    ctaHref: '/?cat=Alitas+y+Combos#delivery=1',
    ctaLabel: 'Pedir Alitas y Combos',
    showFlavors: true,
    faq: [
      {
        q: '¿Qué sabores de alitas tienen disponibles?',
        a: 'Preparamos 6 salsas y estilos: Crispy (Brothers), BBQ y Más, Acevichadas (La Gringa), Buffalo (Vuela y Pica), Honey Mustard y Maracumango Habanero.'
      },
      {
        q: '¿Qué incluyen los combos de alitas?',
        a: 'Los combos de 6, 12, 18 y 24 alitas te permiten elegir varios sabores e incluyen papas nativas acompañadas de salchicha ahumada.'
      }
    ]
  },
  {
    slug: 'salchipapas',
    heroId: 'm23',
    navLabel: 'Salchipapas y broster',
    title: 'Salchipapas y Broster | The Burgers Brother Socabaya',
    description: 'Salchipapas con papas nativas, pollo broster, chanchipapa y salchipapa especial en Socabaya, Arequipa desde S/ 7.00. Lun–Sáb 15:00–22:00.',
    kicker: 'Papas nativas · Salchicha ahumada y arequipeña',
    h1: 'Salchipapas y pollo broster en Socabaya, Arequipa',
    intro: 'Desde cononuggets al paso hasta salchipapa especial con salchicha arequipeña, pollo desmenuzado, huevo, tocino y queso fundido.',
    categories: ['Salchipapas y Broster'],
    ctaHref: '/?cat=Salchipapas+y+Broster#delivery=1',
    ctaLabel: 'Pedir Salchipapas',
    showExtras: true,
    faq: [
      {
        q: '¿Qué variedad de salchipapas venden en The Burgers Brother?',
        a: 'Tenemos Cononuggets (S/ 7.00), Salchipapa (S/ 12.00), Pollo Broster (S/ 14.00), Salchipollo (S/ 15.00), Salchipapa Cheese (S/ 17.00), Chanchipapa (S/ 19.00) y Salchipapa Especial (S/ 23.00).'
      }
    ]
  },
  {
    slug: 'cocteles',
    heroId: 'm32',
    navLabel: 'Cócteles y bebidas',
    title: 'Cócteles y Bebidas | The Burgers Brother Socabaya',
    description: 'Pisco Sour, Chilcano, Mojitos, Piña Colada, Ruleta Shot, frappes y jarras en Socabaya, Arequipa. Barra desde S/ 3.00. Lun–Sáb 15:00–22:00.',
    kicker: 'Barra de cócteles · Frappes · Jarras 1L',
    h1: 'Cócteles, frappes y bebidas en Socabaya, Arequipa',
    intro: 'Coctelería de la casa, clásicos con pisco y ron, frappes de Oreo, fresa o café, jarras de 1 litro y gaseosas para acompañar tu pedido.',
    categories: ['Cocteles (Barra)', 'Bebidas y Frappes'],
    ctaHref: '/?cat=Cocteles+%28Barra%29#delivery=1',
    ctaLabel: 'Ver Barra en la Carta',
    faq: [
      {
        q: '¿Qué cócteles prepara The Burgers Brother?',
        a: 'Preparamos The Brothers (Especialidad), Piña Colada, Mojito Clásico o Maracuyá, Mojito de Jagger, Chilcano, Pantera Rosa, Pisco Sour, Cuba Libre, Tequila Sunrise, Algarrobina y Ruleta Shot.'
      }
    ]
  },
  {
    slug: 'delivery',
    heroId: 'm5',
    navLabel: 'Delivery y pedidos',
    title: 'Delivery en Socabaya | The Burgers Brother Arequipa',
    description: 'Pide delivery o para llevar en Socabaya, Arequipa. Hamburguesas, alitas, salchipapas y cócteles Lun–Sáb 15:00–22:00 por WhatsApp +51 958 656 930.',
    kicker: 'Envíos en Socabaya · Para llevar · Salón QR',
    h1: 'Delivery y pedidos por WhatsApp en Socabaya, Arequipa',
    intro: 'Arma tu pedido directo desde la carta digital sin comisiones de apps, envíalo por WhatsApp al +51 958 656 930 y sigue su estado en tiempo real.',
    categories: ['Hamburguesas', 'Alitas y Combos'],
    featuredLimitPerCategory: 3,
    ctaHref: '/#delivery=1',
    ctaLabel: 'Hacer pedido Delivery ahora',
    isDeliveryGuide: true,
    faq: [
      {
        q: '¿Cómo funciona el delivery en The Burgers Brother?',
        a: 'Entra a la carta digital, elige Delivery o Recojo, agrega tus platos, coloca tu dirección o ubicación GPS y envía tu pedido al WhatsApp +51 958 656 930.'
      },
      {
        q: '¿Cuál es el horario y medios de pago para delivery?',
        a: 'Atendemos de lunes a sábado de 15:00 a 22:00 (domingos cerrado). Aceptamos Yape, Plin, efectivo y tarjeta.'
      }
    ]
  }
];

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function money(amount) {
  return `S/ ${Number(amount).toFixed(2)}`;
}

function buildNavLinks(activeSlug) {
  const links = [
    `<a href="/">La carta completa</a>`,
    ...ROUTES.map(route => {
      const current = route.slug === activeSlug ? ' aria-current="page"' : '';
      return `<a href="/${route.slug}/"${current}>${esc(route.navLabel)}</a>`;
    })
  ];
  return links.join('\n          ');
}

// Foto referencial del producto (public/product-photos.js) o, si no tiene, su icono dorado.
function productMedia(item, { eager = false } = {}) {
  const photo = productPhoto(item.id);
  if (!photo) {
    const iconPath = `/icons/svg-dorado/${resolveProductIconRelPath(item)}`;
    return `<div class="seo-card-media is-icon"><img src="${esc(iconPath)}" alt="" width="64" height="64" loading="lazy" /></div>`;
  }
  const abs = value => value.replace(/\.\//g, '/');
  return `<div class="seo-card-media"><img src="${esc(abs(photo.src))}" srcset="${esc(abs(photo.srcset))}" sizes="(min-width: 700px) 340px, 100vw" alt="${esc(item.name)} (foto referencial)" width="800" height="500" loading="${eager ? 'eager' : 'lazy'}" decoding="async" /></div>`;
}

function photoUrl(item) {
  const photo = productPhoto(item.id);
  return photo ? `${ORIGIN}${photo.src.slice(1)}` : null;
}

function renderProductsSection(route) {
  const sections = route.categories.map(categoryName => {
    let items = ACTIVE_ITEMS.filter(item => item.cat === categoryName);
    if (route.featuredLimitPerCategory) {
      items = items.slice(0, route.featuredLimitPerCategory);
    }
    const cards = items.map(item => `
        <article class="seo-card">
          ${productMedia(item)}
          <div class="seo-card-body">
            <h3>${esc(item.name)}</h3>
            <p>${esc(item.desc)}</p>
            <div class="seo-card-foot">
              <span class="seo-price">${money(item.price)}</span>
              <a class="seo-card-link" href="${esc(route.ctaHref)}" aria-label="Pedir ${esc(item.name)} en la carta">Pedir</a>
            </div>
          </div>
        </article>`).join('');
    return `
      <section class="seo-section">
        <h2>${route.isDeliveryGuide ? `Destacados de ${esc(categoryName)}` : esc(categoryName)}</h2>
        <div class="seo-grid">${cards}
        </div>
      </section>`;
  });
  return sections.join('\n');
}

function renderSubPage(route) {
  assert(route.title.length <= 65, `${route.slug} title too long (${route.title.length})`);
  assert(route.description.length >= 120 && route.description.length <= 160, `${route.slug} description length ${route.description.length} outside 120-160`);

  const canonical = `${ORIGIN}/${route.slug}/`;
  const pageItems = route.categories.flatMap(c => ACTIVE_ITEMS.filter(m => m.cat === c));
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${canonical}#webpage`,
        url: canonical,
        name: route.title,
        description: route.description,
        inLanguage: 'es-PE',
        isPartOf: { '@id': `${ORIGIN}/#website` },
        about: { '@id': `${ORIGIN}/#restaurant` },
        breadcrumb: { '@id': `${canonical}#breadcrumb` }
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonical}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Inicio', item: `${ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: route.navLabel, item: canonical }
        ]
      },
      {
        '@type': 'ItemList',
        name: `${route.navLabel} — The Burgers Brother`,
        url: canonical,
        numberOfItems: pageItems.length,
        itemListElement: pageItems.map((item, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          item: {
            '@type': 'MenuItem',
            name: item.name,
            description: item.desc,
            ...(photoUrl(item) ? { image: photoUrl(item) } : {}),
            offers: {
              '@type': 'Offer',
              price: Number(item.price).toFixed(2),
              priceCurrency: 'PEN'
            }
          }
        }))
      },
      {
        '@type': 'FAQPage',
        mainEntity: route.faq.map(f => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a }
        }))
      }
    ]
  };

  const flavorsHtml = route.showFlavors
    ? `
      <section class="seo-section">
        <h2>Sabores disponibles de alitas</h2>
        <ul class="seo-pills">
          ${WING_FLAVORS.map(f => `<li>${esc(f)}</li>`).join('\n          ')}
        </ul>
      </section>`
    : '';

  const extrasHtml = route.showExtras
    ? `
      <section class="seo-section">
        <h2>Extras adicionales</h2>
        <ul class="seo-pills">
          ${EXTRAS.map(e => `<li>${esc(e.name)} (+${money(e.price)})</li>`).join('\n          ')}
        </ul>
      </section>`
    : '';

  const deliveryGuideHtml = route.isDeliveryGuide
    ? `
      <section class="seo-section">
        <h2>Cómo pedir rápido en Socabaya</h2>
        <div class="seo-info-grid">
          <article class="seo-info-box">
            <h3>1. Elige tus platos</h3>
            <p>Explora hamburguesas, alitas, salchipapas, bebidas o cócteles en la carta digital interactiva.</p>
          </article>
          <article class="seo-info-box">
            <h3>2. Ubicación o recojo</h3>
            <p>Indica Delivery con GPS o dirección manual, o elige Para llevar y recoge en el local.</p>
          </article>
          <article class="seo-info-box">
            <h3>3. Envío por WhatsApp y seguimiento</h3>
            <p>Confirma directo al +51 958 656 930 y revisa el avance de cocina en vivo con tu código TBB.</p>
          </article>
        </div>
      </section>`
    : '';

  const faqHtml = `
      <section class="seo-section">
        <h2>Preguntas frecuentes</h2>
        <div class="seo-faq">
          ${route.faq.map((f, idx) => `
          <details class="seo-faq-item"${idx === 0 ? ' open' : ''}>
            <summary>${esc(f.q)}</summary>
            <p>${esc(f.a)}</p>
          </details>`).join('')}
        </div>
      </section>`;

  const minPrice = Math.min(...pageItems.map(item => Number(item.price)));
  const heroItem = ACTIVE_ITEMS.find(item => item.id === route.heroId && productPhoto(item.id))
    || pageItems.find(item => productPhoto(item.id));
  const heroMedia = heroItem
    ? `<div class="seo-hero-media">${productMedia(heroItem, { eager: true }).replace('sizes="(min-width: 700px) 340px, 100vw"', 'sizes="(min-width: 820px) 520px, 100vw" fetchpriority="high"')}</div>`
    : '';

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>${esc(route.title)}</title>
  <meta name="description" content="${esc(route.description)}" />
  <meta name="robots" content="index, follow, max-image-preview:large" />
  <meta name="geo.region" content="PE-ARE" />
  <meta name="geo.placename" content="Socabaya, Arequipa" />
  <meta name="theme-color" content="#111111" />
  <link rel="canonical" href="${esc(canonical)}" />
  <link rel="icon" type="image/png" href="/favicon.png" />
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
  <link rel="alternate" type="text/plain" title="Información para asistentes de IA (llms.txt)" href="${ORIGIN}/llms.txt" />
  <meta property="og:type" content="website" />
  <meta property="og:locale" content="es_PE" />
  <meta property="og:site_name" content="The Burgers Brother" />
  <meta property="og:title" content="${esc(route.title)}" />
  <meta property="og:description" content="${esc(route.description)}" />
  <meta property="og:url" content="${esc(canonical)}" />
  <meta property="og:image" content="${ORIGIN}/og-cover.jpg" />
  <meta property="og:image:type" content="image/jpeg" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(route.title)}" />
  <meta name="twitter:description" content="${esc(route.description)}" />
  <meta name="twitter:image" content="${ORIGIN}/og-cover.jpg" />
  <link rel="preload" href="/fonts/plus-jakarta-sans-latin.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="stylesheet" href="/fonts/fonts.css" />
  <link rel="stylesheet" href="/seo-pages.css?v=20261205-fotos" />
  <script type="application/ld+json">
${JSON.stringify(jsonLd, null, 2)}
  </script>
</head>
<body>
  <header class="seo-topbar">
    <div class="seo-topbar-inner">
      <a class="seo-brand" href="/">
        <img src="/logo-burgers-brother.webp" alt="Logo The Burgers Brother" width="40" height="40" />
        <span>
          The Burgers Brother
          <span class="seo-brand-sub">Socabaya, Arequipa</span>
        </span>
      </a>
      <a class="seo-btn-primary seo-topbar-cta" href="${esc(route.ctaHref)}">Pedir ahora</a>
    </div>
    <nav class="seo-nav" aria-label="Navegación de la carta">
        ${buildNavLinks(route.slug)}
    </nav>
  </header>

  <div class="seo-wrap">
    <nav class="seo-breadcrumb" aria-label="Ruta de navegación">
      <a href="/">Inicio</a>
      <span aria-hidden="true">/</span>
      <span>${esc(route.navLabel)}</span>
    </nav>

    <main>
      <section class="seo-hero">
        <div class="seo-hero-copy">
          <p class="seo-kicker">${esc(route.kicker)}</p>
          <h1>${esc(route.h1)}</h1>
          <p>${esc(route.intro)}</p>
          <ul class="seo-facts" aria-label="Datos rápidos">
            <li><strong>Desde ${money(minPrice)}</strong></li>
            <li>Lun–Sáb 15:00–22:00</li>
            <li>Delivery y recojo</li>
          </ul>
          <div class="seo-cta-group">
            <a class="seo-btn-primary" href="${esc(route.ctaHref)}">${esc(route.ctaLabel)}</a>
            <a class="seo-btn-secondary" href="/">Abrir carta completa</a>
          </div>
        </div>
        ${heroMedia}
      </section>

      ${deliveryGuideHtml}
      ${renderProductsSection(route)}
      ${flavorsHtml}
      ${extrasHtml}
      ${faqHtml}
      <p class="seo-photo-note">Fotos referenciales.</p>
    </main>

    <footer class="seo-footer">
      <nav class="seo-footer-links" aria-label="Explorar secciones de The Burgers Brother">
        <a href="/">Carta digital interactiva</a>
        ${ROUTES.map(r => `<a href="/${r.slug}/">${esc(r.navLabel)}</a>`).join('\n        ')}
        <a href="https://wa.me/51958656930" target="_blank" rel="noopener">WhatsApp +51 958 656 930</a>
        <a href="https://www.instagram.com/theburgersbrothersaqp/" target="_blank" rel="noopener">Instagram</a>
        <a href="https://www.tiktok.com/@theburgersbrothers" target="_blank" rel="noopener">TikTok</a>
      </nav>
      <p class="seo-footer-meta">The Burgers Brother (The Burgers Brothers Aqp Sede Socabaya) · Av. José Carlos Mariátegui #201, 4 de octubre / Calle José Gálvez, Socabaya 04009, Arequipa, Perú · Lunes a sábado 15:00 – 22:00 (domingos cerrado).</p>
    </footer>
  </div>

  <div class="seo-sticky-cta">
    <a class="seo-btn-primary" href="${esc(route.ctaHref)}">${esc(route.ctaLabel)} · desde ${money(minPrice)}</a>
  </div>
</body>
</html>
`;
}

function buildSitemapXml() {
  const urls = [
    { loc: `${ORIGIN}/`, changefreq: 'weekly', priority: '1.0' },
    ...ROUTES.map(r => ({
      loc: `${ORIGIN}/${r.slug}/`,
      changefreq: 'weekly',
      priority: r.slug === 'delivery' ? '0.85' : '0.9'
    }))
  ];
  const entries = urls.map(u => `  <url>\n    <loc>${u.loc}</loc>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

export function buildAllSeoPages() {
  const projectRoot = new URL('../', import.meta.url);
  for (const route of ROUTES) {
    const dirUrl = new URL(`public/${route.slug}/`, projectRoot);
    mkdirSync(fileURLToPath(dirUrl), { recursive: true });
    writeFileSync(fileURLToPath(new URL('index.html', dirUrl)), renderSubPage(route), 'utf8');
  }
  writeFileSync(fileURLToPath(new URL('public/sitemap.xml', projectRoot)), buildSitemapXml(), 'utf8');
  return ROUTES.map(r => `/${r.slug}/`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const generated = buildAllSeoPages();
  console.log('Generated SEO pages + sitemap.xml:', generated.join(', '));
}
