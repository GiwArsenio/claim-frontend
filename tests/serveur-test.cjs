/* ─────────────────────────────────────────────────────────────────────────────
   SERVEUR DE TEST CLAIM! — niveau B, hors-ligne

   Le front-end appelle le backend en dur :
     const API_BASE = 'https://claim-api-production-06b3.up.railway.app/api/v1';
   Pour tester les parcours sans dépendre de la production, ce serveur
   intercepte les appels a /api/v1 et repond avec des fixtures.

   Il sert aussi les pages statiques, avec deux routes en plus :
     /offre/{slug}  — la fiche autonome, executee comme le fait Vercel
     /__controle__  — un canal de controle pour les tests

   Le canal de controle permet de simuler une panne, de retarder une reponse,
   d'inverser l'ordre de deux reponses. Sans lui, les tests ne pourraient
   pas eprouver les cas de panne ni de concurrence.

   Usage : node tests/serveur-test.cjs [port]
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const RACINE = path.join(__dirname, '..');
const { TOUTES, OFFRE_COMPLETE } = require('./fixtures/offres.cjs');

const { STAGES, EMPLOIS, CHARGES, JUNIORS } = require('./fixtures/stages.cjs');

/* Port par defaut. Le module n'ecoute pas tout seul : c'est l'aide qui
   appelle listen(), sur un port libre obtenu par le systeme. Un port fixe
   ferait cohabiter deux suites et la seconde parlerait a la premiere. */
const PORT_PAR_DEFAUT = Number(process.argv[2] || 8096);
const PAGE_SIZE = 20;

/* ── État de contrôle, modifié par les tests ─────────────────────────────── */
const etat = {
  /* Chemins d'API à faire échouer. */
  pannes: new Set(),
  /* Délai en ms par chemin. */
  delais: new Map(),
  /* Offres dont la réponse de détail est retardée, en ms. */
  delaisDetail: new Map(),
  /* Offres dont la réponse de détail doit partir avant une autre. */
  ordreDetail: null,
  /* Nombre de réponses de détail déjà renvoyées. */
  appelsDetail: 0,
  /* Interrompt le board. */
  statsKO: false,
  /* Champ new_jobs_7d ajouté à /stats/published (absent par défaut, comme avant l'API). */
  nouvelles7j: null,
  /* Champs `expertises` et `branches` et filtres `expertise=` / `branche=` :
     absents par défaut, comme avant l'API de CLAIM-59 (PR claim-api n°303). */
  expertises: false,
  /* Page des stages sans aucune offre. */
  sansStage: false,
};

const EXPERTISES_FIXTURE = [
  { expertises: ['Tarification / Pricing', 'Réassurance'], branches: ['IARD'] },
  { expertises: ['Data scientist'], branches: ['Santé-Prévoyance'] },
  { expertises: [], branches: [] },
];
const sansAccents = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function avecExpertises(o) {
  if (!etat.expertises) return o;
  return { ...o, ...EXPERTISES_FIXTURE[TOUTES.indexOf(o) % 3] };
}

function reinitialiser() {
  etat.pannes.clear();
  etat.delais.clear();
  etat.delaisDetail.clear();
  etat.ordreDetail = null;
  etat.appelsDetail = 0;
  etat.statsKO = false;
  etat.nouvelles7j = null;
  etat.expertises = false;
  etat.sansStage = false;
}

/* Type d'employeur (CLAIM-131) : les fixtures portent companies.type ; on le
   traduit dans le vocabulaire de l'API (companies.company_type). Une offre sans
   type devient « job_board », pour vérifier que l'accueil l'écarte. */
const TYPE_API = { assureur: 'assureur', conseil: 'cabinet_conseil', mutuelle: 'mutuelle', banque: 'bancassureur' };
const typeEmployeur = (o) => (o.companies && (o.companies.company_type || TYPE_API[o.companies.type])) || 'job_board';

