/* CLAIM-178 — Page des offres : une réponse lente ne remplace plus l'offre
   choisie, et l'adresse suit la recherche appliquée. */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const aide = require('./aide-parcours.cjs');

const BUREAU = { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false };
const TELEPHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

test.before(async () => { await aide.demarrerServeur(); await aide.demarrerNavigateur(); });
test.after(async () => { await aide.arreterNavigateur(); await aide.arreterServeur(); });
test.beforeEach(() => aide.controler({ reset: true }));

async function ouvrir(format, requete = '') {
  const { ctx, page } = await aide.ouvrirPage(format);
  page.requetes = [];
  page.on('request', (r) => { if (/\/api\/v1\/jobs(\/search)?\?/.test(r.url())) page.requetes.push(new URL(r.url()).searchParams); });
  await page.goto(aide.BASE + '/job-board.html' + requete, { waitUntil: 'domcontentloaded' });
  await aide.attendreChargementTermine(page, 20000);
  await page.waitForTimeout(400);
  return { ctx, page };
}
const parametres = (page) => Object.fromEntries(new URL(page.url()).searchParams);
const offres = (page) => page.evaluate(() => ALL_JOBS.map((j) => ({ id: j.id, slug: j.slug })));
const affichee = (page) => page.evaluate(() => offreCourante && offreCourante.id);
async function chercher(page, mots) {
  await page.fill('#q-input', mots);
  await page.press('#q-input', 'Enter');
  await page.waitForTimeout(500);
}

for (const [nom, format] of [['ordinateur', BUREAU], ['téléphone', TELEPHONE]]) {
  test(`${nom} : la réponse lente d'une offre quittée ne remplace pas l'offre choisie`, async () => {
    const { ctx, page } = await ouvrir(format);
    try {
      const [, b, c] = await offres(page);
      await aide.controler({ delaisDetail: { [c.id]: 1500 } });
      // Deux choix rapprochés, sans dépendre de la mise en page du téléphone.
      await page.evaluate(() => { feedEl.querySelectorAll('a.ctitle')[2].click(); });
      await page.waitForTimeout(150);
      await page.evaluate(() => { feedEl.querySelectorAll('a.ctitle')[1].click(); });
      await page.waitForTimeout(500);
      assert.equal(await affichee(page), b.id);
      await page.waitForTimeout(1700); // la réponse lente est arrivée
      assert.equal(await affichee(page), b.id, 'la réponse tardive a remplacé l\'offre');
      assert.match(page.url(), new RegExp(`/offre/${b.slug}$`));
    } finally { await ctx.close(); }
  });
}

test('la recherche passe dans l\'adresse, et un rechargement la garde', async () => {
  const { ctx, page } = await ouvrir(BUREAU, '?page=2&utm_source=essai');
  try {
    await chercher(page, 'actuaire');
    assert.deepEqual(parametres(page), { utm_source: 'essai', q: 'actuaire' });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await aide.attendreChargementTermine(page, 20000);
    assert.equal(await page.inputValue('#q-input'), 'actuaire');
    assert.equal(page.requetes.at(-1).get('q'), 'actuaire');
    await chercher(page, '');
    assert.deepEqual(parametres(page), { utm_source: 'essai' });
  } finally { await ctx.close(); }
});

test('un filtre passe dans l\'adresse et y reste après un rechargement', async () => {
  const { ctx, page } = await ouvrir(BUREAU);
  try {
    await page.evaluate(() => { document.getElementById('contract-filter').value = 'cdi'; applyFilters(); });
    assert.deepEqual(parametres(page), { contrat: 'cdi' });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await aide.attendreChargementTermine(page, 20000);
    assert.equal(page.requetes.at(-1).get('contract'), 'cdi');
  } finally { await ctx.close(); }
});

test('chercher avec une offre ouverte garde le type d\'employeur dans l\'adresse', async () => {
  const { ctx, page } = await ouvrir(BUREAU, '?type_employeur=assureur');
  try {
    await page.evaluate(() => { feedEl.querySelectorAll('a.ctitle')[0].click(); });
    await page.waitForURL(/\/offre\//);
    await chercher(page, 'data');
    assert.equal(new URL(page.url()).pathname, '/job-board.html');
    assert.deepEqual(parametres(page), { q: 'data', type_employeur: 'assureur' });
  } finally { await ctx.close(); }
});

test('Retour après une recherche faite depuis une offre : la liste suit l\'adresse', async () => {
  const { ctx, page } = await ouvrir(BUREAU);
  try {
    await chercher(page, 'actuaire');
    await page.evaluate(() => { feedEl.querySelectorAll('a.ctitle')[0].click(); });
    await page.waitForURL(/\/offre\//);
    await chercher(page, 'data');
    assert.deepEqual(parametres(page), { q: 'data' });
    await page.goBack();
    await page.waitForTimeout(600);
    assert.deepEqual(parametres(page), { q: 'actuaire' });
    assert.equal(await page.inputValue('#q-input'), 'actuaire');
    assert.equal(page.requetes.at(-1).get('q'), 'actuaire');
  } finally { await ctx.close(); }
});

test('Retour depuis une offre, sans autre recherche : la liste n\'est pas rechargée', async () => {
  const { ctx, page } = await ouvrir(BUREAU);
  try {
    await chercher(page, 'actuaire');
    await page.evaluate(() => { feedEl.querySelectorAll('a.ctitle')[0].click(); });
    await page.waitForURL(/\/offre\//);
    const avant = page.requetes.length;
    await page.goBack();
    await page.waitForTimeout(500);
    assert.equal(page.requetes.length, avant);
    assert.deepEqual(parametres(page), { q: 'actuaire' });
  } finally { await ctx.close(); }
});
