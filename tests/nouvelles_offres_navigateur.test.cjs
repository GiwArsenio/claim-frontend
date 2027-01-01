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
    sousTitre: (s.querySelector('.tete p') || {}).textContent || null,
    debordement: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    ordre: ['dernieres-offres', 'nouvelles-offres', 'carte-france'].map((id) => document.getElementById(id).getBoundingClientRect().top),
    dansReleve: !!document.querySelector('.releve #nouvelles-offres'),
    tuiles: [...document.querySelectorAll('.nv-kpi')].map((k) => k.innerText.replace(/\s+/g, ' ').trim()),
    // Le bouton : en haut à droite au bureau, en bas au téléphone, comme « Voir toutes les offres » (CLAIM-209).
    boutons: [...s.querySelectorAll('a')].filter((a) => a.getClientRects().length).map((a) => {
      const modele = [...document.querySelectorAll('#lien-board, #toutes-offres')].find((m) => m.getClientRects().length);
      const style = (x) => { const c = getComputedStyle(x); return [c.color, c.backgroundColor, c.borderTopColor, c.borderTopLeftRadius, c.fontSize, c.fontWeight, c.minHeight].join('|'); };
      const b = a.getBoundingClientRect();
      const nv = document.getElementById('nv-contenu').getBoundingClientRect();
      return { texte: a.textContent.trim(), href: a.getAttribute('href'), pareil: style(a) === style(modele),
        place: b.bottom <= nv.top + 1 ? 'haut' : 'bas', droite: Math.abs(b.right - nv.right) <= 1.5 };
    }),
    avant: (document.querySelector('.nv-avant') || {}).textContent || null,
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
          assert.equal(e.sousTitre, 'Voici ce qui est arrivé pour vous cette semaine.', ou + ' : sous-titre exact');
          assert.deepEqual(e.tuiles, ['45 nouvelles offres', '6 offres par jour en moyenne, environ', '12 meilleur jour : dim 06/12'], ou);
          assert.equal(e.avant, 'Semaine d\'avant : 40 offres.', ou);
          assert.equal(e.points, 7);
          assert.deepEqual(e.boutons, [{ texte: 'Voir toutes les offres de la semaine →', href: '/job-board.html?jours=7', pareil: true,
            place: nom.startsWith('bureau') ? 'haut' : 'bas', droite: true }], ou + ' : un seul bouton');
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

test('couleurs : week-end nettement distinct de « en dessous de la moyenne », jour et nuit, bande = pastille', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    await aide.controler({ reset: true, nouvelles7j: CHAMP });
    for (const theme of ['jour', 'nuit']) {
      for (const format of [aide.FORMATS.bureau, { viewport: { width: 400, height: 800 }, isMobile: true, hasTouch: true }]) {
        const { ctx, page } = await ouvrir(format, { theme });
        try {
          const c = await page.evaluate(() => {
            const rgb = (css) => { const k = document.createElement('canvas').getContext('2d'); k.fillStyle = '#000'; k.fillStyle = css;
              k.fillRect(0, 0, 1, 1); return [...k.getImageData(0, 0, 1, 1).data].slice(0, 3); };
            const bande = document.querySelector('.nv-we'); const cs = getComputedStyle(bande);
            const a = Number(cs.fillOpacity); const f = rgb(cs.fill);
            const sur = rgb(getComputedStyle(document.documentElement).getPropertyValue('--surface').trim());
            const bandeRendue = f.map((v, i) => Math.round(v * a + sur[i] * (1 - a)));
            const pastille = (cl) => rgb(getComputedStyle(document.querySelector(cl)).backgroundColor);
            const lum = (q) => { const [r, g, b] = q.map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
              return .2126 * r + .7152 * g + .0722 * b; };
            const texte = rgb(getComputedStyle(document.querySelector('.nv-we-t')).fill);
            return { sur, bandeRendue, we: pastille('.nv-l-we'), bas: pastille('.nv-l-bas'), texte,
              lum: { bande: lum(bandeRendue), bas: lum(pastille('.nv-l-bas')), texte: lum(texte), sur: lum(sur) },
              teinteBas: pastille('.nv-l-bas') };
          });
          const ou = theme + ' ' + format.viewport.width;
          const ecart = (p, q) => Math.max(...p.map((v, i) => Math.abs(v - q[i])));
          assert.ok(ecart(c.we, c.bandeRendue) <= 3, ou + ' : la pastille doit correspondre à la bande ' + JSON.stringify(c));
          assert.ok(ecart(c.we, c.bas) >= 14, ou + ' : week-end et « en dessous » trop proches ' + JSON.stringify(c));
          const rapport = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
          assert.ok(rapport(c.lum.bande, c.lum.bas) >= 1.12, ou + ' : contraste bande / « en dessous » ' + rapport(c.lum.bande, c.lum.bas));
          assert.ok(rapport(c.lum.texte, c.lum.bande) >= 4.5, ou + ' : « week-end » illisible ' + rapport(c.lum.texte, c.lum.bande));
          /* gris neutre : la bande n'est pas teal (le vert/bleu ne dépasse pas le rouge de plus de 20) */
          assert.ok(Math.max(...c.we) - Math.min(...c.we) <= 40, ou + ' : teinte neutre ' + JSON.stringify(c.we));
        } finally { await ctx.close(); }
      }
    }
  } finally {
    await aide.reinitialiserControle(); await aide.arreterNavigateur(); await aide.arreterServeur();
  }
});

