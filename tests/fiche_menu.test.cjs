/* ─────────────────────────────────────────────────────────────────────────────
   MENU DE NAVIGATION SUR LA FICHE D'OFFRE (CLAIM-73)

   Demande du propriétaire : la fiche /offre/{slug} porte le même en-tête que
   les autres pages (<header id="hd">, mêmes liens, bouton « Contactez-nous »,
   bascule de thème, burger et menu mobile). Ce fichier vérifie :
     1. dans le rendu du Worker (src/pages/_offre-rendu.js) et dans la source
        (api/offre.js) : l'en-tête, ses liens et le menu mobile ;
     2. au bureau : les liens visibles, la bascule rangée dans l'en-tête (et
        non plus flottante), le lien « ← Toutes les offres » conservé, un seul
        h1 et le JSON-LD JobPosting intact ;
     3. au téléphone : le burger ouvre le menu, Échap le ferme.

   La fiche est ouverte sur le serveur de test local, jamais en ligne.
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const aide = require('./aide-parcours.cjs');

const FICHE = '/offre/actuaire-confirme-risques-non-vie';
const TEL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const BUREAU = { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false };
const LIENS = ['/job-board.html', '/claim-entreprises.html', '/claim-observatoire.html'];

test('CLAIM-73 — le rendu de la fiche (Worker et source) porte l\'en-tête du site', () => {
  for (const f of ['src/pages/_offre-rendu.js', 'api/offre.js']) {
    const src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    assert.match(src, /<header id="hd">\s*<nav>/, `${f} : pas d'en-tête <header id="hd"><nav>`);
    for (const l of LIENS) assert.ok(src.includes(`<a href="${l}"`), `${f} : lien ${l} absent de l'en-tête`);
    assert.ok(src.includes('<a class="btn-cta" href="/contact.html">Contactez-nous</a>'), `${f} : bouton Contactez-nous absent`);
    assert.ok(src.includes('id="btn-burger"') && src.includes('<div id="burger-menu">'), `${f} : burger ou menu mobile absent`);
    assert.ok(src.includes('function toggleBurger()'), `${f} : script du menu mobile absent`);
    assert.ok(src.includes('id="retour-offre" href="/job-board.html">← Toutes les offres</a>'), `${f} : lien « ← Toutes les offres » perdu`);
  }
});

test('CLAIM-73 — au bureau, la fiche affiche le menu, la bascule dedans, et garde son SEO', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    const { ctx, page } = await aide.ouvrirPage(BUREAU);
    try {
      await page.goto(aide.BASE + FICHE, { waitUntil: 'domcontentloaded' });
      await aide.attendre(page, 1200);
      const m = await page.evaluate(() => {
        const hd = document.querySelector('header#hd');
        const vis = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
        const bascule = document.querySelector('.bascule-theme');
        const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent));
        return {
          entete: vis(hd),
          sticky: hd ? getComputedStyle(hd).position : null,
          liens: hd ? [...hd.querySelectorAll('.nav-links a')].filter(vis).map((a) => a.getAttribute('href')) : [],
          cta: vis(hd && hd.querySelector('.btn-cta')),
          logo: hd ? (hd.querySelector('.logo') || {}).getAttribute?.('href') : null,
          basculeDansEntete: !!bascule && !!bascule.closest('#hd nav'),
          basculeFlottante: !!bascule && bascule.classList.contains('bascule-flottante'),
          basculeIcone: !!bascule && !!bascule.querySelector('svg'),
          retour: vis(document.getElementById('retour-offre')),
          h1: document.querySelectorAll('h1').length,
          canonical: (document.querySelector('link[rel="canonical"]') || {}).href || null,
          ld: ld.map((o) => o['@type']),
          titreLd: ld[0] && ld[0].title,
        };
      });
      assert.ok(m.entete, 'l\'en-tête est visible');
      assert.equal(m.sticky, 'sticky', 'l\'en-tête reste collé en haut, comme sur les autres pages');
      assert.deepEqual(m.liens, LIENS, 'les trois liens de navigation sont visibles');
      assert.ok(m.cta, '« Contactez-nous » est visible au bureau');
      assert.equal(m.logo, '/', 'le logo mène à l\'accueil');
      assert.ok(m.basculeDansEntete && !m.basculeFlottante, 'la bascule de thème est rangée dans l\'en-tête');
      assert.ok(m.basculeIcone, 'la bascule porte son icône SVG');
      assert.ok(m.retour, '« ← Toutes les offres » est conservé');
      assert.equal(m.h1, 1, 'un seul titre de niveau 1');
      assert.ok(m.canonical && m.canonical.includes('/offre/actuaire-confirme-risques-non-vie'), 'URL canonique intacte');
      assert.deepEqual(m.ld, ['JobPosting'], 'le JSON-LD JobPosting est intact');
      assert.ok(m.titreLd, 'le JSON-LD porte le titre de l\'offre');
      assert.deepEqual(page.erreurs, [], 'aucune erreur JavaScript');
    } finally {
      await ctx.close();
    }
  } finally {
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});

test('CLAIM-73 — au téléphone, le burger de la fiche ouvre et ferme le menu', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    const { ctx, page } = await aide.ouvrirPage(TEL);
    try {
      await page.goto(aide.BASE + FICHE, { waitUntil: 'domcontentloaded' });
      await aide.attendre(page, 1200);
      await page.evaluate(() => { const b = document.querySelector('#claim-consentement'); if (b) b.remove(); });

      const avant = await page.evaluate(() => ({
        liensVisibles: [...document.querySelectorAll('#hd .nav-links a')].filter((a) => a.getClientRects().length > 0).length,
        burger: document.getElementById('btn-burger').getClientRects().length > 0,
      }));
      assert.equal(avant.liensVisibles, 0, 'au téléphone, les liens passent dans le menu');
      assert.ok(avant.burger, 'le burger est visible');

      await page.click('#btn-burger');
      await page.waitForTimeout(400);
      const ouvert = await page.evaluate(() => {
        const m = document.getElementById('burger-menu');
        const p = m.querySelector('.bm-panel').getBoundingClientRect();
        return {
          open: m.classList.contains('open'),
          expanded: document.getElementById('btn-burger').getAttribute('aria-expanded'),
          panneauVisible: p.left < window.innerWidth && p.width > 100,
          liens: [...m.querySelectorAll('.bm-nav a')].map((a) => a.getAttribute('href')),
        };
      });
      assert.ok(ouvert.open, 'le menu s\'ouvre');
      assert.equal(ouvert.expanded, 'true', 'aria-expanded passe à true');
      assert.ok(ouvert.panneauVisible, 'le panneau du menu est à l\'écran');
      assert.deepEqual(ouvert.liens, ['/', ...LIENS], 'le menu porte l\'accueil et les trois liens');

      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      const ferme = await page.evaluate(() => ({
        open: document.getElementById('burger-menu').classList.contains('open'),
        expanded: document.getElementById('btn-burger').getAttribute('aria-expanded'),
      }));
      assert.ok(!ferme.open && ferme.expanded === 'false', 'Échap ferme le menu');
      assert.deepEqual(page.erreurs, [], 'aucune erreur JavaScript');
    } finally {
      await ctx.close();
    }
  } finally {
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});
