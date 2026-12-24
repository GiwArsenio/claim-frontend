// src/pages/stages.js — Page « Stages en actuariat » (CLAIM-163).
//
// Adresse publique : /fr/stage-actuariat
//
// Le gabarit est stage-actuariat.html, à la racine du dépôt comme les autres
// pages : même en-tête, même pied, mêmes contrôles. Il porte deux marqueurs
// (tête et contenu) que ce module remplace par les offres du moment. Les
// offres sont donc écrites dans le HTML : lisibles par Google et sans
// JavaScript. Le script du gabarit ne fait que filtrer par ville et replier
// la fin de la liste.
//
// Le nombre affiché est celui de la page des offres avec les mêmes filtres
// (contrat = stage, spécialité = actuariat) : même API, mêmes paramètres.

import ANNUAIRE from '../../assets/companies-data.js';
import casseTitre from '../../assets/casse-titre.js';
import formaterLieu from '../../assets/lieu.js';
import { reecrireLiens } from '../maillage.js';

export const CHEMIN_STAGES = '/stage-actuariat';
const GABARIT = '/stage-actuariat.html';
const FILTRE_API = 'contract=stage&specialty=actuariat';
const BOARD_STAGES = '/job-board.html?contract=stage&amp;specialty=actuariat';
const PAR_PAGE = 100;
const PAGES_MAX = 10;
const VILLES_MAX = 6;
const EMPLOYEURS_MAX = 6;

