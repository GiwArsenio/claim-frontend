/* ─────────────────────────────────────────────────────────────────────────────
   AIDE COMMUNE : AUCUN TEST NE DOIT ENVOYER DE MESURE D'AUDIENCE (CLAIM-74)

   Constat du 04/12/2026 (Google Analytics 4) : nos tests automatiques, qui ouvrent
   le vrai site dans Chromium, se comptaient comme des « visiteurs ». Tout
   navigateur ouvert par un test, un outil ou un script passe donc par
   `bloquerMesure(contexteOuPage)` : les requêtes vers les services de mesure
   sont abandonnées, et notées pour qu'un test puisse affirmer « zéro ».

   Un seul endroit décide de la liste : ici. Le test statique
   tests/mesure_hors_tests.test.cjs échoue si un fichier ouvre un navigateur
   sans appeler cette aide. Le script Python scripts/aligner-rendu.py n'ouvre
   aucun navigateur aujourd'hui ; s'il en ouvre un un jour, il devra bloquer les
   mêmes domaines avec context.route (le test statique le vérifie).
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

/* Un domaine de cette liste couvre aussi ses sous-domaines
   (*.google-analytics.com, *.clarity.ms, static.cloudflareinsights.com…). */
const DOMAINES_MESURE = [
  'googletagmanager.com',
  'google-analytics.com',
  'analytics.google.com',
  'clarity.ms',
  'cloudflareinsights.com',
];

function estMesure(url) {
  let hote;
  try { hote = new URL(url).hostname.toLowerCase(); } catch (e) { return false; }
  return DOMAINES_MESURE.some((d) => hote === d || hote.endsWith('.' + d));
}

/**
 * Abandonne toute requête de mesure d'un contexte ou d'une page Playwright.
 * Renvoie la liste (vivante) des URL interceptées.
 * À appeler avant la première navigation.
 */
async function bloquerMesure(cible) {
  const interceptees = [];
  await cible.route((url) => estMesure(url.toString()), (route) => {
    interceptees.push(route.request().url());
    return route.abort('blockedbyclient');
  });
  return interceptees;
}

module.exports = { DOMAINES_MESURE, estMesure, bloquerMesure };
