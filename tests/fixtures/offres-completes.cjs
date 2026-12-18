/* ─────────────────────────────────────────────────────────────────────────────
   OFFRES COMPLÈTES POUR LES CARTES (T10)

   Le serveur de fixtures répond avec `city` alors que le front lit `ville`, et
   la plupart des offres n'ont ni spécialité curée, ni expérience, ni salaire,
   ni business, ni expertise, ni avantage. Une carte réaliste en porte une dizaine :
   lieu, contrat, expérience, salaire, télétravail, avantages ; métier, business, expertises.

   Une carte sur deux a des éléments manquants (sans salaire, sans compétences,
   sans spécialité, sans lieu…) : la mise en page doit les tenir (T10).

   Plutôt que de changer tests/fixtures/offres.cjs (que d'autres tests lisent),
   on complète les réponses de l'API au vol, dans le navigateur : `completer()`
   ajoute les champs que le front sait lire, sans toucher aux autres.
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const LIEUX = ['FR, Paris', 'FR, Lyon', 'MA, Casablanca', 'FR, Nanterre', 'GB, Londres'];
const SPECIALITES = ['actuariat', 'ia_data', 'souscription_technique'];
const EXPERIENCES = ['junior', 'confirmed', 'senior', 'lead'];
const SALAIRES = ['45–55 k€/an', '≥ 60 k€/an', '38–42 k€/an'];

/* Pastilles et infos des cartes (CLAIM-140, 18/12/2026) : business (branches),
   expertises, avantages et télétravail, de longueurs différentes pour exercer la règle
   des lignes (2 lignes de pastilles ; infos sur 1 ligne à l'ordinateur, 2 au téléphone)
   et « +X ». 1re offre : 1 business + 3 expertises ; 2e : 2 + 7 (« +X » partout) ;
   3e : 1 expertise ; 4e : 2 + 5. */
const BRANCHES = [['IARD'], ['Santé-Prévoyance', 'Épargne-Retraite-Vie'], [], ['IARD', 'Santé-Prévoyance']];
const EXPERTISES = [
  ['Tarification / Pricing', 'Provisionnement / Réserves', 'Solvabilité II'],
  ['ALM', 'Réassurance', 'IFRS 17 / IFRS 9', 'Modélisation / Modèle interne', 'ERM / Gestion des risques', 'Souscription technique', 'Pilotage technique / rentabilité'],
  ['Data scientist'],
  ['Tarification / Pricing', 'ALM', 'Solvabilité II', 'Réassurance', 'IFRS 17 / IFRS 9'],
];
const AVANTAGES = [['Intéressement', 'Participation'], ['Intéressement', 'Participation', 'Abondement', 'Forfait mobilité'], [], ['Forfait mobilité']];
const TELETRAVAIL = [null, { forme: 'partiel', jours: 2, libelle: 'Télétravail 2 j/sem' }, null, { forme: 'partiel', jours: null, libelle: 'Télétravail' }];

/* Éléments manquants : l'indice de l'offre modulo 8 retire une partie des
   étiquettes. Les cartes 0 à 2 restent complètes (6 à 7 éléments). */
const MANQUES = {
  3: ['salaire'],
  4: ['pastilles', 'lieu'],
  5: ['specialite'],
  6: ['experience', 'salaire', 'une-expertise'],
  7: ['lieu', 'deux-expertises'],
};

/** Renvoie une copie de l'offre avec tous les champs d'affichage des cartes. */
function completer(offre, i, options = {}) {
  const manque = MANQUES[i % 8] || [];
  let branches = BRANCHES[i % BRANCHES.length];
  let expertises = EXPERTISES[i % EXPERTISES.length];
  if (manque.includes('pastilles')) { branches = []; expertises = []; }
  if (manque.includes('une-expertise')) { branches = []; expertises = ['ALM']; }
  if (manque.includes('deux-expertises')) { branches = []; expertises = ['ALM', 'Réassurance']; }
  // Cas hostile : la première expertise de la première offre est du HTML.
  if (options.hostile && i === 0) expertises = ['<img data-injecte>', ...expertises.slice(1)];
  // Cas des noms longs : l'offre d'indice `longues` porte des expertises longues.
  if (options.longues !== undefined && options.longues === i) {
    branches = [];
    expertises = ['Solvabilité II (modèle interne)', 'Calibrage actuariel avancé', 'Pilotage technique / rentabilité'];
  }
  return {
    ...offre,
    experience_level: manque.includes('experience') ? '' : offre.experience_level,
    ville: manque.includes('lieu') ? '' : LIEUX[i % LIEUX.length],
    contract_type: offre.contract_type || ['cdi', 'cdd', 'stage', 'alternance'][i % 4],
    jev_curation_status: 'done',
    jev_publishable: {
      specialty: !manque.includes('specialite'),
      experience: !manque.includes('experience'),
      salaire: !manque.includes('salaire'),
    },
    jev_specialty: SPECIALITES[i % SPECIALITES.length],
    jev_experience: EXPERIENCES[i % EXPERIENCES.length],
    jev_salaire_libelle: SALAIRES[i % SALAIRES.length],
    branches,
    expertises,
    avantages: AVANTAGES[i % AVANTAGES.length],
    teletravail: TELETRAVAIL[i % TELETRAVAIL.length],
    remote_policy: TELETRAVAIL[i % TELETRAVAIL.length] ? 'hybrid' : 'not_specified',
    skills: { outils: ['Python', 'SQL'] },
  };
}

/** Complète toute réponse de liste ou de sélection renvoyée par l'API. */
async function installerOffresCompletes(page, options = {}) {
  await page.route(/\/api\/v1\/jobs(\/selection|\/search)?(\?|$)/, async (route) => {
    const reponse = await route.fetch();
    let corps;
    try { corps = await reponse.json(); } catch (e) { return route.fulfill({ response: reponse }); }
    if (Array.isArray(corps.data)) corps.data = corps.data.map((o, i) => completer(o, i, options));
    return route.fulfill({ response: reponse, json: corps });
  });
}

module.exports = { completer, installerOffresCompletes, BRANCHES, EXPERTISES, AVANTAGES };
