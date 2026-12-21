/* Pied de page commun (CLAIM-148) : bulle « Bientôt » du bouton LinkedIn
   (CLAIM-131). Même comportement que sur l'accueil (index.html,
   brancherLinkedIn) : clic pour ouvrir ou fermer, Échap ou clic ailleurs
   pour fermer. Chargé par toutes les pages sauf la page des offres. */
(function () {
  function brancher() {
    var bouton = document.getElementById('ft-li');
    var msg = document.getElementById('ft-li-msg');
    if (!bouton || !msg || bouton.dataset.branche) return;
    bouton.dataset.branche = '1';
    function montrer(oui) { msg.hidden = !oui; bouton.setAttribute('aria-expanded', String(oui)); }
    bouton.addEventListener('click', function () { montrer(msg.hidden); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') montrer(false); });
    document.addEventListener('click', function (e) { if (!e.target.closest('.ft-li-zone')) montrer(false); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', brancher);
  else brancher();
})();
