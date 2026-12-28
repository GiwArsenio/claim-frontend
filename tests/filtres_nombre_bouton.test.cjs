/* Panneau de filtres (CLAIM-187, 28/12/2026) : le bouton de validation annonce
   le nombre d'offres de la sélection en cours, égal à celui de la liste après
   validation ; valeur choisie en vert, bouton en corail, jour et nuit. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const aide = require('./aide-parcours.cjs');

const FORMATS = {
  telephone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  bureau: { viewport: { width: 1440, height: 900 } },
};
const CHOIX = [
  ['contract-filter', 'cdi'], ['experience-filter', 'senior'], ['specialty-filter', 'actuariat'],
  ['expertise-filter', 'Data scientist'], ['branche-filter', 'IARD'], ['date-filter', '7'],
];
const bouton = (page) => page.locator('.fp-afficher').innerText();
const nombre = (t) => (t === 'Aucune offre' ? 0 : Number((t.match(/\d[\d\s\u202f\u00a0]*/) || ['NaN'])[0].replace(/\D/g, '') || NaN));
const puce = (page, f, v) => page.locator(`[data-filtre="${f}"] .fp-puce[data-valeur="${v}"]`);
const attendreNombre = (page) => page.waitForFunction(() => /\d|Aucune/.test(document.querySelector('.fp-afficher').textContent), null, { timeout: 8000 });

async function avecBoard(format, faire, adresse = '/job-board.html') {
  await aide.controler({ reset: true, expertises: true });
  const { ctx, page } = await aide.ouvrirPage(format);
  try {
    await page.goto(aide.BASE + adresse, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.pl-hd b', { timeout: 15000 });
    await faire(page);
  } finally { await ctx.close(); }
}

test('panneau de filtres : nombre et couleurs du bouton', async (t) => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    for (const [nom, format] of Object.entries(FORMATS)) {
      for (const [filtre, valeur] of CHOIX) {
        await t.test(`${nom} — ${filtre} : le bouton annonce le nombre de la liste`, () => avecBoard(format, async (page) => {
          await page.click('#btn-filtres');
          await puce(page, filtre, valeur).click();
          await attendreNombre(page);
          const annonce = nombre(await bouton(page));
          await aide.avecReponse(page, aide.estListeDuBoard, () => page.click('.fp-afficher'));
          await page.waitForFunction(() => document.querySelector('.pl-hd').textContent !== 'Chargement…');
          const liste = await page.evaluate(() => TOTAL_SERVER);
          assert.equal(annonce, liste);
        }));
      }
      await t.test(`${nom} — plusieurs filtres, retrait, puis retour au total de départ`, () => avecBoard(format, async (page) => {
        const total = await page.evaluate(() => TOTAL_SERVER);
        await page.click('#btn-filtres');
        assert.equal(nombre(await bouton(page)), total);
        await puce(page, 'contract-filter', 'cdi').click();
        await puce(page, 'specialty-filter', 'actuariat').click();
        await attendreNombre(page);
        const deux = nombre(await bouton(page));
        assert.ok(deux < total, `${deux} < ${total}`);
        await page.click('.fp-tout-effacer');
        await attendreNombre(page);
        assert.equal(nombre(await bouton(page)), total);
      }));
    }
    await t.test('API en panne : pas de faux chiffre', () => avecBoard(FORMATS.bureau, async (page) => {
      await page.click('#btn-filtres');
      await aide.controler({ pannes: ['/jobs'] });
      await puce(page, 'contract-filter', 'cdi').click();
      await aide.attendre(page, 900);
      assert.equal(await bouton(page), 'Afficher les offres');
    }));
    await t.test('panneau ouvert depuis l\'accueil : le nombre arrive avec la liste', () => avecBoard(FORMATS.bureau, async (page) => {
      await attendreNombre(page);
      assert.equal(nombre(await bouton(page)), await page.evaluate(() => TOTAL_SERVER));
    }, '/job-board.html#filtres-branche-filter'));
    for (const theme of ['jour', 'nuit']) {
      await t.test(`${theme} : valeur choisie en vert, bouton en corail, textes lisibles`, () => avecBoard(FORMATS.bureau, async (page) => {
        await page.evaluate((n) => { document.documentElement.dataset.theme = n; }, theme);
        await page.click('#btn-filtres');
        await puce(page, 'contract-filter', 'cdi').click();
        await aide.attendre(page, 400);
        const m = await page.evaluate(() => {
          const jeton = (n) => { const d = document.createElement('i'); d.style.color = `var(${n})`; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; };
          const lum = (c) => { const [r, v, b] = c.match(/[\d.]+/g).map(Number).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * v + 0.0722 * b; };
          const lire = (s) => { const c = getComputedStyle(document.querySelector(s)); const [a, b] = [lum(c.color), lum(c.backgroundColor)].sort((x, y) => y - x); return { fond: c.backgroundColor, contraste: (a + 0.05) / (b + 0.05) }; };
          return { puce: lire('.fp-puce[aria-pressed="true"]'), bouton: lire('.fp-afficher'), vert: jeton('--teal'), corail: jeton('--corail-bouton') };
        });
        assert.equal(m.puce.fond, m.vert);
        assert.equal(m.bouton.fond, m.corail);
        assert.ok(m.puce.contraste >= 4.5 && m.bouton.contraste >= 4.5, JSON.stringify(m));
      }));
    }
  } finally {
    await aide.controler({ reset: true });
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});
