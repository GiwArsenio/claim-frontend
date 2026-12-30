/* ─────────────────────────────────────────────────────────────────────────────
   « CE QUI CHANGE AVEC CLAIM! » : QUATRE POINTS (CLAIM-203)
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const aide = require('./aide-parcours.cjs');

const BUREAU = { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

const TITRES = ['sources relevées une par une', 'un relevé chaque matin', 'spécialités, et leurs métiers voisins',
  'compte, CV ou candidature à nous confier'];
const TEXTES = [
  'Les sites des employeurs et des cabinets, même ceux que les agrégateurs laissent de côté.',
  'Une offre retirée par l\'employeur quitte Claim! le lendemain.',
  'Actuariat et IA / Data. Le tri est déjà fait.',
  'Vous postulez directement chez l\'employeur. Claim! ne reçoit rien de votre dossier.',
];
const CHIFFRES = ['23', '7 j/7', '2', '0'];

async function ouvrir(format, theme) {
  const { ctx, page } = await aide.ouvrirPage(format, { theme });
  await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.oc .ctitle', { timeout: 20000 });
  await aide.attendre(page, 800);
  await page.evaluate(() => { const b = document.querySelector('#claim-consentement'); if (b) b.remove(); });
  return { ctx, page };
}

function mesurer() {
  const h2 = [...document.querySelectorAll('h2')].find((e) => e.textContent.trim() === 'Ce qui change avec Claim!');
  if (!h2) return null;
  const section = h2.closest('section');
  const norm = (t) => t.replace(/\s+/g, ' ').trim();
  const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const fond = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const c = rgb(getComputedStyle(e).backgroundColor);
      if (c.length === 3 || (c.length === 4 && c[3] > 0.9)) return c.slice(0, 3);
    }
    return [255, 255, 255];
  };
  const ratio = (el) => {
    const a = lum(rgb(getComputedStyle(el).color).slice(0, 3));
    const b = lum(fond(el));
    return +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2);
  };
  const h3 = [...section.querySelectorAll('h3')];
  const points = [...section.querySelectorAll('.pourquoi-chiffre')];
  const rail = section.querySelector('.marge-intro').getBoundingClientRect();
  const corps = section.querySelector('.marge-chapitres').getBoundingClientRect();
  return {
    aPanneau: !!section.querySelector('.panneau'),
    h3: h3.map((e) => norm(e.textContent)),
    paragraphes: points.map((p) => norm(p.querySelector('p:not(.pourquoi-n)').textContent)),
    chiffres: points.map((p) => norm(p.querySelector('.pourquoi-n').textContent)),
    corpsSousRail: corps.top >= rail.bottom - 1,
    largeur: [corps.width, h2.getBoundingClientRect().width].map(Math.round),
    hauts: points.map((p) => Math.round(p.getBoundingClientRect().top)),
    deborde: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    contrastes: {
      h2: ratio(h2),
      intro: ratio(section.querySelector('.marge-intro')),
      h3: Math.min(...h3.map((e) => ratio(e))),
      texte: Math.min(...points.map((p) => ratio(p.querySelector('p:not(.pourquoi-n)')))),
      chiffre: Math.min(...points.map((p) => ratio(p.querySelector('.pourquoi-n')))),
    },
    feuille: [...document.styleSheets].some((s) => /accueil-pourquoi\.css/.test(s.href || '')),
  };
}

for (const [nom, format] of [['bureau 1440 px', BUREAU], ['téléphone 390 px', PHONE]]) {
  for (const theme of ['jour', 'nuit']) {
    test(`Ce qui change — ${nom}, ${theme} : titre puis quatre points, sans panneau blanc`, async () => {
      await aide.demarrerServeur();
      await aide.demarrerNavigateur();
      try {
        const { ctx, page } = await ouvrir(format, theme);
        try {
          const m = await page.evaluate(mesurer);
          assert.ok(m, 'section introuvable');
          assert.ok(m.feuille, 'assets/accueil-pourquoi.css non chargée');
          assert.equal(m.aPanneau, false, 'aucun .panneau blanc autour de la section');
          assert.deepEqual(m.h3, TITRES);
          assert.deepEqual(m.paragraphes, TEXTES);
          assert.deepEqual(m.chiffres, CHIFFRES);
          assert.equal(await page.locator('.pourquoi-n .surligne').count(), 0, 'chiffres sans trait (CLAIM-161)');
          assert.equal(m.deborde, false);
          assert.ok(m.corpsSousRail, 'le titre est au-dessus des quatre points');
          assert.equal(m.largeur[0], m.largeur[1], 'les chiffres prennent toute la largeur');
          if (format === BUREAU) assert.equal(new Set(m.hauts).size, 1, 'quatre points côte à côte au bureau');
          else assert.ok(m.hauts.every((h, i) => i === 0 || h > m.hauts[i - 1]), 'chiffres empilés sur téléphone');
          for (const [cle, v] of Object.entries(m.contrastes)) {
            assert.ok(v >= 4.5, `contraste « ${cle} » ${v}:1 sous 4,5:1 (${theme})`);
          }
        } finally { await ctx.close(); }
      } finally { await aide.arreterNavigateur(); await aide.arreterServeur(); }
    });
  }
}
