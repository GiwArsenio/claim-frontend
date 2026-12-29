#!/usr/bin/env node
/* Images des e-mails d'alerte (CLAIM-202) : assets/email/.
 *
 * Les cartes des e-mails reprennent celles de la page des offres. Gmail n'affiche pas le SVG et
 * ne sait pas cadrer un logo dans un carré : on fabrique donc, une fois, des PNG prêts à poser.
 *   - icones/<nom>.png : les icônes de la ligne d'infos (assets/icones.js), 14 px affichés ;
 *   - logos/<cle>.png  : la vignette de l'employeur telle que la dessine .clogo, 38 px affichés ;
 *   - logos.json       : employeur → vignette. claim-api en porte une copie (config/logos_email.json).
 * Tout est au triple de la taille affichée. À relancer après un changement de logo :
 *   node tools/images-email.cjs            (accès à Google et Hunter nécessaire)
 * Une vignette impossible à charger est signalée et laissée de côté : l'e-mail montre les initiales.
 * Ne pas renommer un fichier : les e-mails déjà reçus l'appellent. */
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const E = require('../assets/companies-data.js');
const { bloquerMesure } = require('../tests/aide-mesure.cjs');
const ICONES = require('../assets/icones.js').ICONES;

const RACINE = path.join(__dirname, '..');
const SORTIE = path.join(RACINE, 'assets', 'email');
const NOMS_ICONES = ['map-pin', 'briefcase', 'signal', 'euro', 'home', 'gift'];
const cle = (v) => String(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

function adresse(url) {
  if (!url.startsWith('/')) return url;
  const type = url.endsWith('.svg') ? 'image/svg+xml' : 'image/png';
  return `data:${type};base64,${fs.readFileSync(path.join(RACINE, url)).toString('base64')}`;
}

(async () => {
  fs.mkdirSync(path.join(SORTIE, 'logos'), { recursive: true });
  fs.mkdirSync(path.join(SORTIE, 'icones'), { recursive: true });
  const nav = await chromium.launch();
  const page = await nav.newPage({ viewport: { width: 200, height: 200 }, deviceScaleFactor: 3 });
  await bloquerMesure(page);
  const photo = async (html, fichier, transparent) => {
    await page.setContent(`<style>body{margin:0}</style>${html}`);
    await page.locator('#x').screenshot({ path: path.join(SORTIE, fichier), omitBackground: transparent });
  };

  for (const nom of NOMS_ICONES) {
    await photo(`<div id="x" style="width:14px;height:14px;line-height:0;color:#65747c">${ICONES.icone(nom, { taille: 14 })}</div>`,
      `icones/${nom}.png`, true);
  }

  const parCible = new Map();
  const logos = {};
  const rates = [];
  const slugs = [...Object.keys(E.DOMAINES), ...Object.keys(E.ALIAS_LOGOS)];
  for (const slug of slugs) {
    const url = E.logoEntreprise(slug);
    if (!url) continue;
    if (!parCible.has(url)) {
      const nom = `${cle(slug)}.png`;
      const fond = E.logoSurFondSombre(slug) ? '#0b1c2c' : '#f5f8f9';
      await page.setContent(`<style>body{margin:0}</style><div id="x" style="position:relative;width:38px;height:38px;background:${fond}">`
        + `<img src="${adresse(url)}" style="position:absolute;inset:0;box-sizing:border-box;width:100%;height:100%;object-fit:contain;padding:3px"></div>`);
      const large = await page.evaluate(async () => {
        const i = document.querySelector('img');
        try { await i.decode(); } catch (e) { return 0; }
        return i.naturalWidth;
      });
      if (large) await page.locator('#x').screenshot({ path: path.join(SORTIE, 'logos', nom) });
      else rates.push(`${slug} (${url})`);
      parCible.set(url, large ? nom : null);
    }
    if (parCible.get(url)) logos[cle(slug)] = parCible.get(url);
  }
  await nav.close();
  const trie = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
  fs.writeFileSync(path.join(SORTIE, 'logos.json'), `${JSON.stringify(trie(logos), null, 1)}\n`);
  console.log(`${new Set(Object.values(logos)).size} vignettes, ${Object.keys(logos).length} écritures, ${NOMS_ICONES.length} icônes`);
  if (rates.length) console.log(`Sans vignette :\n  ${rates.join('\n  ')}`);
})();
