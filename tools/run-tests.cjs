#!/usr/bin/env node
// tools/run-tests.cjs — Exécuteur de tests CLAIM!
//
// Un seul point d'entrée pour tous les tests du dépôt.
//
// Pourquoi un exécuteur maison plutôt que `node --test` : les tests du
// dépôt sont des scripts autonomes. Certains utilisent le module
// `node:test`, d'autres lèvent une assertion et s'arrêtent là. Les
// faire tourner dans un exécuteur qui sait les découvrir, les isoler et
// les chronométrer évite de les réécrire avant d'avoir des tests.
//
// Points importants :
//   - chaque fichier est un processus séparé : un test qui crash ne peut
//     pas masquer les autres, et un `process.exit` prématuré ne tue pas
//     la suite ;
//   - un fichier absent, vide ou qui ne produit aucun code de sortie est
//     un ÉCHEC, jamais une réussite — c'est le principe qui compte. Un
//     test qui ne s'exécute pas doit se voir ;
//   - un fichier de test qui n'est dans aucune famille ne s'exécuterait
//     jamais : c'est le pire des cas, et le lanceur le refuse ;
//   - chaque fichier a un délai maximal ;
//   - les familles permettent de séparer les tests hors réseau de ceux
//     qui parlent à la production.
//
// Usage :
//   node tools/run-tests.cjs                toutes les familles hors production
//   node tools/run-tests.cjs --famille=statique
//   node tools/run-tests.cjs --fichier=tests/x.test.cjs
//   node tools/run-tests.cjs --live         inclut la famille production
//   node tools/run-tests.cjs --liste        affiche les fichiers trouvés

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const RACINE = path.join(__dirname, '..');
const DOSSIER = path.join(RACINE, 'tests');

