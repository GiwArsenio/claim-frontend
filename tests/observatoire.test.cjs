/* CLAIM-61 — la page Observatoire et son interrupteur (src/ouverture.js), sans navigateur. */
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
async function visiter(url, init) {
  const { default: worker } = await import('../src/index.js');
  const original = global.fetch;
  global.fetch = async () => Response.json({ data: [], pagination: { total: 0, pages: 0 } });
  try { const r = await worker.fetch(new Request(url, init), ENV); return { r, html: await r.text() }; }
  finally { global.fetch = original; }
}
async function avec(etat, faire) {
  const { ouverture } = await import('../src/ouverture.js');
  const avant = ouverture.observatoire;
  ouverture.observatoire = etat;
  try { await faire(); } finally { ouverture.observatoire = avant; }
}

test('la page est complète et présente chaque article prêt', async () => {
  const { ARTICLES } = await import('../src/pages/articles.js');
  const { VISUELS } = await import('../src/pages/observatoire.js');
  const { r, html } = await visiter(`${SITE}/observatoire`);
  assert.equal(r.status, 200);
  assert.equal((html.match(/<h1[ >]/g) || []).length, 1);
  assert.ok(html.includes(`<link rel="canonical" href="${SITE}/observatoire">`));
  assert.doesNotMatch(html, /STAGES:|undefined|NaN|Infinity/);
  for (const [chemin, a] of Object.entries(ARTICLES)) {
    assert.equal(html.includes(`<a href="/fr${chemin}">`), a.ouvert, chemin);
    if (a.ouvert) assert.ok(VISUELS[chemin], `${chemin} : visuel manquant`);
  }
  const donnees = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(donnees[0]['@type'], 'CollectionPage');
  assert.equal((await visiter(`${SITE}/observatoire`, { method: 'HEAD' })).html, '');
});

test('les chiffres de la page viennent des articles', async () => {
  const { RELEVE: r, SALAIRES: s, METIER: m } = await import('../src/pages/articles.js');
  const { html } = await visiter(`${SITE}/observatoire`);
  assert.ok(r.total === s.total && r.total === m.total && r.date === s.date && r.date === m.date, 'un seul relevé : la page donne une seule date');
  for (const n of [r.total, r.employeurs, `${s.apec.mediane}&nbsp;000&nbsp;€`, `1 sur ${Math.round(s.total / s.affichent)}`, `${Math.round(r.idf / r.total * 100)}&nbsp;%`]) {
    assert.ok(html.includes(`<b>${n}</b>`), String(n));
  }
});

test('les variantes d\'adresse redirigent, dans les deux positions', async () => {
  for (const etat of [true, false]) await avec(etat, async () => {
    for (const u of ['https://claimyourjob.com/observatoire', 'https://claimyourjob.fr/fr/observatoire', `${SITE}/observatoire/`, `${SITE}/observatoire.html`]) {
      const { r } = await visiter(u);
      assert.equal(r.status, 301, u); assert.equal(r.headers.get('location'), `${SITE}/observatoire`, u);
    }
  });
});

test('ouvert : indexable, au sitemap, l\'ancienne adresse et les menus y mènent', () => avec(true, async () => {
  const { html: xml } = await visiter(`${SITE}/sitemap.xml`);
  assert.ok(xml.includes(`<loc>${SITE}/observatoire</loc>`) && xml.includes(`<loc>${SITE}/observatoire/salaire-actuaire</loc>`));
  assert.doesNotMatch((await visiter(`${SITE}/observatoire`)).html, /noindex/);
  const { r } = await visiter(`${SITE}/claim-observatoire.html`);
  assert.equal(r.status, 301); assert.equal(r.headers.get('location'), `${SITE}/observatoire`);
  for (const p of ['/', '/job-board.html', '/emploi-actuaire', '/contact.html', '/observatoire']) {
    const { html } = await visiter(SITE + p);
    assert.ok(html.includes('href="/fr/observatoire"') && !html.includes('claim-observatoire.html"'), p);
  }
}));

test('fermé : noindex, hors sitemap, menus vers la page en construction', () => avec(false, async () => {
  const { html: xml } = await visiter(`${SITE}/sitemap.xml`);
  assert.ok(!xml.includes('/observatoire'));
  for (const p of ['/observatoire', '/observatoire/salaire-actuaire']) assert.match((await visiter(SITE + p)).html, /content="noindex, follow"/, p);
  assert.equal((await visiter(`${SITE}/claim-observatoire.html`)).r.status, 200);
  const { html } = await visiter(`${SITE}/`);
  assert.ok(html.includes('href="/fr/claim-observatoire.html"') && !html.includes('href="/fr/observatoire"'));
  assert.ok(!html.includes('/observatoire/') && html.includes('id="carte-france"') && html.includes('id="titre-qui"'), 'accueil : seule la section Observatoire disparaît');
}));
