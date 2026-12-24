/* ─────────────────────────────────────────────────────────────────────────────
   LES CARTES D'OFFRE : INFOS ET PASTILLES (CLAIM-140, décision du 18/12/2026)

   Une carte (accueil `.oc`, board `.jc`) a deux blocs (assets/cartes-lignes.js) :
     • les INFOS, sans pastille : lieu, contrat, expérience, salaire, télétravail,
       puis chaque avantage (un élément par avantage) ;
     • les PASTILLES : le métier (teal), le business (vert clair), les expertises
       (gris). Plus de « +Package », plus d'outils repérés dans le texte.
   Lignes au plus : téléphone (≤ 768 px) 2 d'infos et 2 de pastilles ; ordinateur
   1 d'infos et 2 de pastilles. Le reste est dans « +X » (en dernier), dont le titre
   liste ce qui est caché : rien n'est perdu en silence.

   INFOS : ni pastille, ni fond, ni bordure ; une icône de 14 px (décorative) puis
   le texte (12 px, 600) ; un trait de 1 px entre deux voisins d'une même ligne,
   jamais au début d'une ligne.
   La date ne recouvre jamais une pastille et ne la tronque pas.
   Partout : casse normale, texte ≥ 11 px, contraste ≥ 4,5:1, jour et nuit,
   largeurs de 360 à 1440 px, cartes à éléments manquants, aucun défilement horizontal.

   Les fixtures sont complétées au vol (tests/fixtures/offres-completes.cjs).
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const aide = require('./aide-parcours.cjs');
const { installerOffresCompletes } = require('./fixtures/offres-completes.cjs');

const SURFACES = [
  { nom: 'board', url: '/job-board.html', cartes: '#feed .jc' },
  { nom: 'accueil', url: '/index.html', cartes: '#liste .oc' },
];

/** Lit chaque carte telle qu'elle est rendue (exécuté dans la page). */
function lireCartes(sel) {
  const parse = (s) => {
    const m = s.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const x = m[1].split(',').map(parseFloat);
    return { c: x.slice(0, 3), a: x.length > 3 ? x[3] : 1 };
  };
  const lum = (c) => {
    const a = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
  };
  const fondDe = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const b = parse(getComputedStyle(e).backgroundColor);
      if (b && b.a > 0.5) return b.c;
    }
    return [255, 255, 255];
  };
  const contraste = (el) => {
    const L1 = lum(parse(getComputedStyle(el).color).c);
    const L2 = lum(fondDe(el));
    return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
  };
  // Valeur résolue d'un jeton : on le pose sur un élément témoin.
  const jeton = (propriete, valeur) => {
    const t = document.createElement('div');
    t.style.cssText = `position:absolute;visibility:hidden;${propriete}:${valeur}`;
    document.body.appendChild(t);
    const r = getComputedStyle(t)[propriete.replace(/-([a-z])/g, (_, c) => c.toUpperCase())];
    t.remove();
    return r;
  };
  const ref = {
    teal: jeton('background-color', 'var(--teal-clair)'),
    tealBord: jeton('border-top-color', 'var(--teal-bord)'),
    tealTexte: jeton('color', 'var(--teal-texte)'),
    gris: jeton('background-color', 'var(--surface-2)'),
    trait: jeton('background-color', 'var(--bord-carte)'),
    bordGris: jeton('border-top-color', 'var(--bord-carte)'),
    rayon: jeton('border-top-left-radius', 'var(--r-s)'),
    vert: jeton('background-color', 'var(--vert-clair)'),
    vertBord: jeton('border-top-color', 'var(--vert-bord)'),
    vertTexte: jeton('color', 'var(--vert-texte)'),
    surface: jeton('background-color', 'var(--surface)'),
  };
  // Lignes occupées par des éléments (centres verticaux groupés).
  const lignes = (els) => {
    const cs = els.map((e) => { const r = e.getBoundingClientRect(); return (r.top + r.bottom) / 2; }).sort((a, b) => a - b);
    let n = 0; let der = -Infinity;
    cs.forEach((c) => { if (c - der > 6) { n++; der = c; } });
    return n;
  };
  const px = (v) => parseFloat(v);

  const cartes = [...document.querySelectorAll(sel)].map((carte) => {
    const cm = carte.querySelector('.cm');
    const cmR = cm.getBoundingClientRect();
    const visiblesInfos = [...cm.querySelectorAll('.card-fact:not([hidden])')];
    const plusInfoEl = cm.querySelector('.card-fact--plus');
    const cacheesInfos = [...cm.querySelectorAll('.card-fact[hidden]')].map((e) => e.getAttribute('title') || '');
    const items = [...cm.querySelectorAll('.card-fact:not([hidden]):not(.card-fact--plus)')].map((e, k) => {
      const cs = getComputedStyle(e);
      const av = getComputedStyle(e, '::before');
      const centre = (x) => { const q = x.getBoundingClientRect(); return (q.top + q.bottom) / 2; };
      const ligne = Math.round(centre(e));
      const avant = visiblesInfos[visiblesInfos.indexOf(e) - 1];
      const rang = avant && Math.abs(centre(avant) - centre(e)) <= 6 ? 1 : 0;
      const r = e.getBoundingClientRect();
      const svg = e.querySelectorAll('svg');
      const val = e.querySelector('.card-fact-value');
      const vcs = getComputedStyle(val);
      return {
        classe: e.className,
        rubrique: (e.getAttribute('title') || '').split(' : ')[0],
        titre: e.getAttribute('title') || '',
        aria: e.getAttribute('aria-label') || '',
        texte: val.textContent.trim(),
        fond: cs.backgroundColor,
        bordures: ['Top', 'Right', 'Bottom', 'Left'].map((c) => px(cs['border' + c + 'Width'])),
        ombre: cs.boxShadow,
        nbIcones: svg.length,
        iconeL: svg[0] ? svg[0].getBoundingClientRect().width : 0,
        iconeH: svg[0] ? svg[0].getBoundingClientRect().height : 0,
        iconeCachee: svg[0] ? svg[0].getAttribute('aria-hidden') === 'true' : false,
        iconeAvant: svg[0] ? !!(svg[0].compareDocumentPosition(val) & Node.DOCUMENT_POSITION_FOLLOWING) : false,
        taille: px(vcs.fontSize),
        graisse: +vcs.fontWeight,
        contraste: contraste(val),
        trait: {
          affiche: av.content !== 'none' && av.display !== 'none',
          largeur: px(av.width), hauteur: px(av.height), fond: av.backgroundColor, gauche: px(av.left),
        },
        gauche: r.left, haut: r.top, droite: r.right, ligne, rang,
        tronque: val.scrollWidth > val.clientWidth + 0.5,
        debutDeLigne: Math.abs(r.left - cmR.left) < 1,
        traitX: r.left + px(av.left),
      };
    });
    const lignesInfos = lignes(visiblesInfos);
    const lignesPastilles = lignes([...carte.querySelectorAll('.ctags .etq:not([hidden])')]);
    const cachees = [...carte.querySelectorAll('.ctags .etq[hidden]')].map((e) => e.textContent.trim());
    const dateEl = carte.querySelector('.cdate');
    const dateR = dateEl ? dateEl.getBoundingClientRect() : null;
    const carteR = carte.getBoundingClientRect();
    const pastilles = [...carte.querySelectorAll('.ctags .etq:not([hidden])')].map((e) => {
      const cs = getComputedStyle(e);
      const r = e.getBoundingClientRect();
      return {
        tronque: e.scrollWidth > e.clientWidth + 0.5,
        chevauchee: !!(dateR && dateR.width > 0 && r.left < dateR.right && r.right > dateR.left && r.top < dateR.bottom && r.bottom > dateR.top),
        classe: e.className,
        texte: e.textContent.trim(),
        titre: e.getAttribute('title') || '',
        aria: e.getAttribute('aria-label') || '',
        fond: cs.backgroundColor,
        bordure: px(cs.borderTopWidth),
        bordureCouleur: cs.borderTopColor,
        couleur: cs.color,
        icones: e.querySelectorAll('svg').length,
        rayon: cs.borderTopLeftRadius,
        casse: cs.textTransform,
        taille: px(cs.fontSize),
        contraste: contraste(e),
      };
    });
    return {
      titre: (carte.querySelector('.ctitle') || {}).textContent || '',
      lignesInfos,
      lignesPastilles,
      cacheesInfos,
      plusInfo: plusInfoEl ? { texte: plusInfoEl.textContent.trim(), titre: plusInfoEl.getAttribute('title') || '', aria: plusInfoEl.getAttribute('aria-label') || '',
        dernier: plusInfoEl === visiblesInfos[visiblesInfos.length - 1] } : null,
      outils: [...carte.querySelectorAll('.etq')].filter((e) => /^(Python|SQL)$/.test(e.textContent.trim())).length,
      package: carte.querySelectorAll('.etq--package').length,
      cachees,
      cacheesAffichees: [...carte.querySelectorAll('.ctags .etq[hidden]')].filter((e) => getComputedStyle(e).display !== 'none').length,
      dateDansCarte: !dateR || dateR.width === 0 || (dateR.left >= carteR.left && dateR.right <= carteR.right && dateR.bottom <= carteR.bottom),
      cmGauche: cmR.left,
      items,
      pastilles,
      anciennes: carte.querySelectorAll('.tag, .tm, .tn, .ccomp, .card-fact--loc, .card-fact--spec').length,
      pastillesDansLigne1: cm.querySelectorAll('.etq').length,
      visible: carteR.height > 0,
      debordeX: carte.scrollWidth > carte.clientWidth + 1,
    };
  });
  return { ref, cartes, debordePage: document.documentElement.scrollWidth > document.documentElement.clientWidth };
}

