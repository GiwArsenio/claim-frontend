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
  for (const [chemin, { ouvert }] of Object.entries(ARTICLES)) {
    const adresse = `https://claimyourjob.com/fr${chemin}`;
    const { r, html } = await visiter(adresse);
    assert.equal(r.status, 200, chemin);
    assert.equal((html.match(/<h1[ >]/g) || []).length, 1, chemin);
    assert.doesNotMatch(html, /STAGES:|undefined|NaN|Infinity/, chemin);
    assert.equal(html.includes('content="noindex, follow"'), !ouvert, chemin);
    assert.equal(xml.includes(adresse), ouvert, chemin);
    for (const [, w] of html.matchAll(/<i style="width:([\d.]+)%/g)) assert.ok(+w <= 100, `${chemin} : une barre dépasse (${w} %)`);
  }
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

test('salaires : le tableau et les phrases écrites à la main se tiennent', async () => {
  const { SALAIRES: s } = await import('../src/pages/articles.js');
  assert.equal(s.annonces.length, s.affichent - s.ecartes);
  s.annonces.forEach(([titre, , , bas, haut], i) => {
    assert.ok(haut === null || haut > bas, titre);
    assert.ok(!i || bas >= s.annonces[i - 1][3], `${titre} : liste triée`);
    assert.ok(bas > 30 && (haut || bas) <= 95, `${titre} : hors de l'échelle du graphique`);
  });
  assert.equal(Math.round(s.total / s.affichent), 7, '« une sur sept »');
  assert.equal(s.institut.parExperience[2][1], 100, '« la moyenne atteignait 100 000 € »');
  assert.ok(s.annonces.some((l) => l[1] === 'BNP Paribas Cardif' && l[3] === 72 && l[4] === 85), 'exemple cité');
});

test('métier : les phrases écrites à la main correspondent aux chiffres', async () => {
  const { METIER: m, RELEVE: r } = await import('../src/pages/articles.js');
  const somme = (l) => l.reduce((t, [, n]) => t + n, 0);
  assert.equal(m.total, r.total, 'mêmes annonces que « Qui recrute »');
  assert.equal(somme(m.experience), m.total, 'chaque annonce a une seule ligne d\'expérience');
  assert.equal(Object.values(m.titres).reduce((a, b) => a + b), m.total);
  for (const [nom, n] of [['Solvabilité II', m.domaines.solvabilite], ['Tarification', m.domaines.tarification], ['Provisionnement', m.domaines.provisionnement], ['Modélisation', m.domaines.modelisation], ['ALM (gestion actif-passif)', m.domaines.alm]]) {
    assert.equal(r.domaines.find((l) => l[0] === nom)[1], n, `${nom} : même chiffre dans les deux articles`);
  }
  m.outils.forEach(([, n], i) => assert.ok(!i || n <= m.outils[i - 1][1], 'liste triée'));
  assert.deepEqual(m.outils.slice(0, 2).map(([n]) => n), ['Python', 'Excel'], '« Python devant Excel »');
  const part = (n) => n / m.total;
  assert.ok(part(m.programmation) > 0.5 && part(m.programmation) < 0.56, '« un peu plus d\'une sur deux »');
  assert.ok(part(m.titres.actuaire) < 0.5, '« plus de la moitié des postes »');
  assert.equal(Math.round(m.total / m.experience[0][1]), 6, '« une sur six environ »');
  assert.ok(m.experience.every(([, n]) => n <= m.experience[2][1]) && m.experience[3][1] > m.experience[0][1], '« trois à cinq ans, le plus recherché »');
  assert.ok(part(m.anglais) > 0.27 && part(m.anglais) < 0.3, '« près de trois sur dix »');
  assert.ok(Math.abs(m.anglaisConseil / m.anglais - 0.5) < 0.04, '« la moitié »');
});
