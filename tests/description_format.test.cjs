/* CLAIM-109 : mise en forme de la description (puces tapées → vraies listes,
   titres vides retirés, intertitres). Aucun mot n'est modifié. */
const assert = require('node:assert');
const fs = require('node:fs');
const { formaterDescriptionHtml: f, blocsVersHtml: b } = require('../assets/description-format.js');

const mgen = '<h2>MGEN</h2><h3>.</h3><p>Connaissez-vous MGEN ?<br/> <br/>•\tUn employeur de l\'ESS<br/> <br/>•\tUne mutuelle engagée<br/> <br/></p><h3>Référence</h3>2026-5780';
const r = f(mgen);
assert.ok(!r.includes('<h3>.</h3>'), 'titre vide retiré');
assert.ok(r.includes('<ul><li>Un employeur de l\'ESS</li><li>Une mutuelle engagée</li></ul>'), 'puces → liste : ' + r);
assert.ok(r.includes('<p>Connaissez-vous MGEN ?</p>'), 'phrase gardée');
assert.ok(r.includes('<h3>Référence</h3>'), 'titre réel gardé');
assert.ok(!/<p>\s*<ul/.test(r), 'pas de liste dans un paragraphe');
// Sans puce : inchangé
const net = '<p>Bonjour</p><ul><li>a</li></ul>';
assert.strictEqual(f(net), net);
assert.strictEqual(f(''), '');
assert.strictEqual(f(null), '');
// Intertitre en gras
assert.strictEqual(f('<p><strong>Vos missions :</strong></p>'), '<h4>Vos missions</h4>');
// Texte brut
assert.strictEqual(b(['Vos missions :', '• un', '• deux', 'Fin']), '<h4>Vos missions</h4><ul><li>un</li><li>deux</li></ul><p>Fin</p>');
assert.strictEqual(b(['<b>x</b> & y']), '<p>&lt;b&gt;x&lt;/b&gt; &amp; y</p>', 'texte échappé');
// Branchements
const lire = (p) => fs.readFileSync(require('node:path').join(__dirname, '..', p), 'utf8');
assert.ok(lire('job-board.html').includes('<script src="/assets/description-format.js"></script>'));
assert.ok(lire('api/offre.js').includes("require('../assets/description-format.js')"));
assert.ok(lire('src/pages/_offre-rendu.js').includes("import FORMAT_DESCRIPTION from '../../assets/description-format.js';"));
console.log('description_format OK');
