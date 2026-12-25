/* PIED DE PAGE COMMUN (CLAIM-148) — mesure dans le navigateur.
   Chaque pied a la hauteur, les marges et la couleur de celui de l'accueil,
   au bureau (1280 px) et au téléphone (390 px), et la bulle LinkedIn s'ouvre
   au clic puis se ferme avec Échap. La fiche /offre ne charge aucune police
   web (tests/polices_locales.test.cjs) : sa hauteur peut différer d'un pixel. */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const aide = require('./aide-parcours.cjs');

const PAGES = {
  'a-propos': '/a-propos.html', cgu: '/cgu.html', confidentialite: '/confidentialite.html',
  contact: '/contact.html', stages: '/stage-actuariat', emploi: '/emploi-actuaire', charge: '/charge-etudes-actuarielles', junior: '/actuaire-junior', actuaireParis: '/actuaire-paris', pageObservatoire: '/observatoire', pageEntreprises: '/entreprises', article: '/observatoire/qui-recrute-des-actuaires', mentions: '/mentions-legales.html', entreprises: '/claim-entreprises.html',
  observatoire: '/claim-observatoire.html', offre: '/offre/actuaire-confirme-risques-non-vie',
};

async function mesurer(page, url) {
  await page.goto(url, { waitUntil: 'load' });
  return page.evaluate(() => {
    const f = document.getElementById('ft');
    const cs = getComputedStyle(f);
    return {
      hauteur: f.getBoundingClientRect().height, marge: cs.padding, fond: cs.backgroundColor,
      lien: getComputedStyle(f.querySelector('.ft-links a')).color,
      copie: getComputedStyle(f.querySelector('.ft-copy')).color,
      liens: f.querySelectorAll('.ft-links a').length, linkedin: !!document.getElementById('ft-li'),
    };
  });
}

for (const [mode, largeur] of [['bureau', 1280], ['téléphone', 390]]) {
  test(`CLAIM-148 — pieds identiques à l'accueil (${mode})`, { timeout: 120000 }, async () => {
    await aide.demarrerServeur();
    await aide.demarrerNavigateur();
    const { ctx, page } = await aide.ouvrirPage({ viewport: { width: largeur, height: 800 } });
    const base = aide.BASE;
    try {
      const ref = await mesurer(page, base + '/');
      assert.ok(ref.linkedin && ref.liens === 5, 'pied de l\'accueil complet');
      for (const [nom, chemin] of Object.entries(PAGES)) {
        const m = await mesurer(page, base + chemin);
        assert.ok(Math.abs(m.hauteur - ref.hauteur) <= 1.5, `${nom} : hauteur ${m.hauteur} au lieu de ${ref.hauteur}`);
        for (const k of ['marge', 'fond', 'lien', 'copie', 'liens', 'linkedin']) {
          assert.equal(m[k], ref[k], `${nom} : ${k}`);
        }
        await page.evaluate(() => { const c = document.getElementById('claim-consentement'); if (c) c.remove(); });
        await page.click('#ft-li');
        assert.ok(await page.isVisible('#ft-li-msg'), `${nom} : bulle LinkedIn ouverte au clic`);
        await page.keyboard.press('Escape');
        assert.ok(!(await page.isVisible('#ft-li-msg')), `${nom} : bulle fermée par Échap`);
      }
    } finally {
      await ctx.close();
      await aide.arreterNavigateur();
      await aide.arreterServeur();
    }
  });
}
