// src/pages/articles.js — articles de l'Observatoire (CLAIM-61).
//
//   /fr/observatoire/qui-recrute-des-actuaires
//   /fr/observatoire/salaire-actuaire
//   /fr/observatoire/metier-actuaire
//
// Les chiffres d'un article sont une photo datée (RELEVE), pas un calcul en
// direct : un article relu ne change pas tout seul. Pour la mise à jour du mois :
//   1. node tools/releve-qui-recrute.cjs   (lecture seule de l'API)
//   2. recopier le résultat dans RELEVE, relire les phrases ;
//   3. tests/articles.test.cjs échoue si une phrase ne correspond plus aux chiffres.
//
// Même gabarit que les listes (stage-actuariat.html) : en-tête, pied et thème communs.
// `ouvert: true` : l'article est prêt et présenté sur la page Observatoire (observatoire.js).
// `ouvert: false` : brouillon, en noindex et hors sitemap. Rien n'est visible de Google tant
// que l'Observatoire entier est fermé (src/ouverture.js).

import { reecrireLiens } from '../maillage.js';
import { ouverture } from '../ouverture.js';
import { CACHE_PAGE } from './listes.js';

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

// Article « Combien gagne un actuaire ? ». Montants en k€ brut par an. Trois sources, lues dans
// leur document d'origine le 24/12/2026 (adresses dans SOURCES_SALAIRES).
//  - apec : cadres en poste, fixe et variable, enquêtes 2022 à 2026 actualisées ;
//  - institut : 1 099 membres interrogés du 06/11 au 01/12/2023, moyennes, redressées ;
//  - annonces : salaires relus un par un dans le texte des annonces, pas l'étiquette automatique.
//    [intitulé, employeur ou cabinet, ville, bas, haut (null = « à partir de »), expérience demandée, années minimum ou null]
export const SALAIRES = {
  date: '2026-12-24', total: 145, affichent: 22, ecartes: 1,
  apec: { mediane: 64, bas: 49, haut: 81, cadres: 54, partVariable: 45, variable: 6000 },
  institut: {
    repondants: 1099, moyenne: 92, idf: 81, managers: 49, debutants4050: 43, debutants5160: 35,
    parExperience: [['Moins de 5 ans', 56.4], ['5 à 10 ans', 77.2], ['11 à 15 ans', 100], ['16 à 20 ans', 109.8], ['21 à 30 ans', 152.3]],
  },
  annonces: [
    ["Chargé d'études techniques (CDD)", 'Groupama / Gan', 'Mérignac', 37, null, 'moins de 2 ans', 0],
    ["Chargé d'études techniques actuarielles", 'Groupama / Gan', 'Olivet', 40, 45, '3 à 5 ans', 3],
    ["Chargé d'études actuarielles", 'Groupe IMA', 'Niort', 45, null, '3 à 5 ans', 3],
    ['Actuaire expert, pôle centralisation', 'Groupama / Gan', 'Nanterre', 45, 60, '6 à 10 ans', 6],
    ['Consultant référent risques et actuariat', 'SeaBird', 'Paris', 49, 60, 'dès 3 ans', 3],
    ["Chargé d'études actuarielles", 'Thélem Assurances', 'Chécy', 50, 55, '8 à 12 ans', 8],
    ['Consultant actuariat non-vie', 'Michael Page', 'Courbevoie', 52, 60, 'plus de 2 ans', 2],
    ['Manager actuariat et réassurance', 'Groupe IMA', 'Niort', 55, null, 'au moins 7 ans', 7],
    ["Chargé d'études, fonction actuarielle", 'Matmut', 'Rouen', 60, null, '6 ans et plus', 6],
    ['Responsable stratégie et performance technique', 'Groupama / Gan', 'Le Mans', 60, null, '6 à 10 ans', 6],
    ['Actuaire inventaire', 'Groupama / Gan', 'Nanterre', 60, 70, 'au moins 5 ans', 5],
    ['Actuaire senior', 'Groupama / Gan', 'Nanterre', 60, 70, 'plus de 5 ans', 5],
    ['Manager risques et actuariat', 'SeaBird', 'Paris', 60, 85, 'dès 5 ans', 5],
    ['Actuaire senior provisionnement', 'Taylor Made Recrutement', 'Île-de-France', 65, 85, '5 à 7 ans', 5],
    ['Actuaire provisionnement', 'Michael Page', 'Bois-Colombes', 65, 85, '', null],
    ['Actuaire gestion du capital', 'Fed Finance', 'Paris', 70, 85, '', null],
    ['Actuaire expérimenté', 'MATCHMAKER', 'Paris', 70, 90, '5 à 10 ans', 5],
    ["Responsable d'activité épargne", 'Malakoff Humanis', 'Paris', 71, 81, '', null],
    ['Responsable adjoint actuariat épargne', 'BNP Paribas Cardif', 'Nanterre', 72, 85, 'au moins 7 ans', 7],
    ["Chargé d'études actuarielles expert épargne", 'Malakoff Humanis', 'Paris', 75, 90, 'au moins 5 ans', 5],
    ['Consultant interne actuariat', 'Pro BTP', 'Vanves', 75, null, 'au moins 8 ans', 8],
  ],
};
const SOURCES_SALAIRES = {
  apec: 'https://corporate.apec.fr/files/live/sites/corporate/files/Nos%20etudes/PDF/Les%20remunerations%20des%20cadres%20dans%20111%20familles%20de%20metiers%20ed%202026.pdf',
  institut: 'https://www.lactuariel.fr/wp-content/uploads/2024/04/etat-des-lieux-metier-actuaire-3.pdf',
};

