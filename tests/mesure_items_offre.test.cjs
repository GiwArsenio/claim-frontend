'use strict';
/* Mesure GA4 de la fiche d'offre autonome (/offre/{slug}).
   Constat du 17/12/2026 : le paramètre `items` partait sous la forme
   « [object Object] » (la liste convertie en texte), et le nom de l'offre
   était perdu dans view_item et job_apply_click. Le script de mesure de la
   page est exécuté ici dans un bac à sable, sans navigateur ni réseau. */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const rendu = fs.readFileSync(path.join(__dirname, '..', 'src', 'pages', '_offre-rendu.js'), 'utf8');
const debut = rendu.indexOf('(function () {\n    var d = window.__claimMesure');
assert.ok(debut >= 0, 'le script de mesure de la fiche doit exister');
const fin = rendu.indexOf('})();', debut);
const script = rendu.slice(debut, fin + '})();'.length);

const envois = [];
const ecouteurs = [];
const bac = {
  window: {
    __claimMesure: {
      items: [{ item_id: '70ff9a48', item_name: 'Actuaire Sénior ' + 'x'.repeat(200) }],
      company_name: 'Taylor Made Recrutement',
      job_specialty: 'actuariat',
      vide: '',
    },
  },
  gtag: (...args) => envois.push(args),
  document: {
    querySelectorAll: () => [{ addEventListener: (_t, f) => ecouteurs.push(f) }],
  },
};
vm.runInNewContext(script, bac);

const [, nom, p] = envois[0];
assert.equal(nom, 'view_item');
assert.ok(Array.isArray(p.items), 'items doit rester une liste');
assert.equal(p.items[0].item_id, '70ff9a48');
assert.ok(p.items[0].item_name.startsWith('Actuaire Sénior'), 'le nom de l\'offre doit être envoyé');
assert.equal(p.items[0].item_name.length, 100, 'le nom est borné à 100 caractères');
assert.equal(p.company_name, 'Taylor Made Recrutement');
assert.ok(!('vide' in p), 'un paramètre vide n\'est pas envoyé');

ecouteurs[0]();
assert.equal(envois[1][1], 'job_apply_click');
assert.deepEqual(envois[1][2].items, p.items, 'le clic Postuler porte le même nom d\'offre');
console.log('mesure_items_offre : contrôles passés.');
