/* CLAIM-191 (28/12/2026) : chaque valeur des filtres Expertise et Business porte
   son nombre d'offres, égal à celui de la liste ; une alerte créée depuis la
   page garde ces deux filtres (elle les oubliait sans prévenir). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const aide = require('./aide-parcours.cjs');

const FORMATS = {
  telephone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  bureau: { viewport: { width: 1440, height: 900 } },
};
const GROUPES = { 'expertise-filter': 'expertise', 'branche-filter': 'branche' };

async function avecBoard(format, adresse, faire) {
  await aide.controler({ reset: true, expertises: true });
  const { ctx, page } = await aide.ouvrirPage(format);
  try {
    await page.goto(aide.BASE + adresse, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.pl-hd b', { timeout: 15000 });
    await faire(page);
  } finally { await ctx.close(); }
}
const comptes = (page, filtre) => page.evaluate((f) => Object.fromEntries(
  [...document.querySelectorAll(`.fp-groupe[data-filtre="${f}"] .fp-puce`)].filter((b) => b.dataset.valeur)
    .map((b) => [b.dataset.valeur, b.querySelector('.fp-compte')?.textContent ?? null])), filtre);
const attendreComptes = (page) => page.waitForFunction(() =>
  [...document.querySelectorAll('.fp-groupe .fp-puce')].filter((b) => b.dataset.valeur)
    .every((b) => /\d/.test(b.querySelector('.fp-compte')?.textContent || '')), null, { timeout: 10000 });

test('filtres Expertise et Business : nombres et alerte', async (t) => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    for (const [nom, format] of Object.entries(FORMATS)) {
      await t.test(`${nom} — chaque nombre est celui de la liste, un seul appel pour les expertises`, () => avecBoard(format, '/job-board.html', async (page) => {
        let facettes = 0;
        page.on('request', (r) => { if (r.url().includes('/jobs/facettes')) facettes += 1; });
        await page.click('#btn-filtres');
        await attendreComptes(page);
        assert.equal(facettes, 1);
        for (const [filtre, champ] of Object.entries(GROUPES)) {
          const affiches = await comptes(page, filtre);
          assert.ok(Object.keys(affiches).length >= 3);
          const vrais = await page.evaluate(async ([c, valeurs]) => Object.fromEntries(await Promise.all(valeurs.map(async (v) => {
            const r = await fetch(`${API_BASE}/jobs?per_page=1&${new URLSearchParams({ [c]: v })}`);
            return [v, String((await r.json()).pagination.total)];
          }))), [champ, Object.keys(affiches)]);
          assert.deepEqual(affiches, vrais);
        }
        const deborde = await page.evaluate(() => { const c = document.querySelector('#filtres-panneau'); return c.scrollWidth - c.clientWidth; });
        assert.ok(deborde <= 1, `débordement de ${deborde} px`);
      }));
    }
    await t.test('facettes en panne : pas de faux chiffre, nouvel essai à la réouverture', () => avecBoard(FORMATS.bureau, '/job-board.html', async (page) => {
      await aide.controler({ pannes: ['/jobs/facettes'] });
      await page.click('#btn-filtres');
      await page.waitForFunction(() => /\d/.test(document.querySelector('[data-filtre="branche-filter"] .fp-compte')?.textContent || ''));
      assert.ok(Object.values(await comptes(page, 'expertise-filter')).every((x) => !x));
      await aide.controler({ pannes: [] });
      await page.click('.fp-fermer');
      await page.click('#btn-filtres');
      await attendreComptes(page);
    }));
    await t.test('l\'alerte garde Business et Expertise, sans le nombre dans le libellé', () => avecBoard(FORMATS.bureau,
      '/job-board.html?contract=cdi&branche=IARD&expertise=' + encodeURIComponent('Data scientist,Data analyst / BI'), async (page) => {
        await page.click('#btn-filtres');
        await attendreComptes(page);
        await page.click('.fp-fermer');
        const corps = await page.evaluate(() => { ouvrirAlerteRecherche(); return corpsAlerte('a@b.fr', 'quotidien', ''); });
        assert.deepEqual(corps.filtres, { contract: 'cdi', expertise: 'Data scientist,Data analyst / BI', branche: 'IARD' });
        assert.deepEqual(corps.libelles, ['CDI', 'Data scientist', 'Data analyst / BI', 'IARD']);
      }));
  } finally {
    await aide.controler({ reset: true });
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});