// Familles de tests.
//
// Le nom du fichier décide de la famille : c'est ce qui permet de faire
// tourner « les tests qui ne parlent pas au réseau » sans avoir à
// toucher à chaque fichier.
//
// `navigateur` demande un vrai navigateur (Playwright). Ces tests sont
// lents — plusieurs secondes par cas — et ils ont besoin du paquet
// `playwright` et de son navigateur installé.
const FAMILLES = {
  // Ne touchent jamais le réseau. Doivent rester verts à chaque PR.
  statique: [
    // Dashboard de monitoring : contrôles statiques (aucun réseau).
    'tests/monitoring.test.cjs',
    'tests/cards.test.cjs',
    // CLAIM-59 : expertises et branches (panneau de filtres, fiche rendue, API ancienne).
    'tests/expertises_branches.test.cjs',
    // CLAIM-178 : données structurées de la fiche, nom d'employeur piégé.
    'tests/jsonld_echappement.test.cjs',
    // CLAIM-180 : la section Observatoire de l'accueil suit les articles.
    'tests/accueil_observatoire.test.cjs',
    // CLAIM-123 / CLAIM-124 : avantages (+Package, pastilles de la fiche) et télétravail.
    'tests/avantages_teletravail.test.cjs',
    // La règle des lignes des cartes : 3 par ligne au plus, 2 au moins, 2 lignes, « +N ».
    'tests/cartes_lignes.test.cjs',
    // Hooks de vérification des affirmations de l'agent (.claude/hooks) : avertissent, ne bloquent jamais.
    'tests/hook_verification.test.cjs',
    // Échelle de rayons et d'ombres, rejouable par tools/codemod-jetons-design.cjs (T08).
    'tests/jetons_design.test.cjs',
    'tests/texte_minuscule.test.cjs',
    'tests/pied_commun.test.cjs',
    'tests/date-publique.test.cjs',
    'tests/consentement.test.cjs',
    'tests/clarity.test.cjs',
    // CLAIM-74 : aucun fichier de test n'ouvre un navigateur sans bloquer la mesure d'audience.
    'tests/mesure_hors_tests.test.cjs',
    'tests/adresses-internationales.test.cjs',
    'tests/migration-fr.test.cjs',
    'tests/entetes-securite.test.cjs',
    'tests/mesure_items.test.cjs',
    'tests/params_mesure.test.cjs',
    // Absents volontairement : tests/aide-parcours.cjs, captures-reference.cjs et
    // survol-a07-aide.cjs sont des aides importees (require) par les tests
    // navigateur ; tests/audit-survol.cjs est un outil a lancer a la main
    // (node tests/audit-survol.cjs [jour|nuit]). Aucun n'est un test : les lister
    // ici donnait l'impression qu'ils tournaient (le lanceur ne lance que les
    // *.test.cjs).
    'tests/defilement_fiche_conserve.test.cjs',
    'tests/detail_sans_entete.test.cjs',
    'tests/effacement_defilement_fiche.test.cjs',
    'tests/entete_fiche_sobre.test.cjs',
    'tests/fiche_rendu_immediat.test.cjs',
    'tests/fiche_style_offre.test.cjs',
    'tests/fiche_sans_liens_pied.test.cjs',
    'tests/mesure_items_offre.test.cjs',
    'tests/normalisation_offre.test.cjs',
    'tests/rail_fiche.test.cjs',
    'tests/familles_competences_alignees.test.cjs',
    'tests/titre_ville_offre.test.cjs',
    'tests/stages.test.cjs',
    'tests/articles.test.cjs',
    'tests/observatoire.test.cjs',
    'tests/entreprises.test.cjs',
    'tests/controle_reessaie.test.cjs',
    'tests/releve.test.cjs',
    'tests/casse_titre.test.cjs',
    'tests/images_dimensions.test.cjs',
    'tests/lieu_format.test.cjs',
    'tests/description_format.test.cjs',
    'tests/identite_marque.test.cjs',
    'tests/images_email.test.cjs',
    'tests/lieu_contrat_vides.test.cjs',
    // Bloc « Nouvelles offres sur les 7 derniers jours » : le calcul, sans navigateur.
    'tests/nouvelles_offres_calcul.test.cjs',
    'tests/audit_design_outil.test.cjs',
    // CLAIM-131 : le JSON-LD de la FAQ reprend exactement la FAQ visible.
    'tests/faq_donnees_structurees.test.cjs',
    // CLAIM-46 : page des mentions légales et lien dans chaque pied de page.
    'tests/mentions_legales.test.cjs',
  ],
  // Demandent un navigateur. Lents, mais locaux : ils ouvrent le serveur
  // de test et n'appellent que lui.
  navigateur: [
    'tests/etiquettes_cartes.test.cjs',
    'tests/fiche_lignes.test.cjs',
    'tests/pied_commun_navigateur.test.cjs',
    'tests/filtres_entrees.test.cjs',
    'tests/filtres_nombre_bouton.test.cjs',
    'tests/filtres_compteurs_alerte.test.cjs',
    'tests/suggestions.test.cjs',
    'tests/recherche_tel.test.cjs',
    'tests/expertises_branches_navigateur.test.cjs',
    // CLAIM-178 : réponse lente d'une offre quittée, recherche dans l'adresse.
    'tests/adresse_recherche_navigateur.test.cjs',
    'tests/accessibilite-a02.test.cjs',
    'tests/migration-navigateur.test.cjs',
    // CLAIM-135 : la politique de contenu bloque l'imprévu sans rien casser.
    'tests/politique_contenu_navigateur.test.cjs',
    'tests/affichage-a05.test.cjs',
    'tests/captures-a06.test.cjs',
    'tests/chrome-a08.test.cjs',
    'tests/confort-a04.test.cjs',
    'tests/parcours-p01-p03.test.cjs',
    'tests/parcours-p04-p06.test.cjs',
    'tests/pastille-a07.test.cjs',
    'tests/clarity-consentement.test.cjs',
    // CLAIM-74 : un navigateur automatisé n'envoie aucune requête de mesure.
    'tests/mesure_automatise.test.cjs',
    'tests/reseau-local.test.cjs',
    // Le fichier d'origine a ete coupe en deux : il pesait 140 s a lui seul
    // et fixait le plancher du shard le plus lourd.
    'tests/survol-a07-reaction.test.cjs',
    'tests/survol-a07-lisibilite.test.cjs',
    'tests/theme.test.cjs',
    'tests/pied_arret_defilement.test.cjs',
    'tests/board_mobile_lisibilite.test.cjs',
    'tests/casse_titre_surfaces.test.cjs',
    'tests/accueil_mobile.test.cjs',
    'tests/accueil_etat_erreur.test.cjs',
    'tests/employeurs_accessibles.test.cjs',
    'tests/cibles_tactiles.test.cjs',
    // CLAIM-73 : zones touchables de 44 px (accueil, board, fiche) et menu de la fiche d'offre.
    'tests/cibles_tactiles_pages.test.cjs',
    'tests/boutons_offre_mobile.test.cjs',
    'tests/fiche_menu.test.cjs',
    'tests/mobile_grille5.test.cjs',
    'tests/board_etat_erreur.test.cjs',
    // CLAIM-128 : section « Questions fréquentes » de l'accueil.
    'tests/faq_accueil.test.cjs',
    // CLAIM-130 : recherche guidée « Votre métier, votre branche » de l'accueil.
    'tests/acces_metiers.test.cjs',
    // CLAIM-131 et 203 : carrière, Qui recrute ?, bandeau LinkedIn, compteurs d'expertise.
    'tests/accueil_claim131.test.cjs',
    'tests/accueil_releve.test.cjs',
    'tests/accueil_bureau_claim150.test.cjs',
    'tests/listes_theme_nuit.test.cjs',
    'tests/theme_jour_defaut.test.cjs',
    'tests/nouvelles_offres_navigateur.test.cjs',
    'tests/villes.test.cjs',
    'tests/entreprises_navigateur.test.cjs',
    'tests/accueil_raccourci.test.cjs',
    // CLAIM-180 : section Observatoire et recherche d'entreprises.
    'tests/accueil_observatoire_navigateur.test.cjs',
    'tests/accueil_hero_navigateur.test.cjs',
    'tests/stages_navigateur.test.cjs',
    // Simule iOS par l'agent utilisateur, mais tourne sous Chromium comme
    // les autres : l'import de WebKit qui trainait ici n'etait jamais lu.
    'tests/plan_premier_paint.test.cjs',
    'tests/detail_hierarchie.test.cjs',
    'tests/lien_evitement.test.cjs',
    'tests/audit_design_outil_mesure.test.cjs',
    // Inter est servie par le site : zéro appel Google, poids <= 120 Ko (T09).
    'tests/polices_locales.test.cjs',
    // Onglet « Traitements » du dashboard de monitoring (API simulée).
    'tests/monitoring_agent_navigateur.test.cjs',
  ],
  // Parlent à la production. Une régression en ligne doit se voir, mais
  // elle ne doit pas bloquer une fusion : la production peut tomber sans
  // que le code soit en cause.
  // Rendu visuel comparé au pixel. Une référence appartient à la machine
  // qui l'a produite : l'exécuter ailleurs teste la différence des systèmes,
  // pas le site. Ne bloque pas un déploiement, se lance explicitement.
  visuel: [
    'tests/captures-visuel.test.cjs',
  ],
  production: [
    'tests/seo_offre.test.cjs',
    'tests/ga4_present.test.cjs',
    // Absents volontairement : tests/verifier-production.cjs,
    // verifier-reference-prod.cjs et verifier-chrome-prod.cjs sont des releves
    // manuels sur le site reel (node tests/<nom>.cjs [url]). Ils affichent un
    // constat mais ne rendent jamais de code d'echec : les ranger ici les ferait
    // passer pour des controles verts.
  ],
};

