// src/pages/entreprises.js — Qui recrute : l'annuaire des entreprises (/fr/entreprises, CLAIM-62).
//
// Une carte par entreprise qui a au moins une offre en ligne. Tout vient des offres de l'API :
// rien n'est écrit à la main (ni effectif, ni présentation, ni avantage). Les cartes sont dans le
// HTML : lisibles par Google et sans JavaScript. Le script ne fait que chercher, filtrer, replier.
// Même gabarit, même cache que les listes (listes.js). Page visible ou masquée : src/ouverture.js.

import { ouverture } from '../ouverture.js';
import { cle, compter, echapper, employeurDe, lieuDe, logo, poserOffres, servirEnCache } from './listes.js';
import { STYLE_HERO } from './observatoire.js';

const CHEMIN = '/entreprises';
const TITRE = 'Entreprises qui recrutent en actuariat, data et IA';
const OFFRES = { filtre: 'order=desc', enParallele: 2, menu: '/claim-entreprises.html' };

// Une seule adresse ; ouverte, la page remplace aussi l'ancienne « en construction ».
export const cheminEntreprises = (nu) => [CHEMIN, `${CHEMIN}/`, `${CHEMIN}.html`].includes(nu)
  || (ouverture.entreprises && ['/claim-entreprises.html', '/claim-entreprises'].includes(nu)) ? CHEMIN : null;

// Types d'employeur de l'API : [au singulier, au pluriel]. Mêmes mots que la page des offres.
const TYPES = {
  assureur: ['Assureur', 'Assureurs'], mutuelle: ['Mutuelle', 'Mutuelles'], bancassureur: ['Bancassureur', 'Bancassureurs'],
  groupe_protection_sociale: ['Institution de prévoyance', 'Institutions de prévoyance'], reassureur: ['Réassureur', 'Réassureurs'],
  courtier: ['Courtier', 'Courtiers'], insurtech: ['Insurtech', 'Insurtechs'], cabinet_conseil: ['Cabinet de conseil', 'Cabinets de conseil'],
  cabinet_recrutement: ['Cabinet de recrutement', 'Cabinets de recrutement'], autorite_publique: ['Autorité publique', 'Autorités publiques'],
};
const estStage = (o) => o.contract_type === 'stage' || o.contract_type === 'alternance';

// « Paris, France, Belgique » ou « France » ne disent pas où est le poste : on ne les affiche pas.
function lieux(offres) {
  const noms = offres.map((o) => lieuDe(o).replace(/^(Sainte?) (?=\S)/, '$1-')).filter((v) => v && !v.includes(',') && v !== 'France');
  const l = compter(noms.map((v) => [cle(v), v])).map((v) => v.nom);
  if (!l.length) return 'Lieu non précisé';
  const reste = l.length - 2;
  return l.slice(0, 2).join(', ') + (reste > 0 ? ` et ${reste} ${reste > 1 ? 'autres lieux' : 'autre lieu'}` : '');
}

// Les entreprises, de celle qui a le plus d'offres à celle qui en a le moins.
export function regrouper(offres) {
  const m = new Map();
  for (const o of offres) {
    const { slug, company_type: type } = o.companies || {};
    if (!slug) continue; // sans identifiant, le lien vers ses offres serait impossible
    if (!m.has(slug)) m.set(slug, { slug, nom: employeurDe(o), type: Object.hasOwn(TYPES, type) ? type : '', offres: [] });
    m.get(slug).offres.push(o);
  }
  return [...m.values()].sort((a, b) => b.offres.length - a.offres.length || a.nom.localeCompare(b.nom, 'fr'));
}

function carte(e) {
  const n = e.offres.length;
  const nombre = (d) => e.offres.filter((o) => o.specialty === d).length;
  const actuariat = nombre('actuariat'), data = nombre('ia_data'), stages = e.offres.filter(estStage).length;
  const tags = [
    actuariat && `<span class="st-tag st-tag--spec">Actuariat ${actuariat}</span>`,
    data && `<span class="st-tag">Data et IA ${data}</span>`,
    stages && `<span class="st-tag">dont ${stages} ${stages > 1 ? 'stages et alternances' : 'stage ou alternance'}</span>`,
  ].filter(Boolean).join('');
  return `<li class="en-carte" data-type="${e.type}" data-nom="${cle(e.nom)}"><div class="en-haut">${logo(e.offres[0])}<div><h2><a href="/job-board.html?employeur=${encodeURIComponent(e.slug)}">${echapper(e.nom)}</a></h2>${e.type ? `<p>${TYPES[e.type][0]}</p>` : ''}</div></div>
${tags ? `<p class="en-dom">${tags}</p>` : ''}<p class="en-ville">${echapper(lieux(e.offres))}</p>
<p class="en-voir" aria-hidden="true">${n > 1 ? `Voir les ${n} offres` : "Voir l'offre"} →</p></li>`;
}