/* ── Filtrage, comme le backend ──────────────────────────────────────────── */
function filtrer(q) {
  let offres = TOUTES.slice();

  /* La production cherche dans le titre, la description et l'identifiant de
     source. Une offre peut donc apparaitre alors que son titre ne contient
     pas le mot cherche : c'est le comportement attendu, et le test doit
     s'en tenir a la coherence du compte. */
  const recherche = (q.get('q') || '').toLowerCase();
  if (recherche.length >= 2) {
    offres = offres.filter((o) =>
      (o.title || '').toLowerCase().includes(recherche) ||
      (o.description_raw || '').toLowerCase().includes(recherche) ||
      (o.source || '').toLowerCase().includes(recherche)
    );
  }
  const ville = (q.get('city') || '').toLowerCase();
  if (ville) offres = offres.filter((o) => (o.city || '').toLowerCase().includes(ville));
  const contrat = q.get('contract');
  if (contrat) offres = offres.filter((o) => contrat.split(',').includes(o.contract_type));
  const specialite = q.get('specialty');
  if (specialite) offres = offres.filter((o) => o.specialty === specialite);
  /* Comme l'API : libellés exacts, casse et accents ignorés, virgule = OU. */
  for (const [param, champ] of [['expertise', 'expertises'], ['branche', 'branches']]) {
    const voulus = (q.get(param) || '').split(',').map(sansAccents).filter(Boolean);
    if (voulus.length && etat.expertises) {
      offres = offres.filter((o) => (avecExpertises(o)[champ] || []).some((x) => voulus.includes(sansAccents(x))));
    }
  }
  const experience = q.get('experience');
  if (experience) offres = offres.filter((o) => experience.split(',').includes(o.experience_level));
  const typeVoulu = q.get('company_type');
  if (typeVoulu) offres = offres.filter((o) => typeVoulu.split(',').includes(typeEmployeur(o)));
  const employeur = q.get('company');
  if (employeur) offres = offres.filter((o) => o.companies && o.companies.slug === employeur);
  const lieu = q.get('lieu');
  if (lieu) offres = offres.filter((o) => { const l = lieuOffre(o); return l && (l.zone === lieu || l.slug === lieu); });

  return offres;
}

/* Comme api/lieux.py (CLAIM-157), réduit aux villes des fixtures : Paris, et le
   reste en région. Aucune offre des fixtures n'est en Île-de-France hors Paris. */
function lieuOffre(o) {
  if (!o.city) return null;
  const slug = sansAccents(o.city).replace(/[^a-z0-9]+/g, '-');
  return slug === 'paris' ? { zone: 'paris', slug, nom: 'Paris' } : { zone: 'autres-regions', slug, nom: o.city };
}
function parLieu() {
  const employeurs = (offres, max) => {
    const e = new Map();
    for (const o of offres) {
      const slug = o.companies?.slug || o.source;
      if (!e.has(slug)) e.set(slug, { name: o.companies?.name || o.source, slug, jobs: 0 });
      e.get(slug).jobs += 1;
    }
    return [...e.values()].sort((a, b) => b.jobs - a.jobs).slice(0, max);
  };
  const avec = TOUTES.map((o) => [lieuOffre(o), o]).filter(([l]) => l);
  const paris = avec.filter(([l]) => l.zone === 'paris').map(([, o]) => o);
  const groupes = new Map();
  for (const [l, o] of avec) {
    if (l.zone === 'paris') continue;
    if (!groupes.has(l.slug)) groupes.set(l.slug, { slug: l.slug, name: l.nom, offres: [] });
    groupes.get(l.slug).offres.push(o);
  }
  const villes = [...groupes.values()].sort((a, b) => b.offres.length - a.offres.length || a.name.localeCompare(b.name));
  const grandes = villes.filter((v) => v.offres.length >= 4); const petites = villes.filter((v) => v.offres.length < 4);
  return {
    jobs: TOUTES.length, min_jobs: 4,
    paris: { slug: 'paris', jobs: paris.length, tag: 'Sièges & Réassurance', companies: employeurs(paris, 6) },
    ile_de_france: { slug: 'ile-de-france-hors-paris', jobs: 0, places: [], others: { jobs: 0, names: [] },
      unspecified: { slug: 'ile-de-france-non-precise', jobs: 0 } },
    regions: { slug: 'autres-regions', jobs: avec.length - paris.length,
      places: grandes.map((v) => ({ slug: v.slug, name: v.name, tag: v.slug === 'lyon' ? 'Santé & Courtage' : null,
        jobs: v.offres.length, companies: employeurs(v.offres, 3) })),
      others: { jobs: petites.reduce((s, v) => s + v.offres.length, 0), names: petites.slice(0, 4).map((v) => v.name) },
      unspecified: null },
    unlocated: TOUTES.length - avec.length,
  };
}