test('previous_total = 0 : pas de phrase « Semaine d\'avant » ; total 0 : pas d\'encadré « meilleur jour »', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    await aide.controler({ reset: true, nouvelles7j: { ...CHAMP, previous_total: 0 } });
    let { ctx, page } = await ouvrir(aide.FORMATS.bureau);
    try {
      const e = await page.evaluate(etat);
      assert.equal(e.cache, false);
      assert.equal(e.avant, null);
    } finally { await ctx.close(); }

    await aide.controler({ reset: true, nouvelles7j: {
      days: DATES.map((date) => ({ date, count: 0 })), total: 0, previous_total: 0, average_per_day: 0, best_day: null } });
    ({ ctx, page } = await ouvrir(aide.FORMATS.bureau));
    try {
      const e = await page.evaluate(etat);
      assert.equal(e.cache, false);
      assert.deepEqual(e.tuiles, ['0 nouvelles offres', '0 offres par jour en moyenne, environ']);
      assert.doesNotMatch(e.texte, /meilleur jour|NaN|undefined/);
      assert.deepEqual(page.erreurs, []);
    } finally { await ctx.close(); }
  } finally {
    await aide.reinitialiserControle(); await aide.arreterNavigateur(); await aide.arreterServeur();
  }
});

/* ── Géométrie : bande « week-end » dans le cadre, étiquettes de valeur à distance du point ── */
const TEL = (w) => ({ viewport: { width: w, height: 800 }, isMobile: true, hasTouch: true });
const geometrie = () => {
  const svg = document.querySelector('.nv-svg').getBoundingClientRect();
  const bandes = [...document.querySelectorAll('.nv-we')].map((b) => b.getBoundingClientRect());
  const bande = { left: Math.min(...bandes.map((b) => b.left)), right: Math.max(...bandes.map((b) => b.right)) };
  const axe = document.querySelector('.nv-axe').getBoundingClientRect();
  const pts = [...document.querySelectorAll('.nv-pt')].map((p) => p.getBoundingClientRect());
  const vals = [...document.querySelectorAll('.nv-val')].map((v) => v.getBoundingClientRect());
  const bbox = [...document.querySelectorAll('.nv-val')].map((v) => v.getBBox());
  const echelle = svg.width / document.querySelector('.nv-svg').viewBox.baseVal.width;
  return {
    gauche: bande.left - svg.left, droite: svg.right - bande.right, echelle, nbBandes: bandes.length,
    largeurs: bandes.map((b) => b.width), largeurSvg: svg.width,
    /* écart vertical entre le bas du chiffre (ligne d'écriture, sans l'espace des jambages) et le haut du point */
    ecarts: vals.map((v, i) => (pts[i].top - (v.bottom - 0.2 * parseFloat(getComputedStyle(document.querySelectorAll('.nv-val')[i]).fontSize)))),
  };
};