const STYLE = `${STYLE_HERO}
<style>
.en-barre{display:grid;gap:.8rem;padding:1.4rem 0 .4rem}
.en-champ{display:block;position:relative;max-width:26rem}.en-champ input{width:100%;box-sizing:border-box;min-height:48px;padding:0 1rem;border:1px solid var(--bord-carte);border-radius:var(--r-m);background:var(--surface);color:var(--encre);font:500 1rem Inter,sans-serif}
.en-champ span{display:block;font-size:.875rem;font-weight:600;margin-bottom:.35rem;color:var(--encre)}
.en-champ input::placeholder{color:var(--gris);opacity:1}
.en-barre[hidden],.en-carte[hidden],.en-plus[hidden]{display:none}
.en-types{display:flex;flex-wrap:wrap;gap:.5rem}
.en-types button{min-height:44px;padding:0 .9rem;border:1px solid var(--bord-carte);border-radius:var(--r-m);background:var(--surface);color:var(--encre);font:600 .875rem Inter,sans-serif;cursor:pointer}
.en-types button[aria-pressed=true]{background:var(--teal-fond);border-color:var(--teal-fond);color:#fff}
.en-types button:focus-visible,.en-champ input:focus-visible,.en-plus:focus-visible{outline:2px solid #d9542f;outline-offset:2px}
.en-compte{margin:.6rem 0 1rem;font-size:.9375rem;color:var(--gris-texte)}
.en-grille{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1rem}
.en-carte{position:relative;display:flex;flex-direction:column;gap:.7rem;background:var(--surface);border:1px solid var(--bord-carte);border-radius:var(--r-l);padding:1.1rem;min-width:0;transition:box-shadow .2s}
.en-carte:hover{box-shadow:0 8px 24px rgb(0 66 76/.14)}.en-carte p{margin:0}
.en-haut{display:flex;gap:.8rem;align-items:center;min-width:0}.en-haut>div{min-width:0}.en-haut .st-logo{flex:none;width:48px;height:48px}.en-haut .st-logo img{box-sizing:border-box;padding:5px}
.st-page .en-carte h2{font-size:1.15rem;line-height:1.25;overflow-wrap:anywhere}.en-carte h2 a{color:inherit;text-decoration:none}.en-carte h2 a::after{content:"";position:absolute;inset:0}
.en-carte:hover h2 a{color:var(--teal)}.en-haut p{font-size:.875rem;color:var(--teal);font-weight:600;margin-top:.1rem}
.en-dom{display:flex;flex-wrap:wrap;gap:.35rem}.en-ville{font-size:.9rem;color:var(--gris-texte)}.en-carte .en-voir{margin-top:auto;font-weight:700;color:var(--corail-vif);font-size:.9375rem}
.en-plus{display:block;margin:1.4rem auto 0;min-height:48px;padding:0 1.6rem;border:1px solid var(--corail-vif);border-radius:var(--r-m);background:var(--surface);color:var(--corail-vif);font:700 .95rem Inter,sans-serif;cursor:pointer}
.en-plus:hover{background:var(--corail-pale)}
.en-bas{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem;margin:2rem 0 2.6rem}
.en-bloc{background:var(--surface);border:1px solid var(--bord-carte);border-radius:var(--r-l);padding:1.4rem}.st-page .en-bloc h2{font-size:1.35rem;margin:0 0 .5rem}.en-bloc p{margin:0 0 .8rem;line-height:1.6;color:var(--gris-texte)}.en-bloc p:last-child{margin:0}.en-bloc a{color:var(--teal);font-weight:600}
@media(max-width:1000px){.en-grille{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:700px){.en-grille,.en-bas{grid-template-columns:minmax(0,1fr)}.en-types{flex-wrap:nowrap;overflow-x:auto;margin-inline:-1rem;padding:3px 1rem}.en-types button{flex:none}}
.en-vide{margin:1.5rem 0;font-size:1.0625rem;color:var(--gris-texte)}.en-vide a{color:var(--teal);font-weight:600}
</style>`;

const SCRIPT = `<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var cartes = [].slice.call($('en-g').children), boutons = [].slice.call(document.querySelectorAll('.en-types button'));
  var champ = $('en-q'), plus = $('en-plus'), type = '', tout = false;
  function maj() {
    var q = champ.value.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    var vues = cartes.filter(function (c) { return (!type || c.dataset.type === type) && c.dataset.nom.indexOf(q) >= 0; });
    var max = tout || type || q ? vues.length : Math.min(vues.length, innerWidth < 701 ? 8 : 12);
    cartes.forEach(function (c) { c.hidden = vues.indexOf(c) < 0 || vues.indexOf(c) >= max; });
    $('en-n').textContent = !vues.length ? 'Aucune entreprise ne correspond. Essayez un autre nom.'
      : vues.length > 1 ? vues.length + " entreprises, de celle qui a le plus d'offres à celle qui en a le moins" : '1 entreprise';
    plus.hidden = max === vues.length;
    plus.textContent = 'Voir les ' + (vues.length - max) + ' autres entreprises';
    return max;
  }
  champ.addEventListener('input', maj);
  plus.addEventListener('click', function () {
    var suite = cartes.filter(function (c) { return !c.hidden; }).length;
    tout = true; maj();
    if (cartes[suite]) cartes[suite].querySelector('a').focus({ preventScroll: true });
  });
  boutons.forEach(function (b) { b.addEventListener('click', function () {
    type = b.dataset.t;
    boutons.forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
    maj();
  }); });
  $('en-barre').hidden = false;
  maj();
})();
</script>`;

