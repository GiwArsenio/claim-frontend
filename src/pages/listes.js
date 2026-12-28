// src/pages/listes.js — Pages fixes qui listent les offres d'une recherche, pour Google.
//
//   /fr/stage-actuariat   Stages en actuariat (CLAIM-163)
//   /fr/emploi-actuaire   Emploi actuaire : CDI et CDD (CLAIM-165)
//   /fr/charge-etudes-actuarielles   Chargé d'études actuarielles : CDI et CDD (CLAIM-169)
//   /fr/actuaire-junior   Actuaire junior : premiers postes, hors stages (CLAIM-170)
//   /fr/actuaire-paris   Actuaire à Paris : CDI et CDD (CLAIM-171)
//
// Une page = une entrée de LISTES (adresse, filtre, textes). Le gabarit commun
// est stage-actuariat.html, à la racine du dépôt comme les autres pages : même
// en-tête, même pied, mêmes contrôles. Il porte deux marqueurs (tête et
// contenu) que ce module remplace par les offres du moment. Les offres sont
// donc écrites dans le HTML : lisibles par Google et sans JavaScript. Le script
// du gabarit ne fait que filtrer par ville et replier la fin de la liste.
//
// Le nombre affiché est celui de la page des offres avec les mêmes filtres :
// même API, mêmes paramètres. Exception : une liste qui a `garder` trie en plus
// sur le titre, car la recherche de l'API n'isole pas un métier (« chargé
// d'études actuarielles » y rendait tout l'actuariat le 24/12/2026).

import ANNUAIRE from '../../assets/companies-data.js';
import casseTitre from '../../assets/casse-titre.js';
import formaterLieu from '../../assets/lieu.js';
import { reecrireLiens } from '../maillage.js';
import { menuSur } from './articles.js';

const GABARIT = '/stage-actuariat.html';