/* Comme /stats/published.by_company_type de l'API : par type, les employeurs
   et leur nombre d'offres, triés du plus grand au plus petit. */
function parTypeEmployeur() {
  const types = new Map();
  for (const o of TOUTES) {
    const t = typeEmployeur(o);
    if (!types.has(t)) types.set(t, new Map());
    const nom = (o.companies && o.companies.name) || o.source;
    const slug = (o.companies && o.companies.slug) || o.source;
    const e = types.get(t);
    if (!e.has(slug)) e.set(slug, { name: nom, slug, jobs: 0 });
    e.get(slug).jobs += 1;
  }
  return [...types].map(([type, e]) => {
    const companies = [...e.values()].sort((a, b) => b.jobs - a.jobs);
    return { type, jobs: companies.reduce((s, c) => s + c.jobs, 0), companies };
  }).sort((a, b) => b.jobs - a.jobs);
}

function repondreJSON(res, code, objet) {
  const corps = JSON.stringify(objet);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(corps),
    'Cache-Control': 'no-store',
  });
  res.end(corps);
}

const Types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

function servirStatique(res, chemin) {
  const fichier = path.join(RACINE, chemin);
  if (!fichier.startsWith(RACINE) || !fs.existsSync(fichier) || fs.statSync(fichier).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Introuvable');
    return;
  }
  res.writeHead(200, {
    'Content-Type': Types[path.extname(fichier)] || 'application/octet-stream',
    'Cache-Control': 'no-store',
  });
  fs.createReadStream(fichier).pipe(res);
}

