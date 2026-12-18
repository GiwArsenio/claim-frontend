/* ─────────────────────────────────────────────────────────────────────────────
   CARTES ET FICHES D'OFFRE — LA RÈGLE DES LIGNES (CLAIM-140, 18/12/2026)

   Décision du propriétaire (maquette https://claude.ai/artifact/1n6ZrNT26tcNCA8Vr5XznQ) :
   une carte, comme le haut d'une fiche, a deux blocs.

     • les INFOS, sans pastille : lieu, contrat, expérience, salaire, télétravail,
       puis chaque avantage (Intéressement, Participation… : un élément chacun) ;
     • les PASTILLES : le métier, puis le business, puis les expertises.

   Nombre de lignes au plus :
                       téléphone (≤ 768 px)   ordinateur
       infos                 2                    1
       pastilles             2                    2

   Ce qui ne tient pas est remplacé par « +X » (X = éléments cachés), en fin de
   bloc. Les premiers éléments restent, dans l'ordre. Sur une carte, « +X » liste
   les éléments cachés dans son titre ; sur une fiche, un toucher l'ouvre.

   Elle remplace la règle précédente (4 éléments par ligne, 3 lignes par carte).
   Le HTML est d'abord rendu en entier (une seule rangée qui se replie) : sans
   JavaScript, rien n'est caché. `ajuster` mesure ensuite et cache le surplus ;
   la mesure est refaite à chaque changement de largeur et à l'arrivée des polices.

   La règle est ici, une seule fois : l'accueil, le board et sa fiche l'appellent.
   La page /offre du Worker (src/pages/_offre-rendu.js) en porte une copie courte.
   ───────────────────────────────────────────────────────────────────────────── */
