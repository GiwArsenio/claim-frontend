// CLAIM-59 — Expertises et branches : contrôles sans navigateur.
//  1. Le panneau de filtres de job-board.html : plus de « Souscription technique »
//     comme spécialité ; groupes Expertise et Branche aux libellés exacts de l'API.
//  2. La fiche rendue (api/offre.js, copie du Worker) : pastilles quand l'API envoie
//     les listes, rien quand elle ne les envoie pas (API plus ancienne).
//  3. Les filtres passent dans l'URL de l'API et dans l'adresse de la page.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const ACTUARIAT = ['Tarification / Pricing', 'Provisionnement / Réserves', 'ALM', 'Réassurance', 'Solvabilité II',
  'IFRS 17 / IFRS 9', 'Modélisation / Modèle interne', 'ERM / Gestion des risques', 'Souscription technique',
  'Pilotage technique / rentabilité', 'Risques catastrophes / climat', 'Conception de produits', 'Avantages sociaux'];
const IA_DATA = ['Data analyst / BI', 'Data scientist', 'Data engineer', 'ML engineer / MLOps', 'IA générative / LLM',
  'Gouvernance et qualité des données', 'Architecture data', 'Développeur IA / data',
  'Stratégie et conseil data et IA', 'Chef de projet / Product Owner data', 'Quant / modélisation financière'];
const BRANCHES = ['Santé-Prévoyance', 'Épargne-Retraite-Vie', 'IARD'];

const valeursDe = (html) => [...html.matchAll(/data-valeur="([^"]*)"/g)].map((m) => m[1]);

// ── 1. Panneau de filtres ───────────────────────────────────────────────────
const board = lire('job-board.html');
const groupe = (id) => {
  const m = board.match(new RegExp(`<section class="fp-groupe[^"]*" data-filtre="${id}"[\\s\\S]*?</section>`));
  assert.ok(m, `groupe ${id} absent du panneau`);
  return m[0];
};
assert.deepEqual(valeursDe(groupe('specialty-filter')), ['actuariat', 'ia_data', 'autre'],
  '« Souscription technique » ne doit plus être une spécialité');
const exp = groupe('expertise-filter');
const sousActuariat = exp.match(/data-specialite="actuariat">[\s\S]*?<\/div><\/div>/)[0];
const sousIa = exp.match(/data-specialite="ia_data">[\s\S]*?<\/div><\/div>/)[0];
assert.deepEqual(valeursDe(sousActuariat), ACTUARIAT, 'expertises d\'Actuariat : libellés exacts, dans l\'ordre');
assert.deepEqual(valeursDe(sousIa), IA_DATA, 'expertises IA / Data : libellés exacts, dans l\'ordre');
assert.match(sousActuariat, /<h4 class="fp-sous-titre">Actuariat<\/h4>/);
assert.match(sousIa, /<h4 class="fp-sous-titre">IA \/ Data<\/h4>/);
assert.deepEqual(valeursDe(groupe('branche-filter')), BRANCHES, 'branches : libellés exacts, dans l\'ordre');
for (const id of ['expertise-filter', 'branche-filter']) {
  assert.ok(board.includes(`<input type="hidden" id="${id}" value="">`), `champ caché ${id}`);
  assert.ok(groupe(id).includes('fp-api-absente'), `${id} : masqué tant que l'API n'envoie pas les listes`);
}
// Aucun libellé ne contient la virgule qui sépare les valeurs d'un filtre.
for (const l of [...ACTUARIAT, ...IA_DATA, ...BRANCHES]) assert.ok(!l.includes(','), l);

// ── 2. Les filtres passent dans l'URL de l'API et dans l'adresse ───────────
assert.match(board, /expertise: 'expertise-filter'/, 'adresse de la page : ?expertise=');
assert.match(board, /branche: 'branche-filter'/, 'adresse de la page : ?branche=');
assert.match(board, /if \(f\.expertise\) params\.set\('expertise', f\.expertise\)/, 'URL de l\'API : expertise=');
assert.match(board, /if \(f\.branche\) params\.set\('branche', f\.branche\)/, 'URL de l\'API : branche=');
assert.match(board, /const IDS_FILTRES = \[[^\]]*'expertise-filter'[^\]]*'branche-filter'/, 'badge, brouillon et « Tout effacer »');
// Un compteur par valeur (CLAIM-191). L'API filtre bien sur ces deux champs ; une API
// plus ancienne n'afficherait pas ces groupes (fp-api-absente), donc aucun faux chiffre.
const champApi = board.match(/const CHAMP_API = \{[\s\S]*?\};/)[0];
assert.match(champApi, /'expertise-filter': 'expertise'/);
assert.match(champApi, /'branche-filter': 'branche'/);