/* ── Réponses API simulées ───────────────────────────────────────────────── */
async function traiterAPI(req, res, url) {
  const chemin = url.pathname.replace(/^\/api\/v1/, '').replace(/^\/+/, '/');
  const q = url.searchParams;

  /* Une panne declaree sur '/jobs' doit aussi arreter '/jobs/search' : le
     prefixe designe la famille de routes, pas une route unique. */
  const enPanne = [...etat.pannes].some((p) => chemin === p || chemin.startsWith(p + '/'));
  if (enPanne) {
    repondreJSON(res, 500, { detail: 'Panne simulée' });
    return;
  }

  const delai = etat.delais.get(chemin) || 0;
  if (delai) await new Promise((r) => setTimeout(r, delai));

  /* Statistiques de l'accueil. */
  if (chemin === '/stats/published') {
    if (etat.statsKO) { repondreJSON(res, 500, { detail: 'Stats indisponibles' }); return; }
    repondreJSON(res, 200, {
      jobs_online: TOUTES.length,
      companies_hiring: 7,
      sources_tracked: 23,
      last_collection_at: '2026-10-22T05:00:00Z',
      generated_at: '2026-10-22T07:30:00+00:00',
      /* Comme l'API reelle : la somme des specialites est INFERIEURE au total
         (les offres au-dela de 38 n ont pas encore de specialite curee). Un test
         qui presenterait la somme comme le total le verrait ici. */
      by_specialty: { actuariat: 21, souscription_technique: 6, ia_data: 11 },
      classified_jobs: 38,
      ...(etat.nouvelles7j ? { new_jobs_7d: etat.nouvelles7j } : {}),
      by_company_type: parTypeEmployeur(),
    });
    return;
  }

  if (chemin === '/stats/lieux') {
    if (etat.statsKO) { repondreJSON(res, 500, { detail: 'Stats indisponibles' }); return; }
    repondreJSON(res, 200, parLieu());
    return;
  }

  /* Facettes d'expertise (CLAIM-131) : pour chaque expertise, le total de
     /jobs avec les mêmes filtres plus expertise=<valeur>. */
  if (chemin === '/jobs/facettes') {
    const base = filtrer(q);
    const expertise = {};
    if (etat.expertises) {
      for (const o of base) {
        for (const x of avecExpertises(o).expertises || []) expertise[x] = (expertise[x] || 0) + 1;
      }
    }
    repondreJSON(res, 200, { total: base.length, expertise });
    return;
  }

  /* Propositions de la recherche (CLAIM-193) : le nombre est celui de /jobs. */
  if (chemin === '/jobs/suggestions') {
    const data = [];
    const ajouter = (famille, param, valeur, libelle, mots) => {
      const n = filtrer(new URLSearchParams({ [param]: valeur })).length;
      if (n) data.push({ famille, valeur, libelle, nombre: n, mots: mots || [] });
    };
    ajouter('specialty', 'specialty', 'actuariat', 'Actuariat', ['actuaire', 'actuariel']);
    ajouter('specialty', 'specialty', 'ia_data', 'IA / Data', ['big data']);
    if (etat.expertises) {
      ajouter('expertise', 'expertise', 'Tarification / Pricing', 'Tarification / Pricing', ['prix']);
      ajouter('expertise', 'expertise', 'Réassurance', 'Réassurance', ['reinsurance']);
      ajouter('expertise', 'expertise', 'Data scientist', 'Data scientist', ['data scientiste']);
      ajouter('branche', 'branche', 'IARD', 'IARD', []);
      ajouter('branche', 'branche', 'Santé-Prévoyance', 'Santé-Prévoyance', ['mutuelle']);
    }
    const societes = new Map(TOUTES.filter((o) => o.companies?.slug).map((o) => [o.companies.slug, o.companies.name]));
    for (const [slug, nom] of societes) ajouter('employeur', 'company', slug, nom);
    for (const ville of new Set(TOUTES.map((o) => o.city).filter(Boolean))) ajouter('city', 'city', ville, ville);
    repondreJSON(res, 200, { data: data.sort((a, b) => b.nombre - a.nombre) });
    return;
  }

  /* Selection de l'accueil : une offre par employeur. */
  if (chemin === '/jobs/selection') {
    const limite = Number(q.get('limite') || 6);
    const vus = new Set();
    const data = [];
    for (const o of TOUTES) {
      const cle = o.companies?.slug || o.source;
      if (vus.has(cle)) continue;
      vus.add(cle);
      data.push(avecExpertises(o));
      if (data.length >= limite) break;
    }
    repondreJSON(res, 200, { data });
    return;
  }

  /* Liste paginee, avec recherche. */
  if (chemin === '/jobs' || chemin === '/jobs/search') {
    const page = Number(q.get('page') || 1);
    const perPage = Number(q.get('per_page') || q.get('limit') || PAGE_SIZE);
    const toutes = filtrer(q);
    const debut = (page - 1) * perPage;
    const data = toutes.slice(debut, debut + perPage).map(avecExpertises);
    repondreJSON(res, 200, {
      query: q.get('q') || '',
      data,
      pagination: {
        page,
        per_page: perPage,
        total: toutes.length,
        pages: toutes.length === 0 ? 0 : Math.ceil(toutes.length / perPage),
      },
    });
    return;
  }

  /* Detail d'une offre. */
  if (chemin.startsWith('/jobs/')) {
    const id = decodeURIComponent(chemin.slice('/jobs/'.length));
    const offre = TOUTES.find((o) => o.id === id || o.slug === id);
    if (!offre) { repondreJSON(res, 404, { detail: 'Offre introuvable' }); return; }

    const delaiOffre = etat.delaisDetail.get(id) || 0;
    if (delaiOffre) await new Promise((r) => setTimeout(r, delaiOffre));

    repondreJSON(res, 200, {
      ...avecExpertises(offre),
      description_html: offre.description_html || offre.description_raw,
      sections: [],
    });
    return;
  }

  repondreJSON(res, 404, { detail: `Route inconnue : ${chemin}` });
}

/* ── Fiche autonome, executee comme le fait Vercel ────────────────────────
   Le module est prepare quand le serveur ecoute, parce que l'adresse du
   backend doit etre celle du port reellement attribue. Il est ecrit dans
   api/ : le require('../assets/companies-data.js') doit.resolve depuis ce
   repertoire. */
