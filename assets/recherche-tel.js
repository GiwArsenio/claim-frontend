/* Recherche en plein écran sur téléphone (CLAIM-194, 28/12/2026).
 *
 * La barre de la page des offres ne laisse que 147 px pour écrire. La toucher
 * ouvre cette fenêtre : un champ par ligne, les propositions dessous, et le
 * bouton avec le nombre d'offres juste au-dessus du clavier.
 *
 * Rien ne s'applique avant le bouton : « ← » rend la recherche d'avant.
 * Un <dialog> modal : Échap, retour d'Android et focus sont gérés par le
 * navigateur. S'il ne sait pas l'ouvrir, la barre marche comme avant. */
(function () {
  'use strict';
  const UNIQUES = ['employeur', 'city'];
  const estLieu = (p) => p.famille === 'city' || p.famille === 'lieu';
  const LOUPE = '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>';
  const EPINGLE = '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>';
  const icone = (d) => '<svg class="ic" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + d + '</svg>';
  const champ = (id, nom, d) => '<label class="rt-champ" for="' + id + '">' + icone(d) + '<span class="rt-choix"></span>'
    + '<input id="' + id + '" type="text" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" maxlength="80" data-clarity-mask="true" aria-label="' + nom + '"></label>';

  /* options : api, familles, actif() -> faut-il ouvrir ?, lire() -> { choix, q },
     compter({ choix, q, ville }) -> promesse d'un nombre, appliquer(le même). */
  function installer(barre, options) {
    if (!barre || !window.SUGGESTIONS || typeof HTMLDialogElement !== 'function' || !HTMLDialogElement.prototype.showModal) return;
    const S = window.SUGGESTIONS;
    const boite = document.createElement('dialog');
    boite.className = 'rt';
    boite.id = 'recherche-tel';
    boite.setAttribute('aria-label', 'Rechercher');
    boite.innerHTML = '<div class="rt-tete"><button type="button" class="rt-retour" aria-label="Retour aux offres, sans rien changer">'
      + icone('<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>') + '</button><b>Rechercher</b><button type="button" class="rt-vider">Tout effacer</button></div>'
      + '<div class="rt-champs">' + champ('rt-q', 'Métier, expertise, employeur', LOUPE) + champ('rt-ville', 'Ville ou région', EPINGLE) + '</div>'
      + '<div class="rt-liste" role="group" aria-label="Propositions"></div>'
      + '<div class="rt-pied"><button type="button" class="rt-voir"></button></div>';
    document.body.append(boite);
    const $ = (s) => boite.querySelector(s);
    const q = $('#rt-q'); const ville = $('#rt-ville'); const liste = $('.rt-liste'); const voir = $('.rt-voir');
    let choix = []; let actuel = q; let propositions = []; let demande = 0; let attente = null;

    const pris = (p) => choix.some((c) => c.famille === p.famille && c.valeur === p.valeur);
    const etat = () => ({ choix: choix.slice(), q: q.value.trim(), ville: ville.value.trim() });

    /* Le bouton dit ce que l'on verra : critères choisis et texte en cours. */
    function compter() {
      const n = ++demande;
      clearTimeout(attente);
      voir.textContent = 'Voir les offres';
      attente = setTimeout(() => {
        options.compter(etat()).then((total) => {
          if (n !== demande) return;
          voir.textContent = total === 0 ? 'Aucune offre pour cette recherche'
            : total === 1 ? 'Voir l\'offre' : 'Voir les ' + total.toLocaleString('fr-FR') + ' offres';
        }).catch((e) => console.error('[recherche] nombre :', e.message));
      }, 250);
    }

    function dessinerChoix() {
      for (const [zone, garde] of [[q, (p) => !estLieu(p)], [ville, estLieu]]) {
        const place = zone.closest('.rt-champ').querySelector('.rt-choix');
        place.textContent = '';
        choix.filter(garde).forEach((p) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'sugg-choix';
          b.textContent = p.libelle + ' ✕';
          b.setAttribute('aria-label', 'Retirer ' + p.libelle);
          b.addEventListener('click', (e) => { e.preventDefault(); choix = choix.filter((c) => c !== p); tout(); zone.focus(); });
          place.append(b);
        });
        zone.placeholder = place.childElementCount ? (zone === ville ? 'Changer' : 'Ajouter') : zone.getAttribute('aria-label');
      }
    }

    async function proposer() {
      const zone = actuel;
      const texte = zone.value;
      const toutes = await S.charger(options.api);
      if (zone !== actuel || zone.value !== texte || !boite.open) return;
      const familles = zone === ville ? ['city'] : options.familles;
      let titre = null;
      if (texte.trim().length > 1) {
        propositions = S.chercher(toutes, texte, familles).filter((p) => !p.choix.every(pris));
      } else {
        // Avant la première lettre : ce qui a le plus d'offres, à toucher.
        titre = toutes.length ? (zone === ville ? 'Où il y a le plus d\'offres' : 'Le plus d\'offres en ce moment') : null;
        const parts = zone === ville ? [['city', 8]] : [['specialty', 2], ['expertise', 4], ['employeur', 2]];
        propositions = parts.flatMap(([f, n]) => toutes.filter((p) => p.famille === f && !pris(p)).slice(0, n))
          .map((p) => ({ choix: [p], libelle: p.libelle, nombre: p.nombre, famille: p.famille }));
      }
      liste.textContent = '';
      let famille = '';
      const ordre = [...new Set(propositions.map((p) => p.famille))];
      propositions.sort((a, b) => ordre.indexOf(a.famille) - ordre.indexOf(b.famille));
      propositions.forEach((p) => {
        const nom = titre || S.FAMILLES[p.famille] || 'Les deux à la fois';
        if (nom !== famille) { liste.append(ligneTitre(nom)); famille = nom; }
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'rt-ligne';
        b.append(S.libelleSurligne(p.libelle, titre ? '' : texte));
        if (p.nombre !== null) {
          const n = document.createElement('span');
          n.className = 'sugg-nombre';
          n.textContent = S.nombre(p.nombre);
          b.append(' ', n);
        }
        b.addEventListener('click', () => choisir(p.choix));
        liste.append(b);
      });
      if (!propositions.length && toutes.length && zone === ville && texte.trim().length > 1) liste.append(ligneTitre('Aucune ville de ce nom parmi les offres'));
      if (zone === q && texte.trim().length > 1) {
        liste.append(ligneTitre('Texte libre'));
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'rt-ligne';
        b.textContent = 'Chercher le texte «\u00a0' + texte.trim() + '\u00a0»';
        b.addEventListener('click', valider);
        liste.append(b);
      }
      liste.scrollTop = 0;
    }
    function ligneTitre(texte) {
      const d = document.createElement('p');
      d.className = 'rt-famille';
      d.textContent = texte;
      return d;
    }

    function choisir(nouveaux) {
      nouveaux.forEach((p) => {
        // Un seul lieu et un seul employeur : le nouveau remplace l'ancien.
        choix = choix.filter((c) => !(p.famille === 'city' ? estLieu(c) : UNIQUES.includes(p.famille) && c.famille === p.famille));
        if (!pris(p)) choix.push({ famille: p.famille, valeur: p.valeur, libelle: p.libelle });
      });
      q.value = '';
      if (nouveaux.some(estLieu)) ville.value = '';
      // Après le métier, le lieu, s'il manque encore.
      if (actuel === q && !choix.some(estLieu)) actuel = ville;
      tout();
      actuel.focus();
    }
    function tout() { dessinerChoix(); proposer(); compter(); }
    function valider() { const e = etat(); boite.close(); options.appliquer(e); }

    /* Le clavier du téléphone ne réduit pas la page : la fenêtre suit la partie
       visible, sinon le bouton passe dessous. */
    function ajuster() {
      const v = window.visualViewport;
      if (!v || !boite.open) return;
      boite.style.height = v.height + 'px';
      boite.style.top = v.offsetTop + 'px';
    }
    function ouvrir(surVille) {
      const lu = options.lire();
      choix = lu.choix;
      q.value = lu.q;
      ville.value = '';
      actuel = surVille ? ville : q;
      S.fermer();
      boite.showModal();
      document.documentElement.classList.add('rt-ouverte');
      ajuster();
      tout();
      actuel.focus(); // dans le geste du visiteur : le clavier s'ouvre
    }

    [q, ville].forEach((zone) => {
      zone.addEventListener('focus', () => {
        boite.querySelectorAll('.rt-champ').forEach((c) => c.classList.toggle('actif', c.contains(zone)));
        if (actuel !== zone) { actuel = zone; proposer(); }
      });
      zone.addEventListener('input', () => { proposer(); compter(); });
      zone.addEventListener('keydown', (e) => {
        if (e.isComposing) return;
        if (e.key === 'Enter') { e.preventDefault(); valider(); }
        if (e.key === 'Backspace' && !zone.value) {
          const dernier = choix.filter((p) => estLieu(p) === (zone === ville)).pop();
          if (dernier) { choix = choix.filter((c) => c !== dernier); tout(); }
        }
      });
    });
    voir.addEventListener('click', valider);
    $('.rt-retour').addEventListener('click', () => boite.close());
    $('.rt-vider').addEventListener('click', () => { choix = []; q.value = ''; ville.value = ''; actuel = q; tout(); q.focus(); });
    boite.addEventListener('close', () => { demande += 1; clearTimeout(attente); document.documentElement.classList.remove('rt-ouverte'); });
    if (window.visualViewport) ['resize', 'scroll'].forEach((e) => visualViewport.addEventListener(e, ajuster));
    addEventListener('resize', () => { if (boite.open && !options.actif()) boite.close(); });

    /* Au toucher seulement : le champ de la barre ne prend pas le curseur, donc
       le clavier ne s'ouvre qu'une fois, dans la fenêtre. */
    const vise = (e) => { const c = e.target.closest('.sf'); return c && barre.contains(c) && options.actif() ? c : null; };
    barre.addEventListener('mousedown', (e) => { if (vise(e)) e.preventDefault(); });
    barre.addEventListener('click', (e) => {
      const c = vise(e);
      if (!c) return;
      e.preventDefault();
      ouvrir(c.classList.contains('loc-field'));
    });
  }
  window.RECHERCHE_TEL = { installer };
})();
