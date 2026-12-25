/* CLAIM-62 — page Entreprises et filtre « employeur » de la page des offres, dans le navigateur. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const aide = require('./aide-parcours.cjs');
const BUREAU = { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

test('Entreprises', async (t) => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    await t.test('le nombre d\'une carte est celui de la liste qu\'elle ouvre', async () => {
      const { ctx, page } = await aide.ouvrirPage(BUREAU);
      try {
        await page.goto(aide.BASE + '/entreprises', { waitUntil: 'domcontentloaded' });
        const cartes = await page.$$eval('.en-carte', (l) => l.map((c) => ({
          href: c.querySelector('a').getAttribute('href'), nom: c.querySelector('h2').textContent,
          n: Number((c.querySelector('.en-voir').textContent.match(/\d+/) || [1])[0]) })));
        assert.ok(cartes.length >= 3, `${cartes.length} cartes`);
        for (const c of cartes) {
          const r = await (await fetch(`${aide.BASE}/api/v1/jobs?limit=1&per_page=1&company=${new URL(c.href, aide.BASE).searchParams.get('employeur')}`)).json();
          assert.equal(c.n, r.pagination.total, c.nom);
        }
        const c = cartes[0];
        await page.goto(aide.BASE + c.href, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('.pl-type', { timeout: 20000 });
        const phrase = (await page.textContent('.pl-hd')).replace(/\s+/g, ' ');
        assert.ok(phrase.startsWith(`${c.n} offre`) && phrase.includes(`chez ${c.nom}`), phrase);
        await page.evaluate(() => { const b = document.querySelector('#claim-consentement'); if (b) b.remove(); });
        const slug = new URL(c.href, aide.BASE).searchParams.get('employeur');
        assert.deepEqual(await page.evaluate(() => { ouvrirAlerteRecherche(); return corpsAlerte('a@b.fr', 'quotidien', ''); }), {
          email: 'a@b.fr', filtres: { employeur: slug }, libelles: [`chez ${c.nom}`], frequence: 'quotidien', site_web: '' }, 'l\'alerte garde l\'entreprise');
        assert.ok((await page.textContent('#voile-alerte')).includes(`chez ${c.nom}`), 'la fenêtre le dit');
        await page.evaluate(() => fermerAlerte());
        await page.click('.pl-type-retirer');
        await page.waitForFunction(() => !location.search.includes('employeur'));
        await page.waitForSelector('.pl-hd b', { timeout: 20000 });
        assert.equal(await page.$('.pl-type'), null);
        await page.goto(aide.BASE + '/job-board.html?employeur=' + encodeURIComponent('<img src=x>'), { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('.pl-hd b', { timeout: 20000 });
        assert.equal(await page.$('.pl-type'), null, 'une valeur inattendue est ignorée');
      } finally { await ctx.close(); }
    });

    for (const theme of ['jour', 'nuit']) {
      await t.test(`téléphone, ${theme} : recherche sans accent, rien ne déborde, zones de 44 px`, async () => {
        const { ctx, page } = await aide.ouvrirPage(PHONE, { theme });
        try {
          await page.goto(aide.BASE + '/entreprises', { waitUntil: 'domcontentloaded' });
          const noms = () => page.$$eval('.en-carte', (l) => l.filter((c) => !c.hidden).map((c) => c.querySelector('h2').textContent));
          const premier = (await noms())[0];
          await page.fill('#en-q', premier.toUpperCase());
          assert.ok((await noms()).includes(premier));
          await page.fill('#en-q', 'zzzz');
          assert.equal((await noms()).length, 0);
          assert.match(await page.textContent('#en-n'), /Aucune entreprise/);
          await page.fill('#en-q', '');
          const m = await page.evaluate(() => ({
            deborde: document.documentElement.scrollWidth - innerWidth,
            cible: Math.min(...[...document.querySelectorAll('.en-types button, #en-q, .en-carte')].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().height)) }));
          assert.ok(m.deborde <= 0, `débordement de ${m.deborde} px`);
          assert.ok(m.cible >= 44, `zone tactile de ${m.cible} px`);
        } finally { await ctx.close(); }
      });
    }
  } finally {
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});
