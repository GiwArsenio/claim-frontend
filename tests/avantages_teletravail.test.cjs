// CLAIM-123 / CLAIM-124 — Avantages (« +Package » sur la carte, pastilles sur la fiche) et télétravail.
// Contrôles sans navigateur : fonctions extraites de job-board.html et index.html, fiche rendue par api/offre.js.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const extraire = (html, noms) => noms.map((n) => {
  const d = html.indexOf('function ' + n + '(');
  assert.ok(d >= 0, `fonction ${n} absente`);
  return html.slice(d, html.indexOf('\n}', d) + 2);
}).join('\n');
const nouveauContexte = (html, noms, echappeur) => {
  const ctx = vm.createContext({});
  vm.runInContext(echappeur + '\n' + extraire(html, noms), ctx);
  return (expr, vars) => { Object.assign(ctx, vars); return vm.runInContext(expr, ctx); };
};
const ECH = `function escapeHtml(v){return String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
const echapper = escapeHtml;`;

const board = lire('job-board.html');
const accueil = lire('index.html');
const jeux = [['job-board.html', board], ['index.html', accueil]];

// ── 1. Télétravail : libellé de l'API, repli, jamais d'anglais ────────────
for (const [nom, src] of jeux) {
  const ev = nouveauContexte(src, ['libelleTeletravail', 'aPackage'], ECH);
  const t = (j) => ev('libelleTeletravail(j)', { j });
  assert.equal(t({ teletravail: { forme: 'partiel', jours: 2, libelle: 'Télétravail 2 j/sem' }, remote_policy: 'hybrid' }), 'Télétravail 2 j/sem', nom);
  assert.equal(t({ teletravail: { forme: 'total', jours: null, libelle: 'Télétravail total' } }), 'Télétravail total', nom);
  assert.equal(t({ remote_policy: 'hybrid' }), 'Télétravail', `${nom} : repli hybrid`);
  assert.equal(t({ remote_policy: 'remote' }), 'Télétravail total', `${nom} : repli remote`);
  assert.equal(t({ remote_policy: 'full_remote' }), 'Télétravail total', `${nom} : repli full_remote`);
  for (const rien of [{}, { remote_policy: 'not_specified' }, { remote_policy: 'on_site' }, { teletravail: null },
    { teletravail: {} }, { teletravail: { libelle: 5 } }, { teletravail: 'hybrid' }]) assert.equal(t(rien), '', `${nom} : ${JSON.stringify(rien)}`);
  // « +Package » : Intéressement, Participation ou Abondement ; Forfait mobilité seul = non.
  const p = (a) => ev('aPackage(j)', { j: { avantages: a } });
  assert.equal(p(['Intéressement']), true, nom);
  assert.equal(p(['Participation']), true, nom);
  assert.equal(p(['Abondement']), true, nom);
  assert.equal(p(['Forfait mobilité', 'Abondement']), true, nom);
  assert.equal(p(['Forfait mobilité']), false, `${nom} : forfait mobilité seul`);
  assert.equal(p([]), false, nom);
  assert.equal(p(null), false, nom);
  assert.equal(ev('aPackage(j)', { j: {} }), false, nom);
  assert.equal(ev('aPackage(j)', { j: { avantages: 'Participation' } }), false, `${nom} : mal formé`);
}
// Plus aucun affichage de remote_policy brut.
for (const [nom, src] of jeux.concat([['api/offre.js', lire('api/offre.js')], ['src/pages/_offre-rendu.js', lire('src/pages/_offre-rendu.js')]])) {
  assert.ok(!/\[j(ob)?\.remote_policy\]/.test(src), `${nom} : table remote_policy → libellé anglais/ancien`);
  assert.ok(!/Hybride/.test(src), `${nom} : « Hybride » ne doit plus apparaître`);
}

// ── 2. Carte du board : +Package, aucune pastille d'avantage ──────────────
{
  const CL = lire('assets/cartes-lignes.js');
  const ctx = vm.createContext({});
  vm.runInContext(CL, ctx);
  vm.runInContext(ECH + '\n' + extraire(board, ['libelleTeletravail', 'aPackage', 'cardTagsHtml', 'cardSpecialtyHtml', 'skillLabels'])
    + `\nconst SKILLS_FAMILIES = { outils: 'Outils', data: 'D', methodes: 'M', actuariat: 'A', reglementation: 'R' };`, ctx);
  const tags = (j) => { ctx.j = j; return vm.runInContext("cardTagsHtml('Actuariat', j)", ctx); };
  const avec = tags({ avantages: ['Intéressement', 'Participation', 'Forfait mobilité'] });
  assert.equal((avec.match(/\+Package/g) || []).length >= 1, true, 'carte : +Package attendu');
  assert.ok(!/>Intéressement<|>Participation<|>Abondement<|>Forfait mobilité</.test(avec), 'carte : aucune pastille d\'avantage');
  assert.ok(!tags({ avantages: ['Forfait mobilité'] }).includes('+Package'), 'forfait mobilité seul : pas de +Package');
  assert.ok(!tags({ avantages: [] }).includes('+Package'));
  assert.ok(!tags({}).includes('+Package'), 'API actuelle : rien');
}
// Accueil : même règle, branchée dans etiquettesCarte.
assert.match(accueil, /if \(aPackage\(j\)\) elements\.push/, 'accueil : +Package');
assert.match(board, /if \(aPackage\(j\)\) elements\.push/, 'board : +Package');
assert.ok(!/class="pastille pastille-avantage"/.test(accueil), 'accueil : pas de pastille d\'avantage');

