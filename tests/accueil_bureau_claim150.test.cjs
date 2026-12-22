/* CLAIM-150 (22/12/2026) — trois retouches de l'accueil sur ordinateur :
   bouton Rechercher en corail, bande « Je cherche un poste » sans marge
   parasite, « Qui est derrière Claim! » alignée sur « Questions fréquentes ».
   CLAIM-153 étend les deux derniers points au téléphone. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const aide = require('./aide-parcours.cjs');

async function lire(width, theme) {
  const tel = width <= 768;
  const { ctx, page } = await aide.ouvrirPage({ viewport: { width, height: 900 }, isMobile: tel, hasTouch: tel });
  await page.goto(`${aide.BASE}/index.html`, { waitUntil: 'domcontentloaded' });
  await aide.attendre(page, 1200);
  const m = await page.evaluate((t) => {
    document.documentElement.setAttribute('data-theme', t);
    const q = (s) => document.querySelector(s);
    const b = (s) => { const r = q(s).getBoundingClientRect(); return { x: r.x, y: r.y, l: r.width, h: r.height, droite: r.right, bas: r.bottom }; };
    const sonde = document.createElement('i');
    sonde.style.background = 'var(--corail-bouton)'; document.body.append(sonde);
    const corail = getComputedStyle(sonde).backgroundColor;
    sonde.style.background = 'var(--corail)';
    const trait = getComputedStyle(sonde).backgroundColor;
    const av = getComputedStyle(q('.qui-texte'), '::before');
    const pan = getComputedStyle(q('.qui-panneau'));
    return { corail, trait, bouton: getComputedStyle(q('.btn-srch')).backgroundColor, image: getComputedStyle(q('.btn-srch')).backgroundImage,
      barreVisible: q('.sbar').getClientRects().length > 0,
      margeNombre: getComputedStyle(q('.rg-nombre')).marginTop, bande: b('.rg-haut'),
      titre: b('#titre-qui'), avatar: b('.qui-avatar'), texte: b('.qui-texte'), faq: b('.faq'), titreFaq: b('#titre-faq'),
      interieur: q('.qui-panneau').getBoundingClientRect().right - parseFloat(pan.paddingRight) - parseFloat(pan.borderRightWidth),
      barre: { contenu: av.content, largeur: av.width, fond: av.backgroundColor }, debord: document.documentElement.scrollWidth - innerWidth };
  }, theme);
  if (process.env.CAPTURES_150) await page.screenshot({ path: `${process.env.CAPTURES_150}/accueil_${width}_${theme}.png`, fullPage: true });
  await ctx.close();
  return m;
}

test('CLAIM-150 — accueil sur ordinateur', async (t) => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    for (const [largeur, theme] of [[1440, 'jour'], [1440, 'nuit'], [1024, 'jour'], [821, 'jour']]) {
      await t.test(`${largeur} px, ${theme}`, async () => {
        const m = await lire(largeur, theme);
        assert.equal(m.bouton, m.corail, 'Rechercher en corail');
        assert.equal(m.image, 'none', 'plus de dégradé');
        assert.equal(m.margeNombre, '0px');
        if (largeur === 1440) assert.ok(m.bande.h < 100, `bande de ${m.bande.h} px (169 avant)`);
        assert.ok(Math.abs(m.texte.x - m.faq.x) < 1.5, `texte aligné sur la FAQ : ${m.texte.x} / ${m.faq.x}`);
        assert.ok(Math.abs(m.titre.x - m.titreFaq.x) < 1.5, 'titres alignés');
        assert.ok(Math.abs(m.texte.droite - m.interieur) < 1.5, 'plus de vide à droite');
        assert.ok(m.avatar.y >= m.titre.bas && m.avatar.droite < m.texte.x, 'pastille sous le titre, à gauche');
        assert.equal(m.barre.largeur, '3px');
        assert.equal(m.barre.fond, m.trait, 'trait du corail de la FAQ');
        assert.ok(m.debord <= 0, 'pas de défilement horizontal');
      });
    }
    /* CLAIM-153 : bande resserrée et trait corail aussi au téléphone, où
       titre, pastille et texte restent l'un sous l'autre. */
    for (const [largeur, theme] of [[390, 'jour'], [390, 'nuit'], [320, 'jour'], [768, 'jour']]) {
      await t.test(`${largeur} px, ${theme} : bande resserrée et trait corail`, async () => {
        const m = await lire(largeur, theme);
        if (largeur < 700) assert.equal(m.barreVisible, false, 'pas de barre de recherche au téléphone');
        assert.equal(m.margeNombre, '0px');
        if (largeur === 390) assert.ok(m.bande.h < 210, `bande de ${m.bande.h} px (281 avant)`);
        assert.equal(m.barre.largeur, '3px');
        assert.equal(m.barre.fond, m.trait);
        assert.ok(m.texte.y > m.titre.bas, 'texte sous le titre');
        assert.ok(m.debord <= 0, 'pas de défilement horizontal');
      });
    }
    /* CLAIM-152 : le même bouton, sur la page des offres. */
    for (const theme of ['jour', 'nuit']) {
      await t.test(`page des offres, ${theme} : Rechercher en corail, au repos et au survol`, async () => {
        const { ctx, page } = await aide.ouvrirPage({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });
        try {
          await page.goto(`${aide.BASE}/job-board.html`, { waitUntil: 'domcontentloaded' });
          await aide.attendre(page, 1000);
          const lireBouton = () => page.evaluate((th) => {
            document.documentElement.setAttribute('data-theme', th);
            const s = document.createElement('i'); document.body.append(s);
            const couleur = (v) => { s.style.background = `var(${v})`; return getComputedStyle(s).backgroundColor; };
            const k = getComputedStyle(document.querySelector('.btn-srch'));
            const res = { fond: k.backgroundColor, image: k.backgroundImage, repos: couleur('--corail-bouton'), survol: couleur('--corail-bouton-survol') };
            s.remove(); return res;
          }, theme);
          await lireBouton(); await aide.attendre(page, 300);
          const repos = await lireBouton();
          assert.equal(repos.fond, repos.repos);
          assert.equal(repos.image, 'none');
          if (process.env.CAPTURES_150) await page.screenshot({ path: `${process.env.CAPTURES_150}/offres_${theme}.png`, clip: { x: 0, y: 0, width: 1440, height: 420 } });
          await page.hover('.btn-srch'); await aide.attendre(page, 400);
          const survol = await lireBouton();
          assert.equal(survol.fond, survol.survol);
        } finally { await ctx.close(); }
      });
    }
  } finally { await aide.arreterNavigateur(); await aide.arreterServeur(); }
});