test('géométrie : la bande « week-end » reste dans le cadre (360, 390, 400, 1440 ; jour et nuit ; dernier jour variable)', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    /* dimanche en dernier : marges égales ; lundi 7 déc. en dernier : bande sam/dim seulement ; sam. en dernier : deux bandes */
    const series = {
      'finit dimanche': { dates: DATES, comptes: [14, 20, 13, 19, 22, 3, 0] },
      'finit lundi': { dates: ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07'], comptes: [4, 5, 6, 7, 2, 1, 5] },
      'finit samedi': { dates: ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'], comptes: [4, 5, 6, 7, 2, 1, 5] },
    };
    for (const [nom, s] of Object.entries(series)) {
      await aide.controler({ reset: true, nouvelles7j: { ...CHAMP, days: s.dates.map((date, i) => ({ date, count: s.comptes[i] })) } });
      for (const theme of ['jour', 'nuit']) {
        for (const [w, format] of [[360, TEL(360)], [390, TEL(390)], [400, TEL(400)], [1440, aide.FORMATS.bureau]]) {
          const { ctx, page } = await ouvrir(format, { theme });
          try {
            const g = await page.evaluate(geometrie);
            const ou = `${nom} ${theme} ${w}`;
            assert.ok(g.gauche >= 1 * g.echelle - 0.01, ou + ' : bande trop près du bord gauche ' + g.gauche);
            assert.ok(g.droite >= 1 * g.echelle - 0.01, ou + ' : bande coupée / trop près du bord droit ' + g.droite);
            if (nom === 'finit dimanche') assert.ok(Math.abs(g.droite - 2 * g.echelle) < 0.6, ou + ` : marge droite ${g.droite}`);
            /* dimanche en premier et samedi en dernier : deux bandes d'un jour chacune, l'une au bord
               gauche, l'autre au bord droit, marges égales — jamais une seule bande sur toute la semaine
               (corrigé le 20/12/2026). */
            if (nom === 'finit samedi') {
              assert.equal(g.nbBandes, 2, ou + ' : deux bandes');
              assert.ok(g.largeurs.every((x) => x < g.largeurSvg / 4), ou + ` : chaque bande couvre un jour (${g.largeurs})`);
              assert.ok(Math.abs(g.gauche - g.droite) < 0.6, ou + ` : marges inégales ${g.gauche} / ${g.droite}`);
            }
            if (nom === 'finit lundi') {
              const l = await page.evaluate(() => { const b = document.querySelector('.nv-we').getBoundingClientRect();
                const p = [...document.querySelectorAll('.nv-pt')].map((q) => q.getBoundingClientRect());
                return { b: [b.left, b.right], p: p.map((q) => (q.left + q.right) / 2) }; });
              const pas = l.p[1] - l.p[0];
              const iSam = nom === 'finit lundi' ? 4 : 5, iFin = nom === 'finit lundi' ? 5 : 6;
              assert.ok(l.b[0] > l.p[iSam - 1] + pas * 0.4 - 0.5 && l.b[0] < l.p[iSam] - pas * 0.4 + 0.5, ou + ' : début de bande');
              assert.ok(l.b[1] > l.p[iFin] + pas * 0.4 - 0.5 && l.b[1] < l.p[iFin] + pas * 0.6 + 0.5 , ou + ' : fin de bande');
            }
          } finally { await ctx.close(); }
        }
      }
    }
  } finally {
    await aide.reinitialiserControle(); await aide.arreterNavigateur(); await aide.arreterServeur();
  }
});

test('géométrie : chaque chiffre reste à distance de son point et de la ligne de base (dont la valeur 0)', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    const cas = { 'finit dimanche à 0': [14, 20, 13, 19, 22, 3, 0], '0 au milieu': [5, 0, 7, 0, 9, 2, 6], 'dimanche max': [3, 8, 9, 7, 6, 0, 12], 'samedi et dimanche à 0': [3, 8, 9, 7, 6, 0, 0], 'tout à 0 sauf un': [0, 0, 1, 0, 0, 0, 0] };
    for (const [nom, comptes] of Object.entries(cas)) {
      await aide.controler({ reset: true, nouvelles7j: { ...CHAMP, days: DATES.map((date, i) => ({ date, count: comptes[i] })) } });
      for (const theme of ['jour', 'nuit']) {
        for (const [w, format] of [[360, TEL(360)], [390, TEL(390)], [400, TEL(400)], [1440, aide.FORMATS.bureau]]) {
          const { ctx, page } = await ouvrir(format, { theme });
          try {
            const g = await page.evaluate(geometrie);
            g.ecarts.forEach((e, i) => assert.ok(e >= 6 * g.echelle - 0.01,
              `${nom} ${theme} ${w} : le chiffre ${comptes[i]} (jour ${i}) est à ${e.toFixed(1)} px de son point (minimum ${(6 * g.echelle).toFixed(1)})`));
            const r = await page.evaluate(() => {
              const et = document.querySelector('.nv-we-t').getBoundingClientRect();
              return [...document.querySelectorAll('.nv-val')].map((v) => v.getBoundingClientRect())
                .filter((b) => !(b.right <= et.left || b.left >= et.right || b.bottom <= et.top || b.top >= et.bottom)).length;
            });
            assert.equal(r, 0, `${nom} ${theme} ${w} : « week-end » chevauche un chiffre`);
          } finally { await ctx.close(); }
        }
      }
    }
  } finally {
    await aide.reinitialiserControle(); await aide.arreterNavigateur(); await aide.arreterServeur();
  }
});
