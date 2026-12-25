// src/pages/observatoire.js — La page Observatoire (/fr/observatoire, CLAIM-61).
//
// Présente les articles prêts (`ouvert: true` dans articles.js). Aucun chiffre n'est écrit ici :
// ils viennent tous de RELEVE, SALAIRES et METIER, donc la page suit les articles.
// Ajouter un article : lui donner un visuel dans VISUELS (tests/observatoire.test.cjs l'exige).
// Page visible ou masquée : src/ouverture.js.

import { ouverture } from '../ouverture.js';
import { ARTICLES, METIER, RELEVE, SALAIRES, STYLE, dateLongue, echapper, insecables, listeBarres, rendreGabarit } from './articles.js';

const CHEMIN = '/observatoire';
const A_LA_UNE = '/observatoire/qui-recrute-des-actuaires';
const TITRE = "Observatoire de l'assurance : emploi et salaires en actuariat";

// Une seule adresse ; ouverte, la page remplace aussi l'ancienne « en construction ».
export const cheminObservatoire = (nu) => [CHEMIN, `${CHEMIN}/`, `${CHEMIN}.html`].includes(nu)
  || (ouverture.observatoire && ['/claim-observatoire.html', '/claim-observatoire'].includes(nu)) ? CHEMIN : null;

const colonnes = (lignes, nom) => `<div class="ob-col" role="img" aria-label="${echapper(`${nom} : ${lignes.map(([n, v]) => `${n}, ${v.toLocaleString('fr-FR')}`).join(' ; ')}`)}">${lignes.map(([n, v]) =>
  `<div><b>${v.toLocaleString('fr-FR')}</b><i style="height:${Math.round(v / Math.max(...lignes.map((l) => l[1])) * 100)}%"></i><span>${echapper(n.replace('Moins de', '<').replace(' à ', '-').replace(' ans', ''))}</span></div>`).join('')}</div>`;
const source = (date) => `Source : Claim!, ${dateLongue(date)}.`;

// Le visuel d'un article est son graphique principal. `fond` : corail, nuit, ou rien (bleu canard).
export const VISUELS = {
  [A_LA_UNE]: { fond: '', html: () => `${listeBarres(RELEVE.premiers.slice(0, 6))}<p>Postes en CDI et CDD, hors souscription. ${source(RELEVE.date)}</p>` },
  '/observatoire/salaire-actuaire': { fond: 'ob-corail', html: () => `${colonnes(SALAIRES.institut.parExperience, "Salaire moyen en k€ selon l'expérience")}<p>Salaire moyen en k€ brut par an, selon les années d'expérience. Institut des actuaires, 2023.</p>`,
    texte: `Les repères de l'Apec et de l'Institut des actuaires, et ${SALAIRES.annonces.length} salaires affichés dans les offres.` },
  '/observatoire/metier-actuaire': { fond: 'ob-nuit', html: () => `${listeBarres(METIER.outils.slice(0, 5))}<p>Annonces citant chaque outil, sur ${METIER.total}. ${source(METIER.date)}</p>`,
    texte: "Les missions, les outils, les diplômes et l'expérience que les employeurs demandent." },
};

const carte = (chemin, une) => {
  const a = ARTICLES[chemin], v = VISUELS[chemin];
  return `<article class="ob-carte${une ? ' ob-une' : ''}"><div class="ob-img ${v.fond}">${v.html()}</div><div class="ob-txt"><span class="ob-rub">${a.rubrique}</span>
<h2><a href="${chemin}">${echapper(a.titre)}</a></h2><p>${v.texte || a.chapo}</p><p class="ob-date">${a.date}</p>${une ? '<span class="ob-lire" aria-hidden="true">Lire l\'article →</span>' : ''}</div></article>`;
};

const chiffre = (valeur, texte) => `<li><b>${valeur}</b><span>${texte}</span></li>`;
const pourcent = (n) => `${Math.round(n / RELEVE.total * 100)} %`;
const nombre = (liste, nom) => liste.find(([n]) => n === nom)[1];

