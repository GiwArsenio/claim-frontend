'use strict';
/* Fiche d'offre autonome (/offre/{slug}) : plus de liens en bas de fiche.
   Décision du propriétaire du 17/12/2026 : les liens « Offre publiée sur
   Claim! » et « Source : l'annonce d'origine » sont retirés. Le bouton
   « Postuler », en haut de la fiche, reste la seule sortie vers l'annonce
   de l'employeur, et c'est lui qui déclenche la mesure job_apply_click.
   Seul le crédit Hunter.io (logos) reste, quand le logo vient de Hunter. */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const rendu = fs.readFileSync(path.join(__dirname, '..', 'src', 'pages', '_offre-rendu.js'), 'utf8');

assert.ok(!rendu.includes('Offre publiée sur'), 'le lien « Offre publiée sur Claim! » doit être retiré');
assert.ok(!rendu.includes("l'annonce d'origine</a>"), 'le lien « l\'annonce d\'origine » doit être retiré');
const sorties = rendu.match(/data-sortie="annonce">/g) || [];
assert.equal(sorties.length, 1, 'une seule sortie vers l\'annonce : le bouton Postuler');
assert.match(rendu, /class="bap"[^>]*data-sortie="annonce">Postuler</, 'le bouton Postuler porte la sortie mesurée');
assert.match(rendu, /gtag\('event', 'job_apply_click', p\)/, 'le clic de sortie reste mesuré');
assert.match(rendu, /logoParHunter \? `<div class="pied">Logo : <a href="https:\/\/hunter\.io"/, 'le crédit Hunter.io reste');
console.log('fiche_sans_liens_pied : 6 contrôles passés.');
