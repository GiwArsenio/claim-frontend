// src/pages/articles.js — articles de l'Observatoire (CLAIM-61).
//
//   /fr/observatoire/qui-recrute-des-actuaires
//
// Les chiffres d'un article sont une photo datée (RELEVE), pas un calcul en
// direct : un article relu ne change pas tout seul. Pour la mise à jour du mois :
//   1. node tools/releve-qui-recrute.cjs   (lecture seule de l'API)
//   2. recopier le résultat dans RELEVE, relire les phrases ;
//   3. tests/articles.test.cjs échoue si une phrase ne correspond plus aux chiffres.
//
// Même gabarit que les listes (stage-actuariat.html) : en-tête, pied et thème communs.
// `ouvert: false` : l'article est en noindex, hors sitemap et sans lien vers lui,
// jusqu'à l'ouverture de l'Observatoire.

import { reecrireLiens } from '../maillage.js';

const GABARIT = '/stage-actuariat.html';

export const RELEVE = {
  date: '2026-12-24',
  total: 145, employeurs: 61, ecartes: 45,
  paris: 59, idf: 114, laDefense: 17, boisColombes: 8, nanterre: 7, lyon: 7, sansVille: 5,
  premiers: [
    ['Groupama / Gan', 12], ['Emerique & Partners', 11], ['Abeille Assurances', 6], ['AG2R La Mondiale', 6], ['APRIL', 6],
    ['AXA France', 5], ['Deloitte France', 5], ['Sia Partners', 5], ['Malakoff Humanis', 4], ['Swiss Life France', 4],
  ],
  types: [
    ['Assureurs, mutuelles et assimilés', 74], ['Cabinets de conseil', 36], ['Cabinets de recrutement', 21],
    ['Courtiers', 8], ['Insurtechs', 5], ['Autorité publique', 1],
  ],
  domaines: [
    ['Solvabilité II', 81], ['Tarification', 76], ['Provisionnement', 61], ['Modélisation', 46],
    ['Réassurance', 43], ['IFRS 17 et IFRS 9', 37], ['ALM (gestion actif-passif)', 36],
  ],
};

const echapper = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dateLongue = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const barres = (lignes, legende) => `<figure class="ar-figure"><ul class="ar-barres">${lignes.map(([nom, n]) =>
  `<li><span>${echapper(nom)}</span><i style="width:${(n / lignes[0][1] * 100).toFixed(1)}%" aria-hidden="true"></i><b>${n}</b></li>`).join('')}</ul><figcaption>${legende}</figcaption></figure>`;

function quiRecrute(r) {
  const jour = dateLongue(r.date);
  const nb = (liste, i) => liste[i][1];
  const source = `Source : Claim!, ${jour}.`;
  return `<div class="ar-cles"><div><b>${r.total}</b><span>postes en CDI et CDD</span></div><div><b>${r.employeurs}</b><span>employeurs et cabinets</span></div><div><b>${Math.round(r.idf / r.total * 100)} %</b><span>à Paris et en Île-de-France</span></div></div>
<h2>Les dix premiers</h2>
<p>Groupama / Gan arrive en tête avec ${nb(r.premiers, 0)} postes. Emerique &amp; Partners suit avec ${nb(r.premiers, 1)}, mais c'est un cabinet de recrutement : ces postes sont en général à pourvoir chez ses clients. Derrière, les offres sont très dispersées.</p>
${barres(r.premiers, `Postes d'actuariat en CDI et CDD, hors souscription. ${source}`)}
<h2>Un poste sur deux chez un assureur</h2>
<p>Les assureurs, mutuelles, bancassureurs et groupes de protection sociale publient <strong>${nb(r.types, 0)} postes sur ${r.total}</strong>. Les cabinets de conseil en publient ${nb(r.types, 1)} et les cabinets de recrutement ${nb(r.types, 2)}. Ne regarder que les sites des assureurs, c'est donc passer à côté de la moitié des annonces.</p>
${barres(r.types, `Postes par type d'employeur. ${source}`)}
<h2>Paris et La Défense d'abord</h2>
<p>Paris compte ${r.paris} postes et le reste de l'Île-de-France ${r.idf - r.paris}, dont ${r.laDefense} à La Défense et alentours, ${r.boisColombes} à Bois-Colombes et ${r.nanterre} à Nanterre. En dehors, ${r.lyon} postes sont proposés à Lyon et dans ses environs. Les autres villes n'en ont qu'un ou deux chacune, et ${r.sansVille} annonces ne précisent pas la ville.</p>
<h2>Solvabilité II et tarification, les deux domaines clés</h2>
<p>Solvabilité II, le cadre européen qui fixe notamment le capital que doit détenir un assureur, est cité dans <strong>${nb(r.domaines, 0)} annonces sur ${r.total}</strong>. La tarification suit, avec ${nb(r.domaines, 1)}. Une même annonce peut citer plusieurs domaines.</p>
${barres(r.domaines, `Annonces citant chaque domaine. ${source}`)}
<section class="ar-methode"><h2>Comment nous comptons</h2>
<p>Claim! relève les offres chaque matin, directement sur les sites des employeurs et des cabinets. Ce relevé compte les annonces d'actuariat en CDI et CDD, sans les stages ni les alternances. Nous avons aussi mis à part ${r.ecartes} postes de souscription et de visite de risques, que notre page d'offres affiche mais qui sont un autre métier.</p>
<p>Trois limites : nous ne suivons pas toutes les entreprises du secteur ; une annonce n'est pas toujours une embauche ; le métier et les domaines sont attribués par un classement automatique, qui peut se tromper. Une erreur ? <a href="/contact.html">Écrivez-nous</a> : elle sera corrigée et la correction datée.</p></section>`;
}

