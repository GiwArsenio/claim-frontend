/* ─────────────────────────────────────────────────────────────────────────────
   ZONES TACTILES DES PAGES, AU TÉLÉPHONE (CLAIM-73)

   L'audit du 04/12/2026 comptait, sur l'accueil mobile, 26 éléments sur 43 de
   moins de 44 × 44 px. Remesuré le 17/12/2026 (390 × 844, tests/aide-cibles.cjs,
   zone réellement touchable) : accueil 32 sur 72, board 17 sur 40, fiche du
   board ouverte 7 sur 7, fiche /offre/{slug} 6 sur 10.

   La correction agrandit la zone touchable (pseudo-élément invisible, voir
   assets/theme.css « Zones tactiles ») et, sur le board, fait du cadre de
   chaque champ de recherche un <label>. Ce fichier vérifie, sur ces pages :
     1. chaque élément interactif visible offre au moins 44 × 44 px, sauf :
        - un lien au milieu d'une phrase (exception WCAG 2.5.8) ;
        - les chips d'expertise de l'accueil (.rg-tag), limitées par l'écart
          entre leurs rangées : 39 px au moins (33,7 px avant) ;
        - les liens de listes du pied du board (.ft-listes), resserrés à la
          demande du propriétaire le 28/12/2026 : 36 px au moins ;
     2. les éléments de navigation et les boutons attendus sont bien mesurés
        (en-tête, bascule de thème, burger, pied) : un sélecteur qui ne
        trouverait plus rien ne doit pas rendre le test vert ;
     3. aucune zone agrandie ne recouvre le dessin d'un voisin : chaque coin
        visible d'un élément se touche sur l'élément lui-même ;
     4. les zones agrandies ne créent pas de défilement horizontal (320 et
        390 px).

   Chaque page est ouverte sur le serveur de test local, jamais en ligne.
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const aide = require('./aide-parcours.cjs');
const { mesurerCibles, SELECTEUR } = require('./aide-cibles.cjs');

const TEL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const TEL_320 = { viewport: { width: 320, height: 700 }, isMobile: true, hasTouch: true };
const FICHE = '/offre/actuaire-confirme-risques-non-vie';

/* Page, action après chargement, éléments qui doivent figurer dans la mesure. */
const PAGES = [
  { url: '/index.html', attendus: ['a.logo', 'button.bascule-theme', 'button#btn-burger', 'a.ft-logo', 'a.lien', 'button.rg-choix'] },
  { url: '/job-board.html', attendus: ['a.logo', 'button.bascule-theme', 'button#btn-burger', 'input#q-input', 'button.filtre-entree', 'a.ft-logo'] },
  { url: '/job-board.html', ouvrirFiche: true, attendus: ['button.btn-back', 'a.bap', 'button.bsh'] },
  { url: FICHE, attendus: ['a.logo', 'button.bascule-theme', 'button#btn-burger', 'a#retour-offre', 'a.bap', 'button.bsh', 'a.ft-logo'] },
];

async function ouvrir(format, p) {
  const { ctx, page } = await aide.ouvrirPage(format);
  await page.goto(aide.BASE + p.url, { waitUntil: 'domcontentloaded' });
  await aide.attendre(page, 1500);
  await page.evaluate(() => { const b = document.querySelector('#claim-consentement'); if (b) b.remove(); });
  // Accueil au téléphone : les expertises sont repliées (CLAIM-159), on les ouvre pour les mesurer.
  if (await page.locator('#rg-deplier').isVisible()) await page.click('#rg-deplier');
  if (p.ouvrirFiche) {
    await page.click('.jc');
    await aide.attendre(page, 1200);
  }
  return { ctx, page };
}

/* Un coin visible d'un élément touché par un AUTRE élément interactif : une
   zone agrandie déborde sur le dessin d'un voisin. */
