/* ─────────────────────────────────────────────────────────────────────────────
   MESURE D'AUDIENCE ET NAVIGATEUR AUTOMATISÉ (CLAIM-74, 04/12/2026)

   Un navigateur Playwright (navigator.webdriver vrai) ouvre les pages du site
   en local, sur le serveur de test. Un intercepteur compte (et abandonne)
   toute requête vers un service de mesure. Attendu : zéro.

   Le second test est le témoin : avec un visiteur « humain » simulé
   (webdriver faux), la balise Google DOIT être demandée. Sans lui, « zéro »
   serait vrai même si l'intercepteur ne voyait rien.
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const aide = require('./aide-parcours.cjs');
const { chromium } = require('playwright');
const { bloquerMesure } = require('./aide-mesure.cjs');

const PAGES = [
  'index.html', 'job-board.html', 'claim-entreprises.html', 'claim-observatoire.html',
  'a-propos.html', 'cgu.html', 'confidentialite.html', 'contact.html', 'stage-actuariat.html',
];

async function compter(humain) {
  const nav = await chromium.launch();
  try {
    const ctx = await nav.newContext({ locale: 'fr-FR' });
    if (humain) {
      await ctx.addInitScript(() => {
        Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false, configurable: true });
      });
    }
    // Les requêtes locales passent ; seules celles de mesure sont comptées puis abandonnées.
    const interceptees = await bloquerMesure(ctx);
    const page = await ctx.newPage();
    const webdriver = [];
    for (const fichier of PAGES) {
      await page.goto(aide.BASE + '/' + fichier, { waitUntil: 'domcontentloaded', timeout: 30000 });
      webdriver.push(await page.evaluate(() => navigator.webdriver));
      await page.waitForTimeout(500);
      // « Tout accepter » sur les pages qui ont le bandeau : Clarity ne doit pas partir non plus.
      const accepter = page.locator('#claim-consentement .consent-accepter');
      if (await accepter.isVisible().catch(() => false)) {
        await accepter.click();
        await page.waitForTimeout(500);
      }
    }
    return { interceptees, webdriver };
  } finally {
    await nav.close();
  }
}

test('un navigateur automatisé n\'envoie aucune requête de mesure', async () => {
  await aide.demarrerServeur();
  try {
    const { interceptees, webdriver } = await compter(false);
    assert.ok(webdriver.every((v) => v === true), `le navigateur de test doit être « webdriver » : ${webdriver}`);
    assert.deepEqual(interceptees, [], 'requêtes de mesure tentées : ' + interceptees.join(', '));
  } finally {
    await aide.arreterServeur();
  }
});

test('témoin : un visiteur humain simulé demande bien la balise Google', async () => {
  await aide.demarrerServeur();
  try {
    const { interceptees, webdriver } = await compter(true);
    assert.ok(webdriver.every((v) => v === false), 'la simulation humaine n\'a pas pris effet');
    assert.ok(
      interceptees.some((u) => u.includes('googletagmanager.com/gtag/js')),
      'aucune demande de la balise Google : l\'intercepteur ne voit rien, le test « zéro » ne prouve rien.'
    );
    assert.ok(
      interceptees.some((u) => u.includes('clarity.ms')),
      'aucune demande Clarity après « Tout accepter » pour l\'humain simulé.'
    );
  } finally {
    await aide.arreterServeur();
  }
});