(function (racine) {
  'use strict';

  var LARGEUR_TELEPHONE = 768;          // px : au-delà, règle « ordinateur »
  var LIGNES = {
    telephone: { infos: 2, pastilles: 2 },
    ordinateur: { infos: 1, pastilles: 2 },
  };

  function echapper(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /** Lignes permises pour une largeur de fenêtre donnée. */
  function lignesPour(largeur) {
    return largeur <= LARGEUR_TELEPHONE ? LIGNES.telephone : LIGNES.ordinateur;
  }

  function estTelephone() {
    if (typeof window === 'undefined') return false;
    if (window.matchMedia) return window.matchMedia('(max-width: ' + LARGEUR_TELEPHONE + 'px)').matches;
    return window.innerWidth <= LARGEUR_TELEPHONE;
  }

  /** Les infos : une seule rangée (elle se replie) ; elements = [{ html }]. */
  function repartir(elements) {
    var htmls = elements.map(function (e) { return e.html; });
    return htmls.length ? [htmls] : [];
  }

  /** Les rangées en HTML : un <div class="…"> par rangée. */
  function html(lignes, classe) {
    return lignes.map(function (l) {
      return '<div class="' + classe + '">' + l.join('') + '</div>';
    }).join('');
  }

  /** La pastille « +X » d'une carte : son titre liste les pastilles cachées. */
  function pastillePlus(libelles) {
    var titre = echapper('Autres : ' + libelles.join(', '));
    return '<span class="etq etq--plus" title="' + titre + '" aria-label="' + titre + '">+' + libelles.length + '</span>';
  }

  /** « +X » des infos d'une carte : même forme qu'une info, sans icône. */
  function infoPlus(libelles) {
    var titre = echapper('Autres informations : ' + libelles.join(', '));
    return '<span class="card-fact card-fact--plus" title="' + titre + '" aria-label="' + titre + '"><span class="card-fact-value">+' + libelles.length + '</span></span>';
  }

  /** Le bloc des pastilles, avant mesure : toutes, dans une seule rangée qui se replie. */
  function etiquettesHtml(elements) {
    if (!elements.length) return '';
    return '<div class="ctags"><div class="ctags-l">' + elements.map(function (e) { return e.html; }).join('') + '</div></div>';
  }

  /* ── Mesure (navigateur seulement) ──────────────────────────────────────── */

  /** Nombre de lignes occupées par les enfants visibles de `conteneur` (centres verticaux groupés). */
  function compterLignes(conteneur) {
    var centres = [];
    Array.prototype.forEach.call(conteneur.children, function (e) {
      if (e.hidden) return;
      var r = e.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      centres.push((r.top + r.bottom) / 2);
    });
    centres.sort(function (a, b) { return a - b; });
    var n = 0;
    var dernier = -Infinity;
    centres.forEach(function (c) { if (c - dernier > 6) { n++; dernier = c; } });
    return n;
  }

  /** Libellé lisible d'un élément (titre « Rubrique : valeur » → valeur ; sinon son texte). */
  function libelleDe(e) {
    var t = e.getAttribute('data-libelle');
    if (t) return t;
    t = e.getAttribute('title') || '';
    var i = t.indexOf(' : ');
    return (i >= 0 ? t.slice(i + 3) : '') || e.textContent.trim();
  }

  /**
   * Garde `max` lignes au plus dans `conteneur` : cache les derniers éléments et ajoute à la fin
   * l'élément « +X » fabriqué par `fabriquer(libellesCaches)` (un nœud). Rend le nombre d'éléments cachés.
   * L'élément « +X » porte la classe `plus-x` ; un appel suivant le retire d'abord.
   */
  function limiter(conteneur, max, fabriquer) {
    if (!conteneur) return 0;
    Array.prototype.slice.call(conteneur.querySelectorAll(':scope > .plus-x')).forEach(function (p) { p.remove(); });
    var items = Array.prototype.slice.call(conteneur.children);
    items.forEach(function (e) { e.hidden = false; });
    if (items.length < 2 || compterLignes(conteneur) <= max) return 0;
    var plus = null;
    for (var k = items.length - 1; k >= 1; k--) {
      items.forEach(function (e, i) { e.hidden = i >= k; });
      if (plus) plus.remove();
      plus = fabriquer(items.slice(k).map(libelleDe));
      plus.classList.add('plus-x');
      conteneur.appendChild(plus);
      if (compterLignes(conteneur) <= max) return items.length - k;
    }
    return items.length - 1;
  }

  /** Marque le premier élément visible de chaque ligne (pas de trait devant lui). */
  function marquerDebuts(conteneur) {
    var dernier = -Infinity;
    Array.prototype.forEach.call(conteneur.children, function (e) {
      e.classList.remove('debut-ligne');
      if (e.hidden) return;
      var r = e.getBoundingClientRect();
      var c = (r.top + r.bottom) / 2;
      if (c - dernier > 6) { e.classList.add('debut-ligne'); dernier = c; }
    });
  }

  function noeud(doc, htmlTexte) {
    var tmp = doc.createElement('div');
    tmp.innerHTML = htmlTexte;
    return tmp.firstChild;
  }

  /** Ajuste toutes les cartes (`.jc` du board, `.oc` de l'accueil) sous `racine`. */
  function ajuster(racine) {
    var r = racine || document;
    var l = estTelephone() ? LIGNES.telephone : LIGNES.ordinateur;
    Array.prototype.forEach.call(r.querySelectorAll('.jc, .oc'), function (carte) {
      var doc = carte.ownerDocument;
      var infos = carte.querySelector('.cm-l');
      if (infos) {
        limiter(infos, l.infos, function (libs) { return noeud(doc, infoPlus(libs)); });
        marquerDebuts(infos);
      }
      var pastilles = carte.querySelector('.ctags-l');
      if (pastilles) limiter(pastilles, l.pastilles, function (libs) { return noeud(doc, pastillePlus(libs)); });
    });
  }

  /**
   * Haut d'une fiche (board) : infos (`.faits-offre`) et pastilles (`.pastilles`) sous `racine`.
   * « +X » est un bouton : un toucher montre tout.
   */
  function ajusterFiche(racine) {
    if (!racine) return;
    var l = estTelephone() ? LIGNES.telephone : LIGNES.ordinateur;
    var doc = racine.ownerDocument;
    [['.faits-offre', l.infos, 'plus-fait'], ['.pastilles', l.pastilles, 'plus-pastille']].forEach(function (b) {
      var c = racine.querySelector(b[0]);
      if (!c || c.getAttribute('data-ouvert') === 'oui') return;
      limiter(c, b[1], function (libs) {
        var bouton = doc.createElement('button');
        bouton.type = 'button';
        bouton.className = b[2];
        bouton.textContent = '+' + libs.length;
        bouton.setAttribute('aria-label', libs.length + ' de plus : ' + libs.join(', ') + '. Tout afficher');
        bouton.addEventListener('click', function () {
          c.setAttribute('data-ouvert', 'oui');
          Array.prototype.forEach.call(c.children, function (e) { e.hidden = false; });
          bouton.remove();
        });
        return bouton;
      });
    });
  }

  /** À appeler une fois : refait l'ajustement quand la largeur change et quand les polices arrivent. */
  var installe = false;
  function installer() {
    if (installe || typeof window === 'undefined') return;
    installe = true;
    var minuteur = null;
    var plusTard = function () {
      clearTimeout(minuteur);
      minuteur = setTimeout(function () { ajuster(); ajusterFiche(document.querySelector('.fiche-haut')); }, 120);
    };
    window.addEventListener('resize', plusTard);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { ajuster(); ajusterFiche(document.querySelector('.fiche-haut')); });
  }

  var api = {
    LARGEUR_TELEPHONE: LARGEUR_TELEPHONE, LIGNES: LIGNES, lignesPour: lignesPour,
    repartir: repartir, html: html, pastillePlus: pastillePlus, infoPlus: infoPlus, etiquettesHtml: etiquettesHtml,
    compterLignes: compterLignes, limiter: limiter, ajuster: ajuster, ajusterFiche: ajusterFiche, installer: installer,
  };
  racine.CARTES_LIGNES = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