// Article « Le métier d'actuaire vu par les offres ». Mêmes 145 annonces que RELEVE : nombre d'annonces
// dont le texte cite chaque mot, vérifié en contexte le 25/12/2026 (la « certification employeur » ou
// les « 75 ans d'expérience » d'une entreprise ne comptent pas). L'expérience est le minimum demandé.
export const METIER = {
  date: '2026-12-24', corrige: '2026-12-29', total: 145,
  domaines: { solvabilite: 81, tarification: 76, provisionnement: 61, modelisation: 46, alm: 36, plusieurs: 114 },
  titres: { actuaire: 53, actuariat: 70, ni: 22 },
  outils: [['Python', 61], ['Excel', 43], ['R', 37], ['SAS', 34], ['VBA', 25], ['Prophet', 14], ['SQL', 12]],
  programmation: 77,
  experience: [['Débutant ou première expérience', 26], ['2 ans', 9], ['3 ou 4 ans', 37], ['5 ans', 32], ['6 ans et plus', 21], ['Non précisée', 20]],
  formation: 117, titreActuaire: 22, anglais: 42, anglaisConseil: 22,
  qualites: { rigueur: 93, analyse: 76, communication: 72 },
  institut: { managers: 49, satisfaction: '7,9' },
};

export const echapper = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Ni un montant (« 64 000 € », « 45 % ») ni un guillemet ne se séparent en fin de ligne.
export const insecables = (html) => html.replace(/(\d) (?=\d{3}\b|€|%|k€)/g, '$1&nbsp;').replace(/« /g, '«&nbsp;').replace(/ »/g, '&nbsp;»');
export const dateLongue = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
// La première barre est en corail quand la liste est un classement.
export const listeBarres = (lignes, classement = true) => `<ul class="ar-barres${classement ? ' ar-classement' : ''}">${lignes.map(([nom, n]) =>
  `<li><span>${echapper(nom)}</span><i style="width:${(n / Math.max(...lignes.map((l) => l[1])) * 100).toFixed(1)}%" aria-hidden="true"></i><b>${n.toLocaleString('fr-FR')}</b></li>`).join('')}</ul>`;