async function coinsVoles(page) {
  return page.evaluate((SEL) => {
    const vol = [];
    for (const el of document.querySelectorAll(SEL)) {
      if (el.closest('[hidden], #burger-menu:not(.open)') || el.getAttribute('tabindex') === '-1') continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      let r = el.getBoundingClientRect();
      if (r.width < 6 || r.height < 6) continue;
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      r = el.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      if (r.left < 0 || r.right > vw) continue;
      const cible = el.closest('.jc') && el.matches('a.ctitle') ? el.closest('.jc')
        : (el.matches('input') && el.closest('label')) || el;
      for (const [x, y] of [[r.left + 2, r.top + 2], [r.right - 2, r.top + 2], [r.left + 2, r.bottom - 2], [r.right - 2, r.bottom - 2]]) {
        const t = document.elementFromPoint(x, y);
        if (!t || t === cible || cible.contains(t)) continue;
        /* Seul un autre élément interactif compte comme voleur. */
        const voleur = t.closest(SEL);
        if (!voleur || voleur === el || el.contains(voleur) || voleur.contains(el)) continue;
        /* Le point est dans le DESSIN du voisin (barre collée, barre fixe
           du bas…) : c'est une superposition de mise en page, pas une zone
           agrandie. On ne garde que le cas où c'est la zone invisible du
           voisin, hors de sa boîte, qui couvre l'élément. */
        const v = voleur.getBoundingClientRect();
        if (x >= v.left && x <= v.right && y >= v.top && y <= v.bottom) continue;
        {
          vol.push(`${el.tagName.toLowerCase()}.${el.className} recouvert par ${voleur.tagName.toLowerCase()}.${voleur.className} « ${(voleur.textContent || '').trim().slice(0, 20)} »`);
          break;
        }
      }
    }
    window.scrollTo(0, 0);
    return vol;
  }, SELECTEUR);
}

test('CLAIM-73 — au téléphone, les éléments interactifs offrent 44 × 44 px touchables', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    for (const p of PAGES) {
      const ou = p.url + (p.ouvrirFiche ? ' (fiche ouverte)' : '');
      const { ctx, page } = await ouvrir(TEL, p);
      try {
        const mesures = await mesurerCibles(page);
        assert.ok(mesures.length >= p.attendus.length, `${ou} : ${mesures.length} éléments mesurés seulement`);

        /* 2. Les éléments attendus sont bien dans la mesure. */
        const presents = await page.evaluate((liste) => liste.filter((s) => {
          const el = [...document.querySelectorAll(s)].find((e) => e.getClientRects().length > 0);
          return !!el;
        }), p.attendus);
        assert.deepEqual(presents, p.attendus, `${ou} : éléments attendus introuvables`);
        for (const s of p.attendus) {
          const tag = s.split(/[.#]/)[0];
          const classeOuId = s.slice(tag.length);
          const trouve = mesures.some((m) => m.nom.startsWith(tag) && m.nom.includes(classeOuId));
          assert.ok(trouve, `${ou} : ${s} n'a pas été mesuré`);
        }

        /* 1. 44 × 44 px, hors exceptions documentées. */
        const listesPied = await page.locator('.ft-listes a').evaluateAll((l) => l.map((a) => a.textContent.trim()));
        const fautes = mesures.filter((m) => {
          if (m.exception) return false;
          const minH = m.nom.includes('.rg-tag') ? 39 : (m.nom === 'a' && listesPied.includes(m.txt)) ? 36 : 44;
          return m.w < 44 || m.h < minH;
        });
        assert.deepEqual(fautes.map((m) => `${m.nom} « ${m.txt} » ${m.w}×${m.h}`), [],
          `${ou} : éléments sous la taille minimale`);

        /* 3. Aucune zone agrandie ne recouvre un voisin. */
        assert.deepEqual(await coinsVoles(page), [], `${ou} : une zone agrandie recouvre un voisin`);
      } finally {
        await ctx.close();
      }
    }
  } finally {
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});

test('CLAIM-73 — les zones agrandies ne créent pas de défilement horizontal', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    for (const format of [TEL, TEL_320]) {
      for (const p of PAGES.filter((x) => !x.ouvrirFiche)) {
        const { ctx, page } = await ouvrir(format, p);
        try {
          const d = await page.evaluate(() => ({
            sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
          }));
          assert.ok(d.sw <= d.cw + 1, `${p.url} à ${format.viewport.width} px : la page déborde (${d.sw} > ${d.cw})`);
        } finally {
          await ctx.close();
        }
      }
    }
  } finally {
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});
