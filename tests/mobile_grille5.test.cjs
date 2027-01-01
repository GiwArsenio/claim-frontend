/* ─────────────────────────────────────────────────────────────────────────────
   GRILLE 5 — LE SITE AU TÉLÉPHONE (CLAIM-112, décidé le 10/12/2026)

   Au téléphone (390 px) :
     1. le bandeau cookies tient en une version courte (moins de 160 px) ;
     2. la recherche du board tient sur UNE ligne (poste, « Lieu », loupe) ;
        « Lieu » ouvre le champ de localisation ;
     3. l'accueil n'a plus qu'une phrase d'introduction ;
     4. une barre fixe de 52 px propose de créer une alerte, ouvre la même
        modale que la cloche d'une offre avec les critères de la recherche,
        et ne recouvre aucune carte (la liste s'arrête au-dessus) ;
     5. les boutons de filtre mesurent 40 px.
   Au bureau, rien de cela n'apparaît et les boutons de filtre gardent 30 px.
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const aide = require('./aide-parcours.cjs');

const TEL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const BUREAU = { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false };

async function ouvrir(format, url, { garderBandeau = false } = {}) {
  const { ctx, page } = await aide.ouvrirPage(format);
  await page.goto(aide.BASE + url, { waitUntil: 'domcontentloaded' });
  await aide.attendre(page, 1500);
  if (!garderBandeau) {
    await page.evaluate(() => { const b = document.querySelector('#claim-consentement'); if (b) b.remove(); });
  }
  return { ctx, page };
}

test('grille 5 — bandeau cookies : version courte au téléphone, texte complet au bureau', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    for (const url of ['/index.html', '/job-board.html']) {
      const { ctx, page } = await ouvrir(TEL, url, { garderBandeau: true });
      const m = await page.evaluate(() => {
        const b = document.querySelector('#claim-consentement');
        const vis = (s) => { const e = b.querySelector(s); return !!e && e.getClientRects().length > 0; };
        return { h: b.getBoundingClientRect().height, court: vis('.consent-court'), long: vis('.consent-long') };
      });
      assert.ok(m.court && !m.long, `${url} : le texte court doit seul s'afficher au téléphone`);
      assert.ok(m.h < 160, `${url} : le bandeau mesure ${m.h} px, il en faut moins de 160`);
      await ctx.close();
    }
    const { ctx, page } = await ouvrir(BUREAU, '/job-board.html', { garderBandeau: true });
    const bureau = await page.evaluate(() => {
      const b = document.querySelector('#claim-consentement');
      const vis = (s) => b.querySelector(s).getClientRects().length > 0;
      return { court: vis('.consent-court'), long: vis('.consent-long') };
    });
    assert.ok(bureau.long && !bureau.court, 'au bureau, le texte complet reste affiché');
    await ctx.close();
  } finally {
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});

test('grille 5 — board : recherche sur une ligne (deux champs côte à côte, validation au clavier), filtres à 40 px, pas de « Relevé du jour »', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    const { ctx, page } = await ouvrir(TEL, '/job-board.html');
    const m = await page.evaluate(() => {
      const r = (s) => { const e = document.querySelector(s); const b = e ? e.getBoundingClientRect() : null; return b ? { t: b.top, b: b.bottom, h: b.height, vis: e.getClientRects().length > 0 } : null; };
      const btn = document.querySelector('.btn-srch');
      return {
        q: r('.sbar > .sf'), ville: r('#city-input'), btn: r('.btn-srch'), barre: r('.sbar'),
        indices: ['q-input', 'city-input'].map((i) => document.getElementById(i).getAttribute('enterkeyhint')),
        texte: btn.textContent.trim(), lieuBouton: !!document.querySelector('#btn-lieu'),
        releve: !!document.querySelector('#pl-releve'),
        filtres: [...document.querySelectorAll('.filtres-entrees .filtre-entree')]
          .filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().height),
      };
    });
    /* Depuis le 12/12/2026 (choix du propriétaire) : deux champs côte à côte, sans bouton. */
    assert.ok(m.q.vis && m.ville.vis, 'mots-clés et localisation sont visibles');
    assert.ok(!m.btn.vis, 'plus de bouton « Rechercher » sur téléphone');
    assert.ok(m.ville.t < m.q.b && m.ville.b > m.q.t, 'la localisation est à côté des mots-clés');
    assert.ok(m.q.h >= 44 && m.barre.h <= 64, `la barre tient sur une ligne (${m.barre.h})`);
    assert.deepEqual(m.indices, ['search', 'search'], 'le clavier propose « Rechercher »');
    assert.equal(m.texte, 'Rechercher');
    assert.equal(m.lieuBouton, false, 'plus de bouton « Lieu »');
    assert.equal(m.releve, false, 'plus de ligne « Relevé du jour » au-dessus de la liste');
    assert.ok(m.filtres.length >= 3 && m.filtres.every((h) => h === 40), `les filtres mesurent 40 px (${m.filtres})`);
    await ctx.close();
  } finally {
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});

