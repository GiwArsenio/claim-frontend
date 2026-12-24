/* ─────────────────────────────────────────────────────────────────────────────
   PIED DE PAGE COMMUN (CLAIM-148, 21/12/2026)

   Demande du propriétaire : tous les pieds de page du site sont alignés sur
   celui de l'accueil, sauf celui de la page des offres (job-board.html).

   Le test statique vérifie que chaque page :
     • charge assets/pied.css (avant theme.css, comme l'ancien style intégré)
       et assets/pied.js (bulle « Bientôt » du bouton LinkedIn) ;
     • porte exactement les balises du pied de l'accueil ;
     • ne redéfinit plus le pied dans son propre <style>.
   Le test navigateur mesure les pieds : même hauteur, mêmes marges et mêmes
   couleurs que sur l'accueil, au bureau et au téléphone, et bulle LinkedIn
   qui s'ouvre puis se ferme avec Échap.
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RACINE = path.join(__dirname, '..');
const lire = (f) => fs.readFileSync(path.join(RACINE, f), 'utf8');

const PAGES = [
  'index.html', 'a-propos.html', 'cgu.html', 'confidentialite.html', 'contact.html', 'stage-actuariat.html',
  'mentions-legales.html', 'claim-entreprises.html', 'claim-observatoire.html',
  'api/offre.js', 'src/pages/_offre-rendu.js',
];
const pied = (src) => {
  const a = src.indexOf('<footer id="ft">');
  return a < 0 ? null : src.slice(a, src.indexOf('</footer>', a) + '</footer>'.length);
};
const REFERENCE = pied(lire('index.html'));

test('CLAIM-148 — chaque page charge le pied commun et porte les balises du pied de l\'accueil', () => {
  assert.ok(REFERENCE && REFERENCE.includes('id="ft-li"'), 'pied de l\'accueil introuvable');
  for (const f of PAGES) {
    const src = lire(f);
    const css = '<link rel="stylesheet" href="/assets/pied.css">';
    assert.equal(src.split(css).length - 1, 1, `${f} : assets/pied.css chargé une fois`);
    assert.ok(src.indexOf(css) < src.indexOf('href="/assets/theme.css"'), `${f} : pied.css avant theme.css`);
    assert.equal(src.split('<script src="/assets/pied.js" defer></script>').length - 1, 1, `${f} : assets/pied.js chargé une fois`);
    assert.equal(pied(src), REFERENCE, `${f} : balises du pied différentes de l'accueil`);
    assert.doesNotMatch(src, /#ft \{ background|#ft \.ft-(?:links a|copy|logo|li) \{/, `${f} : le pied est encore redéfini dans la page`);
  }
});

test('CLAIM-148 — la page des offres garde son propre pied', () => {
  const src = lire('job-board.html');
  assert.ok(!src.includes('/assets/pied.css'), 'job-board.html ne charge pas pied.css');
  assert.ok(!src.includes('/assets/pied.js'), 'job-board.html ne charge pas pied.js');
});

test('CLAIM-148 — la feuille commune contient le pied, la bulle LinkedIn et les règles du téléphone', () => {
  const css = lire('assets/pied.css');
  assert.equal((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length, 'accolades équilibrées');
  for (const s of ['#ft {', '#ft .ft-links a {', '#ft .ft-copy {', '#ft .ft-li {', '#ft .ft-li-msg[hidden]',
    '@media (max-width: 768px)', '@media (max-width: 380px)', '#ft { padding: .625rem 1rem .5rem; }']) {
    assert.ok(css.includes(s), `pied.css : « ${s} » manquant`);
  }
});
