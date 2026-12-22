/* ─────────────────────────────────────────────────────────────────────────────
   BOUTONS D'UNE OFFRE AU TÉLÉPHONE (CLAIM-149) — voir assets/boutons-offre.css

   Pose la classe « flotte » sur .dact quand sa place (.dact-zone) est passée
   au-dessus de l'écran, et la retire quand elle revient. Un seul écouteur, en
   capture : il suit la page (/offre/{slug}) comme le volet du board, et les
   fiches redessinées sans rien réinstaller.
   ───────────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';
  function ajuster() {
    var zone = document.querySelector('.dact-zone');
    if (!zone) return;
    var volet = zone.closest('#split');
    var ouvert = !volet || volet.classList.contains('detail-open');
    var hd = document.getElementById('hd');
    var haut = hd ? Math.max(0, hd.getBoundingClientRect().bottom) : 0;
    var flotte = ouvert && window.innerWidth <= 768 && zone.getBoundingClientRect().bottom <= haut;
    zone.querySelector('.dact').classList.toggle('flotte', flotte);
  }
  window.BOUTONS_OFFRE = { ajuster: ajuster };
  document.addEventListener('scroll', ajuster, { passive: true, capture: true });
  window.addEventListener('resize', ajuster);
  ajuster();
})();