// 7 minutes par fichier. Le plus long est survol-a07 : ses deux cas
// de contraste mesures au pixel prennent a eux seuls 140 s. Avec un
// delai de 3 minutes, il etait tue alors que toutes ses assertions
// passaient — un test vert declare rouge.
// 12 minutes par fichier. Le runner de GitHub est environ trois fois
// plus lent que la machine locale : survol-a07 y prend plus de six
// minutes, alors qu il en prend 140 s ici. Avec un delai de 7 minutes,
// il etait tue alors que ses assertions passaient.
const DELAI_DEFAUT = 720000;

/* Poids approximatifs, en secondes, releves sur GitHub le 01/01/2027
   (« Nuit » 53147898772 et « Deploy » 53151656065 : la plus longue des deux).
   Ils ne servent qu'a repartir les fichiers entre les shards de la CI : un poids
   faux donne un shard desequilibre, jamais un test perdu. Un fichier absent
   de cette table compte pour POIDS_DEFAUT. */
const POIDS = {
  'tests/nouvelles_offres_navigateur.test.cjs': 223,
  'tests/parcours-p01-p03.test.cjs': 205,
  'tests/survol-a07-lisibilite.test.cjs': 194,
  'tests/cibles_tactiles.test.cjs': 105,
  'tests/boutons_offre_mobile.test.cjs': 89,
  'tests/chrome-a08.test.cjs': 86,
  'tests/accueil_releve.test.cjs': 84,
  'tests/etiquettes_cartes.test.cjs': 78,
  'tests/affichage-a05.test.cjs': 69,
  'tests/survol-a07-reaction.test.cjs': 66,
  'tests/parcours-p04-p06.test.cjs': 62,
  'tests/captures-a06.test.cjs': 54,
  'tests/board_etat_erreur.test.cjs': 45,
  'tests/pied_arret_defilement.test.cjs': 42,
  'tests/board_mobile_lisibilite.test.cjs': 39,
  'tests/theme.test.cjs': 39,
  'tests/lien_evitement.test.cjs': 34,
  'tests/mobile_grille5.test.cjs': 32,
  'tests/accueil_etat_erreur.test.cjs': 31,
  'tests/cibles_tactiles_pages.test.cjs': 27,
  'tests/pastille-a07.test.cjs': 26,
  'tests/accessibilite-a02.test.cjs': 23,
  'tests/polices_locales.test.cjs': 22,
  'tests/accueil_bureau_claim150.test.cjs': 20,
  'tests/filtres_nombre_bouton.test.cjs': 20,
  'tests/confort-a04.test.cjs': 19,
  'tests/expertises_branches_navigateur.test.cjs': 19,
  'tests/accueil_claim131.test.cjs': 14,
  'tests/acces_metiers.test.cjs': 13,
  'tests/adresse_recherche_navigateur.test.cjs': 13,
  'tests/mesure_automatise.test.cjs': 12,
  'tests/theme_jour_defaut.test.cjs': 12,
  'tests/villes.test.cjs': 12,
  'tests/reseau-local.test.cjs': 11,
  'tests/listes_theme_nuit.test.cjs': 9,
  'tests/recherche_tel.test.cjs': 9,
  'tests/accueil_mobile.test.cjs': 8,
  'tests/clarity-consentement.test.cjs': 8,
  'tests/filtres_entrees.test.cjs': 8,
  'tests/casse_titre_surfaces.test.cjs': 6,
  'tests/faq_accueil.test.cjs': 6,
  'tests/politique_contenu_navigateur.test.cjs': 6,
  'tests/detail_hierarchie.test.cjs': 5,
  'tests/fiche_menu.test.cjs': 5,
  'tests/pied_commun_navigateur.test.cjs': 4,
  'tests/stages_navigateur.test.cjs': 4,
  'tests/accueil_hero_navigateur.test.cjs': 3,
  'tests/accueil_raccourci.test.cjs': 3,
  'tests/fiche_lignes.test.cjs': 3,
  'tests/plan_premier_paint.test.cjs': 3,
  'tests/suggestions.test.cjs': 3,
  'tests/filtres_compteurs_alerte.test.cjs': 2,
  'tests/accueil_observatoire_navigateur.test.cjs': 1,
  'tests/audit_design_outil_mesure.test.cjs': 1,
  'tests/entreprises_navigateur.test.cjs': 1,
  'tests/migration-navigateur.test.cjs': 1,
  'tests/monitoring_agent_navigateur.test.cjs': 1,
};
const POIDS_DEFAUT = 15;

