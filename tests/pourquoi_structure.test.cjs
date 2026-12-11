/* ─────────────────────────────────────────────────────────────────────────────
   « POURQUOI CLAIM! » : TROIS TUILES CHIFFRÉES DANS UN SEUL ENCADRÉ

   Refonte du 08/12/2026, décidée par le propriétaire sur maquette : la section
   ne se lit plus en trois colonnes séparées par un filet, mais en trois
   tuiles chiffrées (« 75 », « 7 j/7 », « 4 ») posées dans l'encadré blanc.
   Une colonne sur téléphone.

   Ce fichier tient :
     • la hiérarchie des titres (h2, puis trois h3) et les textes ;
     • le chiffre des sources vient de l'API (`sources_tracked`), jamais d'un
       nombre écrit en dur ; sans réponse, le tiret d'attente reste ;
     • un seul encadré (le .panneau) et trois tuiles : rien d'autre en forme
       de carte ; aucune icône, aucune numérotation (le contenu n'est pas une
       séquence) ;
     • trois colonnes au bureau, une seule sur téléphone, sans débordement ;
     • le contraste du texte (≥ 4,5:1) de jour comme de nuit.
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const aide = require('./aide-parcours.cjs');

const BUREAU = { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

const TITRES = ['sources relevées une par une', 'un relevé chaque matin', 'spécialités, et rien d\'autre'];
const TEXTES = [
  'Y compris les sites carrières que les agrégateurs laissent de côté. L\'offre d\'un assureur régional y figure comme celle d\'un grand groupe.',
  'La collecte tourne avant l\'ouverture. Une offre retirée par l\'employeur quitte Claim! le lendemain, pas dans trois semaines.',
  'Actuariat, data, IA, souscription. Le tri est fait à la collecte : vous n\'avez pas à le refaire à la main.',
];
// Le serveur de test répond sources_tracked: 23 (tests/serveur-test.cjs) : le premier
// chiffre doit être celui-là, preuve qu'il vient de l'API.
const CHIFFRES = ['23', '7 j/7', '4'];

async function ouvrir(format, theme) {
  const { ctx, page } = await aide.ouvrirPage(format, { theme });
  await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.oc .ctitle', { timeout: 20000 });
  await aide.attendre(page, 800);
  await page.evaluate(() => {
    const b = document.querySelector('#claim-consentement');
    if (b) b.remove();
  });
  return { ctx, page };
}

/** Mesure tout ce que le test asserte, dans la page. */
function mesurer() {
  const h2 = [...document.querySelectorAll('h2')].find((e) => e.textContent.trim() === 'Pourquoi Claim!');
  if (!h2) return null;
  const section = h2.closest('section');
  const norm = (t) => t.replace(/\s+/g, ' ').trim();

  /* Contraste WCAG : la couleur du texte contre le premier fond opaque
     rencontré en remontant. */
  const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const fond = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const c = rgb(getComputedStyle(e).backgroundColor);
      if (c.length === 3 || (c.length === 4 && c[3] > 0.9)) return c.slice(0, 3);
    }
    return [255, 255, 255];
  };
  const ratio = (el, couleur) => {
    const a = lum(rgb(couleur || getComputedStyle(el).color).slice(0, 3));
    const b = lum(fond(el));
    return +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2);
  };

  const tous = [section, ...section.querySelectorAll('*')];
  const cote = (cs, c) => parseFloat(cs['border' + c + 'Width']) > 0 && cs['border' + c + 'Style'] !== 'none';
  const cartes = tous.filter((e) => {
    const cs = getComputedStyle(e);
    const bordureComplete = ['Top', 'Right', 'Bottom', 'Left'].every((c) => cote(cs, c));
    const ombre = cs.boxShadow !== 'none';
    /* Depuis le 11/12/2026 le site n'a plus de coins arrondis : une tuile se
       reconnaît à un fond propre, différent de celui de son parent. */
    const fond = cs.backgroundColor;
    const fondParent = e.parentElement ? getComputedStyle(e.parentElement).backgroundColor : fond;
    const tuile = e !== section && fond !== 'rgba(0, 0, 0, 0)' && fond !== fondParent;
    return bordureComplete || ombre || tuile;
  }).map((e) => e.className || e.tagName);

  const pastilles = [...section.querySelectorAll('svg')].map((svg) => {
    const cs = getComputedStyle(svg.parentElement);
    const r = svg.parentElement.getBoundingClientRect();
    return {
      fond: cs.backgroundColor,
      bordure: cs.borderTopWidth,
      rayon: cs.borderTopLeftRadius,
      carre: Math.abs(r.width - r.height) < 2 && r.width <= 64,
    };
  });

  const h3 = [...section.querySelectorAll('h3')];
  const points = [...section.querySelectorAll('.pourquoi-chiffre')];
  const rects = points.map((p) => p.getBoundingClientRect());

  return {
    titresDansOrdre: [...section.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((e) => e.tagName),
    h3: h3.map((e) => norm(e.textContent)),
    paragraphes: points.map((p) => norm(p.querySelector('p:not(.pourquoi-n)').textContent)),
    chiffres: points.map((p) => norm(p.querySelector('.pourquoi-n').textContent)),
    cartes,
    pastilles,
    numerotation: {
      liste: section.querySelectorAll('ol, li').length,
      compteur: tous.some((e) => ['::before', '::after'].some((q) => /counter/.test(getComputedStyle(e, q).content))),
      chiffreEnTete: h3.some((e) => /^\s*\d/.test(e.textContent)),
    },
    colonnes: {
      nombre: points.length,
      hauts: rects.map((r) => Math.round(r.top)),
      largeurs: rects.map((r) => Math.round(r.width)),
      gauches: rects.map((r) => Math.round(r.left)),
    },
    deborde: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    contrastes: {
      h2: ratio(h2),
      sousTitre: ratio(section.querySelector('.tete p')),
      h3: Math.min(...h3.map((e) => ratio(e))),
      texte: Math.min(...points.map((p) => ratio(p.querySelector('p:not(.pourquoi-n)')))),
      chiffre: Math.min(...points.map((p) => ratio(p.querySelector('.pourquoi-n')))),
    },
    feuille: [...document.styleSheets].some((s) => /accueil-pourquoi\.css/.test(s.href || '')),
  };
}

