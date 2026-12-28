/* CLAIM-193 (28/12/2026) : propositions pendant la frappe, à l'accueil, sur la
   page des offres et dans la fenêtre d'alerte. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const aide = require('./aide-parcours.cjs');
const S = require('../assets/suggestions.js');

const TELEPHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const BUREAU = { viewport: { width: 1440, height: 900 } };
const total = async (page) => Number((await page.locator('.pl-hd b').first().innerText()).trim());
const lignes = (page) => page.$$eval('.sugg [role="option"]', (n) => n.map((e) => e.textContent.trim()));

async function avecPage(format, adresse, faire) {
  await aide.controler({ reset: true, expertises: true });
  const { ctx, page } = await aide.ouvrirPage(format);
  try {
    await page.goto(aide.BASE + adresse, { waitUntil: 'domcontentloaded' });
    if (adresse.includes('job-board')) await page.waitForSelector('.pl-hd b', { timeout: 15000 });
    await faire(page);
  } finally { await ctx.close(); }
}
async function ecrire(page, champ, texte) {
  await page.click(champ);
  await page.locator(champ).pressSequentially(texte);
  await page.waitForSelector('.sugg:not([hidden]) .sugg-nombre');
}

test('correspondance : accents, fautes, mots voisins, deux critères', () => {
  const liste = S.preparer([
    { famille: 'specialty', valeur: 'actuariat', libelle: 'Actuariat', nombre: 260, mots: ['actuaire'] },
    { famille: 'expertise', valeur: 'Réassurance', libelle: 'Réassurance', nombre: 60 },
    { famille: 'expertise', valeur: 'Data scientist', libelle: 'Data scientist', nombre: 80, mots: ['data scientiste'] },
    { famille: 'expertise', valeur: 'Vide', libelle: 'Vide', nombre: 0 },
    { famille: 'city', valeur: 'IDF', libelle: 'Île-de-France, hors Paris', nombre: 179 },
    { famille: 'city', valeur: 'Paris', libelle: 'Paris', nombre: 148 },
    { famille: 'city', valeur: 'La Défense', libelle: 'La Défense et alentours', nombre: 43, mots: ['Paris La Défense', 'Puteaux'] },
  ]);
  const noms = (t) => S.chercher(liste, t, Object.keys(S.FAMILLES)).map((p) => p.libelle);
  assert.deepEqual(noms('reass'), ['Réassurance']);
  assert.deepEqual(noms('acturaire'), ['Actuariat']);
  assert.deepEqual(noms('data scientiste'), ['Data scientist']);
  assert.deepEqual(noms('pari'), ['Paris', 'Île-de-France, hors Paris']);
  assert.deepEqual(noms('puteaux'), ['La Défense et alentours']);
  assert.deepEqual(noms('actuaire paris'), ['Actuariat + Paris']);
  assert.deepEqual(noms('vide'), [], 'jamais une valeur sans offre');
  assert.deepEqual(noms('boulanger'), []);
});

test('propositions dans les pages', async (t) => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    for (const [nom, format] of [['téléphone', TELEPHONE], ['bureau', BUREAU]]) {
      // Au téléphone, toucher la barre ouvre le plein écran : tests/recherche_tel.test.cjs (CLAIM-194).
      if (format === BUREAU) await t.test(`${nom} — offres : une proposition filtre, son nombre est celui de la liste`, () => avecPage(format, '/job-board.html', async (page) => {
        await ecrire(page, '#q-input', 'reass');
        const annonce = parseInt(await page.locator('.sugg-nombre').first().innerText(), 10);
        const boite = await page.locator('.sugg').boundingBox();
        assert.ok(boite.x >= 0 && boite.x + boite.width <= format.viewport.width, 'menu dans l\'écran');
        await page.click('.sugg [role="option"]');
        await page.waitForSelector('[data-filtre="expertise-filter"].pl-type-retirer');
        assert.equal(await total(page), annonce);
        assert.equal(await page.inputValue('#q-input'), '');
        assert.equal(new URL(page.url()).searchParams.get('expertise'), 'Réassurance');
        await page.click('.pl-type-retirer');
        await page.waitForFunction(() => !document.querySelector('.pl-type-retirer'));
        assert.ok(await total(page) > annonce);
      }));

      await t.test(`${nom} — alerte : plusieurs critères, nombre d'offres, demande envoyée`, () => avecPage(format, '/job-board.html', async (page) => {
        await page.evaluate(() => ouvrirAlerteRecherche());
        assert.match(await page.innerText('#alerte-nombre'), /Toutes les nouvelles offres/);
        await ecrire(page, '#alerte-critere', 'tarif');
        await page.keyboard.press('Enter');
        await ecrire(page, '#alerte-critere', 'reass');
        await page.keyboard.press('Enter');
        const attendu = await page.evaluate(async () => (await (await fetch(API_BASE + '/jobs?per_page=1&expertise='
          + encodeURIComponent('Tarification / Pricing,Réassurance'))).json()).pagination.total);
        await page.waitForFunction((n) => document.querySelector('#alerte-nombre b')?.textContent.startsWith(n + ' offre'), attendu);
        // Échap ferme d'abord les propositions, puis la fenêtre.
        await ecrire(page, '#alerte-critere', 'paris');
        await page.keyboard.press('Escape');
        assert.equal(await page.isVisible('#voile-alerte'), true);
        assert.equal(await page.isVisible('.sugg'), false);
        await page.fill('#alerte-critere', '');
        assert.deepEqual(await page.evaluate(() => corpsAlerte('a@b.fr', 'quotidien', '').filtres), { expertise: 'Tarification / Pricing,Réassurance' });
      }));
    }

    await t.test('alerte : zéro offre se dit, un seul lieu et un seul texte', () => avecPage(BUREAU, '/job-board.html', async (page) => {
      await page.evaluate(() => ouvrirAlerteRecherche());
      for (const mot of ['zzzz', 'yyyy']) {
        await page.locator('#alerte-critere').pressSequentially(mot);
        await page.keyboard.press('Enter');
      }
      await page.waitForSelector('#alerte-nombre.zero');
      assert.equal((await page.evaluate(() => corpsAlerte('a@b.fr', 'quotidien', '').filtres)).q, 'yyyy');
      assert.equal(await page.locator('.chip-alerte.libre').count(), 1);
    }));

    await t.test('offres : employeur choisi puis retiré, faute rattrapée quand rien n\'est trouvé', () => avecPage(BUREAU, '/job-board.html', async (page) => {
      const tout = await total(page);
      const employeur = await page.evaluate(() => ALL_JOBS.find((j) => j.companies?.slug).companies);
      await ecrire(page, '#q-input', employeur.name.slice(0, 5));
      await page.locator('.sugg [role="option"]', { hasText: employeur.name }).first().click();
      await page.waitForSelector('[data-retirer="employeur"]');
      assert.equal(new URL(page.url()).searchParams.get('employeur'), employeur.slug);
      await page.click('[data-retirer="employeur"]');
      await page.waitForFunction((n) => document.querySelector('.pl-hd b')?.textContent === String(n) && !document.querySelector('[data-retirer]'), tout);
      await page.fill('#q-input', 'acturaire');
      await page.keyboard.press('Enter');
      await page.waitForSelector('.etat-autre button');
      assert.match(await page.innerText('.etat-autre'), /Vouliez-vous dire Actua(riat|ires)/);
      await page.click('.etat-autre button');
      await page.waitForSelector('.pl-type-retirer');
      assert.ok(await total(page) > 0);
    }));

    await t.test('accueil : choix au clavier, critères envoyés à la page des offres', () => avecPage(BUREAU, '/index.html', async (page) => {
      await ecrire(page, '#q', 'tarif');
      await page.keyboard.press('ArrowDown');
      assert.equal(await page.getAttribute('#q', 'aria-activedescendant'), 'sugg-0');
      await page.keyboard.press('Enter');
      await ecrire(page, '#q', 'iard');
      await page.click('.sugg [role="option"]');
      assert.equal(await page.locator('.sbar .sugg-choix').count(), 2);
      await page.keyboard.press('Enter');
      await page.waitForURL(/job-board/);
      const p = new URL(page.url()).searchParams;
      assert.equal(p.get('expertise'), 'Tarification / Pricing');
      assert.equal(p.get('branche'), 'IARD');
    }));

    await t.test('sans réponse de l\'API : le champ reste un champ de texte', () => avecPage(BUREAU, '/job-board.html', async (page) => {
      await aide.controler({ pannes: ['/jobs/suggestions'] });
      await page.click('#q-input');
      await page.locator('#q-input').pressSequentially('actuaire');
      await page.waitForTimeout(300);
      assert.deepEqual(await lignes(page), []);
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => new URL(location.href).searchParams.get('q') === 'actuaire');
    }));
  } finally {
    await aide.controler({ reset: true });
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});