// Titre sans accents ni majuscules, entités comprises (« d&apos;études »).
const titreSimple = (o) => String(o.title || '').replace(/&(?:apos|#39);/g, "'")
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Premier poste : le niveau « junior » que le site affiche (jev_publishable),
// corrigé par le titre. Le classement automatique met parfois un « Senior » ou un
// stage en junior, et manque des « Junior » ou « Graduate » écrits en toutes lettres.
function estPremierPoste(o) {
  const t = titreSimple(o);
  if (['stage', 'alternance', 'vie'].includes(o.contract_type) || /\bstag|\bintern(ship)?\b|\balternan/.test(t)) return false;
  if (/\bjunior\b|\bgraduate\b|debutant|jeunes? diplome/.test(t)) return true;
  return o.jev_experience === 'junior' && !!(o.jev_publishable && o.jev_publishable.experience) && !/\bsenior\b/.test(t);
}

// `genre` accorde « relevés / relevées » ; `contrat` ajoute le contrat sur les cartes ;
// `annonce` le dit dans l'introduction ; `board` : filtre de la page des offres et de
// l'alerte s'il diffère de `filtre` ; `uneVille` : la page est déjà celle d'une ville,
// le titre ne dit pas « en France » et le résumé cite les employeurs.
export const LISTES = {
  '/stage-actuariat': {
    filtre: 'contract=stage&specialty=actuariat',
    nom: 'Stages en actuariat', titre: 'Stage en actuariat',
    mot: 'stage', genre: 'm', sujet: 'en actuariat', contrat: false,
    vide: "Aucun stage en actuariat n'est ouvert aujourd'hui.",
    panne: 'La liste des stages est momentanément indisponible.',
    resumeVide: "Les stages en actuariat relevés sur les sites carrières des employeurs de l'assurance.",
    comparer: 'Comparer ces stages',
    alerte: ['Recevez les nouveaux stages', 'Un e-mail avec les nouveaux stages en actuariat, chaque matin ou une fois par semaine.'],
    recruteurs: 'Qui recrute des stagiaires',
    voirAussi: [
      ['/emploi-actuaire', "Emplois d'actuaire en CDI et CDD"],
      ['/charge-etudes-actuarielles', "Chargé d'études actuarielles"],
      ['/actuaire-junior', 'Actuaire junior'],
      ['/job-board.html?contract=stage&specialty=ia_data', 'Stages en data et IA'],
      ['/job-board.html?contract=alternance', 'Alternances'],
      ['/job-board.html', 'Toutes les offres'],
    ],
  },
  '/emploi-actuaire': {
    filtre: 'contract=cdi,cdd&specialty=actuariat',
    nom: 'Emploi actuaire', titre: 'Emploi actuaire',
    mot: 'offre', genre: 'f', sujet: "d'emploi en actuariat, en CDI et CDD,", contrat: true, annonce: ' en CDI et CDD',
    precision: 'Études actuarielles, tarification, provisionnement, réassurance et souscription technique.',
    vide: "Aucune offre d'emploi en actuariat n'est ouverte aujourd'hui.",
    panne: 'La liste des offres est momentanément indisponible.',
    resumeVide: "Les offres d'emploi en actuariat relevées sur les sites carrières des employeurs de l'assurance.",
    comparer: 'Comparer ces offres',
    alerte: ['Recevez les nouvelles offres', "Un e-mail avec les nouvelles offres d'emploi en actuariat, chaque matin ou une fois par semaine."],
    recruteurs: 'Qui recrute en actuariat',
    voirAussi: [
      ['/charge-etudes-actuarielles', "Chargé d'études actuarielles"],
      ['/actuaire-junior', 'Actuaire junior'],
      ['/actuaire-paris', 'Actuaire à Paris'],
      ['/stage-actuariat', 'Stages en actuariat'],
      ['/job-board.html?contract=cdi&specialty=ia_data', 'CDI en data et IA'],
      ['/job-board.html', 'Toutes les offres'],
    ],
  },
  '/charge-etudes-actuarielles': {
    filtre: 'contract=cdi,cdd&specialty=actuariat',
    // « Chargé(e) d'études techniques et actuarielles », « CHARGE D'ETUDES D'ACTUARIAT »…
    garder: (o) => /charge.{0,8}etudes?\b.*actua/.test(titreSimple(o)),
    nom: "Chargé d'études actuarielles", titre: "Chargé d'études actuarielles",
    mot: 'offre', genre: 'f', sujet: "de chargé d'études actuarielles, en CDI et CDD,", contrat: true, annonce: ' en CDI et CDD',
    precision: 'Tarification, inventaire, Solvabilité II, santé et prévoyance.',
    vide: "Aucune offre de chargé d'études actuarielles n'est ouverte aujourd'hui.",
    panne: 'La liste des offres est momentanément indisponible.',
    resumeVide: "Les offres de chargé d'études actuarielles relevées sur les sites carrières des employeurs de l'assurance.",
    // Page des offres et alerte ne savent filtrer que tout l'actuariat : on le dit.
    comparer: "Comparer toutes les offres d'actuariat",
    alerte: ['Recevez les nouvelles offres', "Un e-mail avec toutes les nouvelles offres d'emploi en actuariat, dont celles de chargé d'études, chaque matin ou une fois par semaine."],
    recruteurs: "Qui recrute des chargés d'études",
    voirAussi: [
      ['/emploi-actuaire', "Emplois d'actuaire en CDI et CDD"],
      ['/actuaire-junior', 'Actuaire junior'],
      ['/stage-actuariat', 'Stages en actuariat'],
      ['/job-board.html', 'Toutes les offres'],
    ],
  },
  '/actuaire-junior': {
    filtre: 'specialty=actuariat',
    board: 'contract=cdi,cdd&experience=junior&specialty=actuariat',
    garder: estPremierPoste,
    nom: 'Actuaire junior', titre: 'Actuaire junior',
    mot: 'offre', genre: 'f', sujet: "de premier poste en actuariat, hors stages et alternances,", contrat: true,
    precision: "Premiers postes en actuariat, jusqu'à 3 ans d'expérience, hors stages et alternances.",
    vide: "Aucun premier poste en actuariat n'est ouvert aujourd'hui.",
    panne: 'La liste des offres est momentanément indisponible.',
    resumeVide: "Les premiers postes en actuariat relevés sur les sites carrières des employeurs de l'assurance.",
    comparer: 'Comparer les postes juniors',
    alerte: ['Recevez les nouvelles offres', 'Un e-mail avec les nouvelles offres juniors en actuariat, chaque matin ou une fois par semaine.'],
    recruteurs: 'Qui recrute des juniors',
    voirAussi: [
      ['/stage-actuariat', 'Stages en actuariat'],
      ['/charge-etudes-actuarielles', "Chargé d'études actuarielles"],
      ['/emploi-actuaire', "Emplois d'actuaire en CDI et CDD"],
      ['/job-board.html?contract=cdi,cdd&experience=junior&specialty=ia_data', 'Premiers postes en data et IA'],
      ['/job-board.html', 'Toutes les offres'],
    ],
  },
  '/actuaire-paris': {
    filtre: 'contract=cdi,cdd&lieu=paris&specialty=actuariat',
    nom: 'Actuaire à Paris', titre: 'Actuaire à Paris',
    mot: 'offre', genre: 'f', sujet: "d'emploi en actuariat à Paris, en CDI et CDD,", contrat: true, annonce: ' à Paris, en CDI et CDD,', uneVille: true,
    precision: 'Études actuarielles, tarification, provisionnement, réassurance et souscription technique.',
    vide: "Aucune offre d'emploi en actuariat n'est ouverte à Paris aujourd'hui.",
    panne: 'La liste des offres est momentanément indisponible.',
    resumeVide: "Les offres d'emploi en actuariat à Paris relevées sur les sites carrières des employeurs de l'assurance.",
    comparer: 'Comparer ces offres',
    alerte: ['Recevez les nouvelles offres', "Un e-mail avec les nouvelles offres d'emploi en actuariat à Paris, chaque matin ou une fois par semaine."],
    recruteurs: 'Qui recrute à Paris',
    voirAussi: [
      ['/job-board.html?contract=cdi,cdd&lieu=ile-de-france-hors-paris&specialty=actuariat', 'Actuariat en Île-de-France, hors Paris'],
      ['/emploi-actuaire', "Emplois d'actuaire dans toute la France"],
      ['/actuaire-junior', 'Actuaire junior'],
      ['/job-board.html', 'Toutes les offres'],
    ],
  },
};
// L'adresse demandée (sans /fr) correspond-elle à une liste ? Les variantes
// « .html » et « / » final mènent à la même page.
export const cheminListe = (nu) => Object.keys(LISTES).find((c) => [c, `${c}/`, `${c}.html`].includes(nu)) || null;

const CONTRATS = { cdi: 'CDI', cdd: 'CDD' };
// Lieux trop larges pour un bouton de ville.
const PAS_UNE_VILLE = new Set(['', 'france', 'ile-de-france']);
// Un seul appel tant qu'il y a moins de 300 offres (même taille que le sitemap).
const PAR_PAGE = 300;
const PAGES_MAX = 10;
const VILLES_MAX = 6;
const EMPLOYEURS_MAX = 6;

export const echapper = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
export const cle = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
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

export function compter(valeurs) {
  const m = new Map();
  for (const [id, nom] of valeurs) {
    if (!id) continue;
    const e = m.get(id) || { id, nom, n: 0 };
    e.n += 1;
    m.set(id, e);
  }
  return [...m.values()].sort((a, b) => b.n - a.n || a.nom.localeCompare(b.nom, 'fr'));
}

export const lieuDe = (o) => formaterLieu(o.ville || o.city || '');
export const employeurDe = (o) => (o.companies && o.companies.name) || o.source || '';

export function logo(o) {
  const c = o.companies || {};
  const slug = c.slug || '';
  const initiales = echapper(ANNUAIRE.initiales(employeurDe(o)));
  const url = c.logo_url || (slug ? ANNUAIRE.logoEntreprise(slug) : null);
  if (!url) return `<span class="st-logo"><span>${initiales}</span></span>`;
  return `<span class="st-logo${ANNUAIRE.logoInversable(slug) ? ' logo-inversable' : ''}${ANNUAIRE.logoSurFondSombre(slug) ? ' logo-fond-sombre' : ''}"><span>${initiales}</span>`
    + `<img src="${echapper(url)}" alt="" width="38" height="38" loading="lazy" onerror="this.remove()" onload="this.previousElementSibling.remove()"></span>`;
}

function carte(o, liste) {
  const lieu = lieuDe(o);
  const teletravail = (o.teletravail && o.teletravail.libelle) || '';
  const date = anciennete(o.published_at || o.source_published_at || o.first_seen_at);
  const tags = (Array.isArray(o.expertises) ? o.expertises : []).slice(0, 3);
  return `<li class="st-carte" data-lieu="${cle(lieu)}">
  ${logo(o)}
  <div class="st-qui"><h2><a href="/offre/${encodeURIComponent(o.slug)}">${echapper(titrePropre(o.title))}</a></h2>
  <p>${[employeurDe(o), lieu, teletravail].filter(Boolean).map(echapper).join(' · ')}</p></div>
  <div class="st-bas"><span class="st-tag st-tag--spec">Actuariat</span>${liste.contrat && CONTRATS[o.contract_type] ? `<span class="st-tag">${CONTRATS[o.contract_type]}</span>` : ''}${tags.map((t) => `<span class="st-tag">${echapper(t)}</span>`).join('')}${date ? `<span class="st-date">${date}</span>` : ''}</div>
</li>`;
}

const adresseBoard = (liste) => `/job-board.html?${echapper(liste.board || liste.filtre)}`;

const cote = (liste, employeurs) => `<aside class="st-cote" aria-label="Alerte et autres recherches">
  <section class="st-bloc"><h2>${liste.alerte[0]}</h2>
    <p>${liste.alerte[1]}</p>
    <a class="st-bouton" href="${adresseBoard(liste)}#alerte" rel="nofollow">Créer l'alerte</a></section>
  ${employeurs.length ? `<section class="st-bloc"><h2>${liste.recruteurs}</h2>
    <ul class="st-employeurs">${employeurs.slice(0, EMPLOYEURS_MAX).map((e) => `<li><span>${echapper(e.nom)}</span><b>${e.n}</b></li>`).join('')}</ul></section>` : ''}
  <section class="st-bloc"><h2>Voir aussi</h2>
    <ul class="st-liens">
      ${liste.voirAussi.map(([href, nom]) => `<li><a href="${echapper(href)}">${nom}</a></li>`).join('\n      ')}
    </ul></section>
</aside>`;

// Rend { tete, contenu } à partir des offres. `offres` null : liste indisponible.
export function construireListe(chemin, offres, siteUrl) {
  const liste = LISTES[chemin];
  const adresse = siteUrl + chemin;
  const fil = `<nav class="fil" aria-label="Fil d'Ariane"><a href="/">Accueil</a> › <a href="/job-board.html">Offres d'emploi</a> › ${liste.nom}</nav>\n<h1>${liste.nom}</h1>`;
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
      tete: tete(`${liste.titre} | Claim!`, liste.resumeVide, null),
      contenu: `<header class="st-tete"><div class="st-large">${fil}
<p class="chapo">${panne ? `${liste.panne} Réessayez dans quelques minutes.` : `${liste.vide} La liste est refaite chaque matin.`}</p></div></header>
<div class="st-large st-colonnes"><div class="st-vide"><a class="st-bouton st-bouton--clair" href="/job-board.html">Voir toutes les offres</a></div>${cote(liste, [])}</div>`,
    };
  }

  const n = offres.length;
  const employeurs = compter(offres.map((o) => [(o.companies && o.companies.slug) || cle(employeurDe(o)), employeurDe(o)]));
  const villes = compter(offres.map((o) => [cle(lieuDe(o)), lieuDe(o)])).filter((v) => !PAS_UNE_VILLE.has(v.id));
  // Aucun autre code pays ; un lieu absent ou sans code ne suffit pas à en douter.
  const enFrance = !offres.some((o) => /^(?!FR)[A-Z]{2}\s*,/.test(o.ville || ''));
  const accord = (m) => m + (liste.genre === 'f' ? 'e' : '') + (n > 1 ? 's' : '');
  const chez = `chez ${pluriel(employeurs.length, 'employeur')}`;
  const titre = `${liste.titre} : ${pluriel(n, 'offre')}${enFrance && !liste.uneVille ? ' en France' : ''} | Claim!`;
  const cites = liste.uneVille ? employeurs : villes;
  const resume = `${pluriel(n, liste.mot)} ${liste.sujet} ${chez} : ${cites.slice(0, 4).map((v) => v.nom).join(', ')}${cites.length > 4 ? '…' : '.'} Offres relevées chaque matin sur les sites carrières des employeurs.`;
  const element = (position, name, item) => ({ '@type': 'ListItem', position, name, item });
  const donnees = [{
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [element(1, 'Accueil', `${siteUrl}/`), element(2, "Offres d'emploi", `${siteUrl}/job-board.html`), element(3, liste.nom, adresse)],
  }, {
    '@context': 'https://schema.org', '@type': 'ItemList', numberOfItems: n,
    itemListElement: offres.map((o, i) => ({ '@type': 'ListItem', position: i + 1, url: `${siteUrl}/offre/${encodeURIComponent(o.slug)}` })),
  }];

  const chip = (id, nom, nb, actif) => `<button type="button" class="st-ville" data-lieu="${id}" aria-pressed="${actif}">${echapper(nom)} <span>${nb}</span></button>`;
  // Un bouton pour une seule offre n'aide pas à choisir.
  const grandes = villes.filter((v) => v.n > 1).slice(0, VILLES_MAX);
  return {
    tete: tete(titre, resume, donnees),
    contenu: `<header class="st-tete"><div class="st-large">${fil}
<p class="chapo">${pluriel(n, liste.mot)} ${accord('ouvert')}${liste.annonce || ''} ${chez}, ${accord('relevé')} directement sur ${employeurs.length > 1 ? 'leurs sites carrières' : 'son site carrières'}. ${liste.precision ? `${liste.precision} ` : ''}Vous postulez directement chez l'employeur.</p>
${villes.length > 1 && grandes.length ? `<div class="st-villes" role="group" aria-label="Choisir une ville">${chip('', 'Toutes', n, true)}${grandes.map((v) => chip(v.id, v.nom, v.n, false)).join('')}</div>` : ''}
<a class="st-comparer" href="${adresseBoard(liste)}">${liste.comparer}</a>
<p class="sr-only" id="st-annonce" role="status"></p></div></header>
<div class="st-large st-colonnes"><div>
<ul class="st-liste" id="st-liste">${offres.map((o) => carte(o, liste)).join('\n')}</ul>
<button type="button" class="st-bouton st-bouton--clair" id="st-tout" hidden>Voir les ${n} ${liste.mot}s</button>
</div>${cote(liste, employeurs)}</div>`,
  };
}