async function ouvrir(surface, format, theme, options = {}) {
  const { ctx, page } = await aide.ouvrirPage(format, { theme });
  await installerOffresCompletes(page, options);
  // Au téléphone, l'accueil n'affiche que trois cartes (CLAIM-159, tests/accueil_raccourci.test.cjs) :
  // on les montre toutes ici, pour mesurer la mise en page de chacune. Le style est posé AVANT le
  // chargement : la page ne mesure pas une carte cachée, et la montrer après coup échouait une fois
  // sur quelques passages (« pastilles sur 3 lignes », CLAIM-162). « #liste#liste » l'emporte sur la page.
  await page.addInitScript(() => {
    const s = new CSSStyleSheet(); // une balise <style> posée ici serait perdue au chargement
    s.replaceSync('#liste#liste .oc:nth-child(n) { display: flex !important; }');
    document.adoptedStyleSheets = [s];
  });
  await page.goto(aide.BASE + surface.url, { waitUntil: 'domcontentloaded' });
  await aide.attendre(page, 1800);
  await page.evaluate(() => { const b = document.querySelector('#claim-consentement'); if (b) b.remove(); });
  return { ctx, page };
}

const FORMAT_481 = (largeur) => ({ viewport: { width: largeur, height: 900 }, isMobile: false, hasTouch: false });

