/* ─────────────────────────────────────────────────────────────────────────────
   MESURE DES CIBLES TACTILES (aide partagée, pas un test)

   Mesure la zone RÉELLEMENT touchable de chaque élément interactif visible :
   depuis le centre de l'élément, on avance pixel par pixel (pas de 0,5 px)
   vers la gauche, la droite, le haut et le bas, tant que le point touché
   (document.elementFromPoint) est l'élément ou l'un de ses descendants. Une
   zone agrandie par un pseudo-élément (::after) est donc comptée, et une zone
   recouverte par un voisin ne l'est pas.

   Exceptions admises (WCAG 2.5.8), signalées et non comptées comme défaut :
     - « texte courant » : un lien au milieu d'une phrase (p, li, span de texte) ;
   Cas mesurés autrement (pas des exceptions) :
     - le titre d'une carte du board : la carte entière est la cible, on
       mesure la carte ;
     - un champ placé dans un <label> : on mesure le label.
   Utilisée par tests/cibles_tactiles_pages.test.cjs.
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const SELECTEUR = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [tabindex]:not([tabindex="-1"])';

async function mesurerCibles(page) {
  const liste = await page.evaluate((SEL) => {
    const tous = [...document.querySelectorAll(SEL)];
    tous.forEach((el, i) => el.setAttribute('data-mesure-cible', String(i)));
    return tous.length;
  }, SELECTEUR);
  const sortie = [];
  for (let i = 0; i < liste; i++) {
    const m = await page.evaluate((i) => {
      const el = document.querySelector(`[data-mesure-cible="${i}"]`);
      if (!el) return null;
      if (el.getAttribute('tabindex') === '-1' || el.getAttribute('aria-hidden') === 'true') return null;
      if (el.closest('[hidden], [aria-hidden="true"], #burger-menu:not(.open)')) return null;
      if (el.classList.contains('skip-link')) return null;
      for (let p = el; p; p = p.parentElement) {
        const c = getComputedStyle(p);
        if (c.display === 'none' || c.visibility === 'hidden' || Number(c.opacity) === 0) return null;
      }
      let r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return null;
      el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      r = el.getBoundingClientRect();
      const vw = document.documentElement.clientWidth, vh = window.innerHeight;
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (cx < 0 || cx > vw || cy < 0 || cy > vh) return null; // hors écran (panneau fermé)

      /* La carte entière est la cible : on mesure la carte. */
      let cible = el, exception = null;
      const carte = el.matches('a.ctitle') ? el.closest('.jc') : null;
      if (carte) cible = carte;
      /* Un champ dans un <label> : toucher le label place le curseur dans le
         champ. La cible est le label. */
      const etiquette = el.matches('input, select, textarea') ? el.closest('label') : null;
      if (etiquette) cible = etiquette;

      const touche = (x, y) => {
        if (x < 0 || y < 0 || x >= vw || y >= vh) return false;
        const t = document.elementFromPoint(x, y);
        return !!t && (t === cible || cible.contains(t));
      };
      if (!touche(cx, cy)) {
        /* Le centre est recouvert (en-tête collant, barre fixe…) : élément
           non atteignable à cet endroit, on le signale sans mesurer. */
        return { masque: true, nom: el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : ''), txt: (el.textContent || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40) };
      }
      const pas = 0.5, max = 80;
      const etendue = (dx, dy) => { let d = 0; while (d < max && touche(cx + dx * (d + pas), cy + dy * (d + pas))) d += pas; return d; };
      const w = etendue(-1, 0) + etendue(1, 0), h = etendue(0, -1) + etendue(0, 1);

      if (el.tagName === 'A' && !carte) {
        const bloc = el.closest('p, li, dd, td, figcaption, span:not([class])');
        if (bloc) {
          const t = (bloc.textContent || '').trim(), s = (el.textContent || '').trim();
          if (t.length > s.length + 3) exception = 'texte courant';
        }
      }
      return {
        nom: el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : ''),
        txt: (el.textContent || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 40),
        w: Math.round(w * 10) / 10, h: Math.round(h * 10) / 10,
        bw: Math.round(r.width * 10) / 10, bh: Math.round(r.height * 10) / 10,
        exception,
      };
    }, i);
    if (m && !m.masque) sortie.push(m);
  }
  await page.evaluate(() => {
    document.querySelectorAll('[data-mesure-cible]').forEach((e) => e.removeAttribute('data-mesure-cible'));
    window.scrollTo(0, 0);
  });
  return sortie;
}

module.exports = { mesurerCibles, SELECTEUR };
