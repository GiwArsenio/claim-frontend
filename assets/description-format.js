/* ─────────────────────────────────────────────────────────────────────────────
   DESCRIPTION D'OFFRE — mise en forme à l'affichage (CLAIM-109)

   Les annonces arrivent avec une mise en forme approximative :
     • des puces tapées au clavier (« • Un employeur… »), séparées par des
       <br/> au lieu d'être de vraies listes ;
     • des titres vides (« <h3>.</h3> ») ;
     • des intertitres écrits en gras dans un paragraphe (« <p><strong>Vos
       missions :</strong></p> »).

   Ce module ne fait que de l'AFFICHAGE, sur du HTML déjà nettoyé à la collecte :
   aucun mot n'est ajouté, retiré ni réécrit. La donnée de l'API, les données
   structurées (JSON-LD) et les filtres gardent la valeur d'origine.

   Deux entrées, même résultat visuel :
     • formaterDescriptionHtml(html) : le HTML éditorial de la source ;
     • blocsVersHtml(blocs)          : le texte brut, découpé en paragraphes.

   Même source pour le board (navigateur) et la fiche autonome (rendue côté
   serveur). Aucune dépendance au DOM : le module se teste sans navigateur.
   ───────────────────────────────────────────────────────────────────────────── */
(function (racine) {
  'use strict';

  const PUCE = '[•▪●◦‣·]';
  const LIGNE_PUCE = new RegExp('^' + PUCE + '\\s*([\\s\\S]*\\S)\\s*$');
  const A_UNE_PUCE = new RegExp(PUCE);
  /* Une lettre ou un chiffre, accents compris : « . » ou « • » seuls ne comptent pas. */
  const A_DU_TEXTE = /[0-9A-Za-zÀ-ɏ]/;
  const BALISES_DE_BLOC = /(<\/?(?:p|div|ul|ol|li|h[1-6]|blockquote|table|thead|tbody|tr|td|th|section|article)\b[^>]*>)/i;

  function echapper(valeur) {
    return String(valeur == null ? '' : valeur).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function texteSeul(html) {
    return String(html).replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ');
  }

  /* Un titre sans lettre ni chiffre (« <h3>.</h3> ») est un résidu : on le retire. */
  function retirerTitresVides(html) {
    return html.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (tout, niveau, interieur) =>
      (A_DU_TEXTE.test(texteSeul(interieur)) ? tout : ''));
  }

  /* « <p><strong>Vos missions :</strong></p> » → un vrai intertitre. */
  function intertitresEnGras(html) {
    return html.replace(
      /<p>\s*<(strong|b)>\s*([^<]{2,70}?)\s*:?\s*<\/\1>\s*:?\s*<\/p>/gi,
      (tout, balise, titre) => (A_DU_TEXTE.test(titre) ? '<h4>' + titre + '</h4>' : tout)
    );
  }

  /* Une suite de lignes, dont certaines commencent par une puce → <ul> et <p>.
     Les lignes sont déjà du HTML (ou du texte déjà échappé). */
  function lignesVersHtml(lignes) {
    let sortie = '';
    let items = [];
    const viderListe = () => {
      if (items.length) sortie += '<ul>' + items.map((i) => '<li>' + i + '</li>').join('') + '</ul>';
      items = [];
    };
    for (const ligne of lignes) {
      const propre = ligne.trim();
      if (!propre) continue;
      const puce = LIGNE_PUCE.exec(propre);
      if (puce) { items.push(puce[1].trim()); continue; }
      viderListe();
      sortie += '<p>' + propre + '</p>';
    }
    viderListe();
    return sortie;
  }

  /* Dans un morceau de texte en ligne (entre deux balises de bloc) : des lignes
     séparées par <br/>, dont au moins une commence par une puce. */
  function segmentAvecPuces(segment) {
    const normalise = segment.replace(/&(?:bull|#8226|#x2022);/gi, '•');
    if (!A_UNE_PUCE.test(normalise)) return null;
    const lignes = normalise.split(/<br\s*\/?>/i).map((l) => l.replace(/\s+/g, ' ').trim());
    if (!lignes.some((l) => LIGNE_PUCE.test(l))) return null;
    return lignesVersHtml(lignes);
  }

  function puces(html) {
    const morceaux = html.split(BALISES_DE_BLOC);
    for (let i = 0; i < morceaux.length; i += 2) {
      const rendu = segmentAvecPuces(morceaux[i]);
      if (rendu === null) continue;
      morceaux[i] = rendu;
      /* Le morceau remplit tout un <p> : on retire le <p>, sans quoi une liste
         se retrouverait dans un paragraphe (HTML invalide). */
      if (/^<p\b/i.test(morceaux[i - 1] || '') && /^<\/p>/i.test(morceaux[i + 1] || '')) {
        morceaux[i - 1] = '';
        morceaux[i + 1] = '';
      }
    }
    return morceaux.join('');
  }

  function formaterDescriptionHtml(html) {
    if (html === null || html === undefined) return '';
    const texte = String(html);
    if (!texte.trim()) return texte;
    return intertitresEnGras(puces(retirerTitresVides(texte)));
  }

  /* Texte brut : un tableau de paragraphes (sans balises). Les paragraphes qui
     commencent par une puce forment une liste ; une ligne courte qui se termine
     par « : » est un intertitre. Le texte est échappé ici. */
  function blocsVersHtml(blocs) {
    const lignes = (blocs || []).map((b) => String(b == null ? '' : b).trim()).filter(Boolean);
    let sortie = '';
    let items = [];
    const viderListe = () => {
      if (items.length) sortie += '<ul>' + items.map((i) => '<li>' + echapper(i) + '</li>').join('') + '</ul>';
      items = [];
    };
    for (const ligne of lignes) {
      const puce = LIGNE_PUCE.exec(ligne);
      if (puce) { items.push(puce[1].trim()); continue; }
      viderListe();
      if (ligne.length <= 60 && /:$/.test(ligne) && A_DU_TEXTE.test(ligne)) {
        sortie += '<h4>' + echapper(ligne.replace(/\s*:$/, '')) + '</h4>';
      } else {
        sortie += '<p>' + echapper(ligne) + '</p>';
      }
    }
    viderListe();
    return sortie;
  }

  const api = { formaterDescriptionHtml, blocsVersHtml };
  racine.DESCRIPTION_FORMAT = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
