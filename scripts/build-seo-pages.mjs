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
    tagline: 'Asado de tira a la plancha, cheddar que se derrite y papas nativas crocantes. Hechas al momento, nunca antes.',
    reasons: [
      ['meat', 'Asado de tira de verdad', 'De 150 a 250 g de carne en cada hamburguesa.'],
      ['fries', 'Papas nativas incluidas', 'Todas llegan con su porción crocante.'],
      ['phone', 'Pides directo', 'Sin apps ni comisiones: desde la carta o por WhatsApp.']
    ],
    menuTitle: 'Elige la tuya',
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
    tagline: 'Crocantes por fuera, jugosas por dentro y bañadas en el sabor que elijas. Para ti solo o para toda la mesa.',
    reasons: [
      ['flame', '6 sabores', 'De crispy y BBQ a maracumango habanero.'],
      ['share', 'Combos para compartir', 'De 6 a 24 alitas, con papas nativas y salchicha.'],
      ['phone', 'Pides directo', 'Sin apps ni comisiones: desde la carta o por WhatsApp.']
    ],
    menuTitle: 'Porciones y combos',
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
    tagline: 'Papas nativas doradas con salchicha ahumada o arequipeña, pollo broster, huevo, tocino y queso fundido.',
    reasons: [
      ['fries', 'Papas nativas', 'Doradas y crocantes en cada plato.'],
      ['tag', 'Desde S/ 7.00', 'Del antojo al paso al plato para compartir.'],
      ['phone', 'Pides directo', 'Sin apps ni comisiones: desde la carta o por WhatsApp.']
    ],
    menuTitle: 'Elige tu plato',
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
    tagline: 'Pisco sour, chilcanos, mojitos y frappes bien helados para acompañar tu hamburguesa.',
    reasons: [
      ['glass', 'Clásicos de barra', 'Pisco sour, chilcano, mojitos y cuba libre.'],
      ['share', 'Jarras de 1 litro', 'Para compartir en la mesa.'],
      ['tag', 'Desde S/ 3.00', 'Gaseosas, frappes y cócteles de la casa.']
    ],
    menuTitle: 'Para acompañar',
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
    tagline: 'Arma tu pedido en la carta, envíalo por WhatsApp y sigue su preparación en vivo. Sin apps de por medio.',
    reasons: [
      ['phone', 'Sin comisiones de apps', 'Pides directo al local.'],
      ['card', 'Pagas como prefieras', 'Yape, Plin, efectivo o tarjeta.'],
      ['clock', 'Sigue tu pedido', 'Ves en vivo cuándo entra a cocina y cuándo sale.']
    ],
    menuTitle: 'Para empezar',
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

const ICONS = {
  meat: '<path d="M5 15c-2-4 1-10 7-10s9 4 7 8-6 6-10 5"/><path d="M5 15l-2 4 4-1"/><circle cx="12" cy="10" r="2"/>',
  fries: '<path d="M6 10h12l-2 11H8L6 10Z"/><path d="M8 10 7 3m4 7V2m2 8 1-7m2 7 2-5"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',
  flame: '<path d="M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-4 5-4 7-1-1-2-2-2-4-2 2-3 5-3 9 0 4 3 7 7 7Z"/>',
  share: '<circle cx="8" cy="8" r="3"/><circle cx="16" cy="16" r="3"/><circle cx="17" cy="6" r="2"/><circle cx="6" cy="17" r="2"/>',
  tag: '<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9-9-9Z"/><circle cx="8" cy="8" r="1.5"/>',
  glass: '<path d="M6 3h12l-6 8-6-8Z"/><path d="M12 11v9m-4 0h8"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  whatsapp: '<path d="M3.5 20.5 5 16a8.5 8.5 0 1 1 3 3Z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-2-2l.8-1-1-2Z"/>',
  instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>',
  tiktok: '<path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.5 2.5 2.5 4.5 5 4.5"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>'
};

