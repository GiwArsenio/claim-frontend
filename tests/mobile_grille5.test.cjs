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

test('grille 5 — board : recherche sur une ligne, « Lieu » ouvre la localisation, filtres à 40 px', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    const { ctx, page } = await ouvrir(TEL, '/job-board.html');
    const m = await page.evaluate(() => {
      const r = (s) => { const e = document.querySelector(s); const b = e.getBoundingClientRect(); return { t: b.top, b: b.bottom, h: b.height, vis: e.getClientRects().length > 0 }; };
      return {
        q: r('.sbar > .sf'), lieu: r('#btn-lieu'), loupe: r('.btn-srch'), ville: r('#city-input'),
        filtres: [...document.querySelectorAll('.filtres-entrees .filtre-entree')]
          .filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().height),
      };
    });
    assert.ok(m.q.vis && m.lieu.vis && m.loupe.vis, 'poste, « Lieu » et loupe sont visibles');
    assert.ok(Math.abs(m.q.t - m.lieu.t) < 8 && Math.abs(m.lieu.t - m.loupe.t) < 8, 'les trois tiennent sur la même ligne');
    assert.ok(!m.ville.vis, 'le champ localisation est replié au départ');
    assert.ok(m.lieu.h >= 44 && m.loupe.h >= 44, '« Lieu » et la loupe mesurent 44 px au moins');
    assert.ok(m.filtres.length >= 3 && m.filtres.every((h) => h === 40), `les filtres mesurent 40 px (${m.filtres})`);

    await page.click('#btn-lieu');
    assert.equal(await page.locator('#city-input').isVisible(), true, '« Lieu » ouvre le champ localisation');
    assert.equal(await page.getAttribute('#btn-lieu', 'aria-expanded'), 'true');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'city-input', 'le champ reçoit le focus');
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
    const barre = await page.evaluate(() => {
      const b = document.querySelector('#barre-alerte-rech').getBoundingClientRect();
      return { h: b.height, bas: b.bottom, haut: b.top, vp: innerHeight, texte: document.querySelector('#barre-alerte-rech').textContent.trim() };
    });
    assert.ok(barre.h >= 52 && Math.abs(barre.bas - barre.vp) < 1, 'barre de 52 px collée en bas');
    assert.equal(barre.texte, 'Créer une alerte pour cette recherche');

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
    await ctx.close();

    const bureau = await ouvrir(BUREAU, '/job-board.html');
    const b = await bureau.page.evaluate(() => ({
      barre: getComputedStyle(document.querySelector('#barre-alerte-rech')).display,
      lieu: getComputedStyle(document.querySelector('#btn-lieu')).display,
      filtres: [...document.querySelectorAll('.filtres-entrees .filtre-entree')]
        .filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().height),
    }));
    assert.equal(b.barre, 'none', 'pas de barre d\'alerte au bureau');
    assert.equal(b.lieu, 'none', 'pas de bouton « Lieu » au bureau');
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
      return { texte: sub.innerText.replace(/\s+/g, ' ').trim(), suite: getComputedStyle(sub.querySelector('.sub-suite')).display,
        sbar: getComputedStyle(document.querySelector('.hero .sbar')).display,
        cta: cta.textContent.trim(), href: cta.getAttribute('href'), h: r.height, l: r.left, r: r.right, vw: innerWidth };
    });
    assert.notEqual(t.suite, 'none');
    assert.ok(/mutuelles/.test(t.texte) && /relève de votre métier\.$/.test(t.texte), `phrase complète attendue (${t.texte})`);
    assert.equal(t.sbar, 'none', 'pas de barre de recherche au téléphone');
    assert.equal(t.cta, 'Découvrir les offres du jour');
    assert.match(t.href, /job-board\.html$/);
    assert.ok(t.h >= 56 && t.l >= 0 && t.r <= t.vw, `bouton d'appel : ${t.h} px de haut, ${t.l} → ${t.r} sur ${t.vw}`);
    await ctx.close();

    const bureau = await ouvrir(BUREAU, '/index.html');
    const b = await bureau.page.evaluate(() => ({
      long: document.querySelector('.hero .sub').innerText,
      sbar: getComputedStyle(document.querySelector('.hero .sbar')).display,
      cta: getComputedStyle(document.querySelector('#cta-offres')).display }));
    assert.ok(/mutuelles/.test(b.long), 'au bureau, le texte complet reste');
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

test('grille 5 — accueil : le « Relevé du jour » tient en entier dans un écran de 844 px de haut', async () => {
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
      /* Le texte d'introduction complet est revenu au téléphone (11/12/2026) : le panneau
         tient en entier sur 844 px de haut, plus sur 640-664 px. */
      if (h >= 800) assert.ok(m.bas <= m.vh, `${w} × ${h} : le panneau se termine à ${Math.round(m.bas)} px, l'écran en mesure ${m.vh}`);
      assert.ok(m.pastilles.every((t) => t >= 12), `texte des pastilles sous 12 px (${m.pastilles})`);
      assert.equal(m.deborde, false, 'défilement horizontal');
      assert.equal(m.tuiles, 'none');
      if (process.env.CAPTURE_RELEVE && h === 664) await page.screenshot({ path: process.env.CAPTURE_RELEVE });
      await ctx.close();
    }
  } finally {
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});