const echapper = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const cle = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
// Quelques titres arrivent avec une entité (« d&apos;études ») ou un « H/F » répété.
const titrePropre = (t) => casseTitre(String(t || 'Stage')
  .replace(/&(?:apos|#39);/g, "'").replace(/&amp;/g, '&')
  .replace(/(\(?[HF]\/[HF]\)?)\s+\1\s*$/i, '$1').trim());

// Mêmes libellés que les cartes de la page des offres (formatDate).
export function anciennete(iso, maintenant = Date.now()) {
  const jours = iso ? Math.floor((maintenant - new Date(iso)) / 86400000) : NaN;
  if (!Number.isFinite(jours) || jours < 0) return '';
  if (jours === 0) return "Aujourd'hui";
  if (jours < 7) return `Il y a ${pluriel(jours, 'jour')}`;
  if (jours < 30) return `Il y a ${pluriel(Math.floor(jours / 7), 'semaine')}`;
  return `Il y a ${Math.floor(jours / 30)} mois`;
}

function compter(valeurs) {
  const m = new Map();
  for (const [id, nom] of valeurs) {
    if (!id) continue;
    const e = m.get(id) || { id, nom, n: 0 };
    e.n += 1;
    m.set(id, e);
  }
  return [...m.values()].sort((a, b) => b.n - a.n || a.nom.localeCompare(b.nom, 'fr'));
}

const lieuDe = (o) => formaterLieu(o.ville || o.city || '');
const employeurDe = (o) => (o.companies && o.companies.name) || o.source || '';

function logo(o) {
  const c = o.companies || {};
  const slug = c.slug || '';
  const initiales = echapper(ANNUAIRE.initiales(employeurDe(o)));
  const url = c.logo_url || (slug ? ANNUAIRE.logoEntreprise(slug) : null);
  if (!url) return `<span class="st-logo"><span>${initiales}</span></span>`;
  return `<span class="st-logo${ANNUAIRE.logoInversable(slug) ? ' logo-inversable' : ''}${ANNUAIRE.logoSurFondSombre(slug) ? ' logo-fond-sombre' : ''}"><span>${initiales}</span>`
    + `<img src="${echapper(url)}" alt="" width="38" height="38" loading="lazy" onerror="this.remove()" onload="this.previousElementSibling.remove()"></span>`;
}

function carte(o) {
  const lieu = lieuDe(o);
  const teletravail = (o.teletravail && o.teletravail.libelle) || '';
  const date = anciennete(o.published_at || o.source_published_at || o.first_seen_at);
  const tags = (Array.isArray(o.expertises) ? o.expertises : []).slice(0, 3);
  return `<li class="st-carte" data-lieu="${cle(lieu)}">
  ${logo(o)}
  <div class="st-qui"><h2><a href="/offre/${encodeURIComponent(o.slug)}">${echapper(titrePropre(o.title))}</a></h2>
  <p>${[employeurDe(o), lieu, teletravail].filter(Boolean).map(echapper).join(' · ')}</p></div>
  <div class="st-bas"><span class="st-tag st-tag--spec">Actuariat</span>${tags.map((t) => `<span class="st-tag">${echapper(t)}</span>`).join('')}${date ? `<span class="st-date">${date}</span>` : ''}</div>
</li>`;
}

const ASIDE = (employeurs) => `<aside class="st-cote" aria-label="Alerte et autres recherches">
  <section class="st-bloc"><h2>Recevez les nouveaux stages</h2>
    <p>Un e-mail avec les nouveaux stages en actuariat, chaque matin ou une fois par semaine.</p>
    <a class="st-bouton" href="${BOARD_STAGES}#alerte" rel="nofollow">Créer l'alerte</a></section>
  ${employeurs.length ? `<section class="st-bloc"><h2>Qui recrute des stagiaires</h2>
    <ul class="st-employeurs">${employeurs.slice(0, EMPLOYEURS_MAX).map((e) => `<li><span>${echapper(e.nom)}</span><b>${e.n}</b></li>`).join('')}</ul></section>` : ''}
  <section class="st-bloc"><h2>Voir aussi</h2>
    <ul class="st-liens">
      <li><a href="/job-board.html?contract=stage&amp;specialty=ia_data">Stages en data et IA</a></li>
      <li><a href="/job-board.html?contract=alternance">Alternances</a></li>
      <li><a href="/job-board.html?experience=junior&amp;specialty=actuariat">Premiers postes en actuariat</a></li>
      <li><a href="/job-board.html">Toutes les offres</a></li>
    </ul></section>
</aside>`;

const FIL = '<nav class="fil" aria-label="Fil d\'Ariane"><a href="/">Accueil</a> › <a href="/job-board.html">Offres d\'emploi</a> › Stages en actuariat</nav>\n<h1>Stages en actuariat</h1>';

// Rend { tete, contenu } à partir des offres. `offres` null : liste indisponible.
export function construireStages(offres, siteUrl) {
  const adresse = siteUrl + CHEMIN_STAGES;
  const tete = (titre, resume, donnees) => `<title>${echapper(titre)}</title>
<meta name="description" content="${echapper(resume)}">
<link rel="canonical" href="${adresse}">
<meta property="og:title" content="${echapper(titre)}">
<meta property="og:description" content="${echapper(resume)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${adresse}">
${donnees ? `<script type="application/ld+json">${JSON.stringify(donnees).replace(/</g, '\\u003c')}</script>` : ''}`;

  if (!offres || !offres.length) {
    const panne = !offres;
    return {
      tete: tete('Stage en actuariat | Claim!', "Les stages en actuariat relevés sur les sites carrières des employeurs de l'assurance.", null),
      contenu: `<header class="st-tete"><div class="st-large">${FIL}
<p class="chapo">${panne ? 'La liste des stages est momentanément indisponible. Réessayez dans quelques minutes.'
    : "Aucun stage en actuariat n'est ouvert aujourd'hui. La liste est refaite chaque matin."}</p></div></header>
<div class="st-large st-colonnes"><div class="st-vide"><a class="st-bouton st-bouton--clair" href="/job-board.html">Voir toutes les offres</a></div>${ASIDE([])}</div>`,
    };
  }

  const n = offres.length;
  const employeurs = compter(offres.map((o) => [(o.companies && o.companies.slug) || cle(employeurDe(o)), employeurDe(o)]));
  const villes = compter(offres.map((o) => [cle(lieuDe(o)), lieuDe(o)]));
  const enFrance = offres.every((o) => /^FR,/.test(o.ville || ''));
  const chez = `chez ${pluriel(employeurs.length, 'employeur')}`;
  const titre = `Stage en actuariat : ${pluriel(n, 'offre')}${enFrance ? ' en France' : ''} | Claim!`;
  const resume = `${pluriel(n, 'stage')} en actuariat ${chez} : ${villes.slice(0, 4).map((v) => v.nom).join(', ')}${villes.length > 4 ? '…' : '.'} Offres relevées chaque matin sur les sites carrières des employeurs.`;
  const element = (position, name, item) => ({ '@type': 'ListItem', position, name, item });
  const donnees = [{
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [element(1, 'Accueil', `${siteUrl}/`), element(2, "Offres d'emploi", `${siteUrl}/job-board.html`), element(3, 'Stages en actuariat', adresse)],
  }, {
    '@context': 'https://schema.org', '@type': 'ItemList', numberOfItems: n,
    itemListElement: offres.map((o, i) => ({ '@type': 'ListItem', position: i + 1, url: `${siteUrl}/offre/${encodeURIComponent(o.slug)}` })),
  }];

  const chip = (id, nom, nb, actif) => `<button type="button" class="st-ville" data-lieu="${id}" aria-pressed="${actif}">${echapper(nom)} <span>${nb}</span></button>`;
  const grandes = villes.slice(0, VILLES_MAX);
  return {
    tete: tete(titre, resume, donnees),
    contenu: `<header class="st-tete"><div class="st-large">${FIL}
<p class="chapo">${pluriel(n, 'stage')} ${n > 1 ? 'ouverts' : 'ouvert'} ${chez}, ${n > 1 ? 'relevés' : 'relevé'} directement sur ${employeurs.length > 1 ? 'leurs sites carrières' : 'son site carrières'}. Vous postulez directement chez l'employeur.</p>
${villes.length > 1 ? `<div class="st-villes" role="group" aria-label="Choisir une ville">${chip('', 'Toutes', n, true)}${grandes.map((v) => chip(v.id, v.nom, v.n, false)).join('')}</div>` : ''}
<a class="st-comparer" href="${BOARD_STAGES}">Comparer ces stages</a>
<p class="sr-only" id="st-annonce" role="status"></p></div></header>
<div class="st-large st-colonnes"><div>
<ul class="st-liste" id="st-liste">${offres.map(carte).join('\n')}</ul>
<button type="button" class="st-bouton st-bouton--clair" id="st-tout" hidden>Voir les ${n} stages</button>
</div>${ASIDE(employeurs)}</div>`,
  };
}

async function lireOffres(apiBase) {
  const offres = [];
  for (let page = 1; page <= PAGES_MAX; page++) {
    const r = await fetch(`${apiBase}/jobs?${FILTRE_API}&per_page=${PAR_PAGE}&limit=${PAR_PAGE}&page=${page}`);
    if (!r.ok) throw new Error(`API stages : HTTP ${r.status}`);
    const d = await r.json();
    if (!Array.isArray(d.data)) throw new Error('API stages : réponse inattendue');
    offres.push(...d.data);
    if (page >= ((d.pagination && d.pagination.pages) || 1)) break;
  }
  // Une fiche de test ne se publie pas (même garde que le sitemap).
  return offres.filter((o) => o.slug && o.source !== 'test_source' && !String(o.slug).startsWith('test-'));
}

export async function rendreStages(request, env) {
  const apiBase = env.API_URL || 'https://claim-api-production-06b3.up.railway.app/api/v1';
  const siteUrl = env.SITE_URL || 'https://claimyourjob.com/fr';
  const cible = new URL(request.url);
  cible.pathname = GABARIT;
  cible.search = '';
  const [gabarit, offres] = await Promise.all([
    env.ASSETS.fetch(new Request(cible.toString())).then((r) => {
      if (!r.ok) throw new Error(`gabarit des stages : HTTP ${r.status}`);
      return r.text();
    }),
    lireOffres(apiBase).catch((e) => { console.error('[stages]', e); return null; }),
  ]);
  const { tete, contenu } = construireStages(offres, siteUrl);
  // Remplacement par fonction : un « $ » dans un titre d'offre reste un « $ ».
  const html = gabarit
    .replace(/<!-- STAGES:TETE -->[\s\S]*?<!-- \/STAGES:TETE -->/, () => tete)
    .replace('<!-- STAGES:CONTENU -->', () => contenu);
  return new Response(request.method === 'HEAD' ? null : reecrireLiens(html), {
    // Panne de l'API : 503, pour que Google repasse sans retirer la page.
    status: offres ? 200 : 503,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      ...(offres ? { 'cache-control': 'public, s-maxage=600, stale-while-revalidate=3600' }
        : { 'cache-control': 'no-store', 'retry-after': '300' }),
    },
  });
}