// ── 3. Fiche rendue (api/offre.js et copie du Worker) ──────────────────────
const base = {
  id: 'x1', slug: 'actuaire-test', title: 'Actuaire', source: 'test', description_raw: 'Texte.',
  ville: 'FR, Paris', contract_type: 'cdi', companies: { name: 'Acme', slug: 'acme' },
  jev_curation_status: 'done', jev_publishable: { specialty: true }, jev_specialty: 'actuariat',
};
async function rendre(offre) {
  const handler = require('../api/offre.js');
  const fetchOrigine = global.fetch;
  global.fetch = async () => ({ ok: true, json: async () => offre });
  try {
    return await new Promise((resolve) => handler({ query: { slug: offre.slug } },
      { status() { return this; }, setHeader() {}, send(v) { resolve(v); } }));
  } finally { global.fetch = fetchOrigine; }
}
const pastilles = (html) => html.match(/<div class="pastilles">([\s\S]*?)<\/div>/)[1];
const pastillesDe = (html, classe) => [...pastilles(html).matchAll(new RegExp(`<span class="pastille ${classe}">([^<]*)</span>`, 'g'))].map((m) => m[1]);

(async () => {
  const avec = await rendre({ ...base, expertises: ['Tarification / Pricing', 'Réassurance'], branches: ['IARD'] });
  assert.deepEqual(pastillesDe(avec, 'pastille-specialite'), ['Actuariat']);
  assert.deepEqual(pastillesDe(avec, 'pastille-expertise'), ['Tarification / Pricing', 'Réassurance']);
  assert.deepEqual(pastillesDe(avec, 'pastille-branche'), ['IARD']);
  // Ordre (CLAIM-140) : métier, business, expertises.
  const ordre = [...pastilles(avec).matchAll(/<span class="pastille pastille-([a-z]+)">/g)].map((m) => m[1]);
  assert.deepEqual(ordre, ['specialite', 'branche', 'expertise', 'expertise'], 'ordre métier, business, expertises');

  // Un libellé est échappé (jamais du HTML brut venu de l'API).
  const pirate = await rendre({ ...base, expertises: ['<img src=x onerror=1>'], branches: [] });
  assert.ok(!pastilles(pirate).includes('<img'), 'libellé non échappé');

  // API plus ancienne : champs absents, null, vides ou mal formés = rien, sans erreur.
  for (const [nom, extra] of [['absents', {}], ['vides', { expertises: [], branches: [] }],
    ['null', { expertises: null, branches: null }], ['mal formés', { expertises: 'IARD', branches: [1, '', null] }]]) {
    const html = await rendre({ ...base, ...extra });
    assert.deepEqual(pastillesDe(html, 'pastille-expertise'), [], nom);
    assert.deepEqual(pastillesDe(html, 'pastille-branche'), [], nom);
    assert.deepEqual(pastillesDe(html, 'pastille-specialite'), ['Actuariat'], nom);
  }

  // Ancienne donnée : « souscription_technique » s'affiche « Actuariat », jamais « Souscription technique ».
  const ancien = await rendre({ ...base, jev_specialty: 'souscription_technique' });
  assert.deepEqual(pastillesDe(ancien, 'pastille-specialite'), ['Actuariat']);

  // Ni Actuariat ni IA / Data (CLAIM-161) : « Métiers voisins », et l'alerte reprend ce critère.
  const voisin = await rendre({ ...base, jev_specialty: 'autre', jev_publishable: { specialty: false } });
  assert.deepEqual(pastillesDe(voisin, 'pastille-specialite'), ['Métiers voisins']);
  assert.match(voisin, /job-board\.html\?[^"]*specialty=autre[^"]*#alerte/);
  // Offre pas encore classée : aucune pastille de métier.
  const attente = await rendre({ ...base, jev_specialty: 'autre', jev_curation_status: 'pending', jev_publishable: { specialty: false }, branches: ['IARD'] });
  assert.deepEqual(pastillesDe(attente, 'pastille-specialite'), []);

  // Le Worker rend la même page : la copie est alignée sur api/offre.js.
  const copie = lire('src/pages/_offre-rendu.js');
  for (const motif of ['pastille-expertise', 'pastille-branche', 'listeLibelles(job.expertises)']) {
    assert.ok(copie.includes(motif), `src/pages/_offre-rendu.js : ${motif}`);
  }
  assert.ok(!/souscription_technique: 'Souscription technique'/.test(copie));
  console.log('OK expertises et branches (statique)');
})().catch((e) => { console.error(e); process.exitCode = 1; });