const CAS = [];
for (const surface of SURFACES) {
  for (const [fn, format] of [['1440', aide.FORMATS.bureau], ['390', aide.FORMATS.phone]]) {
    for (const theme of ['jour', 'nuit']) CAS.push({ surface, fn, format, theme });
  }
}

const ORDRE_INFOS = ['Localisation', 'Contrat', 'Expérience', 'Salaire', 'Télétravail', 'Avantage'];

/** Vérifie les règles des infos et des pastilles sur une surface rendue, à la largeur `largeur`. */
function verifier(quoi, lecture, largeur) {
  const { ref, cartes } = lecture;
  const maxInfos = largeur <= 768 ? 2 : 1;
  assert.ok(cartes.length >= 4, `${quoi} : il faut des cartes (${cartes.length})`);
  assert.ok(cartes.every((c) => c.lignesInfos + c.lignesPastilles > 0 && c.visible), `${quoi} : une carte est cachée, donc non mesurée`);
  const vu = { plusInfos: 0, plusPastilles: 0, traits: 0, sansPastille: 0, sansSpecialite: 0, branche: 0, avantage: 0 };

  for (const c of cartes) {
    const ou = `${quoi} « ${c.titre.slice(0, 28)} »`;
    assert.equal(c.anciennes, 0, `${ou} : les anciennes étiquettes ont disparu`);
    assert.equal(c.pastillesDansLigne1, 0, `${ou} : les infos n'ont aucune pastille`);
    assert.equal(c.package, 0, `${ou} : plus de « +Package »`);
    assert.equal(c.outils, 0, `${ou} : plus d'outils repérés dans le texte sur la carte`);

    // ── Lignes au plus ──
    assert.ok(c.lignesInfos <= maxInfos, `${ou} : infos sur ${c.lignesInfos} lignes (au plus ${maxInfos} à ${largeur} px)`);
    assert.ok(c.lignesPastilles <= 2, `${ou} : pastilles sur ${c.lignesPastilles} lignes (au plus 2)`);
    assert.ok(c.dateDansCarte, `${ou} : la date sort de la carte`);
    for (const p of c.pastilles) {
      assert.equal(p.chevauchee, false, `${ou} « ${p.texte} » : recouverte par la date`);
      assert.equal(p.tronque, false, `${ou} « ${p.texte} » : texte coupé`);
    }
    for (const i of c.items) assert.equal(i.tronque, false, `${ou} ${i.rubrique} : texte coupé`);

    // ── INFOS : ordre, une icône, ni fond ni bordure ──
    const rubriques = c.items.map((i) => i.rubrique);
    const rangs = rubriques.map((r) => ORDRE_INFOS.indexOf(r));
    assert.ok(rangs.every((r) => r >= 0), `${ou} : rubrique inconnue (${rubriques})`);
    assert.deepEqual(rangs, [...rangs].sort((a, b) => a - b), `${ou} : ordre lieu, contrat, expérience, salaire, télétravail, avantages (${rubriques})`);
    for (const i of c.items) {
      const t = `${ou} ${i.rubrique}`;
      assert.equal(i.fond, 'rgba(0, 0, 0, 0)', `${t} : pas de fond`);
      assert.deepEqual(i.bordures, [0, 0, 0, 0], `${t} : pas de bordure`);
      assert.equal(i.ombre, 'none', `${t} : pas d'ombre`);
      assert.equal(i.nbIcones, 1, `${t} : une icône`);
      assert.ok(i.iconeL === 14 && i.iconeH === 14, `${t} : icône de 14 px (${i.iconeL}×${i.iconeH})`);
      assert.ok(i.iconeCachee && i.iconeAvant, `${t} : icône décorative, avant le texte`);
      assert.ok(i.titre === i.aria && /^(Localisation|Contrat|Expérience|Salaire|Télétravail|Avantage) : \S/.test(i.titre), `${t} : nom accessible « ${i.titre} »`);
      assert.equal(i.taille, 12, `${t} : texte de 12 px`);
      assert.equal(i.graisse, 600, `${t} : graisse 600`);
      assert.ok(i.contraste >= 4.5, `${t} : contraste ${i.contraste.toFixed(2)}:1`);
      if (i.rubrique === 'Avantage') vu.avantage++;
    }
    // « +X » des infos : ce qui est caché, et rien d'autre ; en dernier ; son titre le liste.
    if (c.cacheesInfos.length) {
      assert.ok(c.plusInfo, `${ou} : des infos cachées exigent « +X »`);
      assert.equal(c.plusInfo.texte, '+' + c.cacheesInfos.length, `${ou} : « ${c.plusInfo.texte} » = ${c.cacheesInfos.length} infos cachées`);
      assert.equal(c.plusInfo.titre, 'Autres informations : ' + c.cacheesInfos.map((t) => t.split(' : ')[1]).join(', '), `${ou} : le titre de « +X » liste les infos cachées`);
      assert.equal(c.plusInfo.aria, c.plusInfo.titre, `${ou} : « +X » a le même nom accessible`);
      assert.ok(c.plusInfo.dernier, `${ou} : « +X » vient en dernier`);
      vu.plusInfos++;
    } else {
      assert.equal(c.plusInfo, null, `${ou} : « +X » sans info cachée`);
    }

    // ── Traits : entre voisins d'une même ligne seulement ──
    c.items.forEach((i, k) => {
      const t = `${ou} ${i.rubrique}`;
      if (i.rang === 0) {
        assert.equal(i.trait.affiche, false, `${t} : trait au début d'une ligne`);
        return;
      }
      assert.ok(i.trait.affiche && i.trait.largeur === 1 && i.trait.hauteur === 12, `${t} : trait fin de 1×12 px (${largeur} px)`);
      assert.equal(i.trait.fond, ref.trait, `${t} : trait en --bord-carte`);
      const prec = c.items[k - 1];
      assert.ok(i.traitX >= prec.droite && i.traitX < i.gauche, `${t} : le trait est entre l'élément précédent et celui-ci`);
      vu.traits++;
    });

    // ── PASTILLES : métier (teal), business (vert), expertises (gris), puis « +X » ──
    const spec = c.pastilles.filter((p) => /etq--spec/.test(p.classe));
    const plus = c.pastilles.filter((p) => /etq--plus/.test(p.classe));
    const genre = (p) => (/etq--spec/.test(p.classe) ? 0 : /etq--branche/.test(p.classe) ? 1 : /etq--expertise/.test(p.classe) ? 2 : /etq--plus/.test(p.classe) ? 3 : -1);
    const genres = c.pastilles.map(genre);
    assert.ok(genres.every((g) => g >= 0), `${ou} : seulement métier, business, expertises et « +X » (${c.pastilles.map((p) => p.classe)})`);
    assert.deepEqual(genres, [...genres].sort((a, b) => a - b), `${ou} : ordre métier, business, expertises, « +X »`);
    assert.ok(spec.length <= 1, `${ou} : un seul métier`);
    assert.equal(c.cacheesAffichees, 0, `${ou} : une pastille cachée est dessinée`);
    if (c.cachees.length) {
      assert.equal(plus.length, 1, `${ou} : des pastilles cachées exigent « +X »`);
      assert.equal(plus[0].texte, '+' + c.cachees.length, `${ou} : « ${plus[0].texte} » = ${c.cachees.length} pastilles cachées`);
      assert.equal(plus[0].titre, 'Autres : ' + c.cachees.join(', '), `${ou} : le titre de « +X » liste les cachées`);
      assert.equal(plus[0].aria, plus[0].titre, `${ou} : « +X » a le même nom accessible`);
      vu.plusPastilles++;
    } else {
      assert.equal(plus.length, 0, `${ou} : « +X » sans pastille cachée`);
    }
    if (c.pastilles.length + c.cachees.length > 0) assert.ok(c.pastilles.length - plus.length >= 1, `${ou} : au moins une pastille montrée`);
    for (const p of c.pastilles) {
      const t = `${ou} « ${p.texte} »`;
      assert.equal(p.casse, 'none', `${t} : casse normale`);
      assert.equal(p.taille, 12, `${t} : 12 px`);
      assert.ok(p.contraste >= 4.5, `${t} : contraste ${p.contraste.toFixed(2)}:1`);
      assert.equal(p.rayon, ref.rayon, `${t} : rayon = jeton --r-s`);
      assert.equal(p.bordure, 1, `${t} : bordure de 1 px`);
      assert.equal(p.icones, 0, `${t} : pas d'icône dans une pastille`);
      const g = genre(p);
      if (g === 0) {
        assert.equal(p.fond, ref.teal, `${t} : métier sur fond teal`);
        assert.equal(p.bordureCouleur, ref.tealBord, `${t} : bordure teal`);
        assert.equal(p.couleur, ref.tealTexte, `${t} : texte teal`);
      } else if (g === 1) {
        assert.equal(p.fond, ref.vert, `${t} : business sur fond vert clair`);
        assert.equal(p.bordureCouleur, ref.vertBord, `${t} : bordure verte`);
        assert.equal(p.couleur, ref.vertTexte, `${t} : texte vert`);
        vu.branche++;
      } else if (g === 2) {
        assert.equal(p.fond, ref.gris, `${t} : expertise sur fond gris`);
        assert.equal(p.bordureCouleur, ref.bordGris, `${t} : bordure grise`);
      } else {
        assert.equal(p.fond, ref.surface, `${t} : « +X » sur le fond de la carte`);
        assert.equal(p.couleur, ref.tealTexte, `${t} : « +X » en teal`);
      }
    }
    assert.equal(c.debordeX, false, `${ou} : la carte déborde`);
    if (!c.pastilles.length && !c.cachees.length) vu.sansPastille++;
    vu.avantage += c.cacheesInfos.filter((t) => t.startsWith('Avantage : ')).length;
    if (!spec.length) vu.sansSpecialite++;
  }
  assert.ok(vu.sansSpecialite >= 1, `${quoi} : cartes sans métier présentes`);
  assert.ok(vu.branche >= 1 && vu.avantage >= 1, `${quoi} : business et avantages présents`);
  assert.ok(vu.traits >= 3, `${quoi} : des traits entre voisins (${vu.traits})`);
  assert.equal(lecture.debordePage, false, `${quoi} : défilement horizontal`);
  return vu;
}

