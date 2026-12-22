/* CLAIM-151 (22/12/2026) — en thème nuit, l'image du chevron se répétait sur
   toute la liste « Chaque matin » de l'accueil. Aucune liste ne doit porter
   une image de fond répétée, et chacune garde une flèche. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const aide = require('./aide-parcours.cjs');

test('CLAIM-151 — listes déroulantes, jour et nuit', async (t) => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    for (const url of ['/index.html', '/job-board.html', '/claim-entreprises.html']) {
      for (const width of [390, 1440]) {
        await t.test(`${url}, ${width} px`, async () => {
          const tel = width === 390;
          const { ctx, page } = await aide.ouvrirPage({ viewport: { width, height: 900 }, isMobile: tel, hasTouch: tel });
          try {
            await page.goto(aide.BASE + url, { waitUntil: 'domcontentloaded' });
            await aide.attendre(page, 800);
            for (const theme of ['jour', 'nuit']) {
              const listes = await page.evaluate((th) => {
                document.documentElement.setAttribute('data-theme', th);
                return [...document.querySelectorAll('select')].map((e) => {
                  const k = getComputedStyle(e);
                  return { nom: `${e.id}.${e.className}`, image: k.backgroundImage !== 'none', repete: k.backgroundRepeat, apparence: k.appearance };
                });
              }, theme);
              if (url === '/index.html') assert.ok(listes.some((l) => l.nom.includes('rg-alerte-champ')), 'la liste de l\'alerte est bien mesurée');
              for (const l of listes) {
                assert.ok(!l.image || l.repete === 'no-repeat', `${theme} : image répétée sur ${JSON.stringify(l)}`);
                assert.ok(l.image || l.apparence !== 'none', `${theme} : plus de flèche sur ${JSON.stringify(l)}`);
              }
            }
            if (process.env.CAPTURES_151 && url === '/index.html') {
              await page.evaluate(() => { document.querySelector('#claim-consentement')?.remove(); });
              await page.locator('.rg-alerte').screenshot({ path: `${process.env.CAPTURES_151}/nuit_${width}.png` });
            }
          } finally { await ctx.close(); }
        });
      }
    }
  } finally { await aide.arreterNavigateur(); await aide.arreterServeur(); }
});