let handlerOffre = null;

function preparerFicheAutonome(port) {
  try {
    const src = fs.readFileSync(path.join(RACINE, 'api', 'offre.js'), 'utf8');
    const modif = src.replace(
      /const API_BASE\s*=\s*[^;]+;/,
      `const API_BASE = 'http://127.0.0.1:${port}/api/v1';`
    );
    const fichier = path.join(RACINE, 'api', `.offre-test-${process.pid}.js`);
    fs.writeFileSync(fichier, modif);
    delete require.cache[require.resolve(fichier)];
    handlerOffre = require(fichier);
    process.on('exit', () => { try { fs.unlinkSync(fichier); } catch (e) {} });
  } catch (e) {
    console.error('[serveur-test] api/offre.js indisponible :', e.message);
  }
}

const serveur = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');

  /* Canal de controle. */
  if (url.pathname === '/__controle__') {
    if (req.method === 'POST') {
      let corps = '';
      for await (const morceau of req) corps += morceau;
      let ordre = {};
      try { ordre = JSON.parse(corps || '{}'); } catch (e) { /* corps vide */ }
      if (ordre.reset) reinitialiser();
      if (ordre.pannes) etat.pannes = new Set(ordre.pannes);
      if (ordre.delais) etat.delais = new Map(Object.entries(ordre.delais));
      if (ordre.delaisDetail) etat.delaisDetail = new Map(Object.entries(ordre.delaisDetail));
      if (ordre.ordreDetail) etat.ordreDetail = ordre.ordreDetail;
      if (ordre.statsKO !== undefined) etat.statsKO = !!ordre.statsKO;
      if (ordre.nouvelles7j !== undefined) etat.nouvelles7j = ordre.nouvelles7j;
      if (ordre.sansStage !== undefined) etat.sansStage = !!ordre.sansStage;
      if (ordre.expertises !== undefined) etat.expertises = !!ordre.expertises;
      repondreJSON(res, 200, { ok: true });
      return;
    }
    repondreJSON(res, 200, { ok: true, offres: TOUTES.length, pageSize: PAGE_SIZE });
    return;
  }


/* ── La police Inter ─────────────────────────────────────────────────────── */

/**
 * Sert le fichier de police Inter, versionne dans le depot.
 *
 * Inter est sous licence SIL Open Font License 1.1 : la licence est
 * dans tests/polices/LICENSE.txt.
 */