function icon(name, size = 20) {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</g></svg>`;
}

// Foto referencial del producto (public/product-photos.js) o, si no tiene, su icono dorado.
function productMedia(item, { eager = false, sizes = '(min-width: 1000px) 360px, (min-width: 640px) 50vw, 100vw' } = {}) {
  const photo = productPhoto(item.id);
  if (!photo) {
    const iconPath = `/icons/svg-dorado/${resolveProductIconRelPath(item)}`;
    return `<div class="seo-card-media is-icon"><img src="${esc(iconPath)}" alt="Ícono de ${esc(item.name)}" width="64" height="64" loading="lazy" /></div>`;
  }
  const abs = value => value.replace(/\.\//g, '/');
  return `<div class="seo-card-media"><img src="${esc(abs(photo.src))}" srcset="${esc(abs(photo.srcset))}" sizes="${sizes}" alt="${esc(item.name)} (foto referencial)" width="800" height="500" loading="${eager ? 'eager' : 'lazy'}" decoding="async"${eager ? ' fetchpriority="high"' : ''} /></div>`;
}

function photoUrl(item) {
  const photo = productPhoto(item.id);
  return photo ? `${ORIGIN}${photo.src.slice(1)}` : null;
}

function renderProductsSection(route) {
  const single = route.categories.length === 1;
  const sections = route.categories.map(categoryName => {
    let items = ACTIVE_ITEMS.filter(item => item.cat === categoryName);
    if (route.featuredLimitPerCategory) {
      items = items.slice(0, route.featuredLimitPerCategory);
    }
    const cards = items.map(item => `
        <article class="seo-card">
          <div class="seo-card-photo">
            ${productMedia(item)}
            <span class="seo-card-price">${money(item.price)}</span>
          </div>
          <div class="seo-card-body">
            <h3>${esc(item.name)}</h3>
            <p>${esc(item.desc)}</p>
            <a class="seo-card-link" href="${esc(route.ctaHref)}" aria-label="Pedir ${esc(item.name)} en la carta">Pedir ${icon('arrow', 18)}</a>
          </div>
        </article>`).join('');
    const heading = single
      ? `<h2>${esc(route.menuTitle)}</h2><p class="seo-section-sub">${esc(categoryName)}: ${items.length} opciones, todas preparadas al momento.</p>`
      : `<h2>${route.isDeliveryGuide ? `Destacados de ${esc(categoryName)}` : esc(categoryName)}</h2>`;
    return `
      <section class="seo-section">
        <div class="seo-section-head">${heading}</div>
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
        <div class="seo-section-head"><h2>Sabores de alitas</h2><p class="seo-section-sub">Elige uno o combina varios en los combos.</p></div>
        <ul class="seo-pills">
          ${WING_FLAVORS.map(f => `<li>${esc(f)}</li>`).join('\n          ')}
        </ul>
      </section>`
    : '';

  const extrasHtml = route.showExtras
    ? `
      <section class="seo-section">
        <div class="seo-section-head"><h2>Hazla más tuya</h2><p class="seo-section-sub">Extras que puedes sumar a tu plato en la carta.</p></div>
        <ul class="seo-pills">
          ${EXTRAS.map(e => `<li><span>${esc(e.name)}</span> <strong>+${money(e.price)}</strong></li>`).join('\n          ')}
        </ul>
      </section>`
    : '';

  const deliveryGuideHtml = route.isDeliveryGuide
    ? `
      <section class="seo-section">
        <div class="seo-section-head"><h2>Cómo pedir rápido en Socabaya</h2></div>
        <div class="seo-info-grid">
          <article class="seo-info-box">
            <span class="seo-step">1</span>
            <h3>Elige tus platos</h3>
            <p>Explora hamburguesas, alitas, salchipapas, bebidas o cócteles en la carta digital interactiva.</p>
          </article>
          <article class="seo-info-box">
            <span class="seo-step">2</span>
            <h3>Ubicación o recojo</h3>
            <p>Indica Delivery con GPS o dirección manual, o elige Para llevar y recoge en el local.</p>
          </article>
          <article class="seo-info-box">
            <span class="seo-step">3</span>
            <h3>Envío por WhatsApp y seguimiento</h3>
            <p>Confirma directo al +51 958 656 930 y revisa el avance de cocina en vivo con tu código TBB.</p>
          </article>
        </div>
      </section>`
    : '';

  const faqHtml = `
      <section class="seo-section">
        <div class="seo-section-head"><h2>Preguntas frecuentes</h2></div>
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
    ? `<div class="seo-hero-media">${productMedia(heroItem, { eager: true, sizes: '(min-width: 1120px) 1084px, 100vw' })}</div>`
    : '';
  const reasonsHtml = (route.reasons || []).map(([ico, title, text]) => `
          <li>
            <span class="seo-reason-icon">${icon(ico, 22)}</span>
            <span><strong>${esc(title)}</strong>${esc(text)}</span>
          </li>`).join('');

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
  <link rel="stylesheet" href="/seo-pages.css?v=20261205-apetito" />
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

  <main>
    <section class="seo-hero${heroMedia ? '' : ' is-plain'}">
      ${heroMedia}
      <div class="seo-hero-copy">
        <nav class="seo-breadcrumb" aria-label="Ruta de navegación">
          <a href="/">Inicio</a>
          <span aria-hidden="true">/</span>
          <span>${esc(route.navLabel)}</span>
        </nav>
        <p class="seo-status" data-seo-status>Lunes a sábado, 15:00 a 22:00</p>
        <h1>${esc(route.h1)}</h1>
        <p class="seo-hero-lead">${esc(route.tagline)}</p>
        <div class="seo-hero-actions">
          <a class="seo-btn-primary seo-btn-lg" href="${esc(route.ctaHref)}">${esc(route.ctaLabel)}</a>
          <span class="seo-hero-price">Desde <strong>${money(minPrice)}</strong></span>
        </div>
      </div>
    </section>

    <div class="seo-wrap">
      <ul class="seo-reasons" aria-label="Por qué pedir en The Burgers Brother">${reasonsHtml}
      </ul>
      <p class="seo-intro">${esc(route.intro)}</p>

      ${deliveryGuideHtml}
      ${renderProductsSection(route)}
      ${flavorsHtml}
      ${extrasHtml}

      <section class="seo-final-cta" aria-labelledby="seo-final-title">
        <h2 id="seo-final-title">¿Ya se te antojó?</h2>
        <p>Arma tu pedido en la carta en un minuto y sigue su preparación en vivo.</p>
        <div class="seo-final-actions">
          <a class="seo-btn-primary seo-btn-lg" href="${esc(route.ctaHref)}">${esc(route.ctaLabel)}</a>
          <a class="seo-btn-secondary seo-btn-lg" href="https://wa.me/51958656930" target="_blank" rel="noopener">${icon('whatsapp', 20)} Escríbenos</a>
        </div>
      </section>

      ${faqHtml}
      <p class="seo-photo-note">Fotos referenciales.</p>
    </div>
  </main>

  <footer class="seo-footer">
    <div class="seo-footer-inner">
      <div class="seo-footer-block">
        <strong class="seo-footer-brand">The Burgers Brother</strong>
        <p class="seo-footer-line">${icon('pin', 18)}<span>Av. José Carlos Mariátegui #201, 4 de octubre / Calle José Gálvez, Socabaya 04009, Arequipa</span></p>
        <p class="seo-footer-line">${icon('clock', 18)}<span>Lunes a sábado, 15:00 a 22:00 (domingos cerrado)</span></p>
      </div>
      <div class="seo-footer-block">
        <h2 class="seo-footer-title">Escríbenos</h2>
        <div class="seo-footer-contact">
          <a href="https://wa.me/51958656930" target="_blank" rel="noopener">${icon('whatsapp', 18)}<span>WhatsApp</span></a>
          <a href="https://www.instagram.com/theburgersbrothersaqp/" target="_blank" rel="noopener">${icon('instagram', 18)}<span>Instagram</span></a>
          <a href="https://www.tiktok.com/@theburgersbrothers" target="_blank" rel="noopener">${icon('tiktok', 18)}<span>TikTok</span></a>
        </div>
      </div>
      <nav class="seo-footer-block seo-footer-links" aria-label="Explorar secciones de The Burgers Brother">
        <h2 class="seo-footer-title">La carta</h2>
        <a href="/">Carta digital interactiva</a>
        ${ROUTES.map(r => `<a href="/${r.slug}/">${esc(r.navLabel)}</a>`).join('\n        ')}
      </nav>
    </div>
  </footer>

  <div class="seo-sticky-cta" data-seo-sticky>
    <a class="seo-btn-primary" href="${esc(route.ctaHref)}"><span>Pedir ahora</span><span class="seo-sticky-price">desde ${money(minPrice)}</span></a>
  </div>
  <script>
    (() => {
      // Estado del local según la hora de Lima (solo informativo; la carta valida el horario real).
      const status = document.querySelector('[data-seo-status]');
      try {
        const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Lima', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date()).map(p => [p.type, p.value]));
        const minutes = Number(parts.hour) * 60 + Number(parts.minute);
        const sunday = parts.weekday === 'Sun';
        const saturday = parts.weekday === 'Sat';
        let text = '';
        let open = false;
        if (!sunday && minutes >= 900 && minutes < 1320) { text = 'Abierto ahora – hasta las 22:00'; open = true; }
        else if (!sunday && minutes < 900) text = 'Hoy abrimos a las 15:00';
        else if (sunday || saturday) text = 'Abrimos el lunes a las 15:00';
        else text = 'Abrimos mañana a las 15:00';
        status.textContent = text;
        status.dataset.open = String(open);
      } catch {}
      // La barra fija aparece cuando el botón principal ya no se ve.
      const sticky = document.querySelector('[data-seo-sticky]');
      const targets = document.querySelectorAll('.seo-hero .seo-btn-primary, .seo-final-cta');
      if (sticky && 'IntersectionObserver' in window) {
        const visible = new Set();
        const io = new IntersectionObserver(entries => {
          entries.forEach(e => (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target)));
          sticky.classList.toggle('is-visible', visible.size === 0);
        });
        targets.forEach(t => io.observe(t));
      } else if (sticky) {
        sticky.classList.add('is-visible');
      }
    })();
  </script>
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