// Le grand bandeau, partagé avec la page Entreprises.
export const STYLE_HERO = `<style>
.st-page{--ob-nappe:linear-gradient(135deg,#00424c,#006876 55%,#00808f)}
html[data-theme="nuit"] .st-page{--ob-nappe:linear-gradient(135deg,#071d22,#0b2f36 55%,#124852)}
.ob-hero{background:var(--ob-nappe);color:#fff;padding:2.6rem 0 2.2rem;position:relative;overflow:hidden}
.ob-hero::after{content:"";position:absolute;right:-7rem;top:-9rem;width:30rem;height:30rem;border-radius:50%;border:5rem solid rgb(255 255 255/.05)}
.ob-hero .st-large{position:relative;z-index:1}
.ob-hero .fil,.ob-hero .fil a{color:#d5eaee}
.ob-hero h1{font-family:var(--police-titre);font-size:clamp(2.1rem,5vw,3.3rem);line-height:1.08;margin:.6rem 0 .8rem;color:#fff}
.ob-hero h1 em{font-style:normal;background:linear-gradient(transparent 66%,#d9542f 66% 92%,transparent 92%)}
.ob-hero .chapo{color:#e2f0f3;max-width:40rem;margin:0;font-size:1.0625rem;line-height:1.6}
.ob-stats{display:flex;flex-wrap:wrap;gap:1.2rem 2.8rem;margin:1.7rem 0 0;padding:0;list-style:none}
.ob-stats b{display:block;font:700 2.1rem/1.1 var(--police-titre)}.ob-stats span{font-size:.875rem;color:#d5eaee}
.ob-hero .ob-src{margin:1.1rem 0 0;font-size:.8125rem;color:#d5eaee}
@media(max-width:700px){.ob-hero{padding:1.5rem 0 1.7rem}.ob-stats{gap:1rem 1.6rem}.ob-stats li{flex:1 1 7rem}.ob-stats b{font-size:1.75rem}}
</style>`;

