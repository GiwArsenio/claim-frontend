/* Propositions pendant la frappe (CLAIM-193, 28/12/2026).
 *
 * Les valeurs et leur nombre d'offres viennent de l'API (/jobs/suggestions),
 * lues une fois, au premier passage dans un champ. Sans réponse de l'API, le
 * champ reste un champ de texte ordinaire : rien ne s'affiche, rien ne casse.
 *
 * Le menu est un seul élément, posé hors du champ : le bandeau de recherche et
 * la fenêtre d'alerte coupent ce qui dépasse. */
(function (racine) {
  'use strict';

  const FAMILLES = { specialty: 'Métier', expertise: 'Expertise', branche: 'Business', employeur: 'Employeur', city: 'Lieu' };
  const PETITS_MOTS = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'd', 'l', 'en', 'a', 'au', 'et', 'chez', 'sur']);
  const MAX = 7;

  const plat = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, ' ').trim();
  const mots = (s) => plat(s).split(' ').filter((m) => m && !PETITS_MOTS.has(m));
  const nombre = (n) => (n > 1 ? n.toLocaleString('fr-FR') + ' offres' : n + ' offre');

  /* Nombre de lettres à changer pour passer d'un mot à l'autre ; deux lettres
     voisines inversées comptent pour une. */
  function ecart(a, b) {
    const t = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) t[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        t[i][j] = Math.min(t[i - 1][j] + 1, t[i][j - 1] + 1, t[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) t[i][j] = Math.min(t[i][j], t[i - 2][j - 2] + 1);
      }
    }
    return t[a.length][b.length];
  }

  /* 4 : début du nom entier ; 3 : début d'un mot du nom ; 2 : début d'un mot voisin ; 1 : petite faute. */
  function noter(mot, p) {
    if (p.noms.length && p.noms[0].startsWith(mot)) return 4;
    if (p.noms.some((n) => n.startsWith(mot))) return 3;
    if (p.voisins.some((n) => n.startsWith(mot))) return 2;
    if (mot.length < 5) return 0;
    const tolere = mot.length > 7 ? 2 : 1;
    return p.noms.concat(p.voisins).some((n) => n.length > 4 && ecart(mot, n) <= tolere) ? 1 : 0;
  }

  function preparer(donnees) {
    return donnees.filter((p) => p && FAMILLES[p.famille] && p.nombre > 0 && p.valeur && p.libelle)
      .map((p) => ({ famille: p.famille, valeur: String(p.valeur), libelle: String(p.libelle), nombre: Number(p.nombre),
        noms: mots(p.libelle), voisins: mots((p.mots || []).join(' ')) }));
  }

  function trouver(liste, voulus) {
    const notes = liste.map((p) => ({ p, note: Math.min(...voulus.map((m) => noter(m, p))) })).filter((x) => x.note);
    const meilleure = Math.max(0, ...notes.map((x) => x.note));
    const lieuNomme = notes.some((x) => x.p.famille === 'city' && x.note > 2);
    // Une petite faute n'est supposée que si rien ne correspond vraiment, et
    // « Paris » n'amène pas La Défense (dont une écriture est « Paris La Défense »).
    return notes.filter((x) => (meilleure === 1 || x.note > 1) && !(lieuNomme && x.p.famille === 'city' && x.note < 3))
      .sort((a, b) => b.note - a.note || b.p.nombre - a.p.nombre).map((x) => x.p);
  }

  /* Rend des propositions { choix: [valeurs], libelle, nombre }. « actuaire
     paris » ne correspond à aucune valeur : on cherche alors deux morceaux, et
     la proposition remplit les deux critères d'un coup. */
  function chercher(liste, texte, familles) {
    const voulus = mots(texte);
    if (!voulus.length) return [];
    const permis = liste.filter((p) => familles.includes(p.famille));
    const directs = trouver(permis, voulus).slice(0, MAX);
    if (directs.length || voulus.length < 2) {
      return directs.map((p) => ({ choix: [p], libelle: p.libelle, nombre: p.nombre, famille: p.famille }));
    }
    for (let i = voulus.length - 1; i > 0; i--) {
      const debut = trouver(permis, voulus.slice(0, i))[0];
      const fin = trouver(permis.filter((p) => !debut || p.famille !== debut.famille), voulus.slice(i))[0];
      if (debut && fin) return [{ choix: [debut, fin], libelle: debut.libelle + ' + ' + fin.libelle, nombre: null, famille: 'ensemble' }];
    }
    return [];
  }

  let attente = null;
  function charger(api) {
    if (!attente) {
      attente = fetch(api + '/jobs/suggestions').then((r) => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then((d) => preparer(d.data || []));
      attente.catch(() => { attente = null; }); // un échec n'est pas gardé
    }
    return attente.catch(() => []);
  }

  /* ── Le menu ───────────────────────────────────────────────────────────── */
  let menu = null; let actif = null; // { champ, options, lignes, vise }

  function creerMenu() {
    menu = document.createElement('ul');
    menu.className = 'sugg';
    menu.id = 'sugg-liste';
    menu.setAttribute('role', 'listbox');
    menu.setAttribute('aria-label', 'Propositions');
    menu.hidden = true;
    // Le champ garde le curseur quand on clique une ligne.
    menu.addEventListener('mousedown', (e) => e.preventDefault());
    menu.addEventListener('click', (e) => {
      const ligne = e.target.closest('[role="option"]');
      if (ligne && actif) prendre(Number(ligne.dataset.rang));
    });
    addEventListener('resize', placer);
    addEventListener('scroll', (e) => { if (e.target !== menu) placer(); }, true);
    if (racine.visualViewport) racine.visualViewport.addEventListener('resize', placer);
  }
  function placer() {
    if (!actif || menu.hidden) return;
    const r = actif.options.ancre.getBoundingClientRect();
    const largeurPage = document.documentElement.clientWidth;
    const largeur = Math.min(Math.max(r.width, 320), largeurPage - 16);
    const bas = racine.visualViewport ? racine.visualViewport.height : innerHeight;
    menu.style.width = largeur + 'px';
    menu.style.left = Math.max(8, Math.min(r.left, largeurPage - largeur - 8)) + 'px';
    menu.style.top = r.bottom + 4 + 'px';
    menu.style.maxHeight = Math.max(120, Math.min(360, bas - r.bottom - 12)) + 'px';
  }
  function fermer() {
    if (!actif || !menu) return;
    actif.champ.setAttribute('aria-expanded', 'false');
    actif.champ.removeAttribute('aria-activedescendant');
    actif = null;
    menu.hidden = true;
  }
  function element(balise, classe, texte) {
    const e = document.createElement(balise);
    if (classe) e.className = classe;
    if (texte !== undefined) e.textContent = texte;
    return e;
  }
  /* Le début trouvé est surligné, sans toucher aux accents du libellé. */
  function libelleSurligne(libelle, texte) {
    const span = element('span', 'sugg-nom');
    const debut = mots(texte)[0] || '';
    const lettres = [...libelle];
    const simple = lettres.map((c) => plat(c)[0] || ' ').join('');
    const i = debut ? (' ' + simple).indexOf(' ' + debut) : -1;
    if (i < 0) { span.textContent = libelle; return span; }
    span.append(lettres.slice(0, i).join(''), element('mark', '', lettres.slice(i, i + debut.length).join('')),
      lettres.slice(i + debut.length).join(''));
    return span;
  }
  function montrer(champ, options, propositions) {
    fermer();
    const texte = champ.value.trim();
    const lignes = options.familles.concat('ensemble').flatMap((f) => propositions.filter((p) => p.famille === f));
    // Les familles suivent leur meilleure proposition, pas un ordre fixe.
    const ordre = [...new Set(propositions.map((p) => p.famille))];
    lignes.sort((a, b) => ordre.indexOf(a.famille) - ordre.indexOf(b.famille));
    if (options.texte) lignes.push({ texte });
    if (!lignes.length) return;
    menu.textContent = '';
    let famille = '';
    lignes.forEach((p, rang) => {
      const f = p.texte ? 'Texte libre' : FAMILLES[p.famille] || 'Les deux à la fois';
      if (f !== famille) {
        const titre = element('li', 'sugg-famille', f);
        titre.setAttribute('role', 'presentation');
        menu.append(titre);
        famille = f;
      }
      const li = element('li', 'sugg-ligne');
      li.id = 'sugg-' + rang;
      li.dataset.rang = rang;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', 'false');
      if (p.texte) li.append(element('span', 'sugg-nom', 'Chercher le texte «\u00a0' + p.texte + '\u00a0»'));
      else {
        li.append(libelleSurligne(p.libelle, texte));
        if (p.nombre !== null) li.append(' ', element('span', 'sugg-nombre', nombre(p.nombre)));
      }
      menu.append(li);
    });
    // Dans une fenêtre modale, le menu en fait partie (lecteurs d'écran).
    (champ.closest('.voile-alerte') || document.body).append(menu);
    actif = { champ, options, lignes, vise: -1 };
    menu.hidden = false;
    menu.scrollTop = 0;
    champ.setAttribute('aria-expanded', 'true');
    placer();
  }
  function viser(rang) {
    const n = actif.lignes.length;
    actif.vise = (rang + n) % n;
    menu.querySelectorAll('[role="option"]').forEach((li, i) => {
      li.setAttribute('aria-selected', String(i === actif.vise));
      if (i !== actif.vise) return;
      actif.champ.setAttribute('aria-activedescendant', li.id);
      li.scrollIntoView({ block: 'nearest' });
    });
  }
  function prendre(rang) {
    const { champ, options, lignes } = actif;
    const p = lignes[rang];
    fermer();
    if (p.texte) options.texte(p.texte, champ); else options.choisir(p.choix, champ);
  }

  /* options : api, familles, choisir(valeurs), texte(mot) (facultatif : ajoute la
     ligne « Chercher le texte »), ancre (élément sous lequel ouvrir), premier
     (Entrée prend la première ligne ; sinon Entrée garde le texte écrit),
     sauf(proposition) : déjà choisie, à ne pas proposer. */
  function brancher(champ, options) {
    if (!champ) return;
    if (!menu) creerMenu();
    options.ancre = options.ancre || champ;
    champ.setAttribute('role', 'combobox');
    champ.setAttribute('aria-autocomplete', 'list');
    champ.setAttribute('aria-expanded', 'false');
    champ.setAttribute('aria-controls', 'sugg-liste');
    champ.setAttribute('autocomplete', 'off');
    const proposer = async () => {
      const texte = champ.value;
      if (texte.trim().length < 2) { if (actif && actif.champ === champ) fermer(); return; }
      const liste = await charger(options.api);
      // Le texte a changé, ou le visiteur est parti, pendant la lecture.
      if (champ.value !== texte || document.activeElement !== champ) return;
      if (!liste.length) return;
      const trouvees = chercher(liste, texte, options.familles)
        .filter((p) => !(options.sauf && p.choix.every(options.sauf)));
      if (!trouvees.length && !options.premier) { if (actif && actif.champ === champ) fermer(); return; }
      montrer(champ, options, trouvees);
    };
    champ.addEventListener('focus', () => { charger(options.api); });
    champ.addEventListener('input', proposer);
    champ.addEventListener('blur', () => { if (actif && actif.champ === champ) fermer(); });
    // En capture : le menu ouvert reçoit la touche avant la page (Échap ferme
    // le menu, pas la fenêtre ; Entrée prend la ligne visée, sans chercher).
    champ.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      const ouvert = actif && actif.champ === champ;
      if (!ouvert) {
        if (e.key === 'ArrowDown') { e.preventDefault(); proposer(); }
        return;
      }
      if (e.key === 'ArrowDown') { e.preventDefault(); viser(actif.vise + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); viser(actif.vise < 0 ? -1 : actif.vise - 1); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); fermer(); }
      else if (e.key === 'Enter') {
        if (actif.vise >= 0 || options.premier) { e.preventDefault(); e.stopImmediatePropagation(); prendre(Math.max(0, actif.vise)); }
        else fermer();
      }
    }, true);
  }

  const publique = { brancher, charger, chercher, preparer, nombre, fermer, libelleSurligne, FAMILLES };
  if (typeof module === 'object' && module.exports) module.exports = publique;
  else racine.SUGGESTIONS = publique;
})(typeof window === 'object' ? window : globalThis);
