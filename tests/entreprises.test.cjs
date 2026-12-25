/* CLAIM-62 — la page Entreprises, rendue par le Worker (sans navigateur). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RACINE = path.join(__dirname, '..');
const SITE = 'https://claimyourjob.com/fr';
const ENV = {
  API_URL: 'https://api.test/api/v1', SITE_URL: SITE,
  ASSETS: { fetch: async (r) => {
    const f = path.join(RACINE, new URL(r.url).pathname);
    return fs.existsSync(f) && fs.statSync(f).isFile() ? new Response(fs.readFileSync(f), { headers: { 'content-type': 'text/html' } }) : new Response('', { status: 404 });
  } },
};
let n = 0;
const offre = (slug, name, company_type, plus) => ({ slug: `offre-${++n}`, title: 'Actuaire', specialty: 'actuariat', contract_type: 'cdi', ville: 'FR, Paris', companies: slug && { slug, name, company_type }, ...plus });
const OFFRES = [
  offre('covea', 'Covéa', 'mutuelle'),
  offre('axa', 'AXA France', 'assureur'), offre('axa', 'AXA France', 'assureur', { contract_type: 'stage', ville: 'FR, Lyon' }),
  offre('axa', 'AXA France', 'assureur', { specialty: 'ia_data', ville: 'France' }),
  offre('piege', '<b>Piège</b> & Cie', 'constructor'),
  offre(null), // sans employeur : ni carte ni compte
];
// Deux pages, comme l'API au-delà de 300 offres.
const enPages = (u) => { const p = +new URL(u).searchParams.get('page'); return Response.json({ data: p === 1 ? OFFRES.slice(0, 3) : OFFRES.slice(3), pagination: { pages: 2, total: 6 } }); };
async function visiter(url, api = enPages, init) {
  const { default: worker } = await import('../src/index.js');
  const original = global.fetch; const appels = [];
  global.fetch = async (u) => { appels.push(String(u)); return api(String(u)); };
  try { const r = await worker.fetch(new Request(url, init), ENV); return { r, html: await r.text(), appels }; }
  finally { global.fetch = original; }
}
async function avec(etat, faire) {
  const { ouverture } = await import('../src/ouverture.js');
  const avant = ouverture.entreprises;
  ouverture.entreprises = etat;
  try { await faire(); } finally { ouverture.entreprises = avant; }
}

test('une carte par entreprise, de la plus à la moins pourvue, avec ses vrais nombres', async () => {
  const { r, html, appels } = await visiter(`${SITE}/entreprises`);
  assert.equal(r.status, 200);
  assert.equal(appels.length, 2, 'les deux pages, une seule fois chacune');
  assert.equal((html.match(/<h1[ >]/g) || []).length, 1);
  assert.doesNotMatch(html, /STAGES:|undefined|NaN|<b>Piège/);
  const cartes = html.match(/<li class="en-carte"[\s\S]*?<\/li>/g);
  assert.deepEqual(cartes.map((c) => c.match(/employeur=([^"]+)"/)[1]), ['axa', 'piege', 'covea'], 'puis par ordre alphabétique');
  const axa = cartes[0];
  for (const t of ['href="/fr/job-board.html?employeur=axa"', 'Voir les 3 offres', 'Actuariat 2', 'Data et IA 1', 'dont 1 stage ou alternance', 'Assureur']) assert.ok(axa.includes(t), t);
  assert.match(axa, /en-ville">(Lyon, Paris|Paris, Lyon)</, '« France » n\'est pas un lieu');
  assert.ok(html.includes('<b>3</b><span>entreprises et cabinets') && html.includes('<b>5</b><span>offres ouvertes'), 'le total est celui des cartes');
  assert.ok(html.includes('Mutuelle 1') && html.includes('Assureur 1'));
  assert.match(html, /<a href="\/fr\/entreprises" class="on"/);
  assert.doesNotMatch(html, /<a href="\/fr\/job-board\.html" class="on"/);
  const donnees = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(donnees[0]['@type'], 'CollectionPage');
});

test('rien d\'illustratif : les profils écrits à la main ne servent pas', async () => {
  const { html } = await visiter(`${SITE}/entreprises`);
  assert.doesNotMatch(html, /collaborateurs|Leader mondial|Effectif/i);
});

test('panne de l\'API : 503, une phrase et un lien, pas de faux zéro', async () => {
  for (const api of [async () => new Response('', { status: 500 }), async () => { throw new Error('réseau'); }]) {
    const { r, html } = await visiter(`${SITE}/entreprises`, api);
    assert.equal(r.status, 503);
    assert.ok(html.includes('momentanément indisponible') && !html.includes('<ul class="ob-stats">'));
  }
});

test('ouverte : au sitemap, l\'ancienne adresse, les variantes et les menus y mènent', () => avec(true, async () => {
  assert.ok((await visiter(`${SITE}/sitemap.xml`)).html.includes(`<loc>${SITE}/entreprises</loc>`));
  assert.doesNotMatch((await visiter(`${SITE}/entreprises`)).html, /noindex/);
  for (const u of [`${SITE}/claim-entreprises.html`, 'https://claimyourjob.fr/entreprises', `${SITE}/entreprises/`]) {
    const { r } = await visiter(u);
    assert.equal(r.status, 301, u); assert.equal(r.headers.get('location'), `${SITE}/entreprises`, u);
  }
  for (const p of ['/', '/job-board.html', '/observatoire', '/contact.html']) {
    const { html } = await visiter(SITE + p);
    assert.ok(html.includes('href="/fr/entreprises"') && !html.includes('claim-entreprises.html"'), p);
  }
}));

test('masquée : noindex, hors sitemap, menus vers la page en construction', () => avec(false, async () => {
  assert.ok(!(await visiter(`${SITE}/sitemap.xml`)).html.includes('/entreprises<'));
  assert.match((await visiter(`${SITE}/entreprises`)).html, /content="noindex, follow"/);
  assert.equal((await visiter(`${SITE}/claim-entreprises.html`)).r.status, 200);
  assert.ok((await visiter(`${SITE}/`)).html.includes('href="/fr/claim-entreprises.html"'));
}));
