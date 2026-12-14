/* ── LE RELEVÉ, SIGNATURE DU SITE (13/12/2026) ─────────────────────────────
   Deux marques tirées du relevé du matin (/stats/published) :
   - la « ligne du relevé » : un filet sous l'en-tête de chaque page, dont les
     trois segments suivent la répartition du jour (actuariat, IA / data,
     autres offres). C'est la jauge de l'accueil, mise à plat ;
   - le tampon « Relevé du 13 déc. · 04 h 38 » au-dessus de la liste des offres.
   Décoratif : l'information se lit en clair sur l'accueil. Si l'API ne répond
   pas, rien ne s'affiche et rien ne casse. */
(function (racine, fabrique) {
  var api = fabrique();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else racine.CLAIM_RELEVE = api;
  if (typeof document !== 'undefined') api.demarrer();
})(typeof self !== 'undefined' ? self : this, function () {
  var API_SECOURS = 'https://claim-api-production-06b3.up.railway.app/api/v1';
  var CLE = 'claim-releve-v1';
  var DUREE_MS = 10 * 60 * 1000;

  /* Les trois parts de la ligne. « souscription_technique » est une expertise
     d'Actuariat (13/12/2026) : elle s'y ajoute. Renvoie null si le total n'est
     pas exploitable : jamais de ligne inventée. */
  function parts(stats) {
    if (!stats || typeof stats !== 'object') return null;
    var total = Number(stats.jobs_online);
    if (!isFinite(total) || total <= 0) return null;
    var r = stats.by_specialty && typeof stats.by_specialty === 'object' ? stats.by_specialty : {};
    var nombre = function (v) { var n = Number(v); return isFinite(n) && n > 0 ? n : 0; };
    var actuariat = Math.min(total, nombre(r.actuariat) + nombre(r.souscription_technique));
    var iaData = Math.min(total - actuariat, nombre(r.ia_data));
    return { actuariat: actuariat, ia_data: iaData, autres: total - actuariat - iaData };
  }

  /* « Relevé du 13 déc. · 04 h 38 » ; vide si la date n'est pas exploitable. */
  function texteTampon(iso, releveLabel) {
    var quand = typeof releveLabel === 'function' ? releveLabel(iso) : '';
    return quand ? 'Relevé du ' + quand.replace(', ', ' · ') : '';
  }

  function appliquer(stats) {
    if (typeof document === 'undefined') return;
    var p = parts(stats);
    var entete = document.getElementById('hd');
    if (p && entete) {
      var ligne = entete.querySelector('.ligne-releve');
      if (!ligne) {
        ligne = document.createElement('div');
        ligne.className = 'ligne-releve';
        ligne.setAttribute('aria-hidden', 'true');
        for (var k = 0; k < 3; k++) ligne.appendChild(document.createElement('i'));
        entete.appendChild(ligne);
      }
      [p.actuariat, p.ia_data, p.autres].forEach(function (n, i) {
        ligne.children[i].style.flex = n + ' 1 0';
      });
    }
    var tampon = document.getElementById('pl-tampon');
    if (tampon && stats) {
      var annuaire = typeof CLAIM_ENTREPRISES !== 'undefined' ? CLAIM_ENTREPRISES : null;
      var texte = texteTampon(stats.last_collection_at, annuaire && annuaire.releveLabel);
      if (texte) { tampon.firstElementChild.textContent = texte; tampon.hidden = false; }
    }
  }

  function lireCache() {
    try {
      var c = JSON.parse(sessionStorage.getItem(CLE) || 'null');
      return c && Date.now() - c.t < DUREE_MS ? c.s : null;
    } catch (e) { return null; }
  }
  function ecrireCache(stats) {
    try {
      sessionStorage.setItem(CLE, JSON.stringify({ t: Date.now(), s: {
        jobs_online: stats.jobs_online, by_specialty: stats.by_specialty,
        last_collection_at: stats.last_collection_at } }));
    } catch (e) { /* stockage refusé : on relira l'API à la page suivante */ }
  }

  function charger() {
    var cache = lireCache();
    if (cache) { appliquer(cache); return; }
    var base = (typeof CLAIM_API_BASE === 'string' && CLAIM_API_BASE) ? CLAIM_API_BASE : API_SECOURS;
    fetch(base + '/stats/published')
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (stats) { ecrireCache(stats); appliquer(stats); })
      .catch(function (e) { console.error('[releve] chiffres indisponibles :', e.message); });
  }

  /* L'accueil lit déjà /stats/published : son en-tête porte data-releve="page"
     et la page appelle `appliquer` elle-même, pour ne pas lire l'API deux fois. */
  function demarrer() {
    var lancer = function () {
      var entete = document.getElementById('hd');
      if (entete && entete.getAttribute('data-releve') === 'page') return;
      charger();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', lancer, { once: true });
    else lancer();
  }

  return { parts: parts, texteTampon: texteTampon, appliquer: appliquer, charger: charger, demarrer: demarrer, ecrireCache: ecrireCache };
});
