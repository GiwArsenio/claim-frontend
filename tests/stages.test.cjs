/* CLAIM-163 — page « Stages en actuariat », rendue par le Worker (sans navigateur). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { STAGES, EMPLOIS, CHARGES, VOISINS, JUNIORS, PAS_JUNIORS } = require('./fixtures/stages.cjs');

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
  // Liens retirés de l'accueil à la demande du propriétaire (28/12/2026).
  assert.ok(fs.readFileSync(path.join(RACINE, 'job-board.html'), 'utf8').includes('href="/stage-actuariat"'));
});

test('ancienneté : mêmes libellés que la page des offres', async () => {
  const { anciennete } = await import('../src/pages/listes.js');
  const m = Date.parse('2026-12-24T12:00:00Z');
  const il = (j) => anciennete(new Date(m - j * 86400000).toISOString(), m);
  assert.deepEqual([0, 1, 3, 8, 15, 35, 65].map(il), ["Aujourd'hui", 'Il y a 1 jour', 'Il y a 3 jours', 'Il y a 1 semaine', 'Il y a 2 semaines', 'Il y a 1 mois', 'Il y a 2 mois']);
  assert.deepEqual([anciennete(null), anciennete('x'), il(-2)], ['', '', '']);
});

test('CLAIM-165 — la page « Emploi actuaire » liste les CDI et CDD du filtre Actuariat', async () => {
  const adresse = 'https://claimyourjob.com/fr/emploi-actuaire';
  const { r, html, appels } = await visiter(adresse, page(EMPLOIS));
  assert.equal(r.status, 200);
  assert.match(appels[0], /contract=cdi,cdd&specialty=actuariat/);
  assert.match(html, /<title>Emploi actuaire : 25 offres en France \| Claim!<\/title>/, 'un lieu vide ou sans code ne retire pas « en France »');
  assert.match(html, /<h1>Emploi actuaire<\/h1>/);
  assert.match(html, /25 offres ouvertes en CDI et CDD chez 3 employeurs, relevées directement/);
  assert.ok(html.includes(`<link rel="canonical" href="${adresse}">`));
  assert.equal(html.split('<span class="st-tag">CDD</span>').length - 1, 5);
  assert.ok(html.includes('href="/fr/job-board.html?contract=cdi,cdd&amp;specialty=actuariat#alerte"'));
  assert.doesNotMatch(html, /class="st-ville" data-lieu="(ile-de-france|france)?" aria-pressed="false"/, 'une région n\'est pas une ville');
  assert.ok(html.includes('href="/fr/stage-actuariat"'), 'lien vers les stages');
  assert.doesNotMatch(html, /stagiaires|nouveaux stages/, 'aucun texte de la page des stages');
  assert.equal((await visiter('https://claimyourjob.fr/emploi-actuaire.html', page([]))).r.headers.get('location'), adresse);
  const { html: xml } = await visiter('https://claimyourjob.com/fr/sitemap.xml', page([]));
  assert.ok(xml.includes(`<loc>${adresse}</loc>`));
  const stages = await visiter(URL_PAGE, page(STAGES));
  assert.ok(stages.html.includes('href="/fr/emploi-actuaire"'), 'lien depuis les stages');
  for (const f of ['job-board.html']) assert.ok(fs.readFileSync(path.join(RACINE, f), 'utf8').includes('href="/emploi-actuaire"'), f);
});

test('CLAIM-165 — une offre à l\'étranger retire « en France » du titre', async () => {
  const { html } = await visiter('https://claimyourjob.com/fr/emploi-actuaire', page([...EMPLOIS, { ...EMPLOIS[0], slug: 'x', ville: 'MA, Casablanca' }]));
  assert.match(html, /<title>Emploi actuaire : 26 offres \| Claim!<\/title>/);
});

test('CLAIM-165 — la page prête est gardée : fraîche, vieillie, et jamais une panne', async () => {
  const { default: worker } = await import('../src/index.js');
  const boite = new Map(); const originalFetch = global.fetch; const originalDate = Date.now;
  let appels = 0; let enPanne = true; let decalage = 0;
  global.caches = { default: {
    match: async (q) => (boite.has(q.url) ? boite.get(q.url).clone() : undefined),
    put: async (q, r) => { boite.set(q.url, r); },
  } };
  global.fetch = async () => { appels += 1; return enPanne ? new Response('', { status: 500 }) : Response.json({ data: EMPLOIS, pagination: { pages: 1 } }); };
  Date.now = () => originalDate() + decalage;
  const taches = [];
  const aller = async (chemin) => {
    const r = await worker.fetch(new Request(`https://claimyourjob.com/fr${chemin}`), ENV, { waitUntil: (p) => taches.push(p) });
    return { r, html: await r.text() };
  };
  try {
    assert.equal((await aller('/emploi-actuaire')).r.status, 503);
    assert.equal(boite.size, 0, 'une panne ne se garde pas');
    enPanne = false;
    assert.equal((await aller('/emploi-actuaire')).r.status, 200);
    assert.equal(appels, 2);
    const seconde = await aller('/emploi-actuaire');
    assert.equal(appels, 2, 'fraîche : aucun appel à l\'API');
    assert.match(seconde.html, /25 offres ouvertes/);
    assert.equal(seconde.r.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.match(seconde.r.headers.get('cache-control'), /s-maxage=600/);
    assert.match(seconde.r.headers.get('cache-control'), /max-age=0, must-revalidate/, 'le navigateur ne montre pas une ancienne copie');
    decalage = 11 * 60 * 1000; enPanne = true;
    assert.equal((await aller('/emploi-actuaire')).r.status, 200, 'vieillie : servie même si l\'API tombe');
    await Promise.all(taches);
    assert.equal(appels, 3, 'et refaite en arrière-plan');
    assert.match(await [...boite.values()][0].clone().text(), /25 offres ouvertes/, 'la panne n\'écrase pas la bonne page');
    enPanne = false;
    assert.match((await aller('/stage-actuariat')).html, /<h1>Stages en actuariat/, 'chaque page a sa place');
    // CLAIM-195 : une mise en ligne ne laisse pas voir la page de la version d'avant.
    decalage = 0; await aller('/emploi-actuaire'); const avant = appels;
    await aller('/emploi-actuaire'); assert.equal(appels, avant);
    ENV.CF_VERSION_METADATA = { id: 'nouvelle' };
    await aller('/emploi-actuaire'); assert.equal(appels, avant + 1, 'nouvelle version : page refaite');
    delete ENV.CF_VERSION_METADATA;
  } finally { global.fetch = originalFetch; Date.now = originalDate; delete global.caches; }
});

test('CLAIM-169 — chargé d\'études actuarielles : toutes les écritures du métier, et rien d\'autre', async () => {
  const adresse = 'https://claimyourjob.com/fr/charge-etudes-actuarielles';
  const { r, html, appels } = await visiter(adresse, page([...VOISINS, ...EMPLOIS, ...CHARGES]));
  assert.equal(r.status, 200);
  assert.match(appels[0], /contract=cdi,cdd&specialty=actuariat/, 'ni stage ni alternance');
  const slugs = [...html.matchAll(/<h2><a href="\/fr\/offre\/([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(slugs, CHARGES.map((o) => o.slug));
  assert.match(html, /<title>Chargé d&#39;études actuarielles : 6 offres en France \| Claim!<\/title>/);
  assert.match(html, /<h1>Chargé d'études actuarielles<\/h1>/);
  assert.ok(html.includes(`<link rel="canonical" href="${adresse}">`));
  assert.match(html, /toutes les nouvelles offres d'emploi en actuariat/, 'la portée de l\'alerte est dite');
  assert.match(html, /data-lieu="paris"/);
  assert.doesNotMatch(html, /class="st-ville" data-lieu="nantes"/, 'pas de bouton pour une seule offre');
  assert.equal((await visiter('https://claimyourjob.fr/charge-etudes-actuarielles/', page([]))).r.headers.get('location'), adresse);
  const rien = await visiter(adresse, page(VOISINS));
  assert.equal(rien.r.status, 200);
  assert.match(rien.html, /Aucune offre de chargé d'études/);
  const { html: xml } = await visiter('https://claimyourjob.com/fr/sitemap.xml', page([]));
  assert.ok(xml.includes(`<loc>${adresse}</loc>`));
  for (const autre of ['stage-actuariat', 'emploi-actuaire']) {
    assert.ok((await visiter(`https://claimyourjob.com/fr/${autre}`, page(EMPLOIS))).html.includes('href="/fr/charge-etudes-actuarielles"'), autre);
  }
  for (const f of ['job-board.html']) assert.ok(fs.readFileSync(path.join(RACINE, f), 'utf8').includes('href="/charge-etudes-actuarielles"'), f);
});

test('CLAIM-170 — actuaire junior : niveau du site corrigé par le titre, sans stage ni senior', async () => {
  const adresse = 'https://claimyourjob.com/fr/actuaire-junior';
  const { r, html, appels } = await visiter(adresse, page([...PAS_JUNIORS, ...JUNIORS]));
  assert.equal(r.status, 200);
  assert.match(appels[0], /jobs\?specialty=actuariat&/);
  const slugs = [...html.matchAll(/<h2><a href="\/fr\/offre\/([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(slugs, JUNIORS.map((o) => o.slug));
  assert.match(html, /<title>Actuaire junior : 5 offres en France \| Claim!<\/title>/);
  assert.match(html, /5 offres ouvertes chez/, 'pas « en CDI et CDD » : le contrat de certaines n\'est pas précisé');
  assert.ok(html.includes('href="/fr/job-board.html?contract=cdi,cdd&amp;experience=junior&amp;specialty=actuariat#alerte"'));
  assert.ok(html.includes(`<link rel="canonical" href="${adresse}">`));
  assert.equal((await visiter('https://claimyourjob.fr/actuaire-junior.html', page([]))).r.headers.get('location'), adresse);
  const { html: xml } = await visiter('https://claimyourjob.com/fr/sitemap.xml', page([]));
  assert.ok(xml.includes(`<loc>${adresse}</loc>`));
  for (const autre of ['stage-actuariat', 'emploi-actuaire', 'charge-etudes-actuarielles', 'actuaire-paris']) {
    assert.ok((await visiter(`https://claimyourjob.com/fr/${autre}`, page(EMPLOIS))).html.includes('href="/fr/actuaire-junior"'), autre);
  }
  for (const f of ['job-board.html']) assert.ok(fs.readFileSync(path.join(RACINE, f), 'utf8').includes('href="/actuaire-junior"'), f);
});

test('CLAIM-42 — affiches « en construction » : un seul H1, hors de Google, sans ancien contenu', async () => {
  const { html: xml } = await visiter('https://claimyourjob.com/fr/sitemap.xml', page([]));
  for (const f of ['claim-entreprises.html', 'claim-observatoire.html']) {
    const html = fs.readFileSync(path.join(RACINE, f), 'utf8');
    assert.equal((html.match(/<h1[ >]/g) || []).length, 1, f);
    assert.ok(html.includes('en construction') && html.includes('<meta name="robots" content="noindex, follow">'), f);
    assert.doesNotMatch(html, /contenu-archive|4 200\+|380 professionnels/, f);
    assert.ok(!xml.includes(f), `${f} ne doit pas être dans le sitemap`);
  }
});

test('CLAIM-42 — image de partage : adresse directe, dimensions et texte déclarés', () => {
  const pages = fs.readdirSync(RACINE).filter((f) => f.endsWith('.html')).concat('api/offre.js', 'src/pages/_offre-rendu.js');
  let vues = 0;
  for (const f of pages) {
    const s = fs.readFileSync(path.join(RACINE, f), 'utf8');
    if (!s.includes('og-image.png')) continue;
    vues += 1;
    assert.doesNotMatch(s, /\/fr\/assets\/og-image|\$\{SITE_URL\}\/assets\/og-image/, `${f} : adresse redirigée`);
    for (const p of ['width" content="1200"', 'height" content="630"', 'alt" content="']) assert.ok(s.includes(`og:image:${p}`), `${f} : ${p}`);
  }
  assert.ok(vues >= 10, `${vues} pages vues`);
});

test('CLAIM-171 — actuaire à Paris : filtre de lieu, employeurs cités, alerte sur Paris', async () => {
  const adresse = 'https://claimyourjob.com/fr/actuaire-paris';
  const paris = EMPLOIS.filter((o) => o.ville === 'FR, Paris');
  const { r, html, appels } = await visiter(adresse, page(paris));
  assert.equal(r.status, 200);
  assert.match(appels[0], /contract=cdi,cdd&lieu=paris&specialty=actuariat/);
  assert.ok(html.includes(`<title>Actuaire à Paris : ${paris.length} offres | Claim!</title>`));
  assert.ok(html.includes(`${paris.length} offres ouvertes à Paris, en CDI et CDD, chez`));
  assert.match(html, /name="description" content="[^"]*employeurs : (Assurance Alpha|Mutuelle Bêta|Conseil Gamma)/);
  assert.doesNotMatch(html, /class="st-villes"/);
  assert.ok(html.includes('href="/fr/job-board.html?contract=cdi,cdd&amp;lieu=paris&amp;specialty=actuariat#alerte"'));
  assert.ok(html.includes('lieu=ile-de-france-hors-paris'));
  assert.ok(html.includes(`<link rel="canonical" href="${adresse}">`));
  assert.equal((await visiter('https://claimyourjob.fr/actuaire-paris', page([]))).r.headers.get('location'), adresse);
  const { html: xml } = await visiter('https://claimyourjob.com/fr/sitemap.xml', page([]));
  assert.ok(xml.includes(`<loc>${adresse}</loc>`));
  assert.ok((await visiter('https://claimyourjob.com/fr/emploi-actuaire', page(EMPLOIS))).html.includes('href="/fr/actuaire-paris"'));
  for (const f of ['job-board.html']) assert.ok(fs.readFileSync(path.join(RACINE, f), 'utf8').includes('href="/actuaire-paris"'), f);
});