/* Repartit une liste en `total` parts de poids voisin. Les fichiers les plus
   lourds passent d'abord, chacun dans la part la plus legere du moment : le
   desequilibre ne peut pas depasser la duree d'un seul fichier. */
function repartir(liste, numero, total) {
  const parts = Array.from({ length: total }, (_, i) => ({ id: i + 1, poids: 0, fichiers: [] }));
  const tries = [...liste].sort(
    (a, b) => (POIDS[b.chemin] || POIDS_DEFAUT) - (POIDS[a.chemin] || POIDS_DEFAUT),
  );
  for (const f of tries) {
    const cible = parts.reduce((a, b) => (b.poids < a.poids ? b : a));
    cible.fichiers.push(f);
    cible.poids += POIDS[f.chemin] || POIDS_DEFAUT;
  }
  return parts.find((p) => p.id === numero).fichiers;
}

const args = process.argv.slice(2);
const option = (nom) => args.includes(nom);
const valeur = (nom, defaut) => {
  const prefixe = `--${nom}=`;
  const trouve = args.find((a) => a.startsWith(prefixe));
  return trouve ? trouve.slice(prefixe.length) : defaut;
};

const LISTE = option('--liste');
const LIVE = option('--live');
const FAMILLE = valeur('famille', null);
const FICHIER = valeur('fichier', null);
const DELAI = Number(valeur('delai', DELAI_DEFAUT));
/* --shard=2/4 : deuxieme quart de la selection. Le decoupage se fait par
   poids, pas par ordre alphabetique — sinon un shard heritait des cinq
   fichiers les plus lents. */
