/* CLAIM-110 : identité de marque (Fraunces pour les grands titres, trait
   corail, « Relevé du jour » partout). Vérifications statiques. */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const lire = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const E = require('../assets/companies-data.js');

// releveLabel : français, heure de Paris, jamais NaN
assert.strictEqual(E.releveLabel('2026-12-10T06:00:00Z'), '10 déc., 07 h 00');
assert.strictEqual(E.releveLabel('2026-07-10T05:30:00Z'), '10 juil., 07 h 30');
assert.strictEqual(E.releveLabel(''), '');
assert.strictEqual(E.releveLabel(null), '');
assert.strictEqual(E.releveLabel('pas une date'), '');

// Fraunces : fichier, licence, déclaration, variable de titrage
assert.ok(fs.statSync(path.join(__dirname, '../assets/polices/Fraunces-latin-variable.woff2')).size < 50000, 'Fraunces reste légère');
assert.ok(fs.existsSync(path.join(__dirname, '../assets/polices/Fraunces-LICENSE.txt')), 'licence');
assert.ok(lire('assets/polices.css').includes("font-family: 'Fraunces'"));
assert.ok(lire('assets/theme.css').includes('--police-titre:'));
// Police d'attente aux mêmes proportions : le titre ne change pas de nombre de lignes (CLAIM-205)
assert.match(lire('assets/theme.css'), /--police-titre: 'Fraunces', 'Fraunces Fallback'/);
assert.equal((lire('assets/polices.css').match(/font-family: 'Fraunces Fallback';[^}]*size-adjust: 11[46]%/g) || []).length, 2);
const accueil = lire('index.html');
assert.ok(accueil.includes('.hero h1 { font-family: var(--police-titre)'), 'le titre de l\'accueil est en Fraunces');
assert.ok(accueil.includes('Fraunces-latin-variable.woff2" as="font"'), 'préchargée sur l\'accueil');
// Le texte courant reste en Inter : la variable n'est posée que sur des titres
const emplois = (accueil + lire('assets/accueil-pourquoi.css') + lire('assets/accueil-releve.css')).match(/font-family: var\(--police-titre\)/g) || [];
// 9 depuis CLAIM-131 (16/12/2026) : une règle groupée pour « Carrière » et « Qui recrute ? ».
assert.ok(emplois.length >= 4 && emplois.length <= 9, 'police de titrage sur peu de sélecteurs : ' + emplois.length);

// Trait corail et pastille « Nouveau »
assert.ok(lire('assets/theme.css').includes('.titre-trait'));
assert.ok((accueil.match(/class="titre-trait"/g) || []).length >= 5);
assert.ok(accueil.includes('cdate--nouveau') && lire('job-board.html').includes('cdate--nouveau'));

// Relevé du jour : liste, fiche du board, fiche autonome et Worker
const board = lire('job-board.html');
/* La ligne « Relevé du jour » au-dessus de la liste du board a été retirée le 11/12/2026. */
/* Le 13/12/2026, le relevé revient sous une autre forme : un tampon court (tests/releve.test.cjs). */
assert.ok(!board.includes('id="pl-releve"') && !board.includes('afficherReleveDuJour'));
/* Le 18/12/2026, « Offre relevée le … » est retiré du haut des fiches (décision du propriétaire). */
for (const f of ['job-board.html', 'api/offre.js', 'src/pages/_offre-rendu.js']) {
  assert.ok(!lire(f).includes('Offre relevée le') && !lire(f).includes('releve-fiche'), `${f} affiche encore « Offre relevée le »`);
}

// Image de partage : source et générateur dans le dépôt, aucun chiffre du jour
const og = lire('tools/og-image/og-image.html');
assert.ok(og.includes('Fraunces') && og.includes('Relevé du jour'));
assert.ok(!/\b\d{3}\s*offres/.test(og), 'aucun nombre d\'offres écrit dans l\'image');
assert.ok(fs.existsSync(path.join(__dirname, '../tools/generer-og-image.cjs')));
// L'arc a trois parts, comme le relevé de l'accueil ; plus de part blanche (01/01/2027)
const parts = [...og.matchAll(/<path d="[^"]+" stroke="([^"]+)"/g)].map((m) => m[1]);
assert.deepStrictEqual(parts, ['rgba(255,255,255,.55)', 'rgba(255,255,255,.32)', '#ffc9b8']);

// Logo des e-mails d'alerte (CLAIM-202) : claim-api l'appelle par cette adresse
// (URL_LOGO, api/alertes_visiteurs.py). Le renommer casserait les e-mails déjà reçus.
const logo = fs.readFileSync(path.join(__dirname, '../assets/logo-email.png'));
assert.strictEqual(logo.subarray(1, 4).toString(), 'PNG');
assert.deepStrictEqual([logo.readUInt32BE(16), logo.readUInt32BE(20)], [336, 96], 'affiché en 112 × 32');
assert.ok(logo.length < 10000, 'le logo des e-mails reste léger');
console.log('identite_marque OK');
