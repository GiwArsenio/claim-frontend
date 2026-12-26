/* CLAIM-181 — Haut de l'accueil : fond « Plan bleu ». Le texte reste lisible dans les deux
   thèmes, les courbes ne passent jamais derrière lui, et le fond est uni au téléphone. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const aide = require('./aide-parcours.cjs');

test.before(async () => { await aide.demarrerServeur(); await aide.demarrerNavigateur(); });
test.after(async () => { await aide.arreterNavigateur(); await aide.arreterServeur(); });

/* Abscisse de la courbe corail (premier tracé du dessin) à une hauteur donnée, en part du bloc. */
const trace = fs.readFileSync(path.join(__dirname, '..', 'assets', 'accueil-plan-bleu.svg'), 'utf8')
  .match(/d="M([^"V]+)V600H0Z"/)[1].split('L').map((p) => p.split(' ').map(Number));
const courbe = (part) => trace.find(([, y]) => y <= part * 600)[0];

async function lire(largeur, theme) {
  const mobile = largeur < 768;
  const { ctx, page } = await aide.ouvrirPage({ viewport: { width: largeur, height: 900 }, isMobile: mobile, hasTouch: mobile }, { theme });
  try {
    const motif = largeur >= 1280 ? page.waitForResponse((r) => r.url().includes('accueil-plan-bleu.svg'), { timeout: 20000 }) : null;
    await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    const statut = motif ? (await motif).status() : null;
    const v = await page.evaluate(() => {
      const rgb = (c) => c.match(/[\d.]+/g).map(Number);
      const lum = (c) => { const f = c.slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
      const hero = document.querySelector('.hero');
      const fond = lum(rgb(getComputedStyle(hero).backgroundColor));
      const contraste = (s) => { const l = lum(rgb(getComputedStyle(hero.querySelector(s)).color)); return (Math.max(l, fond) + 0.05) / (Math.min(l, fond) + 0.05); };
      const existe = (p) => getComputedStyle(hero, p).content !== 'none';
      return {
        contrastes: ['h1', 'h1 em', '.sub', '.sub strong'].map((s) => [s, contraste(s)]),
        courbes: existe('::before'), quadrillage: existe('::after'),
        depart: existe('::before') ? parseFloat(getComputedStyle(hero, '::before').left) : null,
        /* Chaque ligne de texte : son bord droit, et sa hauteur en part du bloc. */
        lignes: ['h1', '.sub'].flatMap((s) => {
          const r = document.createRange(); r.selectNodeContents(hero.querySelector(s));
          const b = hero.getBoundingClientRect(), haut = b.height - parseFloat(getComputedStyle(hero).borderBottomWidth);
          return [...r.getClientRects()].map((l) => ({ droite: l.right, bas: (l.bottom - b.top) / haut }));
        }),
        debord: document.documentElement.scrollWidth - innerWidth,
      };
    });
    return { ...v, statut };
  } finally { await ctx.close(); }
}

for (const theme of ['jour', 'nuit']) for (const largeur of [360, 820, 1024, 1280, 1440, 1920]) {
  test(`${largeur} px, ${theme}`, async () => {
    const v = await lire(largeur, theme);
    assert.ok(v.debord <= 0, `débordement de ${v.debord} px`);
    for (const [s, c] of v.contrastes) assert.ok(c >= 4.5, `${s} : contraste ${c.toFixed(2)}`);
    assert.equal(v.quadrillage, largeur > 900, 'quadrillage : au bureau seulement');
    assert.equal(v.courbes, largeur >= 1280, 'courbes : à partir de 1280 px');
    if (v.courbes) {
      assert.equal(v.statut, 200, 'le dessin des courbes est servi');
      for (const l of v.lignes) {
        const libre = v.depart + courbe(l.bas) - l.droite;
        assert.ok(libre >= 24, `texte à ${Math.round(libre)} px de la courbe corail (24 px au moins)`);
      }
    }
  });
}