const LIRE = (page, surface) => page.evaluate(lireCartes, surface.cartes);

test('CLAIM-140 — infos sans pastille, pastilles métier/business/expertises : 2 surfaces × 2 largeurs × 2 thèmes', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    for (const { surface, fn, format, theme } of CAS) {
      const { ctx, page } = await ouvrir(surface, format, theme);
      try {
        const vu = verifier(`${surface.nom} ${fn} px ${theme}`, await LIRE(page, surface), format.viewport.width);
        assert.ok(vu.plusInfos >= 1, `${surface.nom} ${fn} px : au moins une carte avec « +X » dans les infos`);
      } finally { await ctx.close(); }
    }
  } finally { await aide.arreterNavigateur(); await aide.arreterServeur(); }
});

test('CLAIM-140 — la règle des lignes tient à toutes les largeurs, 360 à 1024 px', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    for (const surface of SURFACES) {
      for (const largeur of [360, 480, 768, 769, 1024]) {
        const { ctx, page } = await ouvrir(surface, FORMAT_481(largeur), 'jour');
        try {
          verifier(`${surface.nom} ${largeur} px`, await LIRE(page, surface), largeur);
        } finally { await ctx.close(); }
      }
    }
  } finally { await aide.arreterNavigateur(); await aide.arreterServeur(); }
});