test('grille 5 — board : la barre fixe ouvre la modale d\'alerte et ne recouvre aucune carte', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    const { ctx, page } = await ouvrir(TEL, '/job-board.html');
    await page.fill('#q-input', 'actuaire');
    /* Le bouton n'apparaît qu'une fois la barre de recherche montée dans
       l'en-tête, et disparaît quand elle redescend (14/12/2026). */
    const defiler = (y) => page.evaluate(async (y) => {
      document.querySelector('.pl').scrollTop = y;
      await new Promise((r) => setTimeout(r, 250));
      return { collee: document.body.classList.contains('barre-collee'),
        affiche: getComputedStyle(document.querySelector('#barre-alerte-rech')).display !== 'none' };
    }, y);
    assert.deepEqual(await defiler(0), { collee: false, affiche: false }, 'en haut de la liste : pas de bouton alerte');
    assert.deepEqual(await defiler(200), { collee: true, affiche: true }, 'barre dans l\'en-tête : bouton alerte visible');
    assert.deepEqual(await defiler(0), { collee: false, affiche: false }, 'barre redescendue : bouton alerte masqué');
    await defiler(200);
    const barre = await page.evaluate(() => {
      const b = document.querySelector('#barre-alerte-rech').getBoundingClientRect();
      return { h: b.height, bas: b.bottom, haut: b.top, vp: innerHeight, texte: document.querySelector('#barre-alerte-rech').textContent.trim() };
    });
    assert.ok(barre.h >= 60 && barre.vp - barre.bas >= 8 && barre.vp - barre.bas <= 24, `pastille flottante près du bas (${barre.h} px de haut, ${barre.vp - barre.bas} px du bas)`);
    assert.equal(barre.texte, 'Ne ratez aucune offreCréez une alerte pour cette recherche');
    assert.ok(await page.evaluate(() => document.querySelector('#barre-alerte-rech .alerte-rond svg').getBoundingClientRect().width >= 28), 'la cloche mesure 28 px');

    // Au bas de la liste, le dernier élément se termine au-dessus de la barre.
    const finListe = await page.evaluate(async () => {
      const liste = document.querySelector('.pl');
      liste.scrollTop = liste.scrollHeight;
      await new Promise((r) => setTimeout(r, 200));
      const dernier = document.querySelector('#ft');
      return { bas: dernier.getBoundingClientRect().bottom, haut: document.querySelector('#barre-alerte-rech').getBoundingClientRect().top };
    });
    assert.ok(finListe.bas <= finListe.haut + 1, `le bas de la liste (${finListe.bas}) passe sous la barre (${finListe.haut})`);

    await page.click('#barre-alerte-rech');
    assert.equal(await page.locator('#voile-alerte').isVisible(), true, 'la modale d\'alerte s\'ouvre');
    const criteres = await page.$$eval('#chips-alerte .chip-alerte:not(.chip-ajout-alerte)', (n) => n.map((c) => c.textContent.replace('✕', '').trim()));
    assert.deepEqual(criteres, ['actuaire'], 'le critère est celui de la recherche en cours');
    /* Bas de page réduit : © et crédit Hunter.io visibles, « Fait avec… » retiré. */
    const pied = await page.evaluate(() => {
      const t = [...document.querySelectorAll('#ft .ft-copy > span')].filter((e) => e.getClientRects().length).map((e) => e.textContent.trim()).join(' ');
      return { t, fond: getComputedStyle(document.querySelector('#barre-alerte-rech')).backgroundColor };
    });
    assert.ok(/© 2026 Claim your job/.test(pied.t) && /Hunter\.io/.test(pied.t) && !/Fait avec/.test(pied.t), `bas de page : ${pied.t}`);
    assert.equal(pied.fond, 'rgb(176, 60, 23)', 'la barre d\'alerte est en corail');
    await ctx.close();

    const bureau = await ouvrir(BUREAU, '/job-board.html');
    const b = await bureau.page.evaluate(() => ({
      barre: getComputedStyle(document.querySelector('#barre-alerte-rech')).display,
      filtres: [...document.querySelectorAll('.filtres-entrees .filtre-entree')]
        .filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().height),
    }));
    assert.equal(b.barre, 'none', 'pas de barre d\'alerte au bureau');
    assert.ok(await bureau.page.evaluate(() => /Fait avec/.test([...document.querySelectorAll('#ft .ft-copy > span')].filter((e) => e.getClientRects().length).map((e) => e.textContent).join(' '))), 'au bureau, la mention « Fait avec » reste');
    assert.ok(b.filtres.every((h) => h === 30), `les filtres gardent 30 px au bureau (${b.filtres})`);
    await bureau.ctx.close();
  } finally {
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});

