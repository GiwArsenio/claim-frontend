/* La règle des lignes des cartes et des fiches (assets/cartes-lignes.js, CLAIM-140,
   décision du propriétaire du 18/12/2026) : contrôles sans navigateur des parties pures.
   La mesure (lignes réellement occupées, « +X ») est testée en navigateur :
   tests/etiquettes_cartes.test.cjs (cartes) et tests/fiche_lignes.test.cjs (fiches). */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../assets/cartes-lignes.js');

test('lignes au plus : téléphone 2 d\'infos et 2 de pastilles ; ordinateur 1 et 2 (seuil 768 px)', () => {
  assert.equal(R.LARGEUR_TELEPHONE, 768);
  assert.deepEqual(R.lignesPour(390), { infos: 2, pastilles: 2 });
  assert.deepEqual(R.lignesPour(768), { infos: 2, pastilles: 2 });
  assert.deepEqual(R.lignesPour(769), { infos: 1, pastilles: 2 });
  assert.deepEqual(R.lignesPour(1440), { infos: 1, pastilles: 2 });
});

test('avant mesure, tout est rendu dans une seule rangée (rien de caché sans JavaScript)', () => {
  assert.deepEqual(R.repartir([]), []);
  assert.deepEqual(R.repartir([{ html: 'a' }, { html: 'b' }, { html: 'c' }]), [['a', 'b', 'c']]);
  assert.equal(R.html(R.repartir([{ html: 'a' }, { html: 'b' }]), 'cm-l'), '<div class="cm-l">ab</div>');
  assert.equal(R.etiquettesHtml([]), '');
  const h = R.etiquettesHtml(Array.from({ length: 12 }, (_, i) => ({ html: `<span class="etq">E${i}</span>`, libelle: 'E' + i })));
  assert.equal((h.match(/class="ctags-l"/g) || []).length, 1);
  assert.equal((h.match(/class="etq"/g) || []).length, 12);
  assert.ok(!/hidden|etq--plus/.test(h));
});

test('« +X » : le nombre et la liste des éléments cachés, écrits et non interprétés', () => {
  const p = R.pastillePlus(['ALM', '<img src=x>']);
  assert.ok(p.includes('>+2</span>') && p.includes('class="etq etq--plus"'));
  assert.ok(p.includes('title="Autres : ALM, &lt;img src=x&gt;"') && !p.includes('<img'));
  const i = R.infoPlus(['Intéressement', 'Participation']);
  assert.ok(i.includes('class="card-fact card-fact--plus"') && i.includes('>+2</span>'));
  assert.ok(i.includes('title="Autres informations : Intéressement, Participation"'));
});
