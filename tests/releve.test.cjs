/* Le relevé comme signature (13/12/2026) : ligne sous l'en-tête, tampon de la
   liste, arcs de la page des offres, libellé de date commun. Contrôles
   statiques, sans réseau. */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const lire = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const R = require('../assets/releve.js');
const E = require('../assets/companies-data.js');

// Les trois parts : la souscription technique s'ajoute à l'actuariat, le reste va aux « autres »
assert.deepStrictEqual(R.parts({ jobs_online: 496, by_specialty: { actuariat: 194, ia_data: 206, souscription_technique: 49 } }),
  { actuariat: 243, ia_data: 206, autres: 47 });
// Jamais plus que le total, même si l'API se contredit
const p = R.parts({ jobs_online: 100, by_specialty: { actuariat: 90, ia_data: 80 } });
assert.strictEqual(p.actuariat + p.ia_data + p.autres, 100);
assert.ok(p.autres >= 0 && p.ia_data >= 0);
// Pas de total exploitable : pas de ligne
for (const s of [null, {}, { jobs_online: 0 }, { jobs_online: 'x' }]) assert.strictEqual(R.parts(s), null);
assert.deepStrictEqual(R.parts({ jobs_online: 10 }), { actuariat: 0, ia_data: 0, autres: 10 });

// Tampon : français, heure de Paris, vide si la date manque
assert.strictEqual(R.texteTampon('2026-12-13T03:38:03Z', E.releveLabel), 'Relevé du 13 déc. · 04 h 38');
assert.strictEqual(R.texteTampon('', E.releveLabel), '');
assert.strictEqual(R.texteTampon('pas une date', E.releveLabel), '');

// Libellé de date des cartes : celui de la page des offres
const il_y_a = (j) => new Date(Date.now() - j * 86400000 - 3600000).toISOString();
assert.strictEqual(E.carteDateLabel(il_y_a(0)), "Aujourd'hui");
assert.strictEqual(E.carteDateLabel(il_y_a(1)), 'Il y a 1 jour');
assert.strictEqual(E.carteDateLabel(il_y_a(3)), 'Il y a 3 jours');
assert.strictEqual(E.carteDateLabel(il_y_a(8)), 'Il y a 1 semaine');
assert.strictEqual(E.carteDateLabel(il_y_a(45)), 'Il y a 1 mois');
assert.strictEqual(E.carteDateLabel(''), '');
assert.strictEqual(E.carteDateLabel('pas une date'), '');
assert.strictEqual(E.carteDateLabel(new Date(Date.now() + 5 * 86400000).toISOString()), '');
const accueil = lire('index.html');
assert.ok(accueil.includes('annuaire.carteDateLabel(') && !accueil.includes('annuaire.publicationLabel('), 'l\'accueil emploie le libellé court');
assert.ok(accueil.includes(".oc .ctitle { font-size: .875rem; font-family: var(--police-titre)"), 'titres de cartes de l\'accueil en police de titrage');

// Le script est chargé sur toutes les pages à en-tête
for (const f of ['index.html', 'job-board.html', 'claim-entreprises.html', 'claim-observatoire.html', 'a-propos.html', 'contact.html', 'cgu.html', 'confidentialite.html', 'stage-actuariat.html']) {
  assert.ok(lire(f).includes('<script src="/assets/releve.js" defer></script>'), f + ' charge releve.js');
}
// La page d'une offre (Worker) n'a pas d'en-tête de site : elle ne charge pas le script (pas d'appel inutile à l'API)
for (const f of ['api/offre.js', 'src/pages/_offre-rendu.js']) assert.ok(!lire(f).includes('releve.js'), f + ' ne charge pas releve.js');
// Nuit : les segments clairs de la ligne ont leur teinte sombre
assert.ok(lire('assets/theme.css').includes('html[data-theme="nuit"] #hd .ligne-releve i:nth-child(1)'));
// L'accueil ne lit pas l'API deux fois : il passe sa réponse au script
assert.ok(accueil.includes('<header id="hd" data-releve="page">') && accueil.includes('window.CLAIM_RELEVE.appliquer(stats)'));

// Styles : ligne dans la feuille commune, trait qui suit chaque ligne, tampon et arcs sur la page des offres
const theme = lire('assets/theme.css');
assert.ok(theme.includes('#hd .ligne-releve'));
assert.ok(/\.titre-trait \{\s*display: inline;/.test(theme) && theme.includes('box-decoration-break: clone'));
const board = lire('job-board.html');
assert.ok(board.includes('<div class="pl-tampon" id="pl-tampon" hidden><span></span></div>'));
assert.ok(board.includes('.pl-tampon span') && board.includes('radial-gradient(circle at calc(100% - 150px) -40px'));
// Le tampon n'est pas dans la zone annoncée (role="status") : il ne se relit pas à chaque recherche
assert.ok(!/<div class="pl-hd"[^>]*>[^<]*<div class="pl-tampon"/.test(board));
console.log('releve OK');
