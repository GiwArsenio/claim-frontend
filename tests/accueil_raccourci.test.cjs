/* ─────────────────────────────────────────────────────────────────────────────
   ACCUEIL RACCOURCI AU TÉLÉPHONE (CLAIM-159, décision du 24/12/2026)

   Au téléphone : trois offres, expertises et types d'employeurs repliés
   derrière un bouton, étapes sur deux colonnes. Au bureau : tout reste affiché
   et aucun de ces boutons n'apparaît.
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const aide = require('./aide-parcours.cjs');

const BUREAU = { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

const TYPES = ['assureur', 'cabinet_conseil', 'mutuelle', 'bancassureur', 'cabinet_recrutement', 'insurtech', 'courtier', 'reassureur'];

async function ouvrir(format, theme) {
  const { ctx, page } = await aide.ouvrirPage(format, { theme });
  // Huit types d'employeurs, quel que soit le jeu d'essai du serveur.
  await page.route('**/stats/published', async (route) => {
    const r = await route.fetch();
    const d = await r.json();
    d.jobs_online = 477;
    d.by_company_type = TYPES.map((type, i) => ({ type, jobs: 80 - i, companies: [{ slug: 'axa', name: 'AXA', jobs: 80 - i }] }));
    await route.fulfill({ response: r, json: d });
  });
  await page.route((u) => u.pathname.endsWith('/api/v1/jobs') && u.searchParams.get('contract') === 'vie', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ data: [], pagination: { total: 0 } }) }));
  await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#liste .oc', { timeout: 20000 });
  await page.waitForSelector('#qr-graphe:not([hidden])', { timeout: 20000 });
  await page.evaluate(() => { const b = document.querySelector('#claim-consentement'); if (b) b.remove(); });
  await page.locator('#pour-debuter').scrollIntoViewIfNeeded();
  await page.waitForSelector('.pd-vide', { timeout: 15000 });
  return { ctx, page };
}

const lire = () => {
  const vus = (s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length);
  const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
  const lum = (c) => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const fond = (el) => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length === 3 || c[3] > 0.9) return c; } return [255, 255, 255]; };
  const ratio = (e) => { const a = lum(rgb(getComputedStyle(e).color)); const b = lum(fond(e)); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
  return {
    offres: vus('#liste .oc').length, total: document.querySelectorAll('#liste .oc').length,
    compte: document.querySelector('#compte-offres').textContent,
    boutons: vus('.deplier').map((e) => e.textContent.trim()), hauteurs: vus('.deplier').map((e) => e.getBoundingClientRect().height),
    lienHaut: vus('#lien-board').length, expertises: vus('.rg-tag').length, types: vus('#qr-graphe li').length,
    colonnes: new Set(vus('.pd-etape').map((e) => Math.round(e.getBoundingClientRect().left))).size,
    details: vus('.pd-detail').length,
    vie: document.querySelector('.pd-vide').textContent.replace(/\s+/g, ' ').trim(),
    pire: Math.min(...vus('.deplier, .pd-vide, .nv-avant').map(ratio)),
    coraux: [...document.querySelectorAll('.deplier, .rg-bouton, #lien-board, #carte-france .lien')].every((e) => {
      const c = getComputedStyle(e); const [r, v, b] = rgb(c.color);
      return r > v && r > b && c.color === c.borderTopColor && c.borderTopStyle === 'solid'; }),
    deborde: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
};

test('Accueil raccourci au téléphone', async (t) => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    for (const theme of ['jour', 'nuit']) {
      await t.test(`téléphone, ${theme}`, async () => {
        const { ctx, page } = await ouvrir(PHONE, theme);
        try {
          let m = await page.evaluate(lire);
          assert.ok(m.total > 3, 'le jeu d\'essai doit avoir plus de trois offres');
          assert.equal(m.offres, 3);
          assert.match(m.compte, /^3 offres récentes/);
          assert.equal(m.lienHaut, 0);
          assert.deepEqual(m.boutons, ['Voir les 477 offres →', 'Préciser une expertise (13)', 'Afficher les 3 autres types']);
          assert.ok(Math.min(...m.hauteurs) >= 44, 'boutons d\'au moins 44 px');
          assert.ok(m.coraux, 'texte et cadre corail (CLAIM-161)');
          assert.equal(m.expertises, 0);
          assert.equal(m.types, 5);
          assert.equal(m.colonnes, 2);
          assert.equal(m.details, 0);
          assert.equal(m.vie, 'Pas d\'offre en ce moment');
          assert.ok(m.pire >= 4.5, `contraste ${m.pire.toFixed(2)}:1`);
          assert.ok(m.deborde <= 1, `débordement de ${m.deborde} px`);

          await page.click('#rg-deplier');
          await page.click('#qr-deplier');
          m = await page.evaluate(lire);
          assert.equal(m.expertises, 13);
          assert.equal(m.types, 8);
          assert.deepEqual(m.boutons.slice(1), ['Masquer les expertises', 'Réduire la liste']);
          assert.equal(await page.getAttribute('#rg-deplier', 'aria-expanded'), 'true');
          await page.click('.rg-choix[data-valeur="ia_data"]');
          await page.click('#rg-deplier');
          assert.equal(await page.textContent('#rg-deplier'), 'Préciser une expertise (11)', 'le nombre suit le métier choisi');
        } finally { await ctx.close(); }
      });
    }

    await t.test('du téléphone au bureau : les cartes cachées s\'affichent, ajustées, et le compte suit', async () => {
      const { ctx, page } = await ouvrir(PHONE, 'jour');
      try {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.waitForTimeout(600);
        const m = await page.evaluate(lire);
        assert.equal(m.offres, m.total);
        assert.match(m.compte, new RegExp(`^${m.total} offres récentes`));
        const lignes = await page.$$eval('#liste .oc .ctags', (l) => l.map((c) =>
          new Set([...c.children].filter((e) => e.getClientRects().length).map((e) => Math.round(e.getBoundingClientRect().top))).size));
        assert.ok(Math.max(...lignes) <= 2, `pastilles sur ${lignes} lignes`);
      } finally { await ctx.close(); }
    });

    await t.test('bureau : tout est affiché, sans bouton', async () => {
      const { ctx, page } = await ouvrir(BUREAU, 'jour');
      try {
        const m = await page.evaluate(lire);
        assert.equal(m.offres, m.total);
        assert.deepEqual(m.boutons, []);
        assert.equal(m.lienHaut, 1);
        assert.ok(m.coraux, 'texte et cadre corail (CLAIM-161)');
        assert.equal(m.expertises, 13);
        assert.equal(m.types, 8);
        assert.equal(m.colonnes, 4);
        assert.equal(m.details, 4);
        assert.equal(m.vie, 'Pas d\'offre en ce moment');
      } finally { await ctx.close(); }
    });
  } finally {
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});
