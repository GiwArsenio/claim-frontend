/* Génère assets/og-image.png (1200 × 630) depuis tools/og-image/og-image.html,
   et les images de partage des offres, une par métier (CLAIM-71, 21/12/2026) :
   assets/partage-actuariat.png et assets/partage-data-ia.png, depuis
   tools/og-image/partage-metier.html.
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
  for (const [famille, fichier] of [['actuariat', 'partage-actuariat.png'], ['ia_data', 'partage-data-ia.png']]) {
    await p.goto('file://' + path.join(racine, 'tools/og-image/partage-metier.html') + '?famille=' + famille);
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(racine, 'assets', fichier) });
  }
  await b.close();
  console.log('assets/og-image.png, partage-actuariat.png et partage-data-ia.png régénérés');
})().catch((e) => { console.error(e.message); process.exit(1); });