const barres = (lignes, legende, classement = true) => `<figure class="ar-figure">${listeBarres(lignes, classement)}<figcaption>${legende}</figcaption></figure>`;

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

const milliers = (k) => `${(k * 1000).toLocaleString('fr-FR').replace(/\s/g, '&nbsp;')}&nbsp;€`;
const ECHELLE = [30, 95];
const place = (k) => ((k - ECHELLE[0]) / (ECHELLE[1] - ECHELLE[0]) * 100).toFixed(1);
const fourchettes = (lignes) => lignes.map(([titre, qui, ou, bas, haut, exp]) => `<li><p><strong>${echapper(titre)}</strong><span>${echapper([qui, ou, exp].filter(Boolean).join(' · '))}</span></p><div class="ar-piste" aria-hidden="true"><i${haut ? '' : ' class="ouverte"'} style="left:${place(bas)}%;width:${((haut || ECHELLE[1]) - bas) / (ECHELLE[1] - ECHELLE[0]) * 100}%"></i></div><b>${haut ? `${bas} à ${haut}` : `dès ${bas}`} k€</b></li>`).join('');

function salaires(s) {
  const { apec: a, institut: i, annonces } = s;
  const jour = dateLongue(s.date);
  const jeunes = annonces.filter((l) => l[6] !== null && l[6] < 5);
  const experts = annonces.filter((l) => l[6] >= 5);
  const bas = (l) => Math.min(...l.map((x) => x[3]));
  const haut = (l) => Math.max(...l.map((x) => x[4] || x[3]));
  const debut = i.parExperience[0][1];
  return `<div class="ar-cles"><div><b>${a.mediane}&nbsp;k€</b><span>salaire médian, variable compris (Apec, 2026)</span></div><div><b>${Math.round(debut)}&nbsp;k€</b><span>en moyenne avant 5 ans d'expérience (Institut des actuaires, 2023)</span></div><div><b>${s.affichent} sur ${s.total}</b><span>annonces d'actuariat qui affichent un salaire</span></div></div>
<h2>Le repère : ${milliers(a.mediane)} par an</h2>
<p>Selon l'<a href="${SOURCES_SALAIRES.apec}">étude 2026 de l'Apec</a>, la moitié des cadres de l'actuariat gagnent plus de ${milliers(a.mediane)} brut par an, et l'autre moitié gagne moins. Huit sur dix se situent entre ${milliers(a.bas)} et ${milliers(a.haut)}. Pour l'ensemble des cadres, ce salaire médian est de ${milliers(a.cadres)}.</p>
<p>Ces montants comprennent la part variable. ${a.partVariable} % des cadres de l'actuariat en touchent une ; pour la moitié d'entre eux, elle ne dépasse pas ${milliers(a.variable / 1000)} par an.</p>
<h2>L'expérience change tout</h2>
<p>L'<a href="${SOURCES_SALAIRES.institut}">Institut des actuaires</a> a interrogé ${i.repondants.toLocaleString('fr-FR')} de ses membres fin 2023. Avant cinq ans d'expérience, ils gagnaient ${milliers(debut)} brut par an en moyenne : ${i.debutants4050} % étaient entre 40 000 et 50 000 €, et ${i.debutants5160} % entre 51 000 et 60 000 €. Entre 11 et 15 ans, la moyenne atteignait 100 000 €.</p>
${barres(i.parExperience, "Salaire brut annuel moyen selon l'expérience, en milliers d'euros. Source : OpinionWay pour l'Institut des actuaires, novembre 2023.", false)}
<p>Toutes expériences confondues, cette enquête donne ${milliers(i.moyenne)}, bien plus que l'Apec. Les deux ne mesurent pas la même chose. L'Institut calcule une moyenne, que les plus hauts salaires tirent vers le haut. Ses répondants vivent à ${i.idf} % en Île-de-France, et ${i.managers} % encadrent une équipe.</p>
<h2>Ce que proposent les offres</h2>
<p>Peu d'employeurs annoncent leur salaire : ${s.affichent} annonces sur ${s.total}, soit une sur sept. Quand l'annonce demande moins de cinq ans d'expérience, les montants vont de ${milliers(bas(jeunes))} à ${milliers(haut(jeunes))}. À partir de cinq ans, ils vont de ${milliers(bas(experts))} à ${milliers(haut(experts))}.</p>
<figure class="ar-figure"><ul class="ar-fourchettes">${fourchettes(annonces)}</ul><figcaption>Salaires affichés dans les annonces d'actuariat en CDI et CDD, en milliers d'euros brut par an, avec l'expérience demandée quand elle est précisée. Source : Claim!, ${jour}.</figcaption></figure>
<p>Avec ${annonces.length} annonces, on lit des exemples, pas une grille de salaires. C'est trop peu, par exemple, pour mesurer l'écart entre Paris et les régions.</p>
<h2>Trois questions à poser avant de comparer</h2>
<ul class="ar-liste"><li><strong>Le montant comprend-il le variable ?</strong> BNP Paribas Cardif, par exemple, annonce 72 000 à 85 000 € de fixe, plus 7 000 à 8 500 € de variable.</li>
<li><strong>Que recouvre « à partir de » ?</strong> C'est un minimum. Demandez le montant prévu pour votre expérience.</li>
<li><strong>Y a-t-il un intéressement ou une participation ?</strong> Ces primes liées aux résultats de l'entreprise s'ajoutent souvent au salaire, sans être chiffrées dans l'annonce.</li></ul>
<section class="ar-methode"><h2>D'où viennent ces chiffres</h2>
<p>L'Apec réunit ses enquêtes de 2022 à 2026, auprès de cadres en poste. L'enquête de l'Institut des actuaires a été menée par OpinionWay du 6 novembre au 1<sup>er</sup> décembre 2023 : ses montants ont pu évoluer depuis.</p>
<p>Pour les offres, nous avons compté les annonces d'actuariat en CDI et CDD, sans les stages ni la souscription, et relu chaque salaire dans le texte de l'annonce. Une des ${s.affichent} annonces n'est pas dans le tableau, car elle cherche un profil agronome. Deux cabinets de recrutement y décrivent peut-être le même poste de provisionnement. Une erreur ? <a href="/contact.html">Écrivez-nous</a> : elle sera corrigée et la correction datée.</p></section>`;
}

