/* CLAIM-163 — page « Stages en actuariat », rendue par le Worker (sans navigateur). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { STAGES } = require('./fixtures/stages.cjs');

const RACINE = path.join(__dirname, '..');
const ENV = {
  API_URL: 'https://api.test/api/v1', SITE_URL: 'https://claimyourjob.com/fr',
  ASSETS: { fetch: async (r) => {
    const f = path.join(RACINE, new URL(r.url).pathname);
    return fs.existsSync(f) ? new Response(fs.readFileSync(f), { headers: { 'content-type': 'text/html' } }) : new Response('', { status: 404 });
  } },
};
async function visiter(url, api, init) {
  const { default: worker } = await import('../src/index.js');
  const original = global.fetch; const appels = [];
  global.fetch = async (u) => { appels.push(String(u)); return api(String(u)); };
  try { const r = await worker.fetch(new Request(url, init), ENV); return { r, html: await r.text(), appels }; }
  finally { global.fetch = original; }
}
const page = (data) => () => Response.json({ data, pagination: { total: data.length, pages: 1 } });
const URL_PAGE = 'https://claimyourjob.com/fr/stage-actuariat';

test('la page porte les offres dans son HTML, avec le bon compte', async () => {
  const { r, html, appels } = await visiter(URL_PAGE, page(STAGES));
  assert.equal(r.status, 200);
  assert.match(appels[0], /contract=stage&specialty=actuariat/, 'mêmes filtres que la page des offres');
  assert.match(html, /<title>Stage en actuariat : 30 offres en France \| Claim!<\/title>/);
  assert.match(html, /30 stages ouverts chez 3 employeurs/);
  assert.equal(html.split('<li class="st-carte"').length - 1, 30);
  assert.ok(html.includes(`href="/fr/offre/${encodeURIComponent(STAGES[0].slug)}"`));
  assert.equal(html.split('<title>').length, 2, 'un seul titre');
  assert.equal(html.split('rel="canonical"').length, 2, 'une seule canonique');
  assert.equal(html.split('<h1>').length, 2, 'un seul h1');
  assert.ok(html.includes(`<link rel="canonical" href="${URL_PAGE}">`));
  assert.doesNotMatch(html, /STAGES:|noindex/);
});

test('un titre de source est nettoyé et échappé', async () => {
  const { html } = await visiter(URL_PAGE, page(STAGES));
  assert.ok(!html.includes('<b>S2</b>') && !html.includes('&amp;apos;'));
  assert.match(html, /100 \$&amp; H\/F<\/a>/, 'le « $ » est gardé, le « H/F » répété est retiré');
});

test('les villes sont regroupées et les données structurées valides', async () => {
  const { html } = await visiter(URL_PAGE, page(STAGES));
  assert.match(html, /data-lieu="paris" aria-pressed="false">Paris <span>14</);
  assert.match(html, /data-lieu="saint-denis" aria-pressed="false">Saint[ -]Denis <span>6</, 'Saint Denis et Saint-Denis ensemble');
  const [fil, liste] = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]);
  assert.equal(fil['@type'], 'BreadcrumbList');
  assert.equal(liste.numberOfItems, 30);
  assert.match(liste.itemListElement[0].url, /^https:\/\/claimyourjob\.com\/fr\/offre\//);
});

test('toutes les pages de l\'API sont lues, sans fiche de test', async () => {
  const { html, appels } = await visiter(URL_PAGE, (u) => {
    const p = Number(new URL(u).searchParams.get('page'));
    return Response.json({ data: p === 1 ? STAGES.slice(0, 20) : [...STAGES.slice(20), { slug: 'test-x', title: 'X' }], pagination: { pages: 2 } });
  });
  assert.equal(appels.length, 2);
  assert.equal(html.split('<li class="st-carte"').length - 1, 30);
});

test('API en panne : 503, page lisible, rien en cache', async () => {
  for (const api of [() => new Response('', { status: 500 }), () => { throw new Error('réseau'); }]) {
    const { r, html } = await visiter(URL_PAGE, api);
    assert.equal(r.status, 503);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.match(html, /momentanément indisponible/);
    assert.match(html, /id="ft"/);
  }
});

test('aucune offre : 200 et un message, singulier correct avec une seule', async () => {
  const vide = await visiter(URL_PAGE, page([]));
  assert.equal(vide.r.status, 200);
  assert.match(vide.html, /Aucun stage en actuariat n&#39;est ouvert|Aucun stage en actuariat n'est ouvert/);
  const un = await visiter(URL_PAGE, page(STAGES.slice(0, 1)));
  assert.match(un.html, /1 stage ouvert chez 1 employeur, relevé directement/);
  assert.match(un.html, /Stage en actuariat : 1 offre en France/);
});

test('une seule adresse : les variantes redirigent, HEAD sans corps, sitemap et liens', async () => {
  for (const u of ['https://claimyourjob.com/stage-actuariat', 'https://claimyourjob.fr/stage-actuariat', `${URL_PAGE}/`, `${URL_PAGE}.html`]) {
    const { r } = await visiter(u, page(STAGES));
    assert.equal(r.status, 301, u);
    assert.equal(r.headers.get('location'), URL_PAGE, u);
  }
  assert.equal((await visiter(URL_PAGE, page(STAGES), { method: 'HEAD' })).html, '');
  const { html: xml } = await visiter('https://claimyourjob.com/fr/sitemap.xml', page([]));
  assert.ok(xml.includes(`<loc>${URL_PAGE}</loc>`));
  for (const f of ['index.html', 'job-board.html']) {
    assert.ok(fs.readFileSync(path.join(RACINE, f), 'utf8').includes('href="/stage-actuariat"'), f);
  }
});

test('ancienneté : mêmes libellés que la page des offres', async () => {
  const { anciennete } = await import('../src/pages/stages.js');
  const m = Date.parse('2026-12-24T12:00:00Z');
  const il = (j) => anciennete(new Date(m - j * 86400000).toISOString(), m);
  assert.deepEqual([0, 1, 3, 8, 15, 35, 65].map(il), ["Aujourd'hui", 'Il y a 1 jour', 'Il y a 3 jours', 'Il y a 1 semaine', 'Il y a 2 semaines', 'Il y a 1 mois', 'Il y a 2 mois']);
  assert.deepEqual([anciennete(null), anciennete('x'), il(-2)], ['', '', '']);
});
