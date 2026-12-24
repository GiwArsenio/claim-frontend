// Lieu ou contrat vide : le site n'affiche RIEN (ni « Lieu non précisé », ni
// « Non précisé », ni séparateur orphelin). Décision du propriétaire du 06/12/2026 (CLAIM-92).
// Surfaces : fiche rendue par api/offre.js, fiche rendue par le Worker
// (src/pages/_offre-rendu.js), cartes et détail du board, cartes de l'accueil.
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const assert = require('node:assert/strict');
const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const base = {
  id: 'x1', slug: 'actuaire-test', title: 'Actuaire', source: 'test', description_raw: 'Texte.',
  companies: { name: 'Acme', slug: 'acme' },
};
const cas = {
  complete: { ...base, ville: 'FR, Paris', contract_type: 'cdi' },
  lieuVide: { ...base, ville: '', contract_type: 'cdi' },
  contratAutre: { ...base, ville: 'FR, Paris', contract_type: 'autre' },
  lesDeux: { ...base, ville: '', contract_type: 'autre' },
  contratAbsent: { ...base, ville: '', contract_type: '' },
};

// Haut de la fiche (12/12/2026) : lieu et contrat en icône + texte
// (.faits-offre), la spécialité seule en pastille (.pastilles).
function pastillesDe(html) {
  const f = html.match(/<div class="faits-offre">([\s\S]*?)<\/div>\s*<div class="pastilles">([\s\S]*?)<\/div>/);
  assert.ok(f, 'blocs .faits-offre et .pastilles présents');
  return f[1] + f[2];
}
function verifierFiche(nom, html, c) {
  const p = pastillesDe(html);
  assert.ok(!html.includes('Lieu non précisé'), nom + ' : « Lieu non précisé » affiché');
  assert.ok(!p.includes('Non précisé'), nom + ' : « Non précisé » dans les pastilles');
  const lieu = p.includes('aria-label="Localisation : ');
  const contrat = /aria-label="Contrat : (CDI|CDD)"/.test(p);
  assert.equal(lieu, Boolean(c.ville), nom + ' : pastille de lieu');
  assert.equal(contrat, c.contract_type === 'cdi', nom + ' : pastille de contrat');
  if (c.ville) assert.ok(p.includes('Paris'));
  // JSON-LD : valide, sans texte « Non précisé », sans employmentType inventé.
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(ld['@type'], 'JobPosting');
  assert.ok(!JSON.stringify(ld).includes('précisé'), nom + ' : JSON-LD');
  assert.equal(ld.employmentType, c.contract_type === 'cdi' ? 'FULL_TIME' : undefined, nom + ' : employmentType');
  // CLAIM-71 (21/12/2026) : la ville seule, sans le code pays (« FR, Paris » → « Paris »).
  assert.equal(ld.jobLocation.address.addressLocality, c.ville ? c.ville.replace(/^[A-Z]{2},\s*/, '') : undefined, nom + ' : addressLocality');
  // Pas de séparateur orphelin dans les pastilles ni dans les balises meta.
  assert.ok(!/·|\|/.test(p.replace(/<[^>]+>/g, '')), nom + ' : séparateur dans les pastilles');
  const metas = (html.match(/<meta [^>]+>/g) || []).join('\n');
  assert.ok(!metas.includes('précisé'), nom + ' : meta');
}