// `offres` vaut null quand l'API n'a pas répondu.
export function construireEntreprises(offres, siteUrl) {
  const adresse = siteUrl + CHEMIN;
  const liste = regrouper(offres || []);
  const total = liste.reduce((t, e) => t + e.offres.length, 0);
  const stages = liste.reduce((t, e) => t + e.offres.filter(estStage).length, 0);
  const types = compter(liste.map((e) => [e.type, e.type]));
  const resume = liste.length
    ? `${liste.length} assureurs, mutuelles, cabinets et insurtechs recrutent en actuariat, data et IA. Le nombre d'offres de chacun, ses métiers et ses lieux, mis à jour chaque matin.`
    : 'Les assureurs, mutuelles, cabinets et insurtechs qui recrutent en actuariat, data et IA.';
  const donnees = [{
    '@context': 'https://schema.org', '@type': 'CollectionPage', name: TITRE, description: resume, inLanguage: 'fr', url: adresse,
    publisher: { '@type': 'Organization', name: 'Claim!', url: `${siteUrl}/` },
  }, {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [['Accueil', `${siteUrl}/`], ['Entreprises', adresse]].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
  }];
  const chiffre = (n, texte) => `<li><b>${n}</b><span>${texte}</span></li>`;
  const annuaire = liste.length ? `<div class="en-barre" id="en-barre" hidden><label class="en-champ"><span>Chercher une entreprise</span><input id="en-q" type="search" placeholder="AXA, Covéa, SCOR…" autocomplete="off"></label>
<div class="en-types" role="group" aria-label="Type d'entreprise"><button type="button" data-t="" aria-pressed="true">Toutes ${liste.length}</button>${types.map((t) => `<button type="button" data-t="${t.id}" aria-pressed="false">${TYPES[t.id][t.n > 1 ? 1 : 0]} ${t.n}</button>`).join('')}</div></div>
<p class="en-compte" id="en-n" role="status">${liste.length} entreprises</p>
<ul class="en-grille" id="en-g">${liste.map(carte).join('\n')}</ul><button type="button" class="en-plus" id="en-plus" hidden></button>${SCRIPT}`
    : `<p class="en-vide">${offres ? "Aucune entreprise ne publie d'offre aujourd'hui." : 'La liste des entreprises est momentanément indisponible.'} <a href="/job-board.html">Voir les offres d'emploi</a></p>`;
  return {
    tete: `<title>${echapper(TITRE)} | Claim!</title>
<meta name="description" content="${echapper(resume)}">
${ouverture.entreprises ? '' : '<meta name="robots" content="noindex, follow">\n'}<link rel="canonical" href="${adresse}">
<meta property="og:title" content="${echapper(TITRE)}">
<meta property="og:description" content="${echapper(resume)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${adresse}">
<script type="application/ld+json">${JSON.stringify(donnees).replace(/</g, '\\u003c')}</script>
${STYLE}`,
    contenu: `<header class="ob-hero"><div class="st-large"><nav class="fil" aria-label="Fil d'Ariane"><a href="/">Accueil</a> › Entreprises</nav>
<h1>Les entreprises qui <em>recrutent</em></h1>
<p class="chapo">Assureurs, mutuelles, cabinets, insurtechs&nbsp;: qui cherche des profils en actuariat, data et IA aujourd'hui, et combien d'offres chacun publie.</p>
${liste.length ? `<ul class="ob-stats">${chiffre(liste.length, 'entreprises et cabinets')}${chiffre(total, 'offres ouvertes')}${stages ? chiffre(stages, 'stages et alternances') : ''}</ul>
<p class="ob-src">Offres relevées chaque matin par Claim!, directement sur les sites des employeurs et des cabinets.</p>` : ''}</div></header>
<div class="st-large">${annuaire}
<div class="en-bas"><section class="en-bloc"><h2>Bientôt&nbsp;: une page par entreprise</h2><p>Toutes ses offres au même endroit, les métiers et les lieux où elle recrute, et les avantages cités dans ses annonces.</p><p>Uniquement des informations vérifiables, avec leur source et leur date.</p></section>
<section class="en-bloc"><h2>Vous recrutez&nbsp;?</h2><p>Votre entreprise publie des postes en actuariat, data ou IA et n'apparaît pas ici&nbsp;? Une information est à corriger&nbsp;?</p><p><a href="/contact.html">Écrivez-nous</a></p></section></div></div>`,
  };
}

export const rendreEntreprises = (request, env, ctx) => servirEnCache(CHEMIN,
  () => poserOffres(CHEMIN, OFFRES, construireEntreprises, request, env), request, ctx, env);