export const ARTICLES = {
  '/observatoire/qui-recrute-des-actuaires': {
    ouvert: false,
    rubrique: 'Qui recrute',
    titre: 'Qui recrute des actuaires en ce moment ?',
    resume: `${RELEVE.total} postes d'actuariat en CDI et CDD chez ${RELEVE.employeurs} employeurs et cabinets : qui publie le plus, dans quelles villes et pour quels domaines. Relevé du ${dateLongue(RELEVE.date)}.`,
    chapo: "Groupama / Gan est l'employeur qui publie le plus de postes d'actuariat. Mais près de quatre postes sur dix viennent d'un cabinet de conseil ou de recrutement.",
    publie: RELEVE.date, modifie: RELEVE.date,
    date: `Relevé du ${dateLongue(RELEVE.date)} · Mis à jour chaque mois`,
    corps: () => quiRecrute(RELEVE),
    offres: [['/emploi-actuaire', "Tous les emplois d'actuaire"], ['/actuaire-paris', 'Actuaire à Paris'], ['/actuaire-junior', 'Actuaire junior']],
    alerte: '/job-board.html?contract=cdi,cdd&specialty=actuariat#alerte',
  },
};

// Une seule adresse par article ; la barre finale et « .html » y ramènent.
export const cheminArticle = (nu) => Object.keys(ARTICLES).find((c) => [c, `${c}/`, `${c}.html`].includes(nu)) || null;

const STYLE = `<style>
  .st-page .ar-corps h2 { font-size: 1.5rem; line-height: 1.2; margin: 2.1rem 0 .6rem; }
  .ar-corps p { font-size: 1.0625rem; line-height: 1.65; color: var(--gris-texte); margin: 0 0 .75rem; }
  .ar-corps strong { color: var(--encre); }
  .ar-corps p a { color: var(--teal); }
  .ar-corps { max-width: 44rem; }
  .st-tete .ar-date, .ar-corps .ar-mention, .ar-figure figcaption { font-size: .8125rem; line-height: 1.5; color: var(--gris); margin: .75rem 0 0; }
  .ar-cles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem; padding: 1.1rem 0; border-block: 1px solid var(--bord-carte); }
  .ar-cles b { display: block; font: 700 2.1rem/1.1 var(--police-titre); color: var(--corail-vif); }
  .ar-cles span { display: block; font-size: .875rem; line-height: 1.4; color: var(--gris); }
  .ar-figure { margin: 1rem 0; padding: 1.1rem; background: var(--surface); border: 1px solid var(--bord-carte); border-radius: var(--r-l); }
  .ar-barres { list-style: none; margin: 0; padding: 0; display: grid; gap: .55rem; }
  .ar-barres li { display: grid; grid-template-columns: minmax(0, 10.5em) minmax(0, 1fr) 2.2em; gap: .6rem; align-items: center; font-size: .875rem; line-height: 1.3; }
  .ar-barres i { height: 1.25rem; background: var(--teal); opacity: .65; border-radius: 0 var(--r-s) var(--r-s) 0; }
  .ar-barres li:first-child i { background: var(--corail); opacity: 1; }
  .ar-barres b { font-variant-numeric: tabular-nums; }
  .ar-methode { margin-top: 2rem; padding: 1.1rem 1.25rem; background: var(--teal-clair); border: 1px solid var(--teal-bord); border-radius: var(--r-l); }
  .st-page .ar-corps .ar-methode h2 { font-size: 1.25rem; margin: 0 0 .5rem; }
  .ar-corps .ar-methode p { font-size: .9375rem; }
  .ar-corps .ar-methode p:last-child { margin: 0; }
  @media (max-width: 600px) { .ar-cles { gap: .6rem; } .ar-cles b { font-size: 1.7rem; } .ar-cles span { font-size: .8125rem; }
    .ar-barres li { grid-template-columns: minmax(0, 8.4em) minmax(0, 1fr) 2em; font-size: .8125rem; } }
</style>`;