// `enParallele` : nombre de pages demandées d'avance en même temps, pour une liste qui en a toujours plusieurs.
export async function lireOffres(apiBase, { filtre, garder, enParallele = 1 }) {
  const offres = [];
  const demander = (page) => fetch(`${apiBase}/jobs?${filtre}&per_page=${PAR_PAGE}&limit=${PAR_PAGE}&page=${page}`);
  const avance = Array.from({ length: enParallele }, (_, i) => demander(i + 1));
  avance.forEach((p) => p.catch(() => {})); // l'erreur est levée plus bas, à la lecture
  for (let page = 1; page <= PAGES_MAX; page++) {
    const r = await (avance[page - 1] || demander(page));
    if (!r.ok) throw new Error(`API liste : HTTP ${r.status}`);
    const d = await r.json();
    if (!Array.isArray(d.data)) throw new Error('API liste : réponse inattendue');
    offres.push(...d.data);
    if (page >= ((d.pagination && d.pagination.pages) || 1)) break;
  }
  // Une fiche de test ne se publie pas (même garde que le sitemap).
  return offres.filter((o) => o.slug && o.source !== 'test_source' && !String(o.slug).startsWith('test-') && (!garder || garder(o)));
}

// L'API met 1 à 2,5 s à rendre la liste (mesuré le 24/12/2026) : la page prête
// est gardée dans le cache Cloudflare. Fraîche (10 min) : servie telle quelle.
// Plus vieille : servie aussi, pendant qu'une nouvelle est préparée. Au bout
// d'une heure le cache l'oublie, elle est refaite devant le visiteur.
// La version du site fait partie de la clé (CLAIM-195) : une mise en ligne ne
// laisse plus voir l'ancienne page. Même raison pour `max-age=0` : le navigateur
// redemande la page au lieu de montrer d'abord celle qu'il a gardée.
export const CACHE_PAGE = 'public, max-age=0, must-revalidate, s-maxage=600';
const FRAICHE_MS = 600 * 1000;
const GARDEE_S = 3600;
const EN_TETE_DATE = 'x-liste-rendue-le';

