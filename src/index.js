// CLAIM! — France uniquement : une source publique, https://claimyourjob.com/fr/.
// run_worker_first garantit que les fichiers existants passent aussi par ce routeur.
import { rendreOffre, reponseOffreAbsente } from './pages/offre.js';
import { rendreSitemap } from './pages/sitemap.js';
import { rendreRobots } from './pages/robots.js';
import { relayerMonitoringApi, rendreMonitoring } from './pages/monitoring.js';
import { estExempt, reecrireLiens } from './maillage.js';

export const ORIGINE_MARCHE = 'https://claimyourjob.com';
const redirect = (path, search = '') => Response.redirect(`${ORIGINE_MARCHE}${path}${search}`, 301);
const sansMarche = path => path === '/fr' ? '/' : path.startsWith('/fr/') ? path.slice(3) : path;

// En-têtes de sécurité ajoutés à toutes les réponses (CLAIM-72, 17/12/2026).
// HSTS d'abord court (1 jour), sans sous-domaines ni préchargement : on
// l'allonge une fois vérifié. La CSP n'est pas encore posée : le site charge
// Google Analytics, Clarity et des logos externes (CLAIM-44).
export const ENTETES_SECURITE = {
  'Strict-Transport-Security': 'max-age=86400',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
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
  async fetch(request, env) {
    return avecEntetesSecurite(await router(request, env));
  }
};

// Routeur : renvoie la réponse, les en-têtes de sécurité sont ajoutés par fetch().
async function router(request, env) {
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
    const destination = nu === '/claim-job-board.html' ? '/fr/job-board.html'
      : nu === '/' || nu === '/index.html' ? '/fr/' : `/fr${nu}`;
    const canonique = url.hostname === 'claimyourjob.com'
      && chemin === destination && url.protocol === 'https:';
    if (!canonique) {
      // Une page qui n'existe pas ne doit pas être redirigée vers /fr : cela
      // fabriquait une chaîne 301 → 404 que Google garde en mémoire (les URL
      // héritées de l'ancien site, notamment). On répond 410 tout de suite.
      const toujoursRedirige = nu.startsWith('/offre/') || nu === '/sitemap.xml';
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
  const html = reecrireLiens(await response.text());
  return new Response(request.method === 'HEAD' ? null : html, {status:response.status, headers});
}