const SHARD = (() => {
  const brut = valeur('shard', null);
  if (!brut) return null;
  const m = /^(\d+)\/(\d+)$/.exec(brut);
  if (!m) {
    console.error(`✘ --shard attend « numero/total », recu : ${brut}`);
    process.exit(1);
  }
  const [numero, total] = [Number(m[1]), Number(m[2])];
  if (numero < 1 || total < 1 || numero > total) {
    console.error(`✘ --shard=${brut} : numero hors bornes (1..${total})`);
    process.exit(1);
  }
  return { numero, total };
})();

// ── Découverte ───────────────────────────────────────────────────────────

function decouvrir() {
  const trouve = [];
  for (const nom of fs.readdirSync(DOSSIER)) {
    if (!nom.endsWith('.test.cjs')) continue;
    const chemin = `tests/${nom}`;
    const famille = Object.keys(FAMILLES).find((f) => FAMILLES[f].includes(chemin));
    trouve.push({ chemin, famille: famille || 'non-reclasse' });
  }
  return trouve;
}

const fichiers = decouvrir();
const nonReclasse = fichiers.filter((f) => f.famille === 'non-reclasse');

// ── Sélection ────────────────────────────────────────────────────────────

let aExecuter = [];
if (FICHIER) {
  aExecuter = fichiers.filter((f) => f.chemin === FICHIER);
  if (aExecuter.length === 0) {
    console.error(`✘ ${FICHIER} : aucun fichier de ce nom dans tests/`);
    process.exit(1);
  }
} else if (FAMILLE) {
  if (!FAMILLES[FAMILLE]) {
    console.error(`✘ famille inconnue : ${FAMILLE}`);
    console.error(`  familles : ${Object.keys(FAMILLES).join(', ')}`);
    process.exit(1);
  }
  aExecuter = fichiers.filter((f) => f.famille === FAMILLE);
  // La liste declaree fait autorite : on execute ce qu elle dit, et
  // seulement cela. Si un fichier declare n existe pas, c est une
  // ERREUR — un test declare et absent ne doit pas passer en silence.
  const declares = FAMILLES[FAMILLE];
  const manquants = declares.filter((d) => !fs.existsSync(path.join(RACINE, d)));
  if (manquants.length) {
    console.error(`✘ ${FAMILLE} : fichiers declares absents du depot :`);
    for (const m of manquants) console.error(`  ${m}`);
    console.error('');
    process.exit(1);
  }
} else {
  // Deux familles ne partent pas par défaut, et pour deux raisons
  // differentes : `production` parle a la production, `visuel` depend de la
  // machine qui a produit les references. Les executer par defaut rendrait
  // la suite rouge sans qu'aucun code ne soit en cause.
  aExecuter = fichiers.filter((f) => f.famille !== 'production' && f.famille !== 'visuel');
  if (LIVE) aExecuter = fichiers;
}