export function construireArticle(chemin, siteUrl) {
  const a = ARTICLES[chemin];
  const adresse = siteUrl + chemin;
  const observatoire = '/claim-observatoire.html';
  const claim = { '@type': 'Organization', name: 'Claim!', url: `${siteUrl}/` };
  const element = (position, name, item) => ({ '@type': 'ListItem', position, name, item });
  const donnees = [{
    '@context': 'https://schema.org', '@type': 'Article', headline: a.titre, description: a.resume, inLanguage: 'fr',
    datePublished: a.publie, dateModified: a.modifie, author: claim, publisher: claim, mainEntityOfPage: adresse,
    image: `${new URL(siteUrl).origin}/assets/og-image.png`,
  }, {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [element(1, 'Accueil', `${siteUrl}/`), element(2, 'Observatoire', siteUrl + observatoire), element(3, a.titre, adresse)],
  }];
  return {
    tete: `<title>${echapper(a.titre)} | Claim!</title>
<meta name="description" content="${echapper(a.resume)}">
${a.ouvert ? '' : '<meta name="robots" content="noindex, follow">\n'}<link rel="canonical" href="${adresse}">
<meta property="og:title" content="${echapper(a.titre)}">
<meta property="og:description" content="${echapper(a.resume)}">
<meta property="og:type" content="article">
<meta property="og:url" content="${adresse}">
<script type="application/ld+json">${JSON.stringify(donnees).replace(/</g, '\\u003c')}</script>
${STYLE}`,
    contenu: `<header class="st-tete"><div class="st-large"><nav class="fil" aria-label="Fil d'Ariane"><a href="/">Accueil</a> › <a href="${observatoire}">Observatoire</a> › ${a.rubrique}</nav>
<h1>${echapper(a.titre)}</h1>
<p class="chapo">${a.chapo}</p>
<p class="ar-date">Par Claim! · ${a.date}</p></div></header>
<div class="st-large st-colonnes"><article class="ar-corps">${a.corps()}
<p class="ar-mention">Rédigé avec l'aide d'une IA, relu par un actuaire.</p></article>
<aside class="st-cote"><section class="st-bloc"><h2>Voir les offres</h2><ul class="st-liens">${a.offres.map(([url, nom]) => `<li><a href="${url}">${nom}</a></li>`).join('')}</ul></section>
<section class="st-bloc"><h2>Recevez les nouvelles offres</h2><p>Un e-mail avec les nouvelles offres en actuariat, chaque matin ou une fois par semaine.</p><a class="st-bouton" href="${echapper(a.alerte)}">Créer l'alerte</a></section></aside></div>`,
  };
}

export async function rendreArticle(chemin, request, env) {
  const cible = new URL(request.url);
  cible.pathname = GABARIT;
  cible.search = '';
  const r = await env.ASSETS.fetch(new Request(cible.toString()));
  if (!r.ok) return new Response('Page momentanément indisponible', { status: 503, headers: { 'cache-control': 'no-store', 'retry-after': '300' } });
  const { tete, contenu } = construireArticle(chemin, env.SITE_URL || 'https://claimyourjob.com/fr');
  const html = reecrireLiens((await r.text())
    .replace(/<!-- STAGES:TETE -->[\s\S]*?<!-- \/STAGES:TETE -->/, () => tete)
    .replace('<!-- STAGES:CONTENU -->', () => contenu)
    // Le menu du gabarit met « Offres d'emploi » en avant : ici, c'est l'Observatoire.
    .replace(/(<a href="\/job-board\.html") class="on"/g, '$1')
    .replace(/<a href="\/claim-observatoire\.html"(?=[ >])/g, '<a href="/claim-observatoire.html" class="on"'));
  return new Response(request.method === 'HEAD' ? null : html, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, s-maxage=600, stale-while-revalidate=3600' },
  });
}