function servirPoliceInter(res, nom = 'InterVariable.woff2') {
  const fichier = path.join(RACINE, 'tests', 'polices', nom);
  try {
    const contenu = fs.readFileSync(fichier);
    res.writeHead(200, {
      'Content-Type': 'font/woff2',
      'Content-Length': contenu.length,
      'Cache-Control': 'no-store',
    });
    res.end(contenu);
  } catch (e) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('police absente du depot');
  }
}

  /* API simulee. */
  if (url.pathname.startsWith('/api/v1')) {
    await traiterAPI(req, res, url);
    return;
  }

  /* Listes fixes (CLAIM-163, CLAIM-165) : le vrai module du Worker, avec ses propres
     offres (/api-stages) pour ne pas changer les comptes des autres tests. */
  if (url.pathname === '/api-stages/jobs') {
    if (etat.pannes.has('/stages')) { repondreJSON(res, 500, { detail: 'Panne simulée' }); return; }
    const lieu = url.searchParams.get('lieu');
    const data = etat.sansStage ? [] : lieu ? EMPLOIS.filter((o) => o.ville === 'FR, Paris') : (url.searchParams.get('contract') === 'stage' ? STAGES : [...EMPLOIS, ...CHARGES, ...(url.searchParams.get('contract') ? [] : JUNIORS)]);
    repondreJSON(res, 200, { data, pagination: { page: 1, total: data.length, pages: 1 } });
    return;
  }
  if (url.pathname === '/stage-actuariat' || url.pathname === '/emploi-actuaire' || url.pathname === '/charge-etudes-actuarielles' || url.pathname === '/actuaire-junior' || url.pathname === '/actuaire-paris') {
    const { rendreListe } = await import('../src/pages/listes.js');
    const r = await rendreListe(url.pathname, new Request(`http://${req.headers.host}${url.pathname}`), {
      API_URL: `http://${req.headers.host}/api-stages`,
      ASSETS: { fetch: async (q) => new Response(fs.readFileSync(path.join(RACINE, new URL(q.url).pathname))) },
    });
    res.writeHead(r.status, { 'Content-Type': 'text/html; charset=utf-8' });
    /* Ce serveur n'a pas l'espace de noms /fr. */
    res.end((await r.text()).replace(/href="\/fr\//g, 'href="/'));
    return;
  }

  /* Articles de l'Observatoire (CLAIM-61). */
  if (url.pathname === '/entreprises') {
    const { rendreEntreprises } = await import('../src/pages/entreprises.js');
    const r = await rendreEntreprises(new Request(`http://${req.headers.host}${url.pathname}`), {
      API_URL: `http://${req.headers.host}/api/v1`,
      ASSETS: { fetch: async (q) => new Response(fs.readFileSync(path.join(RACINE, new URL(q.url).pathname))) },
    });
    res.writeHead(r.status, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end((await r.text()).replace(/href="\/fr\//g, 'href="/'));
    return;
  }
  if (/^\/observatoire(\/|$)/.test(url.pathname)) {
    const { rendreArticle, cheminArticle } = await import('../src/pages/articles.js');
    const { rendreObservatoire, cheminObservatoire } = await import('../src/pages/observatoire.js');
    const article = cheminArticle(url.pathname);
    const rendre = article ? (q, env) => rendreArticle(article, q, env) : cheminObservatoire(url.pathname) && rendreObservatoire;
    if (rendre) {
      const r = await rendre(new Request(`http://${req.headers.host}${url.pathname}`), {
        ASSETS: { fetch: async (q) => new Response(fs.readFileSync(path.join(RACINE, new URL(q.url).pathname))) },
      });
      res.writeHead(r.status, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end((await r.text()).replace(/href="\/fr\//g, 'href="/'));
      return;
    }
  }

  /* Fiche autonome. */
  if (url.pathname.startsWith('/offre/') && handlerOffre) {
    const slug = decodeURIComponent(url.pathname.split('/').pop());
    const reponse = {
      status(c) { this.code = c; return this; },
      setHeader() {},
      send(html) {
        res.writeHead(this.code || 200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
      },
      json(o) { repondreJSON(res, this.code || 200, o); },
    };
    try {
      await handlerOffre({ query: { slug }, headers: {} }, reponse);
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(String(e));
    }
    return;
  }

  /* La police Inter, servie en local.
   *
   * Les tests coupent tout le reseau externe : la police que charge
   * d'ordinaire le site (Google Fonts) ne arrive donc jamais, et le
   * rendu retombe sur la police systeme. Or la police systeme n'est pas
   * la meme d'une machine a l'autre : la hauteur de page change, et les
   * captures de reference ne sont plus comparables.
   *
   * Servir la police par le serveur de test rend le rendu identique
   * partout — sur le runner de GitHub comme en local. C'est ce qui
   * permet aux captures de reference d'avoir un sens.
   */
  if (url.pathname === '/tests/polices/InterVariable.woff2') {
    servirPoliceInter(res);
    return;
  }
  if (url.pathname === '/tests/polices/MaterialSymbolsOutlined.woff2') {
    servirPoliceInter(res, 'MaterialSymbolsOutlined.woff2');
    return;
  }

  /* Pages statiques. La racine sert l'accueil. */
  const chemin = url.pathname === '/' ? '/index.html' : url.pathname;
  servirStatique(res, chemin);
});

if (require.main === module) {
  serveur.listen(PORT_PAR_DEFAUT, '127.0.0.1', () => {
    preparerFicheAutonome(PORT_PAR_DEFAUT);
    console.log(`serveur de test sur http://127.0.0.1:${PORT_PAR_DEFAUT} — ${TOUTES.length} offres`);
  });
}

module.exports = { serveur, PORT_PAR_DEFAUT, etat, reinitialiser, preparerFicheAutonome, TOUTES, OFFRE_COMPLETE };
