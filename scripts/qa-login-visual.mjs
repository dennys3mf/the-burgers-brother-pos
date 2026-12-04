/**
 * QA script: login page visual verification
 * Run from project root: node scripts/qa-login-visual.mjs
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'fs';
import path from 'path';

const OUT_DIR = 'C:/Users/gabri/.gemini/antigravity/brain/18998462-980d-4e92-a467-d679fc24dea1/scratch/qa-login-shots';
mkdirSync(OUT_DIR, { recursive: true });

const BASE = 'http://localhost:8788/personal/';

const VIEWPORTS = [
  { name: '1280x800',  width: 1280, height: 800  },
  { name: '1024x768',  width: 1024, height: 768  },
  { name: '768x1024',  width: 768,  height: 1024 },
  { name: '390x844',   width: 390,  height: 844  },
];

const browser = await chromium.launch({ headless: true });
const errors = [];

for (const vp of VIEWPORTS) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
  const page = await ctx.newPage();

  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') pageErrors.push(m.text()); });

  await page.goto(BASE, { waitUntil: 'networkidle' });

  const card       = await page.$('.staff-login-card');
  const logo       = await page.$('.staff-login-logo');
  const sep        = await page.$('.staff-login-head-sep');
  const h1         = await page.$('h1');
  const profileBtn = await page.$('#staff-role-btn');
  const pwField    = await page.$('#staff-password');
  const submitBtn  = await page.$('.staff-login-submit');
  const returnLink = await page.$('.staff-login-return');

  const h1Text  = h1   ? await h1.innerText() : '(missing)';
  const logoBox = logo ? await logo.boundingBox() : null;
  const logoClip = logo ? await page.evaluate(el => getComputedStyle(el).clipPath, logo) : 'none';
  const overflowX = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  const hasYellowStripe = await page.$('.pos-login-header, .login-header-stripe');

  const shot = path.join(OUT_DIR, vp.name + '.png');
  await page.screenshot({ path: shot, fullPage: false });

  const result = {
    viewport: vp.name,
    card: !!card, logo: !!logo, logoBox, logoClip,
    sep: !!sep, h1: h1Text,
    profileBtn: !!profileBtn, pwField: !!pwField,
    submitBtn: !!submitBtn, returnLink: !!returnLink,
    hasYellowStripe: !!hasYellowStripe,
    overflowX,
    pageErrors,
    screenshot: shot,
  };

  console.log(JSON.stringify(result, null, 2));
  if (pageErrors.length) errors.push(`${vp.name}: ${pageErrors.join(', ')}`);
  await ctx.close();
}

// Cocina preset test
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.goto(BASE + '?estacion=cocina', { waitUntil: 'networkidle' });
  const selectedVal = await page.$eval('#staff-role', s => s.value);
  const btnText = await page.$eval('#staff-role-btn', el => el.innerText.trim());
  console.log(JSON.stringify({ test: 'cocina-preset', selectedVal, btnText }));
  const shot = path.join(OUT_DIR, 'cocina-preset.png');
  await page.screenshot({ path: shot });
  await ctx.close();
}

await browser.close();
if (errors.length) {
  console.error('ERRORS:', errors.join('\n'));
  process.exit(1);
}
console.log('\nQA PASSED ✓');
