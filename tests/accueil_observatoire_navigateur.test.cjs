/* CLAIM-180 — Accueil : section Observatoire (complète au bureau, courte au téléphone)
   et bandeau « Rechercher une entreprise » de « Qui recrute ? ». */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const aide = require('./aide-parcours.cjs');

const BUREAU = { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false };
const PHONE = { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true };

test.before(async () => { await aide.demarrerServeur(); await aide.demarrerNavigateur(); });
test.after(async () => { await aide.arreterNavigateur(); await aide.arreterServeur(); });

async function lire(format, theme) {
  const { ctx, page } = await aide.ouvrirPage(format, { theme });
  try {
    await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#qr-graphe:not([hidden])', { timeout: 20000 });
    return await page.evaluate(() => {
      const vus = (s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length);
      const boite = (e) => e.getBoundingClientRect();
      const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
      const lum = (c) => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
      const fond = (el) => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length === 3 || c[3] > 0.9) return c; } return [255, 255, 255]; };
      const contraste = (e) => { const a = lum(rgb(getComputedStyle(e).color)), b = lum(fond(e)); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
      const cadre = boite(document.querySelector('#qui-recrute .panneau')), bande = boite(document.querySelector('.qr-bande'));
      return {
        debord: document.documentElement.scrollWidth - innerWidth,
        ordre: [...document.querySelectorAll('main > section[id], main > section[aria-labelledby]')].map((s) => s.id || s.getAttribute('aria-labelledby')),
        boutons: vus('#observatoire .obs-btn').map((e) => ({ h: boite(e).height, href: e.getAttribute('href') })),
        textes: vus('#observatoire .obs-texte').length, chiffres: vus('#observatoire .obs-chiffres li').length,
        dossiers: vus('#observatoire .obs-dossier').map((e) => boite(e).height),
        titre: boite(document.querySelector('#titre-observatoire')).height / parseFloat(getComputedStyle(document.querySelector('#titre-observatoire')).lineHeight),
        lien: document.querySelector('.qr-bande-btn').getAttribute('href'), lienH: boite(document.querySelector('.qr-bande-btn')).height,
        nombre: document.querySelector('#qr-bande-texte').textContent, sous: document.querySelector('#qr-sous').textContent,
        colle: [bande.left - cadre.left, cadre.right - bande.right, cadre.bottom - bande.bottom].map(Math.abs),
        faibles: vus('.obs-corps b, .obs-corps strong, .obs-corps span, .obs-corps p, .obs-corps a, .qr-bande p, .qr-bande b, .qr-bande a')
          .map((e) => [e.className || e.tagName, Math.round(contraste(e) * 100) / 100]).filter(([, c]) => c < 4.5),
      };
    });
  } finally { await ctx.close(); }
}

for (const [nom, format] of [['bureau', BUREAU], ['téléphone', PHONE]]) for (const theme of ['jour', 'nuit']) {
  test(`${nom}, ${theme} : les deux accès sont complets et lisibles`, async () => {
    const v = await lire(format, theme);
    const court = nom !== 'bureau';
    assert.ok(v.debord <= 0, `débordement de ${v.debord} px`);
    assert.deepEqual(v.faibles, [], 'contraste');
    assert.equal(v.chiffres, 4);
    assert.equal(v.dossiers.length, 3);
    assert.ok(v.dossiers.every((h) => h >= 44));
    assert.equal(v.textes, court ? 0 : 3, 'textes des dossiers : au bureau seulement');
    assert.equal(v.boutons.length, 1, 'un seul bouton visible');
    assert.equal(v.boutons[0].href, '/observatoire');
    assert.ok(v.boutons[0].h >= 44 && v.lienH >= 44);
    assert.ok(v.titre < 1.5, 'le titre tient sur une ligne');
    assert.equal(v.lien, '/claim-entreprises.html');
    assert.equal(v.nombre.match(/les (\S+) qui/)[1], v.sous.match(/chez (\S+)/)[1], 'même nombre que le titre');
    assert.ok(v.colle.every((d) => d <= 1.5), `bandeau décollé du cadre : ${v.colle}`);
    const o = v.ordre.indexOf('observatoire');
    assert.equal(v.ordre[o - 1], 'nouvelles-offres');
    assert.equal(v.ordre[o + 1], 'carte-france');
    // « Qui est derrière Claim! ? » précède les questions fréquentes (CLAIM-209, 01/01/2027).
    assert.equal(v.ordre[v.ordre.indexOf('titre-qui') + 1], 'faq');
  });
}
