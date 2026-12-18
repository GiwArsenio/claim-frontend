'use strict';
/* CLAIM-46 (décisions du propriétaire du 18/12/2026) : page des mentions légales.

   Ce que le test vérifie, sans navigateur ni réseau :
   1. mentions-legales.html existe, nomme l'hébergeur (« Cloudflare, Inc. ») et dit
      que le site est édité à titre « non professionnel » ;
   2. la page ne publie aucun nom de personne : l'éditeur a choisi de ne pas publier
      son identité (loi n° 2004-575). Les mots à majuscule du contenu doivent tous
      appartenir à une liste connue : un nom ajouté par erreur fait échouer le test ;
   3. partout où le pied de page (ou le tiroir mobile) lie les CGU, il lie aussi les
      mentions légales, autant de fois. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RACINE = path.join(__dirname, '..');
const lire = (f) => fs.readFileSync(path.join(RACINE, f), 'utf8');

const page = lire('mentions-legales.html');
const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
assert.ok(main.length > 0, 'mentions-legales.html : <main> introuvable');
assert.ok(main.includes('Cloudflare, Inc.'), 'l\'hébergeur « Cloudflare, Inc. » doit être nommé');
assert.ok(main.includes('non professionnel'), 'le caractère « non professionnel » doit être dit');
assert.ok(main.includes('contact@claimyourjob.com'), 'l\'adresse de contact doit figurer');
assert.match(page, /<link rel="canonical" href="https:\/\/claimyourjob\.com\/fr\/mentions-legales\.html">/);

/* Aucun nom de personne : tous les mots à majuscule du texte visible sont connus. */
const texte = main.replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ');
const CONNUS = new Set([
  'Accueil', 'Mentions', 'Qui', 'Date', 'Éditeur', 'Claim', 'Conformément', 'Contact',
  'Par', 'Hébergement', 'Hébergeur', 'Cloudflare', 'Inc', 'Townsend', 'St', 'San',
  'Francisco', 'CA', 'États-Unis', 'L', 'API', 'Railway', 'Supabase', 'Union', 'Irlande',
  'Le', 'Voir', 'Conditions', 'Politique', 'Décembre',
]);
const inconnus = (texte.match(/(?<![\p{L}-])\p{Lu}[\p{L}-]*/gu) || []).filter((m) => !CONNUS.has(m));
assert.deepEqual(inconnus, [], `mots à majuscule inattendus (nom de personne ?) : ${inconnus.join(', ')}`);
assert.doesNotMatch(main, /directeur de la publication|\bM\.\s|\bMme\b/i, 'aucune identité de personne');

/* Les pieds de page qui lient les CGU lient aussi les mentions légales. */
const FICHIERS = fs.readdirSync(RACINE).filter((f) => f.endsWith('.html'))
  .concat(['public/404.html', 'api/offre.js', 'src/pages/_offre-rendu.js', 'src/pages/offre.js']);
const CGU = /<a href="\/cgu\.html"( onclick="closeBurger\(\)")?>CGU<\/a>/g;
const ML = /<a href="\/mentions-legales\.html"( onclick="closeBurger\(\)")?>Mentions légales<\/a>/g;
let pages = 0;
for (const f of FICHIERS) {
  const src = lire(f);
  const nCgu = (src.match(CGU) || []).length;
  if (!nCgu) continue;
  pages++;
  assert.equal((src.match(ML) || []).length, nCgu, `${f} : ${nCgu} lien(s) CGU mais pas autant de liens « Mentions légales »`);
}
assert.ok(pages >= 10, `trop peu de pages avec un pied de page trouvées (${pages})`);
console.log(`mentions_legales : page contrôlée, ${pages} fichiers avec pied de page contrôlés.`);