(async () => {
  // 1. Fiche rendue par api/offre.js (appel du gestionnaire, API simulée).
  const handler = require('../api/offre.js');
  const fetchOrigine = global.fetch;
  for (const [nom, c] of Object.entries(cas)) {
    global.fetch = async () => ({ ok: true, json: async () => c });
    const html = await new Promise((resolve) => {
      handler({ query: { slug: c.slug } }, {
        status() { return this; }, setHeader() {}, send(v) { resolve(v); },
      });
    });
    verifierFiche('api/offre.js/' + nom, html, c);
  }
  global.fetch = fetchOrigine;

  // 2. Fiche rendue par le Worker.
  const { construire } = await import('../src/pages/_offre-rendu.js');
  for (const [nom, c] of Object.entries(cas)) {
    const { html } = await construire(c, 'https://claimyourjob.com/fr/offre/' + c.slug);
    verifierFiche('Worker/' + nom, html, c);
  }

  // 3. Board : cartes (cardMetadataHtml) et détail (pastillesOffreHtml).
  const board = lire('job-board.html');
  const extraire = (src, nom) => {
    const d = src.indexOf('function ' + nom + '(');
    assert.ok(d >= 0, nom + ' introuvable');
    return src.slice(d, src.indexOf('\n}', d) + 2);
  };
  const ctx = vm.createContext({});
  for (const f of ['icones.js', 'lieu.js', 'cartes-lignes.js']) vm.runInContext(lire('assets/' + f), ctx);
  const constContrat = board.match(/const CONTRACT_LABELS = \{[\s\S]*?\};/)[0];
  vm.runInContext(`${constContrat}
    function escapeHtml(x){return String(x);} function experienceLabel(){return '';}
    function salaryLabel(){return '';} function specialtyLabel(){return '';}
    function cardExperienceHtml(){return '';} function cardSalaryHtml(){return '';}
    const TELETRAVAIL_LABELS = {};
    ${['contratAffiche', 'cardFactHtml', 'cardLocationHtml', 'cardMetadataHtml', 'libelleTeletravail', 'listeAvantages', 'faitOffreHtml', 'faitsOffreHtml', 'pastillesOffreHtml']
      .map((n) => extraire(board, n)).join('\n')}`, ctx);
  for (const [nom, c] of Object.entries(cas)) {
    ctx.j = c;
    const carte = vm.runInContext('cardMetadataHtml(j)', ctx);
    const det = vm.runInContext('faitsOffreHtml(j) + pastillesOffreHtml(j)', ctx);
    assert.ok(!/non précisé/i.test(carte + det), 'board/' + nom + ' : texte « non précisé »');
    assert.equal(carte.includes('Localisation'), Boolean(c.ville), 'board/' + nom + ' : lieu sur la carte');
    assert.equal(carte.includes('Contrat'), c.contract_type === 'cdi', 'board/' + nom + ' : contrat sur la carte');
    assert.equal(det.includes('Localisation'), Boolean(c.ville), 'board/' + nom + ' : lieu dans le détail');
    assert.equal(det.includes('CDI'), c.contract_type === 'cdi', 'board/' + nom + ' : contrat dans le détail');
    if (!c.ville && c.contract_type !== 'cdi') {
      assert.equal(carte, '', 'board/' + nom + ' : aucune carte de faits vide');
      assert.equal(det, '', 'board/' + nom + ' : aucune pastille');
    }
  }

  // 4. Accueil : bandeau des faits de la carte.
  const accueil = lire('index.html');
  const ctx2 = vm.createContext({});
  for (const f of ['icones.js', 'lieu.js', 'cartes-lignes.js']) vm.runInContext(lire('assets/' + f), ctx2);
  const constContrats = accueil.match(/const CONTRATS = \{[\s\S]*?\};/)[0];
  vm.runInContext(`${constContrats}
    const echapper = (v) => String(v == null ? '' : v);
    function labelExperience(){return '';} function labelSalaire(){return '';}
    ${['libelleTeletravail', 'listeAvantages', 'badge', 'badgeLieu', 'bandeauMetadonnees'].map((n) => extraire(accueil, n)).join('\n')}`, ctx2);
  for (const [nom, c] of Object.entries(cas)) {
    ctx2.j = c;
    const b = vm.runInContext('bandeauMetadonnees(j)', ctx2);
    assert.ok(!/non précisé/i.test(b), 'accueil/' + nom + ' : texte « non précisé »');
    assert.equal(b.includes('Localisation'), Boolean(c.ville), 'accueil/' + nom + ' : lieu');
    assert.equal(b.includes('Contrat'), c.contract_type === 'cdi', 'accueil/' + nom + ' : contrat');
    if (!c.ville && c.contract_type !== 'cdi') assert.equal(b, '', 'accueil/' + nom + ' : bandeau vide');
  }
  // 5. Panneau « IA propose » du board : jamais « non précisé ».
  const ctx3 = vm.createContext({});
  vm.runInContext(`${constContrat}
    function escapeHtml(x){return String(x);}
    const JEV_SPECIALTY_LABELS = {actuariat:'Actuariat', autre:'Autre'};
    const JEV_EXPERIENCE_LABELS = {junior:'Junior'};
    ${['contratAffiche', 'jevProposalHtml'].map((n) => extraire(board, n)).join('\n')}`, ctx3);
  const panneau = (j) => { ctx3.j = { jev_curation_status: 'done', jev_publishable: {}, ...j };
    return vm.runInContext('jevProposalHtml(j)', ctx3); };
  const vide = [
    panneau({ contract_type: 'cdi', jev_contract: 'autre' }),   // moitié « autre »
    panneau({ contract_type: '', jev_contract: 'autre' }),
    panneau({ contract_type: 'autre', jev_contract: 'cdd' }),
    panneau({ contract_type: '', jev_contract: 'cdd', jev_curation_ats_conflict: true }),
  ];
  vide.forEach((h, i) => assert.ok(!/précisé/i.test(h), 'panneau IA ' + i + ' : « non précisé »'));
  assert.equal(vide[0], '', 'contrat proposé « autre » : aucune ligne');
  assert.equal(vide[1], '');
  assert.ok(!vide[2].includes('offre annoncée') && vide[2].includes('IA propose'), 'publié « autre » : partie renseignée seule');
  assert.ok(vide[3].includes('CDD'));
  const reel = panneau({ contract_type: 'cdi', jev_contract: 'cdd', jev_contract_probability: 0.8 });
  assert.ok(reel.includes('offre annoncée <strong>CDI</strong>') && reel.includes('IA propose <strong>CDD (80 %)'), 'vrais contrats différents : inchangé');
  assert.ok(!/précisé/i.test(panneau({ jev_experience: 'not_specified' })), 'expérience not_specified');

  // 6. Outil de relecture : aucun texte « non précisé » dans la page.
  assert.ok(!/non pr(é|e)cis/i.test(lire('claim-review.html')), 'claim-review.html');
  assert.ok(!/non pr(é|e)cis/i.test(lire('job-board.html') + lire('index.html')), 'board / accueil');
  console.log('lieu_contrat_vides : OK');
})().catch((e) => { console.error(e); process.exit(1); });