const STYLE_PAGE = `${STYLE_HERO}
<style>
.ob{display:grid;grid-template-columns:minmax(0,1fr) 20rem;gap:1.5rem;align-items:start;padding-block:1.75rem 2.5rem}
.ob>*{min-width:0}.ob-main{display:grid;gap:1.25rem}.ob-cote{display:grid;gap:1.25rem}
.ob-carte{position:relative;background:var(--surface);border:1px solid var(--bord-carte);border-radius:var(--r-l);overflow:hidden;min-width:0;transition:box-shadow .2s}
.ob-carte:hover{box-shadow:0 8px 24px rgb(0 66 76/.14)}
.ob-img{color:#fff;background:linear-gradient(135deg,#00424c,#00707f);padding:1.4rem;display:grid;align-content:center;min-width:0}
.ob-une{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr)}
.ob-une .ob-txt{padding:1.6rem}
.ob-txt{padding:1.2rem 1.3rem 1.3rem}
.st-page .ob h2{font-family:var(--police-titre);font-size:1.35rem;line-height:1.2;margin:0 0 .55rem;color:var(--encre)}
.st-page .ob .ob-une h2{font-size:1.8rem}
.ob h2 a{color:inherit;text-decoration:none}.ob-carte h2 a::after{content:"";position:absolute;inset:0}
.ob-carte:hover h2 a{color:var(--teal)}
.ob p{margin:0 0 .75rem;line-height:1.6;color:var(--gris-texte)}
.ob .ob-rub{display:block;font-size:.875rem;font-weight:600;color:var(--teal);margin:0 0 .4rem}
.ob p.ob-date{font-size:.8125rem;color:var(--gris);margin:0}
.ob-lire{display:block;margin-top:1rem;font-weight:700;color:var(--corail-vif)}
.ob-duo{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1.25rem}
.ob-duo .ob-carte{display:flex;flex-direction:column}.ob-duo .ob-img{height:13.5rem}.ob-duo .ob-txt{display:flex;flex-direction:column;flex:1}.ob-duo .ob-date{margin-top:auto}
.ob-corail{background:linear-gradient(135deg,#7d280d,#b03c17)}.ob-nuit{background:linear-gradient(135deg,#0f2b31,#1d4a53)}
.ob-img .ar-barres i{background:#7fc4cf;opacity:1}.ob-img .ar-classement li:first-child i{background:#ff8a66}
.ob-img .ar-barres li{color:#fff}.ob-img .ar-barres{gap:.5rem}
.ob-duo .ar-barres li{grid-template-columns:4rem minmax(0,1fr) 2em}
.ob .ob-img p{color:#fff;font-size:.8125rem;line-height:1.4;margin:.8rem 0 0}
.ob-col{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:.5rem;height:8.7rem}
.ob-col div{display:grid;grid-template-rows:auto minmax(0,1fr) auto;gap:.2rem;text-align:center;font-size:.75rem}
.ob-col i{align-self:end;background:#ffc9b8;border-radius:2px 2px 0 0}.ob-col b{font-size:.8125rem}
.ob-bloc{background:var(--surface);border:1px solid var(--bord-carte);border-radius:var(--r-l);padding:1.2rem}
.st-page .ob .ob-bloc h2{font-size:1.2rem}
.ob-kpi{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin:.4rem 0 .8rem;padding:0;list-style:none}
.ob-kpi li{padding:.8rem .6rem .8rem 0;border-top:1px solid var(--bord-carte)}.ob-kpi li:nth-child(even){padding-left:.9rem;border-left:1px solid var(--bord-carte)}
.ob-kpi b{display:block;font:700 1.55rem/1.15 var(--police-titre);color:var(--corail-vif)}.ob-kpi span{display:block;font-size:.8125rem;line-height:1.35;color:var(--gris-texte);margin-top:.2rem}
.ob .ob-bloc>p:last-child{margin:0;font-size:.9rem}
.ob-bloc .st-liens a{color:var(--teal)}.ob-bloc p a{color:var(--teal)}
.ob-appel{background:var(--ob-nappe);color:#fff;text-align:center;padding:2.6rem 0}
.st-page .ob-appel h2{color:#fff;font-size:clamp(1.6rem,4vw,2.1rem);line-height:1.2;margin:0 0 .6rem}.ob-appel p{color:#e2f0f3;margin:0 auto 1.3rem;max-width:34rem;line-height:1.6}
.ob-appel .st-bouton{width:auto;display:inline-flex;padding-inline:1.8rem}
@media(max-width:1000px){.ob{grid-template-columns:minmax(0,1fr)}}
@media(max-width:700px){.ob-une,.ob-duo{grid-template-columns:minmax(0,1fr)}.ob-une .ob-txt{padding:1.2rem 1.3rem}.st-page .ob .ob-une h2{font-size:1.55rem}}
</style>`;

