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

function pastillesDe(html) {
  const m = html.match(/<div class="pastilles">([\s\S]*?)<\/div>/);
  assert.ok(m, 'bloc .pastilles présent');
  return m[1];
}
function verifierFiche(nom, html, c) {
  const p = pastillesDe(html);
  assert.ok(!html.includes('Lieu non précisé'), nom + ' : « Lieu non précisé » affiché');
  assert.ok(!p.includes('Non précisé'), nom + ' : « Non précisé » dans les pastilles');
  const lieu = p.includes('pastille-ville');
  const contrat = /<span class="pastille">(CDI|CDD)<\/span>/.test(p);
  assert.equal(lieu, Boolean(c.ville), nom + ' : pastille de lieu');
  assert.equal(contrat, c.contract_type === 'cdi', nom + ' : pastille de contrat');
  if (c.ville) assert.ok(p.includes('Paris'));
  // JSON-LD : valide, sans texte « Non précisé », sans employmentType inventé.
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(ld['@type'], 'JobPosting');
  assert.ok(!JSON.stringify(ld).includes('précisé'), nom + ' : JSON-LD');
  assert.equal(ld.employmentType, c.contract_type === 'cdi' ? 'FULL_TIME' : undefined, nom + ' : employmentType');
  assert.equal(ld.jobLocation.address.addressLocality, c.ville || undefined, nom + ' : addressLocality');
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
    ${['contratAffiche', 'cardFactHtml', 'cardLocationHtml', 'cardMetadataHtml', 'pastillesOffreHtml']
      .map((n) => extraire(board, n)).join('\n')}`, ctx);
  for (const [nom, c] of Object.entries(cas)) {
    ctx.j = c;
    const carte = vm.runInContext('cardMetadataHtml(j)', ctx);
    const det = vm.runInContext('pastillesOffreHtml(j)', ctx);
    assert.ok(!/non précisé/i.test(carte + det), 'board/' + nom + ' : texte « non précisé »');
    assert.equal(carte.includes('Localisation'), Boolean(c.ville), 'board/' + nom + ' : lieu sur la carte');
    assert.equal(carte.includes('Contrat'), c.contract_type === 'cdi', 'board/' + nom + ' : contrat sur la carte');
    assert.equal(det.includes('pastille-ville'), Boolean(c.ville), 'board/' + nom + ' : lieu dans le détail');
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
    ${['badge', 'badgeLieu', 'bandeauMetadonnees'].map((n) => extraire(accueil, n)).join('\n')}`, ctx2);
  for (const [nom, c] of Object.entries(cas)) {
    ctx2.j = c;
    const b = vm.runInContext('bandeauMetadonnees(j)', ctx2);
    assert.ok(!/non précisé/i.test(b), 'accueil/' + nom + ' : texte « non précisé »');
    assert.equal(b.includes('Localisation'), Boolean(c.ville), 'accueil/' + nom + ' : lieu');
    assert.equal(b.includes('Contrat'), c.contract_type === 'cdi', 'accueil/' + nom + ' : contrat');
    if (!c.ville && c.contract_type !== 'cdi') assert.equal(b, '', 'accueil/' + nom + ' : bandeau vide');
  }
  console.log('lieu_contrat_vides : OK');
})().catch((e) => { console.error(e); process.exit(1); });