function metier(m) {
  const { domaines: d, titres: t, qualites: q, institut: i } = m;
  const source = `Source : Claim!, ${dateLongue(m.date)}.`;
  const nb = (liste, nom) => liste.find((l) => l[0] === nom)[1];
  return `<div class="ar-cles"><div><b>${d.plusieurs}</b><span>annonces sur ${m.total} citent au moins deux domaines techniques</span></div><div><b>${nb(m.outils, 'Python')}</b><span>citent Python, l'outil le plus demandé</span></div><div><b>${nb(m.experience, 'Débutant ou première expérience')}</b><span>visent un débutant ou une première expérience</span></div></div>
<h2>Quatre missions reviennent sans cesse</h2>
<p>Un assureur encaisse les cotisations avant de connaître le coût des sinistres. L'actuaire calcule ce risque. Dans les offres, ce travail prend quatre formes.</p>
<ul class="ar-liste"><li><strong>Fixer les prix.</strong> C'est la tarification, citée dans ${d.tarification} annonces : estimer ce que coûtera un contrat, puis suivre s'il est rentable. AXA France demande par exemple de créer les calculettes de tarif et d'analyser la concurrence.</li>
<li><strong>Mettre de côté la bonne somme.</strong> C'est le provisionnement (${d.provisionnement} annonces) : évaluer l'argent à garder pour payer les sinistres à venir. Chez BPCE Assurances, ces calculs alimentent directement les comptes de l'entreprise.</li>
<li><strong>Vérifier que l'assureur tiendra le choc.</strong> Solvabilité II, le cadre européen, est cité dans ${d.solvabilite} annonces. À la MGEN, l'actuaire réalise les calculs de l'ORSA, l'évaluation que l'assureur fait de ses propres risques.</li>
<li><strong>Simuler l'avenir.</strong> C'est la modélisation (${d.modelisation} annonces) et la gestion actif-passif, ou ALM (${d.alm}) : projeter les contrats et les placements de l'assureur sur plusieurs années, pour vérifier qu'il pourra tenir ses engagements.</li></ul>
<p>Ces missions se combinent : <strong>${d.plusieurs} annonces sur ${m.total}</strong> citent au moins deux domaines.</p>
<h2>Ne cherchez pas seulement « actuaire »</h2>
<p>Le mot « actuaire » figure dans le titre de ${t.actuaire} annonces. ${t.actuariat} autres parlent d'« actuariat » ou d'« études actuarielles », et ${t.ni} n'emploient aucun de ces mots : « chargé de pricing » ou « gérant actif passif », par exemple. Une recherche sur « actuaire » seul passe donc à côté de plus de la moitié des postes.</p>
<h2>Python devant Excel</h2>
<p>${m.programmation} annonces, soit un peu plus d'une sur deux, citent au moins un langage : Python, R, SAS, VBA ou SQL. Python arrive en tête. Les employeurs laissent souvent le choix, avec des formules comme « R, Python ou SAS ». Prophet, lui, est un logiciel de projection utilisé surtout en assurance vie.</p>
${barres(m.outils, `Annonces citant chaque outil. ${source}`)}
<h2>Trois à cinq ans d'expérience, le profil le plus recherché</h2>
<p>${nb(m.experience, '3 ou 4 ans') + nb(m.experience, '5 ans')} annonces demandent au minimum trois, quatre ou cinq ans d'expérience. ${nb(m.experience, 'Débutant ou première expérience')} s'adressent à un débutant ou demandent une première expérience ; plusieurs acceptent qu'elle vienne d'un stage ou d'une alternance.</p>
${barres(m.experience, `Expérience minimum demandée, en nombre d'annonces. ${source}`, false)}
<p>L'encadrement vient ensuite : selon l'<a href="${SOURCES_SALAIRES.institut}">enquête de l'Institut des actuaires</a>, fin 2023, ${i.managers} % de ses membres interrogés encadraient une équipe. Ils donnaient à leur métier une note de satisfaction de ${i.satisfaction} sur 10.</p>
<h2>Le diplôme, la rigueur et la pédagogie</h2>
<ul class="ar-liste"><li><strong>Des études longues.</strong> ${m.formation} annonces précisent la formation attendue : le plus souvent un bac+5 en actuariat, en statistiques ou en mathématiques, ou une école d'ingénieur. Seules ${m.titreActuaire} citent le titre ou le diplôme d'actuaire, parfois comme un simple plus.</li>
<li><strong>De la rigueur, mais pas seulement.</strong> ${q.rigueur} annonces la réclament. ${q.communication} demandent aussi de l'aisance à communiquer : il faut expliquer ses calculs à des collègues qui ne sont pas actuaires.</li>
<li><strong>L'anglais, selon le poste.</strong> ${m.anglais} annonces le mentionnent, soit près de trois sur dix. La moitié viennent de cabinets de conseil.</li></ul>
<section class="ar-methode"><h2>Comment nous avons lu les annonces</h2>
<p>Nous avons cherché ces mots dans le texte des ${m.total} annonces d'actuariat en CDI et CDD relevées par Claim! le ${dateLongue(m.date)}, sans les stages ni la souscription, puis vérifié les cas douteux.</p>
<p>Trois limites : un outil absent de l'annonce peut être utilisé dans le poste ; les domaines viennent d'un classement automatique, qui peut se tromper ; quelques annonces concernent des métiers voisins. Une erreur ? <a href="/contact.html">Écrivez-nous</a> : elle sera corrigée et la correction datée.</p>
<p>Correction du ${dateLongue(m.corrige)} : SQL est cité dans 12 annonces, et non 13.</p></section>`;
}

export const ARTICLES = {
  '/observatoire/qui-recrute-des-actuaires': {
    ouvert: true,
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
  '/observatoire/salaire-actuaire': {
    ouvert: true,
    rubrique: 'Salaires',
    titre: 'Combien gagne un actuaire ?',
    resume: `Salaire d'un actuaire en France : ${SALAIRES.apec.mediane} 000 € brut par an de médiane, le détail selon l'expérience et ${SALAIRES.annonces.length} salaires affichés dans les offres du moment.`,
    chapo: `La moitié des cadres de l'actuariat gagnent plus de ${milliers(SALAIRES.apec.mediane)} brut par an, variable compris. Les offres, elles, restent discrètes : une sur sept seulement affiche un salaire.`,
    publie: SALAIRES.date, modifie: SALAIRES.date,
    date: `Offres relevées le ${dateLongue(SALAIRES.date)}`,
    corps: () => salaires(SALAIRES),
    offres: [['/emploi-actuaire', "Tous les emplois d'actuaire"], ['/actuaire-junior', 'Actuaire junior'], ['/charge-etudes-actuarielles', "Chargé d'études actuarielles"]],
    alerte: '/job-board.html?contract=cdi,cdd&specialty=actuariat#alerte',
  },
  '/observatoire/metier-actuaire': {
    ouvert: true,
    rubrique: 'Métiers et compétences',
    titre: "Le métier d'actuaire vu par les offres",
    resume: `Que fait un actuaire ? Missions, outils, diplôme et expérience demandés dans ${METIER.total} offres d'emploi en actuariat, relevées le ${dateLongue(METIER.date)}.`,
    chapo: "Fixer des prix, mettre de l'argent de côté, vérifier que l'assureur tiendra : un actuaire chiffre des risques. Les offres demandent surtout Python et trois à cinq ans d'expérience, mais une sur six environ vise un débutant ou une première expérience.",
    publie: METIER.date, modifie: METIER.corrige,
    date: `Offres relevées le ${dateLongue(METIER.date)}`,
    corps: () => metier(METIER),
    offres: [['/emploi-actuaire', "Tous les emplois d'actuaire"], ['/actuaire-junior', 'Actuaire junior'], ['/stage-actuariat', 'Stages en actuariat']],
    alerte: '/job-board.html?contract=cdi,cdd&specialty=actuariat#alerte',
  },
};

