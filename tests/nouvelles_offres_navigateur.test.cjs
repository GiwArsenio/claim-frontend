/* ─────────────────────────────────────────────────────────────────────────────
   NOUVELLES OFFRES SUR LES 7 DERNIERS JOURS : le bloc dans le navigateur

   Le serveur de test répond à /stats/published avec ou sans `new_jobs_7d`
   (canal de contrôle : `nouvelles7j`). On vérifie :
     • champ absent, ou erreur de l'API : le bloc reste caché, rien n'est écrit ;
     • champ présent : le bloc est entre « Parmi les dernières offres » et
       « Partout en France », avec ses 3 encadrés, sa courbe et sa légende ;
     • aucune requête de plus vers /stats/published ;
     • pas de défilement horizontal à 360, 400 et 1440 px ; aucune erreur console ;
     • jour et nuit : les couleurs viennent des variables du site.
   Les chiffres sont des données de test (serveur simulé), pas du site.
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const aide = require('./aide-parcours.cjs');

const DATES = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'];
const COMPTES = [3, 8, 9, 7, 6, 0, 12];
const CHAMP = {
  days: DATES.map((date, i) => ({ date, count: COMPTES[i] })),
  total: 45, previous_total: 40, average_per_day: 45 / 7, best_day: { date: '2026-12-06', count: 12 },
};

async function ouvrir(format, options) {
  const { ctx, page } = await aide.ouvrirPage(format, options);
  let appels = 0;
  page.on('request', (r) => { if (/\/stats\/published/.test(r.url())) appels++; });
  await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await aide.attendre(page, 1800);
  await page.evaluate(() => { const b = document.querySelector('#claim-consentement'); if (b) b.remove(); });
  return { ctx, page, appels: () => appels };
}

const etat = () => {
  const s = document.getElementById('nouvelles-offres');
  const r = s.getBoundingClientRect();
  return {
    cache: s.hidden || r.height === 0,
    html: document.getElementById('nv-contenu').innerHTML,
    texte: s.innerText,
    debordement: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    ordre: ['dernieres-offres', 'nouvelles-offres', 'carte-france'].map((id) => document.getElementById(id).getBoundingClientRect().top),
    dansReleve: !!document.querySelector('.releve #nouvelles-offres'),
    tuiles: [...document.querySelectorAll('.nv-kpi')].map((k) => k.innerText.replace(/\s+/g, ' ').trim()),
    pastille: (document.querySelector('.nv-delta') || {}).textContent || null,
    points: document.querySelectorAll('.nv-pt').length,
    viewBox: document.querySelector('.nv-svg') && document.querySelector('.nv-svg').getAttribute('viewBox'),
    role: document.querySelector('.nv-svg') && document.querySelector('.nv-svg').getAttribute('role'),
    fondTuile: document.querySelector('.nv-kpi') && getComputedStyle(document.querySelector('.nv-kpi')).backgroundColor,
    fondReleve: document.querySelector('.releve-tuile') && getComputedStyle(document.querySelector('.releve-tuile')).backgroundColor,
  };
};

test('bloc masqué : champ absent, puis erreur de l\'API', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    for (const ordre of [{ reset: true }, { reset: true, statsKO: true }]) {
      await aide.controler(ordre);
      const { ctx, page } = await ouvrir(aide.FORMATS.bureau);
      try {
        const e = await page.evaluate(etat);
        assert.equal(e.cache, true, 'le bloc doit rester caché : ' + JSON.stringify(ordre));
        assert.equal(e.html, '', 'aucun contenu');
        assert.doesNotMatch(e.texte, /Non précisé|erreur|indisponible/i);
        if (!ordre.statsKO) assert.deepEqual(page.erreurs, [], 'aucune erreur console');
      } finally { await ctx.close(); }
    }
  } finally {
    await aide.reinitialiserControle(); await aide.arreterNavigateur(); await aide.arreterServeur();
  }
});

test('bloc affiché : place, contenu, une seule requête, pas de débordement, thèmes', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    await aide.controler({ reset: true, nouvelles7j: CHAMP });
    const formats = [
      ['bureau 1440', aide.FORMATS.bureau],
      ['téléphone 360', { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true }],
      ['téléphone 400', { viewport: { width: 400, height: 800 }, isMobile: true, hasTouch: true }],
    ];
    for (const theme of ['jour', 'nuit']) {
      for (const [nom, format] of formats) {
        const { ctx, page, appels } = await ouvrir(format, { theme });
        try {
          const e = await page.evaluate(etat);
          const ou = `${nom} ${theme}`;
          assert.equal(e.cache, false, ou + ' : le bloc doit être visible');
          assert.ok(e.ordre[0] < e.ordre[1] && e.ordre[1] < e.ordre[2], ou + ' : entre les deux sections');
          assert.equal(e.dansReleve, false);
          assert.deepEqual(e.tuiles, ['45 nouvelles offres', '6 offres par jour, environ', '12 meilleur jour : dim 06/12'], ou);
          assert.equal(e.pastille, '+13 % sur la semaine d\'avant', ou);
          assert.equal(e.points, 7);
          assert.equal(e.role, 'img');
          assert.equal(e.viewBox, nom.startsWith('bureau') ? '0 0 1100 290' : '0 0 380 310', ou + ' : forme du graphique');
          assert.equal(e.debordement, false, ou + ' : pas de défilement horizontal');
          assert.equal(e.fondTuile, e.fondReleve, ou + ' : même fond que les tuiles du Relevé du jour');
          assert.equal(appels(), 1, ou + ' : une seule requête /stats/published');
          assert.deepEqual(page.erreurs, [], ou + ' : aucune erreur console');
        } finally { await ctx.close(); }
      }
    }
  } finally {
    await aide.reinitialiserControle(); await aide.arreterNavigateur(); await aide.arreterServeur();
  }
});

test('l\'étiquette « week-end » ne touche aucun chiffre (sam ou dim au maximum), bureau et téléphone', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    const cas = { 'dim max': [3, 8, 9, 7, 6, 0, 12], 'sam max': [3, 8, 9, 7, 6, 12, 1], 'sam et dim max': [1, 2, 3, 2, 1, 12, 12] };
    for (const [nom, comptes] of Object.entries(cas)) {
      await aide.controler({ reset: true, nouvelles7j: { ...CHAMP, days: DATES.map((date, i) => ({ date, count: comptes[i] })) } });
      for (const [f, format] of [['bureau', aide.FORMATS.bureau], ['téléphone', { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true }]]) {
        const { ctx, page } = await ouvrir(format);
        try {
          const r = await page.evaluate(() => {
            const et = document.querySelector('.nv-we-t').getBoundingClientRect();
            return [...document.querySelectorAll('.nv-val')].map((v) => v.getBoundingClientRect())
              .filter((b) => !(b.right <= et.left || b.left >= et.right || b.bottom <= et.top || b.top >= et.bottom)).length;
          });
          assert.equal(r, 0, `${nom}, ${f} : « week-end » chevauche un chiffre`);
        } finally { await ctx.close(); }
      }
    }
  } finally {
    await aide.reinitialiserControle(); await aide.arreterNavigateur(); await aide.arreterServeur();
  }
});

test('previous_total = 0 : pas de pastille ; total 0 : pas d\'encadré « meilleur jour »', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    await aide.controler({ reset: true, nouvelles7j: { ...CHAMP, previous_total: 0 } });
    let { ctx, page } = await ouvrir(aide.FORMATS.bureau);
    try {
      const e = await page.evaluate(etat);
      assert.equal(e.cache, false);
      assert.equal(e.pastille, null);
    } finally { await ctx.close(); }

    await aide.controler({ reset: true, nouvelles7j: {
      days: DATES.map((date) => ({ date, count: 0 })), total: 0, previous_total: 0, average_per_day: 0, best_day: null } });
    ({ ctx, page } = await ouvrir(aide.FORMATS.bureau));
    try {
      const e = await page.evaluate(etat);
      assert.equal(e.cache, false);
      assert.deepEqual(e.tuiles, ['0 nouvelles offres', '0 offres par jour, environ']);
      assert.doesNotMatch(e.texte, /meilleur jour|NaN|undefined/);
      assert.deepEqual(page.erreurs, []);
    } finally { await ctx.close(); }
  } finally {
    await aide.reinitialiserControle(); await aide.arreterNavigateur(); await aide.arreterServeur();
  }
});
