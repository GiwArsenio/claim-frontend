/* ─────────────────────────────────────────────────────────────────────────────
   NOUVELLES OFFRES SUR LES 7 DERNIERS JOURS : le calcul (sans navigateur)

   Tient les promesses de assets/nouvelles-offres.js :
     A. champ absent, mal formé ou erreur : rien à afficher (null), le bloc reste caché ;
     B. jours et dates calculés depuis « AAAA-MM-JJ », quel que soit le fuseau du processus ;
     C. week-end repéré d'après le nom du jour ;
     D. moyenne arrondie dans l'encadré, ligne pointillée à la vraie moyenne ;
     E. phrase « Semaine d'avant » absente si previous_total vaut 0 ;
     F. total 0 : pas de « meilleur jour » inventé ;
     G. index.html : le bloc est caché au départ, pas de 2e requête, aucun chiffre en dur.
   Les chiffres ci-dessous sont des données de test, pas du code de production.
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');

const racine = path.join(__dirname, '..');
const NO = require('../assets/nouvelles-offres.js');

const DATES = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'];
function champ(comptes, extra = {}) {
  const total = comptes.reduce((a, b) => a + b, 0);
  const max = Math.max(...comptes);
  const i = comptes.indexOf(max);
  return {
    new_jobs_7d: {
      days: DATES.map((date, k) => ({ date, count: comptes[k] })),
      total, previous_total: 10, average_per_day: total / 7,
      best_day: max > 0 ? { date: DATES[i], count: max } : null,
      ...extra,
    },
  };
}

test('A — champ absent, mal formé ou nul : aucun modèle', () => {
  for (const d of [undefined, null, {}, { new_jobs_7d: null }, { new_jobs_7d: {} },
    { new_jobs_7d: { days: [] } }, { jobs_online: 5 }, 'x',
    champ([1, 2, 3, 4, 5, 6, 7]).new_jobs_7d,
    { new_jobs_7d: { days: DATES.slice(0, 6).map((date) => ({ date, count: 1 })) } },
    { new_jobs_7d: { days: DATES.map((date) => ({ date, count: 'x' })) } },
    { new_jobs_7d: { days: DATES.map((date) => ({ date: '30/11', count: 1 })) } },
    { new_jobs_7d: { days: DATES.map((date) => ({ date: '2026-02-31', count: 1 })) } },
    { new_jobs_7d: { days: DATES.map((date) => ({ date, count: -1 })) } }]) {
    assert.equal(NO.preparer(d), null, JSON.stringify(d));
  }
  assert.notEqual(NO.preparer(champ([1, 2, 3, 4, 5, 6, 7])), null, 'le cas valide doit passer');
});

test('B — jours et dates calculés depuis la date, pas depuis le fuseau', () => {
  const attendu = 'lun 30/11, mar 01/12, mer 02/12, jeu 03/12, ven 04/12, sam 05/12, dim 06/12';
  const lire = () => NO.preparer(champ([1, 2, 3, 4, 5, 6, 7])).jours.map((j) => j.nom + ' ' + j.court).join(', ');
  assert.equal(lire(), attendu);
  /* Même résultat dans des fuseaux extrêmes. */
  const code = `process.stdout.write(require(${JSON.stringify(path.join(racine, 'assets/nouvelles-offres.js'))})`
    + `.preparer({new_jobs_7d:{days:${JSON.stringify(DATES.map((date) => ({ date, count: 1 })))}}}).jours.map(j=>j.nom+' '+j.court).join(', '))`;
  for (const tz of ['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'America/Los_Angeles', 'Europe/Paris']) {
    const r = spawnSync(process.execPath, ['-e', code], { env: { ...process.env, TZ: tz }, encoding: 'utf8' });
    assert.equal(r.stdout, attendu, 'fuseau ' + tz);
  }
  /* Passage à l'heure d'été : le jour de semaine suit toujours le calendrier. */
  assert.equal(NO.lireDate('2026-03-29').nom, 'dim');
  assert.equal(NO.lireDate('2026-10-25').nom, 'dim');
});