// ── 3. Détail du board : pastilles d'avantages et télétravail ─────────────
{
  const ctx = vm.createContext({});
  vm.runInContext(ECH + '\nfunction specialtyLabel(){return "Actuariat";}\nfunction formaterLieu(){return "";}\nfunction contratAffiche(){return "";}\nfunction experienceLabel(){return "";}\nfunction salaryLabel(){return "";}\nconst ICONES={icone(){return "";}};\n'
    + extraire(board, ['libelleTeletravail', 'faitOffreHtml', 'faitsOffreHtml', 'pastillesOffreHtml']), ctx);
  const ev = (e, j) => { ctx.j = j; return vm.runInContext(e, ctx); };
  const past = ev('pastillesOffreHtml(j)', { avantages: ['Intéressement', 'Forfait mobilité', '<img src=x onerror=1>'] });
  assert.equal((past.match(/pastille-avantage/g) || []).length, 3, 'détail : une pastille par avantage');
  assert.ok(!past.includes('<img'), 'détail : libellé échappé');
  assert.ok(!ev('pastillesOffreHtml(j)', {}).includes('avantage'), 'détail : rien sans le champ');
  assert.ok(ev('faitsOffreHtml(j)', { teletravail: { libelle: 'Télétravail 2 j/sem' } }).includes('Télétravail 2 j/sem'));
  assert.ok(ev('faitsOffreHtml(j)', { teletravail: { libelle: '<b>x</b>' } }).includes('&lt;b&gt;'), 'détail : télétravail échappé');
  assert.ok(!/hybrid/i.test(ev('faitsOffreHtml(j)', { remote_policy: 'hybrid' })), 'détail : pas de « hybrid »');
}

// ── 4. Fiche rendue (api/offre.js) ────────────────────────────────────────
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
const pastilles = (h) => h.match(/<div class="pastilles">([\s\S]*?)<\/div>/)[1];
const avantagesDe = (h) => [...pastilles(h).matchAll(/<span class="pastille pastille-avantage">([^<]*)<\/span>/g)].map((m) => m[1]);
const faits = (h) => h.match(/class="faits-offre"[\s\S]*?<\/div>/)[0];

(async () => {
  const f = await rendre({ ...base, avantages: ['Intéressement', 'Forfait mobilité'], teletravail: { forme: 'partiel', jours: 2, libelle: 'Télétravail 2 j/sem' } });
  assert.deepEqual(avantagesDe(f), ['Intéressement', 'Forfait mobilité'], 'fiche : une pastille par avantage, en haut');
  assert.ok(!f.includes('+Package'), 'fiche : pas de +Package');
  assert.ok(faits(f).includes('Télétravail 2 j/sem'), 'fiche : libellé télétravail');
  const pirate = await rendre({ ...base, avantages: ['<img src=x onerror=1>'], teletravail: { libelle: '<script>1</script>' } });
  assert.ok(!pirate.includes('<img src=x') && !faits(pirate).includes('<script>'), 'fiche : échappement');
  const repli = await rendre({ ...base, remote_policy: 'hybrid' });
  assert.ok(faits(repli).includes('Télétravail'), 'fiche : repli hybrid');
  assert.ok(!faits(repli).includes('partiel'), 'fiche : plus de « partiel » (14/12/2026)');
  assert.ok(!/hybrid/i.test(faits(repli)), 'fiche : pas de « hybrid »');
  assert.ok((await rendre({ ...base, remote_policy: 'remote' })).includes('Télétravail total'));
  for (const extra of [{}, { avantages: [], teletravail: null }, { avantages: null }, { avantages: 'x', teletravail: 3 }, { remote_policy: 'not_specified' }]) {
    const h = await rendre({ ...base, ...extra });
    assert.deepEqual(avantagesDe(h), [], JSON.stringify(extra));
    assert.ok(!faits(h).includes('Télétravail'), JSON.stringify(extra));
  }
  // Le Worker rend la même page : copie alignée.
  const copie = lire('src/pages/_offre-rendu.js');
  for (const m of ['pastille-avantage', 'libelleTeletravail(job)', 'listeLibelles(job.avantages)']) assert.ok(copie.includes(m), m);
  console.log('OK avantages et télétravail (statique)');
})().catch((e) => { console.error(e); process.exitCode = 1; });
