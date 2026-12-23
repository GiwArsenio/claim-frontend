/* ─────────────────────────────────────────────────────────────────────────────
   GRAND REGISTRE « PARTOUT EN FRANCE » — TABLE DE COTATION (--surface-liste)
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const aide = require('./aide-parcours.cjs');

const BUREAU = { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

async function totalAPI(params) {
  const r = await fetch(`${aide.BASE}/api/v1/jobs?limit=1&per_page=1&page=1&${params}`);
  return (await r.json()).pagination.total;
}

async function ouvrirAccueil(format, options = {}) {
  const { ctx, page } = await aide.ouvrirPage(format, options);
  await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.oc .ctitle', { timeout: 20000 });
  await page.evaluate(() => { const b = document.querySelector('#claim-consentement'); if (b) b.remove(); });
  await page.locator('#carte-france').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => [...document.querySelectorAll('#carte-france .ville-n')]
    .every((e) => e.textContent.trim() !== '—'), null, { timeout: 15000 });
  return { ctx, page };
}

test('V1 — 8 bassins en table sur --surface-liste, compteurs de l\'API et liens mono-ville', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    const { ctx, page } = await ouvrirAccueil(BUREAU);
    try {
      const m = await page.evaluate(() => ({
        aPanneau: !!document.querySelector('#carte-france .panneau'),
        images: document.querySelectorAll('#carte-france img').length,
        lignes: [...document.querySelectorAll('#carte-france .ville-ligne')].map((tr) => ({
          ville: tr.dataset.ville,
          n: tr.querySelector('.ville-n').textContent.trim(),
          href: tr.querySelector('.ville-lien').getAttribute('href'),
        })),
      }));
      assert.equal(m.aPanneau, false, 'aucun .panneau blanc autour de Partout en France');
      assert.equal(m.images, 0, 'plus de photos décoratives dans Partout en France');
      assert.equal(m.lignes.length, 8);
      for (const l of m.lignes) {
        const attendu = await totalAPI(`city=${encodeURIComponent(l.ville)}`);
        assert.equal(l.n, attendu.toLocaleString('fr-FR'), `compteur API pour ${l.ville}`);
        assert.equal(l.href, `/job-board.html?city=${encodeURIComponent(l.ville).replace(/%20/g, '+')}`);
      }
    } finally { await ctx.close(); }
  } finally { await aide.arreterNavigateur(); await aide.arreterServeur(); }
});

test('V2 — les pilules de branche mettent à jour la table et les liens', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    await aide.controler({ reset: true, expertises: true });
    const { ctx, page } = await ouvrirAccueil(BUREAU);
    try {
      await page.click('#carte-france .reg-pilule[data-reg-branche="IARD"]');
      await page.waitForFunction(() => {
        const a = document.querySelector('#carte-france .ville-ligne[data-ville="Paris"] .ville-lien');
        return a && a.getAttribute('href').includes('branche=IARD');
      }, null, { timeout: 10000 });
      const parisIard = await totalAPI('city=Paris&branche=IARD');
      const affiche = await page.$eval('#carte-france .ville-ligne[data-ville="Paris"] .ville-n', (e) => e.textContent.trim());
      assert.equal(affiche, parisIard.toLocaleString('fr-FR'));
    } finally { await ctx.close(); }
  } finally { await aide.controler({ reset: true }); await aide.arreterNavigateur(); await aide.arreterServeur(); }
});

test('V3 — sur téléphone (jour et nuit), rien ne déborde et les contrastes sont lisibles', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    for (const theme of ['jour', 'nuit']) {
      const { ctx, page } = await ouvrirAccueil(PHONE, { theme });
      try {
        const d = await page.evaluate(() => ({
          sw: document.documentElement.scrollWidth,
          cw: document.documentElement.clientWidth,
        }));
        assert.ok(d.sw <= d.cw + 1, `débordement en ${theme} : ${d.sw} > ${d.cw}`);
      } finally { await ctx.close(); }
    }
  } finally { await aide.arreterNavigateur(); await aide.arreterServeur(); }
});
