/* ─────────────────────────────────────────────────────────────────────────────
   CLAIM-59 — Expertises et branches dans le navigateur

   Le serveur de test joue deux API : l'ancienne (par défaut : pas de champs
   `expertises` ni `branches`, filtres ignorés) et la nouvelle (`expertises: true`).
   Le navigateur ne mesure rien : aide.ouvrirPage appelle bloquerMesure.
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const aide = require('./aide-parcours.cjs');

const BUREAU = { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false };
const TELEPHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const PUCES = '#filtres-panneau .fp-puce';

async function ouvrirBoard(format, requete = '') {
  const { ctx, page } = await aide.ouvrirPage(format);
  page.requetesApi = [];
  page.on('request', (r) => { if (/\/api\/v1\/jobs(\?|$)/.test(r.url()) && !/[?&]per_page=1(&|$)/.test(r.url())) page.requetesApi.push(new URL(r.url())); });
  await page.goto(aide.BASE + '/job-board.html' + requete, { waitUntil: 'domcontentloaded' });
  await aide.attendreChargementTermine(page, 20000);
  await aide.attendre(page, 800);
  return { ctx, page };
}
async function ouvrirPanneau(page) {
  await page.click('#btn-filtres');
  await page.waitForSelector('#filtres-panneau.ouvert');
  await page.waitForTimeout(200);
}
const choisir = (page, filtre, valeur) =>
  page.click(`[data-filtre="${filtre}"] .fp-puce[data-valeur="${valeur}"]`);
const visibles = (page, sel) => page.locator(sel).evaluateAll((l) => l.filter((e) => e.getClientRects().length > 0).length);
async function totalServeur(requete) {
  const r = await fetch(`${aide.BASE}/api/v1/jobs?per_page=1&page=1&${requete}`);
  return (await r.json()).pagination.total;
}

async function avecServeur(expertises, fn) {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    await aide.controler({ reset: true, expertises });
    await fn();
  } finally {
    await aide.reinitialiserControle();
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
}

test('« Métier » sur ordinateur : « Métiers voisins » seul ne laisse pas de fenêtre vide (CLAIM-162)', async () => {
  await avecServeur(true, async () => {
    const { ctx, page } = await ouvrirBoard(BUREAU);
    try {
      const mesurer = () => page.evaluate(() => {
        const r = (s) => document.querySelector(s).getBoundingClientRect();
        const corps = document.querySelector('#filtres-panneau .fp-corps');
        return { h: r('#filtres-panneau').height, bas: r('#filtres-panneau').bottom, corps: corps.clientHeight,
          utile: [...corps.children].reduce((s, e) => s + e.getBoundingClientRect().height, 0),
          puce: r('[data-filtre="specialty-filter"] [data-valeur="autre"]').top };
      });
      await page.click('.filtre-entree[data-categorie="specialty-filter"]');
      await page.waitForSelector('#filtres-panneau.ouvert');
      const avant = await mesurer();
      await choisir(page, 'specialty-filter', 'autre');
      const apres = await mesurer();
      assert.ok(apres.h < avant.h, `la fenêtre reste à ${apres.h} px`);
      assert.ok(apres.corps - apres.utile <= 4, `${apres.corps - apres.utile} px vides dans la fenêtre`);
      assert.ok(Math.abs(apres.puce - avant.puce) <= 1, 'la pastille bouge sous la souris');
      assert.ok(avant.bas <= 900, 'la fenêtre dépasse de l\'écran');
      await choisir(page, 'specialty-filter', 'autre');
      assert.equal((await mesurer()).h, avant.h, 'la liste des expertises revient');
    } finally { await ctx.close(); }
  });
});

for (const [nom, format] of [['bureau', BUREAU], ['téléphone', TELEPHONE]]) {
  test(`E01 (${nom}) — API ancienne : rien ne casse, groupes masqués, aucune pastille d'expertise`, async () => {
    await avecServeur(false, async () => {
      const { ctx, page } = await ouvrirBoard(format);
      try {
        await ouvrirPanneau(page);
        assert.equal(await visibles(page, '.fp-groupe[data-filtre="expertise-filter"]'), 0, 'groupe Expertise visible sans API');
        assert.equal(await visibles(page, '.fp-groupe[data-filtre="branche-filter"]'), 0, 'groupe Branche visible sans API');
        // Les autres groupes restent utilisables, et Souscription technique n'est plus une spécialité.
        assert.deepEqual(await page.locator('[data-filtre="specialty-filter"] .fp-puce').allInnerTexts().then((t) => t.map((x) => x.replace(/\s*\d[\d\s ]*$/, '').trim())),
          ['Actuariat', 'IA / Data', 'Métiers voisins']);
        await choisir(page, 'contract-filter', 'cdi');
        assert.equal(await page.inputValue('#contract-filter'), 'cdi');
        assert.equal(await page.locator('.etq--expertise, .etq--branche').count(), 0);
        assert.deepEqual(page.erreurs, [], page.erreurs.join(' | '));
      } finally { await ctx.close(); }
    });
  });

  test(`E02 (${nom}) — API à jour : groupes, sous-titres, choix, URL de l'API, comptes`, async () => {
    await avecServeur(true, async () => {
      const { ctx, page } = await ouvrirBoard(format);
      try {
        await ouvrirPanneau(page);
        assert.equal(await visibles(page, '.fp-groupe[data-filtre="expertise-filter"]'), 1);
        assert.equal(await visibles(page, '.fp-groupe[data-filtre="branche-filter"]'), 1);
        // Aucune spécialité choisie : les deux listes, sous leurs deux sous-titres.
        assert.deepEqual(await page.locator('.fp-sous:visible .fp-sous-titre').allInnerTexts(), ['Actuariat', 'IA / Data']);
        assert.equal(await visibles(page, '.fp-sous[data-specialite="actuariat"] .fp-puce'), 13);
        assert.equal(await visibles(page, '.fp-sous[data-specialite="ia_data"] .fp-puce'), 11);
        assert.equal(await visibles(page, '[data-filtre="branche-filter"] .fp-puce'), 3);

        // Une spécialité choisie : seulement ses expertises.
        await choisir(page, 'specialty-filter', 'ia_data');
        assert.deepEqual(await page.locator('.fp-sous:visible .fp-sous-titre').allInnerTexts(), ['IA / Data']);
        await choisir(page, 'specialty-filter', 'ia_data'); // on la retire : le test des comptes ne dépend pas d'elle
        assert.equal(await visibles(page, '.fp-sous'), 2);
        await choisir(page, 'expertise-filter', 'Data scientist');
        await choisir(page, 'branche-filter', 'Santé-Prévoyance');
        assert.equal(await page.inputValue('#expertise-filter'), 'Data scientist');
        assert.equal(await page.inputValue('#branche-filter'), 'Santé-Prévoyance');

        // Panneau ouvert : rien n'est envoyé avant « Afficher les offres ».
        const avant = page.requetesApi.length;
        await page.waitForTimeout(300);
        assert.equal(page.requetesApi.length, avant, 'la liste a bougé avant la validation');
        const reponse = page.waitForResponse((r) => /\/api\/v1\/jobs\?/.test(r.url()) && !/[?&]per_page=1(&|$)/.test(r.url()) && r.url().includes('expertise='));
        await page.click('.fp-afficher');
        await reponse;
        await aide.attendre(page, 500);
        const derniere = page.requetesApi[page.requetesApi.length - 1];
        assert.equal(derniere.searchParams.get('expertise'), 'Data scientist');
        assert.equal(derniere.searchParams.get('branche'), 'Santé-Prévoyance');
        assert.equal(derniere.searchParams.get('specialty'), null);
        const attendu = await totalServeur('expertise=Data%20scientist&branche=Sant%C3%A9-Pr%C3%A9voyance');
        assert.ok(attendu > 0, 'la fixture doit avoir des offres pour ce test');
        assert.equal(await page.locator('.pl-hd b').innerText(), String(attendu));
        assert.equal(await page.locator('.jc').count() > 0, true);
        // Le badge de « Filtres » compte les deux nouveaux filtres.
        assert.equal(await page.locator('#badge-filtres').innerText(), '2');

        // Plusieurs valeurs : virgule, une OU l'autre.
        await ouvrirPanneau(page);
        await choisir(page, 'expertise-filter', 'Data engineer');
        assert.equal(await page.inputValue('#expertise-filter'), 'Data scientist,Data engineer');

        // « Tout effacer » vide aussi les nouveaux filtres.
        await page.click('.fp-tout-effacer');
        assert.equal(await page.inputValue('#expertise-filter'), '');
        assert.equal(await page.inputValue('#branche-filter'), '');
        assert.equal(await visibles(page, `${PUCES}[aria-pressed="true"]`), 0);
        assert.deepEqual(page.erreurs, [], page.erreurs.join(' | '));
      } finally { await ctx.close(); }
    });
  });
}

test('E03 — décocher une spécialité retire ses expertises du filtre', async () => {
  await avecServeur(true, async () => {
    const { ctx, page } = await ouvrirBoard(BUREAU);
    try {
      await ouvrirPanneau(page);
      await choisir(page, 'specialty-filter', 'ia_data');
      await choisir(page, 'expertise-filter', 'Data scientist');
      await choisir(page, 'specialty-filter', 'actuariat');
      assert.equal(await page.inputValue('#expertise-filter'), 'Data scientist', 'les deux spécialités : on garde');
      await choisir(page, 'specialty-filter', 'ia_data'); // ne reste qu'Actuariat
      assert.equal(await page.inputValue('#expertise-filter'), '', 'un filtre invisible resterait actif');
      assert.deepEqual(await page.locator('.fp-sous:visible .fp-sous-titre').allInnerTexts(), ['Actuariat']);
    } finally { await ctx.close(); }
  });
});

test('E04 — l\'adresse de la page remplit les filtres et la requête (lien partagé)', async () => {
  await avecServeur(true, async () => {
    const { ctx, page } = await ouvrirBoard(BUREAU, '?expertise=' + encodeURIComponent('Tarification / Pricing,Réassurance') + '&branche=IARD');
    try {
      assert.equal(await page.inputValue('#expertise-filter'), 'Tarification / Pricing,Réassurance');
      assert.equal(await page.inputValue('#branche-filter'), 'IARD');
      const premiere = page.requetesApi[0];
      assert.equal(premiere.searchParams.get('expertise'), 'Tarification / Pricing,Réassurance');
      assert.equal(premiere.searchParams.get('branche'), 'IARD');
      assert.equal(await page.locator('#badge-filtres').innerText(), '2');
      await ouvrirPanneau(page);
      assert.equal(await visibles(page, `${PUCES}[aria-pressed="true"]`), 3);
      assert.equal(await page.locator('.pl-hd b').innerText(), String(await totalServeur('expertise=Tarification%20%2F%20Pricing%2CR%C3%A9assurance&branche=IARD')));
    } finally { await ctx.close(); }
  });
  // Ancienne adresse : « souscription_technique » devient « actuariat ».
  await avecServeur(true, async () => {
    const { ctx, page } = await ouvrirBoard(BUREAU, '?specialty=souscription_technique');
    try {
      assert.equal(await page.inputValue('#specialty-filter'), 'actuariat');
      assert.equal(page.requetesApi[0].searchParams.get('specialty'), 'actuariat');
    } finally { await ctx.close(); }
  });
});

test('E05 — cartes et fiche du board montrent expertises et branches (rien si l\'API n\'en envoie pas)', async () => {
  await avecServeur(true, async () => {
    const { ctx, page } = await ouvrirBoard(BUREAU);
    try {
      const carte = page.locator('.jc').filter({ has: page.locator('.etq--expertise') }).first();
      assert.ok(await carte.count(), 'aucune carte ne montre d\'expertise');
      assert.ok(await carte.locator('.etq--branche').count(), 'la branche manque sur la carte');
      await carte.click();
      await page.waitForSelector('.pastilles .pastille-expertise', { timeout: 10000 });
      assert.ok(await page.locator('.pastilles .pastille-branche').count() >= 1);
      assert.deepEqual(page.erreurs, [], page.erreurs.join(' | '));
    } finally { await ctx.close(); }
  });
});
