/* CLAIM-153 (22/12/2026) — le mode par défaut est le jour, partout.
   La fiche d'offre lisait encore l'ancienne clé « claim-theme » et suivait le
   réglage sombre de l'appareil : elle s'ouvrait en nuit depuis Google, et y
   revenait à chaque actualisation malgré le choix du visiteur. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const aide = require('./aide-parcours.cjs');

const FICHE = '/offre/actuaire-confirme-risques-non-vie';
const PAGES = [FICHE, '/index.html', '/job-board.html', '/claim-entreprises.html', '/claim-observatoire.html', '/a-propos.html', '/contact.html', '/stage-actuariat', '/emploi-actuaire', '/charge-etudes-actuarielles', '/actuaire-junior', '/actuaire-paris', '/entreprises', '/observatoire', '/observatoire/qui-recrute-des-actuaires', '/observatoire/salaire-actuaire', '/observatoire/metier-actuaire'];
const lireTheme = (page) => page.evaluate(() => document.documentElement.getAttribute('data-theme') || 'jour');

/* Appareil réglé en sombre, avec une ancienne préférence « nuit » en mémoire. */
async function appareilSombre(width) {
  const tel = width < 700;
  const { ctx, page } = await aide.ouvrirPage({ viewport: { width, height: 844 }, isMobile: tel, hasTouch: tel });
  await page.emulateMedia({ colorScheme: 'dark' });
  await ctx.addInitScript(() => { try { localStorage.setItem('claim-theme', 'nuit'); } catch (e) { /* ignoré */ } });
  return { ctx, page };
}

test('CLAIM-153 — mode jour par défaut', async (t) => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    await t.test('appareil en sombre, première visite : toutes les pages en jour', async () => {
      const { ctx, page } = await appareilSombre(390);
      try {
        for (const url of PAGES) {
          const rep = await page.goto(aide.BASE + url, { waitUntil: 'domcontentloaded' });
          assert.equal(rep.status(), 200, url);
          assert.equal(await lireTheme(page), 'jour', url);
        }
      } finally { await ctx.close(); }
    });
    for (const width of [390, 1440]) {
      await t.test(`fiche d'offre, ${width} px : le choix du visiteur survit à l'actualisation`, async () => {
        const { ctx, page } = await appareilSombre(width);
        try {
          await page.goto(aide.BASE + FICHE, { waitUntil: 'domcontentloaded' });
          await aide.attendre(page, 800);
          const basculer = () => page.evaluate(() => document.querySelector('.bascule-theme').click());
          const actualiser = async () => { await page.reload({ waitUntil: 'domcontentloaded' }); await aide.attendre(page, 800); return lireTheme(page); };
          assert.equal(await actualiser(), 'jour');
          await basculer();
          assert.equal(await actualiser(), 'nuit', 'un choix « nuit » est gardé');
          await basculer();
          assert.equal(await actualiser(), 'jour', 'un retour au jour est gardé');
        } finally { await ctx.close(); }
      });
    }
  } finally { await aide.arreterNavigateur(); await aide.arreterServeur(); }
});
