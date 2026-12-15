/* ─────────────────────────────────────────────────────────────────────────────
   ACCUEIL — « PAR MÉTIER ET PAR PROFIL » (CLAIM-130, 15/12/2026)

   Décidée par le propriétaire sur maquette : des raccourcis vers la page des
   offres déjà filtrée, en trois groupes (Métier, Business, Profil). Ce fichier
   tient :
     • la place de la section (juste avant « Partout en France ») ;
     • les huit liens, dans l'ordre, avec les filtres exacts de job-board.html ;
     • le nombre d'offres de chaque lien, lu sur l'API (le même que celui que
       l'API répond pour ce filtre), et « — » quand l'API tombe ;
     • trois colonnes au bureau, une sur téléphone ;
     • le contraste du texte (≥ 4,5:1) de jour comme de nuit, sans débordement.
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const aide = require('./aide-parcours.cjs');

const BUREAU = { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

const GROUPES = ['Métier', 'Business', 'Profil'];
const LIENS = [
  ['Actuariat', '/job-board.html?specialite=actuariat', 'specialty=actuariat'],
  ['IA / Data', '/job-board.html?specialite=ia_data', 'specialty=ia_data'],
  ['IARD', '/job-board.html?branche=IARD', 'branche=IARD'],
  ['Santé-Prévoyance', '/job-board.html?branche=Sant%C3%A9-Pr%C3%A9voyance', 'branche=Sant%C3%A9-Pr%C3%A9voyance'],
  ['Épargne-Retraite-Vie', '/job-board.html?branche=%C3%89pargne-Retraite-Vie', 'branche=%C3%89pargne-Retraite-Vie'],
  ['Stages et alternances', '/job-board.html?contrat=stage,alternance', 'contract=stage,alternance'],
  ['Débuter (0 à 3 ans)', '/job-board.html?experience=junior', 'experience=junior'],
  ['Postes de management', '/job-board.html?experience=lead', 'experience=lead'],
];

function mesurer() {
  const section = document.querySelector('#acces-metiers');
  if (!section) return null;
  const norm = (t) => t.replace(/\s+/g, ' ').trim();
  const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const fond = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const c = rgb(getComputedStyle(e).backgroundColor);
      if (c.length === 3 || (c.length === 4 && c[3] > 0.9)) return c.slice(0, 3);
    }
    return [255, 255, 255];
  };
  const ratio = (el) => {
    const a = lum(rgb(getComputedStyle(el).color).slice(0, 3)); const b = lum(fond(el));
    return +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2);
  };
  const liens = [...section.querySelectorAll('a.acces-lien')];
  const groupes = [...section.querySelectorAll('.acces-groupe')].map((g) => g.getBoundingClientRect());
  return {
    suivante: section.nextElementSibling ? section.nextElementSibling.id : null,
    titre: norm(section.querySelector('h2').textContent),
    groupes: [...section.querySelectorAll('.acces-groupe h3')].map((h) => norm(h.textContent)),
    liens: liens.map((a) => [norm(a.querySelector('.acces-nom').textContent), a.getAttribute('href'), a.dataset.api]),
    comptes: liens.map((a) => norm(a.querySelector('.acces-compte').textContent)),
    positions: groupes.map((r) => ({ haut: Math.round(r.top), gauche: Math.round(r.left) })),
    contrastes: {
      h2: ratio(section.querySelector('h2')),
      sousTitre: ratio(section.querySelector('.tete p')),
      groupe: Math.min(...[...section.querySelectorAll('.acces-groupe h3')].map(ratio)),
      nom: Math.min(...[...section.querySelectorAll('.acces-nom')].map(ratio)),
      compte: Math.min(...[...section.querySelectorAll('.acces-compte')].map(ratio)),
    },
    deborde: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  };
}

const texteCompte = (n) => `${n.toLocaleString('fr-FR')} offre${n > 1 ? 's' : ''}`;

for (const [nom, format] of [['bureau 1440 px', BUREAU], ['téléphone 390 px', PHONE]]) {
  for (const theme of ['jour', 'nuit']) {
    test(`Par métier et par profil — ${nom}, ${theme} : place, liens, nombres, lisibilité`, async () => {
      await aide.demarrerServeur();
      await aide.demarrerNavigateur();
      try {
        await aide.controler({ reset: true });
        /* Le nombre attendu est celui que l'API (simulée) répond pour le même filtre. */
        const attendus = [];
        for (const [, , api] of LIENS) {
          const r = await fetch(`${aide.BASE}/api/v1/jobs?limit=1&per_page=1&page=1&${api}`);
          attendus.push(texteCompte((await r.json()).pagination.total));
        }
        const { ctx, page } = await aide.ouvrirPage(format, { theme });
        try {
          await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
          await page.waitForSelector('#acces-metiers');
          await page.waitForFunction(() => !document.querySelector('#acces-metiers .acces-compte.attente'), null, { timeout: 15000 });
          await page.evaluate(() => { const b = document.querySelector('#claim-consentement'); if (b) b.remove(); });

          const m = await page.evaluate(mesurer);
          assert.ok(m, 'la section #acces-metiers est introuvable');
          assert.equal(m.suivante, 'carte-france', 'la section précède « Partout en France »');
          assert.equal(m.titre, 'Par métier et par profil');
          assert.deepEqual(m.groupes, GROUPES);
          assert.deepEqual(m.liens, LIENS);
          assert.deepEqual(m.comptes, attendus, 'chaque lien affiche le nombre répondu par l\'API');

          const [a, b, c] = m.positions;
          if (format === BUREAU) assert.ok(a.haut === b.haut && b.haut === c.haut && a.gauche < b.gauche && b.gauche < c.gauche, `trois colonnes attendues : ${JSON.stringify(m.positions)}`);
          else assert.ok(a.gauche === b.gauche && b.gauche === c.gauche && a.haut < b.haut && b.haut < c.haut, `une colonne attendue : ${JSON.stringify(m.positions)}`);

          for (const [cle, v] of Object.entries(m.contrastes)) {
            assert.ok(v >= 4.5, `contraste « ${cle} » ${v}:1 sous 4,5:1 (${theme})`);
          }
          assert.equal(m.deborde, false, 'la page déborde horizontalement');
        } finally {
          await ctx.close();
        }
      } finally {
        await aide.arreterNavigateur();
        await aide.arreterServeur();
      }
    });
  }
}

test('Par métier et par profil — API en panne : « — » reste, aucun faux chiffre, les liens marchent', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    await aide.controler({ reset: true, pannes: ['/jobs'] });
    const { ctx, page } = await aide.ouvrirPage(BUREAU);
    try {
      await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#acces-metiers');
      await aide.attendre(page, 1500);
      const comptes = await page.$$eval('#acces-metiers .acces-compte', (els) => els.map((e) => e.textContent.trim()));
      assert.deepEqual(comptes, LIENS.map(() => '—'));
      const hrefs = await page.$$eval('#acces-metiers a.acces-lien', (els) => els.map((e) => e.getAttribute('href')));
      assert.deepEqual(hrefs, LIENS.map((l) => l[1]));
    } finally {
      await ctx.close();
    }
  } finally {
    await aide.controler({ reset: true });
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});