test('grille 5 — accueil : phrase d\'introduction courte et bouton d\'appel au téléphone, barre de recherche au bureau', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    const { ctx, page } = await ouvrir(TEL, '/index.html');
    const t = await page.evaluate(() => {
      const sub = document.querySelector('.hero .sub');
      const cta = document.querySelector('#cta-offres');
      const r = cta.getBoundingClientRect();
      return { texte: sub.innerText.replace(/\s+/g, ' ').trim(), suite: 'block',
        sbar: getComputedStyle(document.querySelector('.hero .sbar')).display,
        cta: cta.textContent.trim(), href: cta.getAttribute('href'), h: r.height, l: r.left, r: r.right, vw: innerWidth };
    });
    assert.ok(/sources, un seul onglet\. Créé par un actuaire, Claim! fait chaque matin le tour des employeurs en France\.$/.test(t.texte), `phrase complète attendue (${t.texte})`);
    assert.equal(t.sbar, 'none', 'pas de barre de recherche au téléphone');
    assert.equal(t.cta, 'Découvrez les offres du jour');
    assert.match(t.href, /job-board\.html$/);
    assert.ok(t.h >= 56 && t.l >= 0 && t.r <= t.vw, `bouton d'appel : ${t.h} px de haut, ${t.l} → ${t.r} sur ${t.vw}`);
    await ctx.close();

    /* CLAIM-208 : le bouton tient sur une ligne sur un petit téléphone. */
    const petit = await ouvrir({ ...TEL, viewport: { width: 360, height: 740 } }, '/index.html');
    const lignes = await petit.page.evaluate(() => {
      const r = document.createRange(); r.selectNodeContents(document.querySelector('#cta-offres span'));
      return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size;
    });
    assert.equal(lignes, 1, 'bouton d\'appel sur une ligne à 360 px');
    await petit.ctx.close();

    const bureau = await ouvrir(BUREAU, '/index.html');
    const b = await bureau.page.evaluate(() => ({
      long: document.querySelector('.hero .sub').innerText,
      sbar: getComputedStyle(document.querySelector('.hero .sbar')).display,
      cta: getComputedStyle(document.querySelector('#cta-offres')).display }));
    assert.ok(/le tour des employeurs en France/.test(b.long), 'au bureau, le texte complet reste');
    assert.notEqual(b.sbar, 'none', 'au bureau, la barre de recherche reste');
    assert.equal(b.cta, 'none', 'pas de bouton d\'appel au bureau');
    await bureau.ctx.close();

    // Le bouton mène bien à la page des offres.
    const nav = await ouvrir(TEL, '/index.html');
    await nav.page.click('#cta-offres');
    await aide.attendre(nav.page, 800);
    assert.match(new URL(nav.page.url()).pathname, /job-board\.html$/);
    await nav.ctx.close();
  } finally {
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});

test('grille 5 — accueil : le « Relevé du jour » garde ses dimensions initiales, sans débordement', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    for (const [w, h] of [[390, 664], [360, 640], [390, 844]]) {
      const { ctx, page } = await ouvrir({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true }, '/index.html');
      const m = await page.evaluate(() => {
        const b = document.querySelector('.releve').getBoundingClientRect();
        const pastilles = [...document.querySelectorAll('.releve-pastilles li')].map((e) => parseFloat(getComputedStyle(e).fontSize));
        return { bas: b.bottom, vh: innerHeight, pastilles, deborde: document.documentElement.scrollWidth > innerWidth + 1,
                 tuiles: getComputedStyle(document.querySelector('.releve-tuiles')).display };
      });
      /* Le panneau a retrouvé ses dimensions d'origine (12/12/2026) : il n'a pas à tenir
         dans le premier écran, mais il ne doit rien déborder ni écraser. */
      assert.ok(m.pastilles.every((t) => t >= 12), `texte des pastilles sous 12 px (${m.pastilles})`);
      assert.equal(m.deborde, false, 'défilement horizontal');
      assert.notEqual(m.tuiles, 'none', 'les deux tuiles sont visibles');
      if (process.env.CAPTURE_RELEVE && h === 664) await page.screenshot({ path: process.env.CAPTURE_RELEVE });
      await ctx.close();
    }
  } finally {
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});