export function construireObservatoire(siteUrl) {
  const adresse = siteUrl + CHEMIN;
  const resume = `Qui recrute des actuaires, à quel salaire, pour quelles missions : le marché de l'emploi en actuariat lu dans ${RELEVE.total} offres relevées le ${dateLongue(RELEVE.date)}.`;
  const autres = Object.keys(ARTICLES).filter((c) => c !== A_LA_UNE && ARTICLES[c].ouvert)
    .sort((a, b) => ARTICLES[b].publie.localeCompare(ARTICLES[a].publie));
  const experience = nombre(METIER.experience, '3 ou 4 ans') + nombre(METIER.experience, '5 ans');
  const donnees = [{
    '@context': 'https://schema.org', '@type': 'CollectionPage', name: TITRE, description: resume, inLanguage: 'fr', url: adresse,
    publisher: { '@type': 'Organization', name: 'Claim!', url: `${siteUrl}/` },
    hasPart: [A_LA_UNE, ...autres].map((c) => ({ '@type': 'Article', headline: ARTICLES[c].titre, url: siteUrl + c })),
  }, {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [['Accueil', `${siteUrl}/`], ['Observatoire', adresse]].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
  }];
  return {
    tete: `<title>${echapper(TITRE)} | Claim!</title>
<meta name="description" content="${echapper(resume)}">
${ouverture.observatoire ? '' : '<meta name="robots" content="noindex, follow">\n'}<link rel="canonical" href="${adresse}">
<meta property="og:title" content="${echapper(TITRE)}">
<meta property="og:description" content="${echapper(resume)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${adresse}">
<script type="application/ld+json">${JSON.stringify(donnees).replace(/</g, '\\u003c')}</script>
${STYLE}
${STYLE_PAGE}`,
    contenu: insecables(`<header class="ob-hero"><div class="st-large"><nav class="fil" aria-label="Fil d'Ariane"><a href="/">Accueil</a> › Observatoire</nav>
<h1>L'Observatoire de <em>l'assurance</em></h1>
<p class="chapo">Qui recrute, à quel salaire, pour quelles missions : le marché de l'emploi en actuariat, lu dans les offres que Claim! relève chaque matin.</p>
<ul class="ob-stats">${chiffre(RELEVE.total, "postes d'actuariat ouverts")}${chiffre(RELEVE.employeurs, 'employeurs et cabinets')}${chiffre(`${SALAIRES.apec.mediane} 000 €`, 'salaire médian brut par an')}</ul>
<p class="ob-src">Offres : Claim!, ${dateLongue(RELEVE.date)}. Salaire : cadres de l'actuariat, variable compris, Apec, 2026.</p></div></header>
<div class="st-large ob"><div class="ob-main">${carte(A_LA_UNE, true)}<div class="ob-duo">${autres.map((c) => carte(c)).join('')}</div></div>
<aside class="ob-cote"><section class="ob-bloc"><h2>Le marché en quatre chiffres</h2><ul class="ob-kpi">${chiffre(pourcent(RELEVE.idf), 'des postes à Paris ou en Île-de-France')}${chiffre(`1 sur ${Math.round(SALAIRES.total / SALAIRES.affichent)}`, 'annonce affiche un salaire')}${chiffre(pourcent(nombre(METIER.outils, 'Python')), 'des annonces citent Python')}${chiffre(pourcent(experience), "demandent au moins 3, 4 ou 5 ans d'expérience")}</ul><p class="ob-date">Sur ${RELEVE.total} annonces d'actuariat. ${source(RELEVE.date)}</p></section>
<section class="ob-bloc"><h2>Voir les offres</h2><ul class="st-liens"><li><a href="/emploi-actuaire">Emploi actuaire</a></li><li><a href="/actuaire-paris">Actuaire à Paris</a></li><li><a href="/actuaire-junior">Actuaire junior</a></li><li><a href="/charge-etudes-actuarielles">Chargé d'études actuarielles</a></li><li><a href="/stage-actuariat">Stages en actuariat</a></li></ul></section>
<section class="ob-bloc"><h2>D'où viennent nos chiffres</h2><p>Claim! relève les offres chaque matin, directement sur les sites des employeurs et des cabinets. Chaque chiffre porte sa date et sa source. Une erreur ? <a href="/contact.html">Écrivez-nous</a>.</p></section></aside></div>
<section class="ob-appel"><div class="st-large"><h2>Ne manquez aucune offre en actuariat</h2><p>Recevez les nouvelles offres par e-mail, chaque matin ou une fois par semaine. C'est gratuit, et vous arrêtez quand vous voulez.</p><a class="st-bouton" href="${echapper(ARTICLES[A_LA_UNE].alerte)}">Créer l'alerte</a></div></section>`),
  };
}

export const rendreObservatoire = (request, env) => rendreGabarit(construireObservatoire, request, env);
