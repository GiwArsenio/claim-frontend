/* ─────────────────────────────────────────────────────────────────────────────
   NOUVELLES OFFRES SUR LES 7 DERNIERS JOURS (accueil)

   Le bloc lit le champ `new_jobs_7d` de GET /api/v1/stats/published (le même
   appel que le « Relevé du jour » : aucune requête de plus) :

     { days: [{date: "YYYY-MM-DD", count: n} x7, du plus ancien au plus récent],
       total, previous_total, average_per_day, best_day: {date, count} | null }

   Règles tenues ici
     • champ absent, mal formé ou erreur : `preparer` rend null et le bloc
       reste caché. Aucun message, aucun bloc vide, aucune valeur inventée ;
     • le nom du jour (lun, sam…) et la date (30/11) se calculent depuis la
       date « AAAA-MM-JJ » reçue, jamais depuis le fuseau du navigateur : une
       date de calendrier tombe le même jour de semaine partout, et l'API
       compte ses jours en heure de Paris ;
     • l'encadré affiche la moyenne ARRONDIE à l'entier ; la ligne pointillée
       du graphique est tracée à la VRAIE moyenne (non arrondie) ;
     • la pastille de variation est absente quand previous_total vaut 0 ;
     • le week-end se repère au nom du jour (sam, dim) ;
     • aucun chiffre n'est écrit ici : tout vient de la réponse de l'API.

   Fonctions pures : `preparer(donnees)` (modèle ou null) et
   `rendre(modele, mobile)` (HTML). Testables sous Node sans navigateur.
   ───────────────────────────────────────────────────────────────────────────── */