test('CLAIM-140 — rien n\'est perdu : la première carte, chaque avantage à part, et « +X » au téléphone', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    for (const surface of SURFACES) {
      for (const [nom, format] of [['ordinateur', aide.FORMATS.bureau], ['téléphone', aide.FORMATS.phone]]) {
        const { ctx, page } = await ouvrir(surface, format, 'jour');
        try {
          const { cartes } = await LIRE(page, surface);
          const c = cartes[0];
          const ou = `${surface.nom} ${nom}`;
          // Offre 0 complétée : Paris, CDI, Junior, 45–55 k€/an, puis Intéressement et Participation (deux éléments).
          const toutes = c.items.map((i) => i.titre).concat(c.cacheesInfos);
          assert.deepEqual(toutes, [
            'Localisation : Paris', 'Contrat : CDI', 'Expérience : Junior', 'Salaire : 45–55 k€/an',
            'Avantage : Intéressement', 'Avantage : Participation',
          ], `${ou} : infos de la première carte, montrées ou dans « +X »`);
          // Pastilles : Actuariat, IARD, puis les trois expertises, montrées ou dans « +X ».
          const pastilles = c.pastilles.filter((p) => !/etq--plus/.test(p.classe)).map((p) => p.texte).concat(c.cachees);
          assert.deepEqual(pastilles, ['Actuariat', 'IARD', 'Tarification / Pricing', 'Provisionnement / Réserves', 'Solvabilité II'], `${ou} : pastilles de la première carte`);
          // Une carte au moins a trop d'infos pour ses lignes : une partie passe dans « +X ».
          assert.ok(cartes.some((x) => x.cacheesInfos.length >= 1), `${ou} : une carte cache des infos (« +X »)`);
          // La carte sans lieu commence par le contrat.
          const sansLieu = cartes.find((x) => x.items.length && !x.items.some((i) => i.rubrique === 'Localisation'));
          assert.ok(sansLieu && sansLieu.items[0].rubrique === 'Contrat', `${ou} : sans lieu, la ligne commence par le contrat`);
        } finally { await ctx.close(); }
      }
    }
  } finally { await aide.arreterNavigateur(); await aide.arreterServeur(); }
});