// Visible de Google : l'article est prêt ET l'Observatoire est ouvert.
export const estPublic = (a) => ouverture.observatoire && a.ouvert;

// Une seule adresse par article ; la barre finale et « .html » y ramènent.
export const cheminArticle = (nu) => Object.keys(ARTICLES).find((c) => [c, `${c}/`, `${c}.html`].includes(nu)) || null;

export const STYLE = `<style>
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
  .ar-classement li:first-child i { background: var(--corail); opacity: 1; }
  .ar-barres b { font-variant-numeric: tabular-nums; }
  .ar-fourchettes { list-style: none; margin: 0; padding: 0; display: grid; gap: .8rem; }
  .ar-fourchettes li { display: grid; grid-template-columns: minmax(0, 16em) minmax(0, 1fr) 5.6em; gap: .8rem; align-items: center; font-size: .875rem; line-height: 1.35; }
  .ar-corps .ar-fourchettes p { font-size: inherit; line-height: inherit; margin: 0; }
  .ar-fourchettes strong { display: block; font-weight: 600; }
  .ar-fourchettes span { color: var(--gris); font-size: .8125rem; }
  .ar-fourchettes b { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .ar-piste { position: relative; height: .75rem; background: var(--champ); border-radius: var(--r-s); overflow: hidden; }
  .ar-piste i { position: absolute; inset-block: 0; background: var(--teal); opacity: .75; border-radius: var(--r-s); }
  .ar-piste i.ouverte { background: linear-gradient(90deg, var(--teal), transparent 45%); }
  .ar-liste { margin: 0; padding-left: 1.2rem; font-size: 1.0625rem; line-height: 1.65; color: var(--gris-texte); }
  .ar-liste li { margin-bottom: .6rem; }
  .ar-methode { margin-top: 2rem; padding: 1.1rem 1.25rem; background: var(--teal-clair); border: 1px solid var(--teal-bord); border-radius: var(--r-l); }
  .st-page .ar-corps .ar-methode h2 { font-size: 1.25rem; margin: 0 0 .5rem; }
  .ar-corps .ar-methode p { font-size: .9375rem; }
  .ar-corps .ar-methode p:last-child { margin: 0; }
  @media (max-width: 600px) { .ar-cles { gap: .6rem; } .ar-cles b { font-size: 1.7rem; } .ar-cles span { font-size: .8125rem; }
    .ar-barres li { grid-template-columns: minmax(0, 8.4em) minmax(0, 1fr) 2em; font-size: .8125rem; }
    .ar-fourchettes li { grid-template-columns: minmax(0, 1fr) auto; gap: .3rem .8rem; } .ar-piste { grid-column: 1 / -1; grid-row: 2; } }
</style>`;

