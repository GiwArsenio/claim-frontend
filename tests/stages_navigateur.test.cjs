/* CLAIM-163 — page « Stages en actuariat » dans un navigateur : villes, repli, panne, débordement. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const aide = require('./aide-parcours.cjs');

const visibles = (page) => page.evaluate(() => [...document.querySelectorAll('.st-carte')].filter((c) => c.getClientRects().length).length);

test('CLAIM-163 — page des stages', async (t) => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  const ouvrir = async (width, nuit) => {
    const tel = width < 700;
    const o = await aide.ouvrirPage({ viewport: { width, height: 844 }, isMobile: tel, hasTouch: tel });
    if (nuit) await o.ctx.addInitScript(() => localStorage.setItem('claim-theme-v2', 'nuit'));
    const rep = await o.page.goto(`${aide.BASE}/stage-actuariat`, { waitUntil: 'domcontentloaded' });
    return { ...o, rep };
  };
  try {
    for (const width of [320, 390, 900, 1440]) {
      await t.test(`${width} px : pas de débordement, repli puis choix d'une ville`, async () => {
        const { ctx, page } = await ouvrir(width, width === 390);
        try {
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'débordement');
          assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.st-bloc, .st-carte')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.trim().slice(0, 40))), [], 'contenu qui dépasse de son cadre');
          assert.equal(await visibles(page), 20);
          await page.click('.st-ville[data-lieu="saint-denis"]');
          assert.equal(await visibles(page), 6);
          assert.equal(await page.getAttribute('.st-ville[data-lieu="saint-denis"]', 'aria-pressed'), 'true');
          assert.equal(await page.isVisible('#st-tout'), false);
          assert.match(await page.textContent('#st-annonce'), /6 offres/);
          await page.click('.st-ville[data-lieu=""]');
          assert.equal(await visibles(page), 20);
          await page.click('#st-tout');
          assert.equal(await visibles(page), 30);
          assert.equal(await page.isVisible('#st-tout'), false);
          assert.equal(await page.isVisible('.st-comparer'), width > 900, 'lien « Comparer » sur ordinateur seulement');
          const petites = await page.evaluate(() => [...document.querySelectorAll('.st-ville, .st-bouton, .st-liens a')]
            .filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 43.5).length);
          assert.equal(petites, 0, 'zones à toucher de 44 px');
        } finally { await ctx.close(); }
      });
    }
    await t.test('un clic sur la carte ouvre l\'offre, l\'alerte mène à la modale du board', async () => {
      const { ctx, page } = await ouvrir(1440);
      try {
        assert.equal(await page.getAttribute('.st-cote .st-bouton', 'href'), '/job-board.html?contract=stage&specialty=actuariat#alerte');
        /* Au bas de la carte, hors du titre : le lien couvre toute la carte. */
        const b = await page.locator('.st-carte:nth-child(2) .st-bas').boundingBox();
        await page.mouse.click(b.x + 4, b.y + 4);
        await page.waitForURL(/\/offre\//);
        await page.goto(`${aide.BASE}/stage-actuariat`, { waitUntil: 'domcontentloaded' });
        await page.click('.st-comparer');
        await page.waitForURL(/\/job-board\.html\?contract=stage&specialty=actuariat$/);
        await page.goto(`${aide.BASE}/stage-actuariat`, { waitUntil: 'domcontentloaded' });
        await page.click('.st-cote .st-bouton');
        await page.waitForSelector('#voile-alerte:not([hidden])', { timeout: 10000 });
      } finally { await ctx.close(); }
    });
    await t.test('CLAIM-165 — emploi actuaire : liste, alerte et comparaison', async () => {
      for (const width of [320, 1440]) {
        const { ctx, page } = await aide.ouvrirPage({ viewport: { width, height: 844 } });
        try {
          await page.goto(`${aide.BASE}/emploi-actuaire`, { waitUntil: 'domcontentloaded' });
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'débordement');
          assert.equal(await visibles(page), 20);
          await page.click('#st-tout');
          assert.equal(await visibles(page), 31);
          if (width > 900) {
            await page.click('.st-comparer');
            await page.waitForURL(/\/job-board\.html\?contract=cdi,cdd&specialty=actuariat$/);
            /* Les champs de filtre sont remplis depuis l'adresse au chargement. */
            await page.waitForFunction(() => document.getElementById('contract-filter').value === 'cdi,cdd');
            await page.goto(`${aide.BASE}/emploi-actuaire`, { waitUntil: 'domcontentloaded' });
          }
          await page.click('.st-cote .st-bouton');
          await page.waitForSelector('#voile-alerte:not([hidden])', { timeout: 10000 });
        } finally { await ctx.close(); }
      }
    });
    await t.test('CLAIM-169 — chargé d\'études actuarielles : liste courte, sans bouton « Voir les… »', async () => {
      for (const width of [320, 390, 1440]) {
        const { ctx, page } = await aide.ouvrirPage({ viewport: { width, height: 844 } });
        try {
          await page.goto(`${aide.BASE}/charge-etudes-actuarielles`, { waitUntil: 'domcontentloaded' });
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'débordement');
          assert.equal(await visibles(page), 6);
          assert.equal(await page.isVisible('#st-tout'), false);
          await page.click('.st-ville[data-lieu="paris"]');
          assert.equal(await visibles(page), 3);
        } finally { await ctx.close(); }
      }
    });
    await t.test('CLAIM-170 — actuaire junior : liste et alerte réglée sur junior', async () => {
      for (const width of [320, 1440]) {
        const { ctx, page } = await aide.ouvrirPage({ viewport: { width, height: 844 } });
        try {
          await page.goto(`${aide.BASE}/actuaire-junior`, { waitUntil: 'domcontentloaded' });
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'débordement');
          assert.equal(await visibles(page), 5);
          await page.click('.st-cote .st-bouton');
          await page.waitForSelector('#voile-alerte:not([hidden])', { timeout: 10000 });
          assert.equal(await page.inputValue('#experience-filter'), 'junior');
        } finally { await ctx.close(); }
      }
    });
    await t.test('CLAIM-171 — actuaire à Paris : une seule ville, alerte réglée sur Paris', async () => {
      for (const width of [320, 1440]) {
        const { ctx, page } = await aide.ouvrirPage({ viewport: { width, height: 844 } });
        try {
          await page.goto(`${aide.BASE}/actuaire-paris`, { waitUntil: 'domcontentloaded' });
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'débordement');
          assert.ok(await visibles(page) > 0);
          assert.equal(await page.locator('.st-ville').count(), 0, 'pas de choix de ville');
          await page.click('.st-cote .st-bouton');
          await page.waitForSelector('#voile-alerte:not([hidden])', { timeout: 10000 });
          assert.match(await page.textContent('#voile-alerte'), /Paris/);
        } finally { await ctx.close(); }
      }
    });
    await t.test('API en panne ou liste vide : la page reste entière', async () => {
      for (const [ordre, code, texte] of [[{ pannes: ['/stages'] }, 503, /indisponible/], [{ sansStage: true }, 200, /Aucun stage/]]) {
        await aide.controler({ reset: true, ...ordre });
        const { ctx, page, rep } = await ouvrir(390);
        try {
          assert.equal(rep.status(), code);
          assert.match(await page.textContent('.chapo'), texte);
          assert.ok(await page.isVisible('#ft') && await page.isVisible('.st-vide a'));
        } finally { await ctx.close(); }
      }
      await aide.reinitialiserControle();
    });
  } finally { await aide.arreterNavigateur(); await aide.arreterServeur(); }
});