export const rendreListe = (chemin, request, env, ctx) => servirEnCache(chemin, () => composer(chemin, request, env), request, ctx, env);

// `faire` rend { html, ok } ; ok = false si l'API n'a pas répondu.
export async function servirEnCache(chemin, faire, request, ctx, env) {
  const cache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
  const cleCache = new Request(`${new URL(request.url).origin}/fr${chemin}?version=${env?.CF_VERSION_METADATA?.id || ''}`);
  const repondre = (html, status = 200) => new Response(request.method === 'HEAD' ? null : html, {
    // Panne de l'API : 503, pour que Google repasse sans retirer la page.
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      ...(status === 200 ? { 'cache-control': CACHE_PAGE }
        : { 'cache-control': 'no-store', 'retry-after': '300' }),
    },
  });
  // Rend la page et, si l'API a répondu, la garde. Une panne ne se garde jamais.
  const refaire = async () => {
    const { html, ok } = await faire();
    if (ok && cache) {
      await cache.put(cleCache, new Response(html, { headers: {
        'content-type': 'text/html; charset=utf-8', 'cache-control': `public, s-maxage=${GARDEE_S}`, [EN_TETE_DATE]: String(Date.now()),
      } })).catch((e) => console.error('[liste] cache', e));
    }
    return { html, ok };
  };

  const gardee = cache && await cache.match(cleCache).catch(() => null);
  if (gardee) {
    const age = Date.now() - Number(gardee.headers.get(EN_TETE_DATE));
    if (age > FRAICHE_MS && ctx) ctx.waitUntil(refaire().catch((e) => console.error('[liste]', e)));
    return repondre(await gardee.text());
  }
  const { html, ok } = await refaire();
  return repondre(html, ok ? 200 : 503);
}