export function construireArticle(chemin, siteUrl) {
  const a = ARTICLES[chemin];
  const adresse = siteUrl + chemin;
  const observatoire = '/observatoire';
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
${estPublic(a) ? '' : '<meta name="robots" content="noindex, follow">\n'}<link rel="canonical" href="${adresse}">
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
<div class="st-large st-colonnes"><article class="ar-corps">${insecables(a.corps())}
<p class="ar-mention">Rédigé avec l'aide d'une IA, relu par un actuaire.</p></article>
<aside class="st-cote"><section class="st-bloc"><h2>Voir les offres</h2><ul class="st-liens">${a.offres.map(([url, nom]) => `<li><a href="${url}">${nom}</a></li>`).join('')}</ul></section>
<section class="st-bloc"><h2>Recevez les nouvelles offres</h2><p>Un e-mail avec les nouvelles offres en actuariat, chaque matin ou une fois par semaine.</p><a class="st-bouton" href="${echapper(a.alerte)}">Créer l'alerte</a></section></aside></div>`,
  };
}

export const rendreArticle = (chemin, request, env) => rendreGabarit((siteUrl) => construireArticle(chemin, siteUrl), request, env);

// Le menu du gabarit met « Offres d'emploi » en avant : en choisir un autre.
export const menuSur = (html, lien) => html.replace(/(<a href="\/job-board\.html") class="on"/g, '$1')
  .replaceAll(`<a href="${lien}"`, `<a href="${lien}" class="on"`);

// Pose un contenu dans le gabarit commun, avec l'Observatoire en avant dans le menu.
export async function rendreGabarit(construire, request, env) {
  const cible = new URL(request.url);
  cible.pathname = GABARIT;
  cible.search = '';
  const r = await env.ASSETS.fetch(new Request(cible.toString()));
  if (!r.ok) return new Response('Page momentanément indisponible', { status: 503, headers: { 'cache-control': 'no-store', 'retry-after': '300' } });
  const { tete, contenu } = construire(env.SITE_URL || 'https://claimyourjob.com/fr');
  const html = reecrireLiens(menuSur((await r.text())
    .replace(/<!-- STAGES:TETE -->[\s\S]*?<!-- \/STAGES:TETE -->/, () => tete)
    .replace('<!-- STAGES:CONTENU -->', () => contenu), '/claim-observatoire.html'));
  return new Response(request.method === 'HEAD' ? null : html, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': CACHE_PAGE },
  });
}
