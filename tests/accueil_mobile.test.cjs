/* ─────────────────────────────────────────────────────────────────────────────
   L'ACCUEIL SUR TELEPHONE

   Deux défauts signalés le 16 novembre :
     • les titres des cartes n'étaient pas découpés sur deux lignes — un
       titre de poste était coupé net au milieu de son premier mot utile ;
     • la rangée de filtres montrait les cinq critères du bureau, alors que
       le board a une rangée de trois.

   Ce fichier tient les deux. Il vérifie aussi le chemin : le bouton
   « Filtres » doit ouvrir le board avec son panneau déjà ouvert, sinon il
   ne mène à rien de plus que les deux listes.
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const aide = require('./aide-parcours.cjs');

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

/** Ouvre l'accueil sur téléphone, consentement retiré. */
async function ouvrirAccueil(page) {
  await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.oc .ctitle', { timeout: 20000 });
  await aide.attendre(page, 1800);
  await page.evaluate(() => {
    const b = document.querySelector('#claim-consentement');
    if (b) b.remove();
  });
}

test('M10 — au téléphone, l\'accueil n\'a ni filtres ni barre de recherche, mais un bouton d\'appel', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();

  try {
    const { ctx, page } = await aide.ouvrirPage(PHONE);
    try {
      await ouvrirAccueil(page);

      /* Décision du propriétaire, 11/12/2026 : plus de filtres sur l'accueil
         au téléphone. Ils restent sur le board (et sur l'accueil au bureau). */
      const releve = await page.evaluate(() => ({
        entrees: [...document.querySelectorAll('.hero .filtre-entree')]
          .filter((e) => e.getClientRects().length > 0).length,
        /* Plus de barre de recherche : un bouton d'appel vers les offres. */
        recherche: !!document.querySelector('.cta-offres') && document.querySelector('.cta-offres').getClientRects().length > 0
          && document.querySelector('.hero .sbar').getClientRects().length === 0,
        deborde: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      }));
      assert.equal(releve.entrees, 0, `l'accueil montre ${releve.entrees} entrée(s) de filtre au téléphone`);
      assert.ok(releve.recherche, 'le bouton d\'appel manque, ou la barre de recherche est encore là');
      assert.equal(releve.deborde, false, 'la page déborde horizontalement');
    } finally {
      await ctx.close();
    }
  } finally {
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});

test('M11 — les titres des cartes de l\'accueil tiennent sur deux lignes', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();

  try {
    const { ctx, page } = await aide.ouvrirPage(PHONE);
    try {
      await ouvrirAccueil(page);

      const titres = await page.evaluate(() => [...document.querySelectorAll('.oc .ctitle')].map((t) => {
        const s = getComputedStyle(t);
        const lh = parseFloat(s.lineHeight) || 18;
        return {
          texte: t.textContent.trim().slice(0, 40),
          lignes: Math.round(t.getBoundingClientRect().height / lh),
          clamp: s.webkitLineClamp,
        };
      }));

      assert.ok(titres.length >= 3, 'aucune carte à mesurer');

      for (const t of titres) {
        assert.equal(t.clamp, '2',
          `« ${t.texte} » n'est pas découpé sur deux lignes (clamp: ${t.clamp})`);
        assert.ok(t.lignes <= 2,
          `« ${t.texte} » occupe ${t.lignes} lignes au lieu de deux au plus`);
      }

      /* Au moins un titre doit réellement utiliser la seconde ligne : sinon
         le test passerait même avec une seule ligne autorisée. */
      assert.ok(titres.some((t) => t.lignes === 2),
        'aucun titre n\'utilise la deuxième ligne — la règle ne s\'applique pas');
    } finally {
      await ctx.close();
    }
  } finally {
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});

test('M12 — le lien board#filtres ouvre le panneau déjà ouvert', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();

  try {
    const { ctx, page } = await aide.ouvrirPage(PHONE);
    try {
      /* L'accueil n'a plus de bouton « Filtres » au téléphone (11/12/2026) :
         l'ancre #filtres reste valable pour les liens existants. */
      await page.goto(aide.BASE + '/job-board.html#filtres', { waitUntil: 'domcontentloaded' });
      await aide.attendre(page, 2200);
      const releve = await page.evaluate(() => {
        const panneau = document.querySelector('#filtres-panneau');
        return {
          chemin: location.pathname,
          ancre: location.hash,
          ouvert: panneau ? panneau.classList.contains('ouvert') : false,
          /* Le board a change trois fois de controle de filtre aujourd'hui.
             Ce qu'on veut savoir reste stable : le panneau montre ses
             groupes de filtres. On compte les groupes, pas la balise. */
          champs: panneau
            ? [...panneau.querySelectorAll('.fp-groupe, .msel, select')]
              .filter((s) => s.getClientRects().length > 0).length
            : 0,
        };
      });

      assert.match(releve.chemin, /job-board\.html$/, `la page n'est pas le board : ${releve.chemin}`);
      assert.equal(releve.ouvert, true, 'le panneau du board ne s\'est pas ouvert');
      assert.ok(releve.champs >= 4,
        `le panneau n'affiche que ${releve.champs} champ(s) — il n'est pas vraiment ouvert`);
    } finally {
      await ctx.close();
    }
  } finally {
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});
