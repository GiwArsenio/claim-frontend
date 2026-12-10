/* Génère assets/og-image.png (1200 × 630) depuis tools/og-image/og-image.html.
   Usage : node tools/generer-og-image.cjs
   Le fichier est une image fixe : on la régénère quand le design change, pas à
   chaque collecte (elle ne contient volontairement aucun chiffre du jour). */
'use strict';
const path = require('node:path');
const { chromium } = require('playwright');
const { bloquerMesure } = require('../tests/aide-mesure.cjs');
(async () => {
  const racine = path.join(__dirname, '..');
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await bloquerMesure(p);
  await p.goto('file://' + path.join(racine, 'tools/og-image/og-image.html'));
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.join(racine, 'assets/og-image.png') });
  await b.close();
  console.log('assets/og-image.png régénéré');
})().catch((e) => { console.error(e.message); process.exit(1); });