if (SHARD) {
  aExecuter = repartir(aExecuter, SHARD.numero, SHARD.total);
  if (aExecuter.length === 0) {
    console.log(`Shard ${SHARD.numero}/${SHARD.total} : aucun fichier a executer.`);
    process.exit(0);
  }
}

if (LISTE && SHARD) {
  console.log(`Shard ${SHARD.numero}/${SHARD.total} — ${aExecuter.length} fichier(s) :\n`);
  for (const f of aExecuter) console.log(`  ${f.chemin}`);
  process.exit(0);
}

if (LISTE) {
  console.log(`${fichiers.length} fichiers de test trouves\n`);
  for (const famille of Object.keys(FAMILLES)) {
    const dans = fichiers.filter((f) => f.famille === famille);
    if (!dans.length) continue;
    console.log(`${famille} (${dans.length})`);
    for (const f of dans) console.log(`  ${f.chemin}`);
    console.log('');
  }
  if (nonReclasse.length) {
    console.log(`non-reclasse (${nonReclasse.length}) — jamais executes :`);
    for (const f of nonReclasse) console.log(`  ${f.chemin}`);
  }
  process.exit(0);
}

if (nonReclasse.length) {
  console.error('✘ Ces fichiers de test ne sont dans aucune famille : ils ne');
  console.error('  s executeraient jamais. Rangez-les dans tools/run-tests.cjs.');
  for (const f of nonReclasse) console.error(`  ${f.chemin}`);
  console.error('');
  process.exit(1);
}

// ── Exécution ────────────────────────────────────────────────────────────

function executer(fichier) {
  return new Promise((resolve) => {
    const debut = Date.now();
    const enfant = spawn(process.execPath, [path.join(RACINE, fichier.chemin)], {
      cwd: RACINE,
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let sortie = '';
    enfant.stdout.on('data', (d) => { sortie += d; });
    enfant.stderr.on('data', (d) => { sortie += d; });

    let fini = false;
    const arreter = (raison, code) => {
      if (fini) return;
      fini = true;
      clearTimeout(minuteur);
      try { enfant.kill('SIGKILL'); } catch { /* deja mort */ }
      resolve({ fichier, code, sortie, duree: Date.now() - debut, raison });
    };

    const minuteur = setTimeout(
      () => arreter('delai depasse', 124),
      fichier.delai || DELAI,
    );

    enfant.on('error', (e) => arreter(`erreur : ${e.message}`, 125));
    enfant.on('close', (code) => arreter(null, code === null ? 1 : code));
  });
}

async function toutExecuter() {
  console.log(`== ${aExecuter.length} fichiers de test ==\n`);
  const resultats = [];
  for (const f of aExecuter) {
    const debut = Date.now();
    process.stdout.write(`  ${f.chemin} ... `);
    const r = await executer(f);
    const duree = ((Date.now() - debut) / 1000).toFixed(1);
    if (r.code === 0) {
      console.log(`OK (${duree}s)`);
    } else {
      const raison = r.raison ? ` [${r.raison}]` : '';
      console.log(`ECHEC (${duree}s, code ${r.code})${raison}`);
      // Les scripts autonomes n'impriment pas toujours d'explication :
      // on montre leurs dernieres lignes.
      const lignes = r.sortie.trim().split('\n').filter(Boolean);
      for (const l of lignes.slice(-12)) console.log(`      ${l}`);
    }
    resultats.push(r);
  }
  return resultats;
}

toutExecuter().then((resultats) => {
  const echecs = resultats.filter((r) => r.code !== 0);
  const secondes = (resultats.reduce((s, r) => s + r.duree, 0) / 1000).toFixed(1);

  console.log('');
  console.log('════════════════════════════════════════');
  console.log('  BILAN');
  console.log('════════════════════════════════════════');
  console.log(`  total   : ${resultats.length}`);
  console.log(`  reussis : ${resultats.length - echecs.length}`);
  console.log(`  echecs  : ${echecs.length}`);
  console.log(`  duree   : ${secondes}s`);
  if (echecs.length) {
    console.log('');
    for (const e of echecs) console.log(`  ✘ ${e.fichier.chemin} (code ${e.code})`);
  }
  console.log('');
  process.exit(echecs.length ? 1 : 0);
});