for (const [nom, format] of [['bureau 1440 px', BUREAU], ['téléphone 390 px', PHONE]]) {
  for (const theme of ['jour', 'nuit']) {
    test(`Pourquoi Claim! — ${nom}, ${theme} : un encadré, trois tuiles chiffrées, lisible`, async () => {
      await aide.demarrerServeur();
      await aide.demarrerNavigateur();
      try {
        const { ctx, page } = await ouvrir(format, theme);
        try {
          const m = await page.evaluate(mesurer);
          assert.ok(m, 'la section « Pourquoi Claim! » est introuvable');
          assert.ok(m.feuille, 'assets/accueil-pourquoi.css n\'est pas chargée');

          /* Texte et hiérarchie : inchangés. */
          assert.deepEqual(m.titresDansOrdre, ['H2', 'H3', 'H3', 'H3']);
          assert.deepEqual(m.h3, TITRES);
          assert.deepEqual(m.paragraphes, TEXTES);

          /* Le chiffre des sources vient de l'API ; les deux autres sont du texte. */
          assert.deepEqual(m.chiffres, CHIFFRES);

          /* Un seul encadré et trois tuiles : rien d'autre en forme de carte. */
          assert.deepEqual(m.cartes, ['panneau', 'pourquoi-chiffre', 'pourquoi-chiffre', 'pourquoi-chiffre'],
            `éléments en forme de carte : ${JSON.stringify(m.cartes)}`);

          /* Aucune icône : le chiffre porte la tuile. */
          assert.equal(m.pastilles.length, 0, 'aucune icône attendue');

          /* Pas une séquence : aucune numérotation. */
          assert.deepEqual(m.numerotation, { liste: 0, compteur: false, chiffreEnTete: false });

          /* Mise en page. */
          assert.equal(m.deborde, false, 'la page déborde horizontalement');
          const c = m.colonnes;
          assert.equal(c.nombre, 3);
          if (format === BUREAU) {
            assert.equal(new Set(c.hauts).size, 1, `trois colonnes alignées en haut : ${c.hauts}`);
            assert.ok(Math.max(...c.largeurs) - Math.min(...c.largeurs) <= 2, `largeurs inégales : ${c.largeurs}`);
          } else {
            assert.equal(new Set(c.gauches).size, 1, `une seule colonne attendue : ${c.gauches}`);
            assert.ok(c.hauts[0] < c.hauts[1] && c.hauts[1] < c.hauts[2], 'tuiles empilées');
          }

          /* Contraste : 4,5:1 pour tout le texte, le grand chiffre compris. */
          for (const [cle, v] of Object.entries(m.contrastes)) {
            const seuil = 4.5;
            assert.ok(v >= seuil, `contraste « ${cle} » ${v}:1 sous ${seuil}:1 (${theme})`);
          }
        } finally {
          await ctx.close();
        }
      } finally {
        await aide.arreterNavigateur();
        await aide.arreterServeur();
      }
    });
  }
}
