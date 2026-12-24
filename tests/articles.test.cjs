/* CLAIM-61 — articles de l'Observatoire, rendus par le Worker (sans navigateur). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RACINE = path.join(__dirname, '..');
const CHEMIN = '/observatoire/qui-recrute-des-actuaires';
const ADRESSE = `https://claimyourjob.com/fr${CHEMIN}`;
const ENV = {
  API_URL: 'https://api.test/api/v1', SITE_URL: 'https://claimyourjob.com/fr',
  ASSETS: { fetch: async (r) => {
    const f = path.join(RACINE, new URL(r.url).pathname);
    return fs.existsSync(f) && fs.statSync(f).isFile() ? new Response(fs.readFileSync(f), { headers: { 'content-type': 'text/html' } }) : new Response('', { status: 404 });
  } },
};
async function visiter(url, init) {
  const { default: worker } = await import('../src/index.js');
  const original = global.fetch; const appels = [];
  global.fetch = async (u) => { appels.push(String(u)); return Response.json({ data: [], pagination: { total: 0, pages: 0 } }); };
  try { const r = await worker.fetch(new Request(url, init), ENV); return { r, html: await r.text(), appels }; }
  finally { global.fetch = original; }
}

test('l\'article est complet, dans la charte, sans appel à l\'API', async () => {
  const { r, html, appels } = await visiter(ADRESSE);
  assert.equal(r.status, 200);
  assert.equal(appels.length, 0, 'les chiffres sont une photo datée');
  assert.equal((html.match(/<h1[ >]/g) || []).length, 1);
  assert.ok(html.includes(`<link rel="canonical" href="${ADRESSE}">`));
  assert.ok(html.includes("Rédigé avec l'aide d'une IA, relu par un actuaire."));
  assert.ok(html.includes('Relevé du 24 décembre 2026') || /Relevé du \d{1,2}(er)? \S+ \d{4}/.test(html));
  assert.doesNotMatch(html, /STAGES:|undefined|NaN/);
  assert.match(html, /<a href="\/fr\/claim-observatoire\.html" class="on"/);
  assert.doesNotMatch(html, /<a href="\/fr\/job-board\.html" class="on"/);
  const donnees = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(donnees[0]['@type'], 'Article');
  assert.equal(donnees[0].author.name, 'Claim!', 'aucun nom de personne');
});

test('une seule adresse : les variantes redirigent, HEAD sans corps', async () => {
  for (const u of [`https://claimyourjob.com${CHEMIN}`, `https://claimyourjob.fr/fr${CHEMIN}`, `${ADRESSE}/`, `${ADRESSE}.html`]) {
    const { r } = await visiter(u);
    assert.equal(r.status, 301, u); assert.equal(r.headers.get('location'), ADRESSE, u);
  }
  assert.equal((await visiter(ADRESSE, { method: 'HEAD' })).html, '');
});

test('tant que l\'article n\'est pas ouvert : noindex, hors sitemap', async () => {
  const { ARTICLES } = await import('../src/pages/articles.js');
  const { html: xml } = await visiter('https://claimyourjob.com/fr/sitemap.xml');
  const { html } = await visiter(ADRESSE);
  const ouvert = ARTICLES[CHEMIN].ouvert;
  assert.equal(html.includes('content="noindex, follow"'), !ouvert);
  assert.equal(xml.includes(ADRESSE), ouvert);
});

test('les chiffres sont cohérents et les phrases leur correspondent', async () => {
  const { RELEVE: r } = await import('../src/pages/articles.js');
  const somme = (l) => l.reduce((t, [, n]) => t + n, 0);
  for (const l of [r.premiers, r.types, r.domaines]) l.forEach(([, n], i) => assert.ok(!i || n <= l[i - 1][1], 'liste triée'));
  assert.equal(somme(r.types), r.total, 'les types couvrent tous les postes');
  assert.ok(r.paris <= r.idf && r.idf + r.lyon + r.sansVille <= r.total);
  assert.ok(r.laDefense + r.boisColombes + r.nanterre <= r.idf - r.paris);
  // Ces phrases sont écrites à la main : si un contrôle échoue, réécrire la phrase.
  assert.equal(r.premiers.length, 10, '« Les dix premiers »');
  assert.equal(r.premiers[0][0], 'Groupama / Gan', '« arrive en tête »');
  assert.ok(r.premiers[0][1] > r.premiers[1][1], 'premier sans ex aequo');
  assert.equal(r.premiers[1][0], 'Emerique & Partners', '« suit »');
  assert.deepEqual(r.types.slice(0, 3).map(([n]) => n), ['Assureurs, mutuelles et assimilés', 'Cabinets de conseil', 'Cabinets de recrutement']);
  const part = (n) => n / r.total;
  assert.ok(part(r.types[1][1] + r.types[2][1]) > 0.36 && part(r.types[1][1] + r.types[2][1]) < 0.4, '« près de quatre sur dix »');
  assert.ok(Math.abs(part(r.types[0][1]) - 0.5) < 0.04, '« un poste sur deux »');
  assert.deepEqual(r.domaines.slice(0, 2).map(([n]) => n), ['Solvabilité II', 'Tarification']);
});
