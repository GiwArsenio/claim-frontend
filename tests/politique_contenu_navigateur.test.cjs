'use strict';
// CLAIM-135 : la politique de contenu est BLOQUANTE. Deux risques, deux tests :
//  1. elle bloque quelque chose dont le site a besoin (logo, API, mesure) ;
//  2. elle ne bloque pas une adresse imprévue.
// Le navigateur applique la politique avant toute requête : une adresse refusée
// déclenche « securitypolicyviolation » même si le réseau est coupé.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { bloquerMesure } = require('./aide-mesure.cjs');
const fixture = require('./serveur-test.cjs');

const TYPES = { '.css': 'text/css', '.js': 'application/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };

async function ouvrir(action) {
  await new Promise((r) => fixture.serveur.listen(0, '127.0.0.1', r));
  const api = `http://127.0.0.1:${fixture.serveur.address().port}/api/v1`;
  const { default: worker } = await import('../src/index.js');
  const env = { API_URL: api, SITE_URL: 'https://claimyourjob.com/fr', ASSETS: { fetch: async (req) => {
    const p = decodeURIComponent(new URL(req.url).pathname);
    const fichier = '.' + p;
    const existe = fs.existsSync(fichier) && fs.statSync(fichier).isFile();
    const ext = (p.match(/\.[a-z0-9]+$/) || [''])[0];
    return new Response(existe ? fs.readFileSync(fichier) : 'absent', { status: existe ? 200 : 404, headers: { 'content-type': TYPES[ext] || 'text/html' } });
  } } };
  let navigateur;
  try {
    navigateur = await chromium.launch();
    const contexte = await navigateur.newContext();
    // Tout ce qui est externe est coupé ; la politique, elle, s'applique avant.
    await contexte.route('**/*', (route) => route.abort());
    await bloquerMesure(contexte);
    await contexte.route('https://claimyourjob.com/**', async (route) => {
      const r = await worker.fetch(new Request(route.request().url()), env);
      await route.fulfill({ status: r.status, headers: Object.fromEntries(r.headers), body: Buffer.from(await r.arrayBuffer()) });
    });
    await contexte.route('https://claim-api-production-06b3.up.railway.app/**', async (route) => {
      const u = new URL(route.request().url());
      const r = await fetch(api + u.pathname.replace('/api/v1', '') + u.search);
      await route.fulfill({ status: r.status, contentType: 'application/json', body: await r.text() });
    });
    const page = await contexte.newPage();
    await page.addInitScript(() => {
      window.__refus = [];
      document.addEventListener('securitypolicyviolation', (e) => window.__refus.push(`${e.effectiveDirective} ${e.blockedURI}`));
    });
    await action(page);
  } finally {
    if (navigateur) await navigateur.close();
    await new Promise((r) => fixture.serveur.close(r));
  }
}

const essayer = (page, adresses) => page.evaluate(async (liste) => {
  window.__refus = [];
  await Promise.all(liste.map(([genre, url]) => new Promise((fin) => {
    if (genre === 'connect') { fetch(url, { mode: 'no-cors' }).then(fin, fin); return; }
    const el = document.createElement(genre === 'script' ? 'script' : genre === 'frame' ? 'iframe' : 'img');
    el.onload = el.onerror = fin;
    el.src = url;
    if (genre === 'img') return;
    document.head.appendChild(el);
    if (genre === 'frame') setTimeout(fin, 500);
  })));
  await new Promise((r) => setTimeout(r, 200));
  return window.__refus;
}, adresses);

test('la politique laisse passer le site et bloque le reste', async () => {
  await ouvrir(async (page) => {
    const pages = ['', 'job-board.html', 'entreprises', 'observatoire', 'a-propos.html', 'cgu.html', 'confidentialite.html', 'contact.html', 'mentions-legales.html', 'stage-actuariat', 'job-board.html?page=2', 'adresse-inexistante'];
    for (const p of pages) {
      await page.goto('https://claimyourjob.com/fr/' + p, { waitUntil: 'load' });
      await page.waitForTimeout(300);
      assert.deepEqual(await page.evaluate(() => window.__refus), [], `/fr/${p} : rien de bloqué`);
    }
    await page.goto('https://claimyourjob.com/fr/job-board.html');
    const carte = page.locator('#feed .jc, #feed .oc').first();
    await carte.waitFor();
    await carte.click();
    await page.waitForURL(/\/fr\/offre\//);
    await page.waitForTimeout(300);
    assert.deepEqual(await page.evaluate(() => window.__refus), [], 'fiche ouverte depuis la liste');
    await page.reload();
    await page.waitForTimeout(300);
    assert.deepEqual(await page.evaluate(() => window.__refus), [], "fiche ouverte par son adresse");

    // Services attendus, y compris ceux que les tests n'appellent jamais pour de bon.
    assert.deepEqual(await essayer(page, [
      ['script', 'https://www.googletagmanager.com/gtag/js?id=X'],
      ['script', 'https://www.clarity.ms/tag/x'],
      ['script', 'https://scripts.clarity.ms/0.8/clarity.js'],
      ['script', 'https://static.cloudflareinsights.com/beacon.min.js'],
      ['connect', 'https://region1.google-analytics.com/g/collect'],
      ['connect', 'https://region1.analytics.google.com/g/collect'],
      ['connect', 'https://analytics.google.com/g/collect'],
      ['connect', 'https://k.clarity.ms/collect'],
      ['connect', 'https://claimyourjob.com/cdn-cgi/rum'],
      ['connect', 'https://claim-api-production-06b3.up.railway.app/api/v1/jobs'],
      ['img', 'https://logos.hunter.io/axa.fr'],
      ['img', 'https://www.google.com/s2/favicons?domain=axa.fr'],
      ['img', 'https://t1.gstatic.com/faviconV2'],
      ['img', 'https://www.mutuelledesmotards.fr/logo.svg'],
      ['img', 'https://c.clarity.ms/c.gif'],
    ]), [], 'aucun service attendu bloqué');

    const refus = await essayer(page, [
      ['script', 'https://exemple.invalid/x.js'], ['connect', 'https://exemple.invalid/vol'],
      ['img', 'https://exemple.invalid/x.png'], ['frame', 'https://exemple.invalid/'],
    ]);
    for (const d of ['script-src', 'connect-src', 'img-src', 'frame-src']) {
      assert.ok(refus.some((r) => r.startsWith(d)), `${d} : adresse imprévue bloquée (${refus.join(', ')})`);
    }
  });
});