async function composer(chemin, request, env) {
  return poserOffres(chemin, LISTES[chemin], (offres, siteUrl) => construireListe(chemin, offres, siteUrl), request, env);
}

// Lit les offres d'une liste et pose dans le gabarit commun ce que `construire` en fait.
export async function poserOffres(chemin, liste, construire, request, env) {
  const apiBase = env.API_URL || 'https://claim-api-production-06b3.up.railway.app/api/v1';
  const siteUrl = env.SITE_URL || 'https://claimyourjob.com/fr';
  const cible = new URL(request.url);
  cible.pathname = GABARIT;
  cible.search = '';
  const [gabarit, offres] = await Promise.all([
    env.ASSETS.fetch(new Request(cible.toString())).then((r) => {
      if (!r.ok) throw new Error(`gabarit des listes : HTTP ${r.status}`);
      return r.text();
    }),
    lireOffres(apiBase, liste).catch((e) => { console.error(`[liste ${chemin}]`, e); return null; }),
  ]);
  const { tete, contenu } = construire(offres, siteUrl);
  // Remplacement par fonction : un « $ » dans un titre d'offre reste un « $ ».
  const html = gabarit
    .replace(/<!-- STAGES:TETE -->[\s\S]*?<!-- \/STAGES:TETE -->/, () => tete)
    .replace('<!-- STAGES:CONTENU -->', () => contenu);
  return { html: reecrireLiens(liste.menu ? menuSur(html, liste.menu) : html), ok: !!offres };
}