test('CLAIM-140 — une expertise qui contient du HTML est écrite, pas interprétée', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    for (const surface of SURFACES) {
      const { ctx, page } = await ouvrir(surface, aide.FORMATS.bureau, 'jour', { hostile: true });
      try {
        const r = await page.evaluate((sel) => {
          const k = [...document.querySelectorAll(sel + ' .etq--expertise')].find((e) => e.textContent.startsWith('<')) || null;
          return { texte: k ? k.textContent : '', enfants: k ? k.querySelectorAll('*').length : -1, injecte: !!document.querySelector('[data-injecte]') };
        }, surface.cartes);
        assert.equal(r.enfants, 0, `${surface.nom} : aucune balise dans la pastille`);
        assert.equal(r.texte, '<img data-injecte>', `${surface.nom} : le texte est affiché tel quel (${r.texte})`);
        assert.equal(r.injecte, false, `${surface.nom} : rien n'a été injecté`);
      } finally { await ctx.close(); }
    }
  } finally { await aide.arreterNavigateur(); await aide.arreterServeur(); }
});

test('CLAIM-140 — la mesure suit la largeur : 1440 → 390 → 1440 px', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    for (const surface of SURFACES) {
      const { ctx, page } = await ouvrir(surface, aide.FORMATS.bureau, 'jour');
      try {
        const avant = (await LIRE(page, surface)).cartes[1];
        assert.equal(avant.lignesInfos, 1, `${surface.nom} : 1440 px, infos sur une ligne`);
        await page.setViewportSize({ width: 390, height: 900 });
        await aide.attendre(page, 600);
        const tel = await LIRE(page, surface);
        verifier(`${surface.nom} après passage à 390 px`, tel, 390);
        assert.equal(tel.cartes[1].lignesInfos, 2, `${surface.nom} : 390 px, la 2e carte passe à 2 lignes d'infos`);
        await page.setViewportSize({ width: 1440, height: 900 });
        await aide.attendre(page, 600);
        const retour = await LIRE(page, surface);
        verifier(`${surface.nom} retour à 1440 px`, retour, 1440);
        assert.equal(retour.cartes[1].lignesInfos, 1, `${surface.nom} : retour à 1440 px, une ligne d'infos`);
      } finally { await ctx.close(); }
    }
  } finally { await aide.arreterNavigateur(); await aide.arreterServeur(); }
});

test('CLAIM-140 — noms longs : les pastilles se replient sur 2 lignes, puis « +X », sans rien couper', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    for (const surface of SURFACES) {
      const { ctx, page } = await ouvrir(surface, aide.FORMATS.phone, 'jour', { longues: 0 });
      try {
        const lecture = await LIRE(page, surface);
        verifier(`${surface.nom} noms longs`, lecture, 390);
        const c = lecture.cartes[0];
        const total = c.pastilles.filter((p) => !/etq--plus/.test(p.classe)).length + c.cachees.length;
        assert.equal(total, 4, `${surface.nom} : métier + trois expertises longues`);
        assert.ok(c.pastilles.every((p) => !p.tronque), `${surface.nom} : aucune pastille coupée`);
      } finally { await ctx.close(); }
    }
  } finally { await aide.arreterNavigateur(); await aide.arreterServeur(); }
});
