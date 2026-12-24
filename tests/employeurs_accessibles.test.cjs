/* ─────────────────────────────────────────────────────────────────────────────
   MONOGRAMME DES EMPLOYEURS (T03)

   Règle de `monogramme()` dans l'annuaire partagé (assets/companies-data.js).
   La bande de logos de l'accueil, que ce fichier contrôlait aussi, a été
   retirée le 24/12/2026 à la demande du propriétaire (CLAIM-156).
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const annuaire = require('../assets/companies-data.js');

test('T03 — monogramme : un sigle court reste entier, deux marques voisines se distinguent', () => {
  const m = annuaire.monogramme;
  assert.equal(typeof m, 'function', 'l\'annuaire doit exposer monogramme()');
  assert.equal(m('WTW'), 'WTW');
  assert.equal(m('EY'), 'EY');
  assert.equal(m('KPMG France'), 'KPMG', 'le mot « France » ne distingue personne');
  assert.equal(m('AXA France'), 'AXA');
  assert.equal(m('SCOR SE'), 'SCOR');
  assert.equal(m('Milliman'), 'MI');
  assert.equal(m('Société Générale Assurances'), 'SG');
  assert.equal(m('Malakoff Humanis'), 'MH');
  assert.equal(m(''), '?');
  assert.equal(m(null), '?');
  // Sur la liste réelle : jamais une seule lettre, et AXA ne ressemble plus à Allianz.
  const tous = annuaire.PROFILS.map((p) => m(p.nom));
  assert.ok(tous.every((x) => x.length >= 2), `un monogramme d'une lettre : ${tous}`);
  assert.notEqual(m('AXA France'), m('Allianz France'));
  assert.ok(new Set(tous).size >= tous.length - 1, `trop de monogrammes identiques : ${tous}`);
});
