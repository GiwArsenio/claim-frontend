// CLAIM! — France uniquement : une source publique, https://claimyourjob.com/fr/.
// run_worker_first garantit que les fichiers existants passent aussi par ce routeur.
import { rendreOffre, reponseOffreAbsente } from './pages/offre.js';
import { rendreSitemap } from './pages/sitemap.js';
import { rendreListe, cheminListe } from './pages/listes.js';
import { rendreArticle, cheminArticle } from './pages/articles.js';
import { rendreObservatoire, cheminObservatoire } from './pages/observatoire.js';
import { rendreEntreprises, cheminEntreprises } from './pages/entreprises.js';
import { rendreRobots } from './pages/robots.js';
import { relayerMonitoringApi, rendreMonitoring } from './pages/monitoring.js';
import { estExempt, reecrireLiens } from './maillage.js';
import { ouverture } from './ouverture.js';

export const ORIGINE_MARCHE = 'https://claimyourjob.com';
const redirect = (path, search = '') => Response.redirect(`${ORIGINE_MARCHE}${path}${search}`, 301);
const sansMarche = path => path === '/fr' ? '/' : path.startsWith('/fr/') ? path.slice(3) : path;

// Politique de contenu BLOQUANTE (CLAIM-135, 30/12/2026 ; en rapport seul depuis
// le 17/12/2026) : le navigateur refuse tout contenu venu d'une adresse absente
// de cette liste. Avant d'ajouter un service, un logo ou un script externe au
// site, ajouter son adresse ici : sinon il ne se charge pas.
// Pas de report-uri : aucun envoi vers un service externe. La liste recense ce
// que chargent les pages (*.html, assets/, src/pages/) :
//  - API Claim! (Railway) : connect-src ;
//  - Google Analytics 4 : liste de Google « sans fonctions publicitaires »
//    (developers.google.com/tag-platform/security/guides/csp) ;
//  - Microsoft Clarity (après accord) : *.clarity.ms, c.bing.com ;
//  - Cloudflare Web Analytics : script que Cloudflare ajoute lui-même aux pages
//    (absent du dépôt) ; ses mesures partent vers /cdn-cgi/rum, donc 'self' ;
//  - logos : logos.hunter.io, favicons Google (www.google.com/s2 redirige vers
//    *.gstatic.com), un logo fourni par mutuelledesmotards.fr, logos/ local ;
//  - polices auto-hébergées (assets/polices) : font-src 'self'.
// DETTE : 'unsafe-inline' reste permis pour les scripts (blocs <script> et
// attributs onclick… dans les pages) et pour les styles. La politique n'arrête
// donc pas un script écrit directement dans la page ; elle l'empêche de charger
// un fichier ou d'envoyer des données (fetch, image, formulaire) ailleurs.
export const POLITIQUE_CONTENU = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://www.clarity.ms https://*.clarity.ms"
    + ' https://static.cloudflareinsights.com',
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data: https://logos.hunter.io https://www.google.com https://*.gstatic.com"
    + ' https://www.mutuelledesmotards.fr https://www.googletagmanager.com https://*.google-analytics.com'
    + ' https://*.clarity.ms https://c.bing.com',
  "connect-src 'self' https://claim-api-production-06b3.up.railway.app https://*.google-analytics.com"
    + ' https://*.google.com https://www.googletagmanager.com https://*.clarity.ms https://c.bing.com',
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' mailto:",
  "frame-ancestors 'self'",
].join('; ');

// En-têtes de sécurité ajoutés à toutes les réponses (CLAIM-72, 17/12/2026).
// HSTS : 6 mois (CLAIM-135, 30/12/2026), après deux semaines à 1 jour. Sans
// sous-domaines ni préchargement. Pour revenir en arrière, servir max-age=0 :
// chaque navigateur l'oublie à sa visite suivante.
export const ENTETES_SECURITE = {
  'Strict-Transport-Security': 'max-age=15552000',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': POLITIQUE_CONTENU,
};

export function avecEntetesSecurite(reponse) {
  // Les réponses de Response.redirect() ont des en-têtes figés : on recopie.
  const sortie = new Response(reponse.body, reponse);
  for (const [nom, valeur] of Object.entries(ENTETES_SECURITE)) {
    if (!sortie.headers.has(nom)) sortie.headers.set(nom, valeur);
  }
  return sortie;
}

export default {
  async fetch(request, env, ctx) {
    return avecEntetesSecurite(await router(request, env, ctx));
  }
};