test('C — le week-end se repère au nom du jour', () => {
  const m = NO.preparer(champ([1, 2, 3, 4, 5, 6, 7]));
  assert.deepEqual(m.jours.map((j) => j.weekend), [false, false, false, false, false, true, true]);
  /* Fenêtre décalée : mer → mar, le week-end est aux positions 3 et 4. */
  const d = ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'];
  const m2 = NO.preparer({ new_jobs_7d: { days: d.map((date) => ({ date, count: 1 })) } });
  assert.deepEqual(m2.jours.map((j) => j.weekend), [false, false, false, true, true, false, false]);
  const html = NO.rendre(m2, false);
  assert.match(html, /week-end/);
  assert.doesNotMatch(NO.rendre(NO.preparer({ new_jobs_7d: { days: ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-14', '2026-12-15']
    .map((date) => ({ date, count: 1 })) } }), false), /class="nv-we"/, 'sans sam/dim, pas de bande');
});

test('C — un dimanche en tête et un samedi en fin : deux bandes, jamais une seule sur toute la semaine (20/12/2026)', () => {
  const d = ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'];
  const m = NO.preparer({ new_jobs_7d: { days: d.map((date, i) => ({ date, count: [22, 33, 17, 12, 11, 8, 11][i] })) } });
  assert.deepEqual(m.jours.map((j) => j.weekend), [true, false, false, false, false, false, true]);
  for (const mobile of [false, true]) {
    const html = NO.rendre(m, mobile);
    const bandes = [...html.matchAll(/<rect class="nv-we" x="([\d.]+)" y="[\d.]+" width="([\d.]+)"/g)].map((x) => [+x[1], +x[2]]);
    const largeur = +/viewBox="0 0 (\d+)/.exec(html)[1];
    assert.equal(bandes.length, 2, `${mobile ? 'téléphone' : 'bureau'} : deux bandes`);
    for (const [x, w] of bandes) assert.ok(w < largeur / 4, `${mobile ? 'téléphone' : 'bureau'} : une bande ne couvre qu'un jour (${w} sur ${largeur})`);
    assert.ok(bandes[0][0] < largeur / 4 && bandes[1][0] > largeur / 2, 'une bande au début, une à la fin');
  }
  /* Samedi et dimanche voisins : une seule bande. */
  const m2 = NO.preparer({ new_jobs_7d: { days: ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'].map((date) => ({ date, count: 1 })) } });
  assert.equal((NO.rendre(m2, false).match(/class="nv-we"/g) || []).length, 1, 'sam + dim voisins : une bande');
});

test('D — encadré arrondi, ligne pointillée à la vraie moyenne', () => {
  const m = NO.preparer(champ([3, 8, 9, 7, 6, 0, 12])); // total 45, moyenne 6,428…
  assert.equal(m.moyenneArrondie, 6);
  assert.ok(Math.abs(m.moyenne - 45 / 7) < 1e-9);
  const html = NO.rendre(m, false);
  assert.match(html, /<strong class="sec">6<\/strong><span>offres par jour en moyenne, environ<\/span>/);
  assert.doesNotMatch(html, /6[,.]4/, 'la valeur non arrondie ne s\'affiche pas en texte');
  /* y de la ligne pointillée : base 232, haut 50, max 12 (viewBox bureau). */
  const y = Number(/class="nv-moy"[^>]*y1="([\d.]+)"/.exec(html)[1]);
  assert.equal(y, Number((232 - 182 * (45 / 7 / 12)).toFixed(1)));
  const yArrondi = Number((232 - 182 * (6 / 12)).toFixed(1));
  assert.notEqual(y, yArrondi, 'la ligne n\'est pas à l\'entier arrondi');
  /* Arrondi vers le haut : 6,5 → 7 dans l'encadré. */
  assert.equal(NO.preparer(champ([1, 1, 1, 1, 1, 1, 1], { average_per_day: 6.5 })).moyenneArrondie, 7);
});

test('D3 — légende : ordre et libellés exacts', () => {
  const html = NO.rendre(NO.preparer(champ([3, 8, 9, 7, 6, 0, 12])), false);
  const leg = html.slice(html.indexOf('<p class="nv-leg">'));
  const textes = [...leg.matchAll(/<span>(.*?)<\/span>/g)].map((x) => x[1].replace(/<[^>]*>/g, ''));
  assert.deepEqual(textes, ['moyenne', 'au-dessus de la moyenne', 'en dessous de la moyenne', 'week-end']);
  assert.match(leg, /^<p class="nv-leg"><span><svg/, 'le trait pointillé vient en premier');
  assert.match(html, /<span>offres par jour en moyenne, environ<\/span>/);
});

test('D2 — meilleur jour, point du jour, texte pour lecteur d\'écran', () => {
  const m = NO.preparer(champ([3, 8, 9, 7, 6, 0, 12]));
  assert.equal(m.meilleur.nom + ' ' + m.meilleur.court, 'dim 06/12');
  const html = NO.rendre(m, false);
  assert.match(html, /<span>meilleur jour : dim 06\/12<\/span>/);
  assert.match(html, /role="img" aria-label="Courbe des nouvelles offres par jour sur 7 jours : 45 au total, environ 6 par jour, meilleur jour dim 06\/12\./);
  assert.match(html, /class="nv-alt sr-only">lun 30\/11 : 3 offres, mar 01\/12 : 8 offres, mer 02\/12 : 9 offres, jeu 03\/12 : 7 offres, ven 04\/12 : 6 offres, sam 05\/12 : 0 offre, dim 06\/12 : 12 offres\./);
  assert.equal((html.match(/class="nv-pt( nv-pt--auj)?"/g) || []).length, 7);
  assert.equal((html.match(/class="nv-pt nv-pt--auj"/g) || []).length, 1, 'un seul point en corail : aujourd\'hui');
  assert.equal((html.match(/class="nv-val/g) || []).length, 7, 'un chiffre par point');
  assert.match(NO.rendre(m, true), /viewBox="0 0 380 310"/);
  assert.match(html, /viewBox="0 0 1100 290"/);
  /* Meilleur jour hors de la fenêtre : repli sur le maximum réel. */
  const m3 = NO.preparer(champ([3, 8, 9, 7, 6, 0, 1], { best_day: { date: '2020-01-01', count: 99 } }));
  assert.equal(m3.meilleur.date, '2026-12-02');
});

test('E — « Semaine d\'avant » : un nombre, jamais un pourcentage ; masquée si previous_total vaut 0', () => {
  const avec = NO.rendre(NO.preparer(champ([2, 2, 2, 2, 2, 2, 2], { previous_total: 10 })), false); // 14 vs 10
  assert.match(avec, /class="nv-avant">Semaine d'avant : 10 offres\.</);
  assert.doesNotMatch(avec, / % sur/);
  const baisse = NO.rendre(NO.preparer(champ([1, 1, 1, 1, 1, 1, 1], { previous_total: 1 })), false);
  assert.match(baisse, />Semaine d'avant : 1 offre\.</);
  for (const prev of [0, undefined, null, 'x', -3]) {
    const html = NO.rendre(NO.preparer(champ([2, 2, 2, 2, 2, 2, 2], { previous_total: prev })), false);
    assert.doesNotMatch(html, /nv-avant|emaine d'avant|NaN|Infinity/, 'previous_total = ' + prev);
  }
});

test('F — total 0 : pas de meilleur jour, pas de NaN', () => {
  const m = NO.preparer(champ([0, 0, 0, 0, 0, 0, 0], { previous_total: 0 }));
  assert.ok(m, 'le bloc existe : zéro est une vraie réponse');
  assert.equal(m.meilleur, null);
  const html = NO.rendre(m, false);
  assert.doesNotMatch(html, /meilleur jour :/);
  assert.doesNotMatch(html, /NaN|undefined|Infinity|null/);
  assert.match(html, /nv-kpis3 nv-kpis3--2/);
  assert.match(html, /<strong>0<\/strong><span>nouvelles offres/);
});

test('G — index.html : caché au départ, une seule requête, aucun chiffre en dur', () => {
  const index = fs.readFileSync(path.join(racine, 'index.html'), 'utf8');
  assert.match(index, /<section class="surface" id="nouvelles-offres"[^>]* hidden>/);
  const iDern = index.indexOf('id="dernieres-offres"');
  const iNv = index.indexOf('id="nouvelles-offres"');
  const iFr = index.indexOf('id="carte-france"');
  assert.ok(iDern < iNv && iNv < iFr, 'entre « Parmi les dernières offres » et « Partout en France »');
  const iReleve = index.indexOf('<aside class="releve');
  const finReleve = index.indexOf('</aside>', iReleve);
  assert.ok(!index.slice(iReleve, finReleve).includes('nouvelles-offres'), 'pas dans le Relevé du jour');
  assert.equal((index.match(/fetch\(`\$\{API_BASE\}\/stats\/published`\)/g) || []).length, 1, 'un seul appel à /stats/published');
  assert.match(index, /Nouvelles offres sur les 7 derniers jours/);
  const js = fs.readFileSync(path.join(racine, 'assets/nouvelles-offres.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(js, /fetch\(/, 'le module ne fait aucune requête');
});
