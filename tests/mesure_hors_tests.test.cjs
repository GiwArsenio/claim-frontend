/* ─────────────────────────────────────────────────────────────────────────────
   MESURE D'AUDIENCE ET TESTS : CONTRÔLE STATIQUE (CLAIM-74, 04/12/2026)

   Nos tests automatiques se comptaient comme des visiteurs dans Google
   Analytics. Ce contrôle lit les fichiers (sans navigateur) et échoue si :
     1. un fichier de tests/, tools/ ou scripts/ ouvre un navigateur
        (launch, newContext, newPage, sync_playwright…) sans passer par
        tests/aide-mesure.cjs ;
     2. une page ou un modèle charge Google Analytics par une balise écrite
        en clair, sans la garde « navigateur automatisé » ;
     3. le chargeur Clarity n'a pas la garde.
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DOMAINES_MESURE } = require('./aide-mesure.cjs');

const RACINE = path.join(__dirname, '..');
const DOSSIERS = ['tests', 'tools', 'scripts', 'tests-portage'];
const OUVRE_UN_NAVIGATEUR =
  /\.launch\s*\(|\.newContext\s*\(|\.newPage\s*\(|launch_persistent_context|sync_playwright|async_playwright|\.new_context\s*\(|\.new_page\s*\(|puppeteer\.launch/;

function fichiers(dossier) {
  const sortie = [];
  const base = path.join(RACINE, dossier);
  if (!fs.existsSync(base)) return sortie;
  for (const e of fs.readdirSync(base, { withFileTypes: true })) {
    const chemin = path.join(base, e.name);
    if (e.isDirectory()) {
      if (['node_modules', 'fixtures', 'polices'].includes(e.name)) continue;
      sortie.push(...fichiers(path.join(dossier, e.name)));
    } else if (/\.(cjs|js|mjs|py)$/.test(e.name)) {
      sortie.push(path.join(dossier, e.name));
    }
  }
  return sortie;
}

test('tout fichier qui ouvre un navigateur bloque la mesure via aide-mesure', () => {
  const sans = [];
  let ouvrants = 0;
  for (const rel of DOSSIERS.flatMap(fichiers)) {
    if (rel === path.join('tests', 'aide-mesure.cjs')) continue;
    if (rel === path.join('tests', 'mesure_hors_tests.test.cjs')) continue;
    const texte = fs.readFileSync(path.join(RACINE, rel), 'utf8');
    if (!OUVRE_UN_NAVIGATEUR.test(texte)) continue;
    ouvrants++;
    if (rel.endsWith('.py')) {
      // Python ne peut pas importer l'aide : il doit citer chaque domaine et bloquer via route.
      const ok = /\.route\s*\(/.test(texte) && DOMAINES_MESURE.every((d) => texte.includes(d));
      if (!ok) sans.push(rel + ' (Python : context.route + tous les domaines de mesure)');
      continue;
    }
    const appelle = /bloquerMesure\s*\(/.test(texte) && /aide-mesure/.test(texte);
    // aide-parcours.cjs ré-exporte l'aide ; un fichier peut l'appeler par `aide.bloquerMesure(`.
    const parAide = /aide\.bloquerMesure\s*\(/.test(texte) && /aide-parcours/.test(texte);
    if (!appelle && !parAide) sans.push(rel);
  }
  assert.ok(ouvrants >= 10, `le contrôle ne voit que ${ouvrants} fichiers ouvrant un navigateur : le motif est cassé.`);
  assert.deepEqual(sans, [], 'ouvrent un navigateur sans bloquer la mesure (voir tests/aide-mesure.cjs) :\n  ' + sans.join('\n  '));
});

test('aucune page ne charge Google Analytics sans la garde navigateur automatisé', () => {
  const cibles = [
    'index.html', 'job-board.html', 'claim-entreprises.html', 'claim-observatoire.html',
    'a-propos.html', 'cgu.html', 'confidentialite.html', 'contact.html', 'stage-actuariat.html',
    'api/offre.js', 'src/pages/_offre-rendu.js',
    // La page d'erreur n'est pas copiée depuis la racine : elle vit dans public/.
    'public/404.html',
  ];
  const fautes = [];
  for (const rel of cibles) {
    const t = fs.readFileSync(path.join(RACINE, rel), 'utf8');
    if (/<script[^>]+src=["']https:\/\/www\.googletagmanager\.com/.test(t)) fautes.push(rel + ' : balise Google en clair');
    if (!/navigator\.webdriver === true/.test(t)) fautes.push(rel + ' : garde absente');
  }
  // Toute autre page à la racine qui cite la balise doit aussi avoir la garde.
  for (const f of fs.readdirSync(RACINE).filter((n) => n.endsWith('.html'))) {
    const t = fs.readFileSync(path.join(RACINE, f), 'utf8');
    if (/googletagmanager\.com\/gtag/.test(t) && !/navigator\.webdriver === true/.test(t)) fautes.push(f + ' : charge Google sans garde');
  }
  assert.deepEqual(fautes, []);
});

test('le chargeur Clarity ne charge rien dans un navigateur automatisé', () => {
  const t = fs.readFileSync(path.join(RACINE, 'assets', 'clarity.js'), 'utf8');
  const charger = t.slice(t.indexOf('function charger()'), t.indexOf('function retirer()'));
  assert.ok(/navigator\.webdriver === true/.test(charger), 'la garde doit être dans charger()');
  assert.ok(charger.indexOf('navigator.webdriver') < charger.indexOf('www.clarity.ms'), 'la garde doit précéder le chargement');
});