// Routeur : renvoie la réponse, les en-têtes de sécurité sont ajoutés par fetch().
async function router(request, env, ctx) {
    const url = new URL(request.url);
    const chemin = url.pathname;
    const nu = sansMarche(chemin);
    const autorise = ['claimyourjob.com', 'www.claimyourjob.com', 'claimyourjob.fr', 'www.claimyourjob.fr'];
    // Le domaine workers.dev et les domaines non attachés ne doivent pas indexer le site.
    // Les sondes locales testent la production via leur en-tête Host.
    if (!autorise.includes(url.hostname)) return new Response('Domaine non configuré', {status:404});

    // Surface interne : un seul chemin, /monitoring, avec cookie Path=/monitoring.
    // Les variantes /fr et www convergent avant tout relais, sinon la découpe API
    // et le cookie seraient incorrects. L'ancien domaine garde sa session existante.
    if (nu.startsWith('/monitoring/api/') || nu === '/monitoring' || nu === '/monitoring/') {
      if (chemin !== nu || url.hostname.startsWith('www.')) {
        const origin = url.hostname.endsWith('.fr') ? 'https://claimyourjob.fr' : ORIGINE_MARCHE;
        return Response.redirect(`${origin}${nu}${url.search}`, 307); // préserver les POST privés
      }
      if (chemin.startsWith('/monitoring/api/')) return relayerMonitoringApi(request, env);
      if (chemin === '/monitoring' || chemin === '/monitoring/') return rendreMonitoring(request, env);
    }
    // Le fichier du dashboard ne doit jamais être servi directement par les assets.
    let cheminDecode = nu;
    // Les assets peuvent résoudre %2E comme un point. Le garde privé ne
    // doit pas dépendre de l'encodage utilisé pour demander le fichier.
    for (let i = 0; i < 3; i++) {
      try {
        const decoded = decodeURIComponent(cheminDecode);
        if (decoded === cheminDecode) break;
        cheminDecode = decoded;
      } catch { break; }
    }
    if (cheminDecode.toLowerCase() === '/monitoring.html') return redirect('/monitoring', url.search);


    // robots.txt est servi AVANT la redirection /fr, à la racine du domaine :
    // Google le demande uniquement là (claimyourjob.com/robots.txt). Le
    // rediriger donnait un 301 au robot, qui traitait le fichier comme
    // inexistant (doc Google : un robots.txt en 3xx = 404) et n'explorait
    // plus ses pages. Il est statique, sans dépendance à l'API.
    if (nu === '/robots.txt') return rendreRobots(env);

    // Assets partagés, canoniques à la racine du .com. /fr/assets/... est un alias.
    if (estExempt(nu)) {
      if (url.hostname !== 'claimyourjob.com' || chemin !== nu || url.protocol !== 'https:') return redirect(nu, url.search);
      return servirStatique(request, env, nu);
    }
    // Listes fixes (stages, emploi actuaire) : une seule adresse, sans extension ni barre finale.
    const liste = cheminListe(nu);
    const article = cheminArticle(nu); // articles de l'Observatoire (CLAIM-61)
    const observatoire = cheminObservatoire(nu);
    const entreprises = cheminEntreprises(nu);
    const rendue = liste || article || observatoire || entreprises; // page rendue par le Worker
    const destination = nu === '/claim-job-board.html' ? '/fr/job-board.html'
      : rendue ? `/fr${rendue}`
      : nu === '/' || nu === '/index.html' ? '/fr/' : `/fr${nu}`;
    const canonique = url.hostname === 'claimyourjob.com'
      && chemin === destination && url.protocol === 'https:';
    if (!canonique) {
      // Une page qui n'existe pas ne doit pas être redirigée vers /fr : cela
      // fabriquait une chaîne 301 → 404 que Google garde en mémoire (les URL
      // héritées de l'ancien site, notamment). On répond 410 tout de suite.
      const toujoursRedirige = nu.startsWith('/offre/') || nu === '/sitemap.xml' || !!rendue;
      // On teste l'existence de la page de DESTINATION, pas celle du chemin
      // demandé : `/claim-job-board.html` est un alias de `/fr/job-board.html`,
      // et le fichier source n'existe pas sous ce nom.
      const cibleAsset = nu === '/claim-job-board.html' ? '/job-board.html'
        : (nu === '/' || nu === '/index.html') ? '/index.html' : nu;
      if (toujoursRedirige || await existePage(request, env, cibleAsset)) {
        return redirect(destination, url.search);
      }
      return reponseOffreAbsente('Cette page n\'existe pas',
        'L\'adresse demandée ne correspond à aucune page de Claim!.', ORIGINE_MARCHE + '/fr');
    }
    if (nu === '/sitemap.xml') return rendreSitemap(env);
    if (liste) return rendreListe(liste, request, env, ctx);
    if (article) return rendreArticle(article, request, env);
    if (observatoire) return rendreObservatoire(request, env);
    if (entreprises) return rendreEntreprises(request, env, ctx);
    if (nu.startsWith('/offre/')) {
      let slug = nu.slice('/offre/'.length);
      try { slug = decodeURIComponent(slug); } catch { /* l'API traite le slug invalide */ }
      return rendreOffre(slug, env);
    }
    return servirStatique(request, env, nu === '/' ? '/index.html' : nu);
}

// Une page existe-t-elle vraiment dans les assets ? Sert à ne pas rediriger
// vers /fr une adresse qui n'y mène nulle part.
async function existePage(request, env, chemin) {
  if (!env.ASSETS) return false;
  const cible = new URL(request.url);
  cible.pathname = chemin === '/' ? '/index.html' : chemin;
  const r = await env.ASSETS.fetch(new Request(cible.toString(), { method: 'GET' }));
  return r.status !== 404;
}

async function servirStatique(request, env, chemin) {
  if (!env.ASSETS) return new Response('Non trouvé', {status:404});
  const cible = new URL(request.url);
  cible.pathname = chemin;
  const response = await env.ASSETS.fetch(new Request(cible, request));
  if (!(response.headers.get('content-type') || '').includes('text/html') || ![200,404].includes(response.status)) return response;
  // Réécrire aussi le maillage de la 404. Conserver statut et en-têtes, supprimer
  // les validateurs portant sur les octets d'origine devenus invalides.
  const headers = new Headers(response.headers);
  for (const key of ['content-length','etag','content-encoding']) headers.delete(key);
  // Pas de `x-robots-tag: noindex` sur une 404 : le code d'erreur exclut déjà
  // la page. L'ajouter faisait classer ces URL dans « Exclue par noindex »,
  // brouillant le rapport d'indexation.
  let html = await response.text();
  // Observatoire fermé (src/ouverture.js) : sa section d'accueil disparaît avec lui.
  if (!ouverture.observatoire) html = html.replace(/<section class="obs"[\s\S]*?<\/section>/, '');
  html = reecrireLiens(html);
  return new Response(request.method === 'HEAD' ? null : html, {status:response.status, headers});
}