(function (racine) {
  'use strict';

  const NOMS = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam']; // getUTCDay()
  const FORMAT_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

  const entier = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0;

  /* « 2026-11-30 » → { nom: 'lun', court: '30/11' } ; null si la date n'existe pas. */
  function lireDate(texte) {
    const m = FORMAT_DATE.exec(String(texte || ''));
    if (!m) return null;
    const [a, mo, j] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const d = new Date(Date.UTC(a, mo - 1, j, 12));
    if (d.getUTCFullYear() !== a || d.getUTCMonth() !== mo - 1 || d.getUTCDate() !== j) return null;
    return { nom: NOMS[d.getUTCDay()], court: m[3] + '/' + m[2] };
  }

  function preparer(donnees) {
    const b = donnees && typeof donnees === 'object' ? donnees.new_jobs_7d : null;
    if (!b || typeof b !== 'object' || !Array.isArray(b.days) || b.days.length !== 7) return null;

    const jours = [];
    for (const j of b.days) {
      if (!j || !entier(j.count)) return null;
      const d = lireDate(j.date);
      if (!d) return null;
      jours.push({ date: j.date, count: j.count, nom: d.nom, court: d.court,
        weekend: d.nom === 'sam' || d.nom === 'dim' });
    }

    const somme = jours.reduce((s, j) => s + j.count, 0);
    const total = entier(b.total) ? b.total : somme;
    const moyenne = entier(b.average_per_day) ? b.average_per_day : total / 7;
    const precedent = entier(b.previous_total) ? b.previous_total : 0;

    /* Meilleur jour : celui de l'API s'il tombe dans la fenêtre ; sinon le
       maximum des 7 jours. Rien si aucun jour n'a d'offre (total 0). */
    let iMeilleur = -1;
    if (b.best_day && typeof b.best_day === 'object') {
      iMeilleur = jours.findIndex((j) => j.date === b.best_day.date);
    }
    if (iMeilleur < 0 && total > 0) {
      const max = Math.max(...jours.map((j) => j.count));
      iMeilleur = max > 0 ? jours.findIndex((j) => j.count === max) : -1;
    }
    if (iMeilleur >= 0 && jours[iMeilleur].count === 0) iMeilleur = -1;

    return {
      jours,
      total,
      precedent,
      moyenne,
      moyenneArrondie: Math.round(moyenne),
      iMeilleur,
      meilleur: iMeilleur >= 0 ? jours[iMeilleur] : null,
      variation: precedent > 0 ? Math.round(((total - precedent) / precedent) * 100) : null,
    };
  }

  const fr = (n) => n.toLocaleString('fr-FR');
  const pos = (x) => Number(x.toFixed(1));

  /* Texte pour lecteur d'écran : les 7 valeurs, dites en toutes lettres. */
  function texteAlternatif(m) {
    return m.jours.map((j) => j.nom + ' ' + j.court + ' : ' + fr(j.count)
      + (j.count > 1 ? ' offres' : ' offre')).join(', ');
  }

  function resume(m) {
    return 'Courbe des nouvelles offres par jour sur 7 jours : ' + fr(m.total) + ' au total, environ '
      + fr(m.moyenneArrondie) + ' par jour'
      + (m.meilleur ? ', meilleur jour ' + m.meilleur.nom + ' ' + m.meilleur.court : '') + '.';
  }

  function graphique(m, mobile) {
    const v = m.jours.map((j) => j.count);
    const n = v.length;
    const max = Math.max(...v) || 1;
    const W = mobile ? 380 : 1100, H = mobile ? 310 : 290;
    const top = mobile ? 48 : 50, base = mobile ? 240 : 232;
    const l = mobile ? 16 : 28, r = mobile ? 16 : 28, fs = mobile ? 14 : 15;
    const st = (W - l - r) / (n - 1);
    const pts = v.map((x, i) => [l + st * i, base - (base - top) * (x / max)]);
    const ligne = pts.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' ');
    const aire = ligne + ' L' + pts[n - 1][0].toFixed(1) + ' ' + base + ' L' + pts[0][0].toFixed(1) + ' ' + base + ' Z';
    /* La ligne pointillée : la vraie moyenne, pas l'entier de l'encadré. */
    const ya = base - (base - top) * (m.moyenne / max);
    const auj = n - 1;

    let s = '<svg class="nv-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + resume(m) + '">';
    s += '<defs><clipPath id="nv-haut"><rect x="0" y="0" width="' + W + '" height="' + pos(ya) + '"/></clipPath>'
      + '<clipPath id="nv-bas"><rect x="0" y="' + pos(ya) + '" width="' + W + '" height="' + pos(H - ya) + '"/></clipPath></defs>';

    /* Une bande par suite de jours de week-end qui se touchent (20/12/2026) : un dimanche en
       tête et un samedi en fin de semaine sont deux week-ends, pas un seul qui couvrirait
       toute la semaine. */
    const blocs = [];
    m.jours.forEach((j, i) => {
      if (!j.weekend) return;
      const dernier = blocs[blocs.length - 1];
      if (dernier && dernier[1] === i - 1) dernier[1] = i; else blocs.push([i, i]);
    });
    blocs.forEach(([a, b]) => {
      /* La bande reste à l'intérieur du cadre, avec la même marge (2) à gauche et à droite. */
      const marge = 2;
      const x0 = Math.max(pts[a][0] - st / 2, marge);
      const x1 = Math.min(pts[b][0] + st / 2, W - marge);
      /* La bande part du haut du dessin et l'étiquette s'y colle : le chiffre du point le plus haut
         (au plus à top - 13 - corps) ne peut jamais la toucher, même si sam ou dim est le maximum. */
      const yt = 0;
      s += '<rect class="nv-we" x="' + pos(x0) + '" y="' + yt + '" width="' + pos(x1 - x0) + '" height="' + (H - yt) + '" rx="8"/>';
      /* L'étiquette « week-end » seulement si la bande est assez large pour la porter. */
      if (x1 - x0 >= (mobile ? 58 : 64)) {
        s += '<text class="nv-we-t" x="' + pos((x0 + x1) / 2) + '" y="' + (yt + (mobile ? 12 : 15))
          + '" text-anchor="middle" style="font-size:' + (mobile ? 12 : 12.5) + 'px;font-weight:600">week-end</text>';
      }
    });
    s += '<path class="nv-haut" d="' + aire + '" clip-path="url(#nv-haut)"/><path class="nv-bas" d="' + aire + '" clip-path="url(#nv-bas)"/>';
    s += '<line class="nv-axe" x1="' + l + '" x2="' + (W - r) + '" y1="' + base + '" y2="' + base + '"/>'
      + '<line class="nv-moy" x1="' + l + '" x2="' + (W - r) + '" y1="' + pos(ya) + '" y2="' + pos(ya) + '"/>';
    s += '<path class="nv-courbe" d="' + ligne + '" stroke-width="' + (mobile ? 3.4 : 3) + '"/>';
    v.forEach((x, i) => {
      const t = i === auj, b = i === m.iMeilleur && !t;
      const rayon = t ? (mobile ? 8 : 7) : (mobile ? 5 : 4);
      s += '<circle class="nv-pt' + (t ? ' nv-pt--auj' : '') + '" cx="' + pos(pts[i][0]) + '" cy="' + pos(pts[i][1]) + '" r="' + rayon + '"/>';
      /* Près de la ligne de base, le chiffre monte un peu plus : il ne touche ni le point ni la base. */
      const proche = Math.max(0, 1 - (base - pts[i][1]) / 40);
      const ecart = (mobile ? 14 : 13) + (t ? 3 : 0) + 6 * proche;
      s += '<text class="nv-val' + (t || b ? ' nv-auj' : '') + '" x="' + pos(pts[i][0]) + '" y="' + pos(pts[i][1] - ecart)
        + '" text-anchor="middle" style="font-size:' + fs + 'px">' + fr(x) + '</text>';
      s += '<text x="' + pos(pts[i][0]) + '" y="' + (base + 22) + '" text-anchor="middle" style="font-size:13px">' + m.jours[i].nom + '</text>'
        + '<text class="nv-date" x="' + pos(pts[i][0]) + '" y="' + (base + 38) + '" text-anchor="middle" style="font-size:'
        + 12 + 'px">' + m.jours[i].court + '</text>';
    });
    return s + '</svg>';
  }

  function rendre(m, mobile) {
    const kpi = (cls, valeur, libelle) => '<div class="nv-kpi"><strong' + (cls ? ' class="' + cls + '"' : '') + '>'
      + valeur + '</strong><span>' + libelle + '</span></div>';
    let h = '<div class="nv-kpis3' + (m.meilleur ? '' : ' nv-kpis3--2') + '">'
      + kpi('', fr(m.total), 'nouvelles offres')
      + kpi('sec', fr(m.moyenneArrondie), 'offres par jour en moyenne, environ')
      + (m.meilleur ? kpi('sec', fr(m.meilleur.count), 'meilleur jour : ' + m.meilleur.nom + ' ' + m.meilleur.court) : '')
      + '</div>';
    if (m.variation !== null) {
      h += '<p class="nv-variation"><span class="nv-delta">' + (m.variation >= 0 ? '+' : '-') + Math.abs(m.variation)
        + ' % sur la semaine d\'avant</span></p>';
    }
    h += graphique(m, mobile);
    h += '<p class="nv-alt sr-only">' + texteAlternatif(m) + '.</p>';
    h += '<p class="nv-leg">'
      + '<span><svg width="22" height="8" viewBox="0 0 22 8" aria-hidden="true"><line x1="0" x2="22" y1="4" y2="4"/></svg>moyenne</span>'
      + '<span><i class="nv-l-haut"></i>au-dessus de la moyenne</span>'
      + '<span><i class="nv-l-bas"></i>en dessous de la moyenne</span>'
      + '<span><i class="nv-l-we"></i>week-end</span></p>';
    return h;
  }

  let ecouteur = null;

  /* Pose le bloc dans la page. Sans donnée valable : le bloc reste caché. */
  function afficher(donnees, doc) {
    const section = doc.getElementById('nouvelles-offres');
    const cible = doc.getElementById('nv-contenu');
    if (!section || !cible) return false;
    const m = preparer(donnees);
    if (!m) { section.hidden = true; cible.innerHTML = ''; return false; }
    const fen = doc.defaultView;
    const dessiner = () => { cible.innerHTML = rendre(m, fen.innerWidth < 700); };
    dessiner();
    section.hidden = false;
    /* Un seul écouteur, même si la page rappelle `afficher` après un nouvel essai. */
    if (ecouteur) fen.removeEventListener('resize', ecouteur);
    let mobile = fen.innerWidth < 700;
    ecouteur = () => {
      const maintenant = fen.innerWidth < 700;
      if (maintenant !== mobile) { mobile = maintenant; dessiner(); }
    };
    fen.addEventListener('resize', ecouteur);
    return true;
  }

  const api = { preparer, rendre, afficher, lireDate, texteAlternatif };
  racine.NouvellesOffres = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
