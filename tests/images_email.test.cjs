/* Images des e-mails d'alerte (CLAIM-202) : servies par le site, appelées par claim-api
   (api/carte_email.py). Un fichier absent, ce serait une image cassée dans un e-mail déjà envoyé. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../assets/companies-data.js');

const DOSSIER = path.join(__dirname, '..', 'assets', 'email');
const dimensions = (f) => {
  const o = fs.readFileSync(path.join(DOSSIER, f));
  assert.equal(o.toString('latin1', 1, 4), 'PNG', `${f} n'est pas un PNG`);
  assert.ok(o.length < 30000, `${f} est trop lourd : ${o.length} octets`);
  return [o.readUInt32BE(16), o.readUInt32BE(20)];
};
const cle = (v) => v.toLowerCase().replace(/[^a-z0-9]/g, '');

for (const nom of ['map-pin', 'briefcase', 'signal', 'euro', 'home', 'gift']) {
  assert.deepEqual(dimensions(`icones/${nom}.png`), [42, 42], nom);
}
const logos = JSON.parse(fs.readFileSync(path.join(DOSSIER, 'logos.json'), 'utf8'));
for (const f of new Set(Object.values(logos))) assert.deepEqual(dimensions(`logos/${f}`), [114, 114], f);

// Tout employeur qui a un logo sur le site a sa vignette. Exception : la Mutuelle des Motards,
// dont le fichier n'a pas pu être chargé le 29/12/2026 (l'e-mail montre ses initiales).
const sans = [...Object.keys(E.DOMAINES), ...Object.keys(E.ALIAS_LOGOS)]
  .filter((s) => E.logoEntreprise(s) && !logos[cle(s)]);
assert.deepEqual(sans, ['mutuelle_motards'], 'Lancer node tools/images-email.cjs, puis recopier logos.json dans claim-api');
console.log(`ok — images des e-mails : 6 icônes, ${Object.keys(logos).length} écritures d'employeur`);
