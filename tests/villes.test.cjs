/* ─────────────────────────────────────────────────────────────────────────────
   « PARTOUT EN FRANCE » : PARIS, ÎLE-DE-FRANCE HORS PARIS, AUTRES RÉGIONS
   (CLAIM-158, décision du propriétaire du 24/12/2026 sur illustrations)

   Tout vient de /stats/lieux. Le nombre écrit sur une ligne est celui de la
   liste qu'elle ouvre. Sans réponse de l'API, la section reste cachée.
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const aide = require('./aide-parcours.cjs');

const BUREAU = { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

const soc = (...noms) => noms.map((name, i) => ({ name, slug: `s${i}`, jobs: 9 - i }));
const lieu = (name, jobs, tag, ...noms) => ({ slug: name.toLowerCase().replace(/[^a-z]+/g, '-'), name, jobs, tag, companies: soc(...noms) });
/* Une réponse complète, de la forme de la production du 24/12/2026. */
const COMPLET = {
  jobs: 477, min_jobs: 4, unlocated: 17,
  paris: { slug: 'paris', jobs: 173, tag: 'Sièges & Réassurance', companies: soc('Crédit Agricole Assurances', 'Banque de France', 'AXA France', 'SCOR') },
  ile_de_france: { slug: 'ile-de-france-hors-paris', jobs: 193, places: [
    lieu('Puteaux', 148, 'Sièges & Conseil', 'AXA en France', 'Groupama / Gan', 'EY France'), lieu('Malakoff', 4, null, 'AXA France')],
  others: { jobs: 19, names: ['Vanves', 'Clichy', 'Antony', 'Massy'] }, unspecified: { slug: 'ile-de-france-non-precise', jobs: 22 } },
  regions: { slug: 'autres-regions', jobs: 94, places: ['Lyon', 'Nantes', 'Niort', 'Bordeaux', 'Rennes', 'Lille']
    .map((v, i) => lieu(v, 19 - i, i ? 'Mutuelles IARD' : '<b>Mutuelles</b>', 'Covéa (MMA / MAAF / GMF)', '<b>Piège</b>', 'Troisième')),
  others: { jobs: 4, names: ['Brest'] }, unspecified: null },
};

async function ouvrir(format, { theme, reponse } = {}) {
  const { ctx, page } = await aide.ouvrirPage(format, theme ? { theme } : {});
  if (reponse) {
    await page.route('**/stats/lieux', (r) => r.fulfill({ status: 200, contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(reponse) }));
  }
  await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#carte-france:not([hidden])', { timeout: 20000 });
  await page.evaluate(() => { const b = document.querySelector('#claim-consentement'); if (b) b.remove(); });
  return { ctx, page };
}

test('Partout en France', async (t) => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    await t.test('chaque nombre est celui de la liste ouverte', async () => {
      const { ctx, page } = await ouvrir(BUREAU);
      try {
        const liens = await page.$$eval('#carte-france .fr-trois a', (as) => as.filter((a) => a.getClientRects().length)
          .map((a) => ({ href: a.getAttribute('href'), n: a.querySelector('b').textContent.replace(/\D/g, '') })));
        assert.ok(liens.length >= 5, `${liens.length} liens seulement`);
        for (const l of liens) {
          assert.match(l.href, /^\/job-board\.html\?lieu=[a-z0-9-]+$/);
          const r = await (await fetch(`${aide.BASE}/api/v1/jobs?limit=1&per_page=1&${l.href.split('?')[1]}`)).json();
          assert.equal(Number(l.n), r.pagination.total, l.href);
        }
        assert.equal(await page.isVisible('#fr-idf'), false, 'une zone sans offre n\'est pas dessinée');
      } finally { await ctx.close(); }
    });

    await t.test('textes, pastilles sans nom d\'employeur et lignes regroupées', async () => {
      const { ctx, page } = await ouvrir(BUREAU, { reponse: COMPLET });
      try {
        const m = await page.evaluate(() => {
          const n = (s) => document.querySelector(s).innerText.replace(/\s+/g, ' ').trim();
          return { paris: n('#fr-photo'), eco: n('#fr-paris-eco'), idf: n('#fr-idf .fr-titre'), reg: n('#fr-regions .fr-titre'),
            lignes: [...document.querySelectorAll('#fr-idf li')].map((l) => l.innerText.replace(/\s+/g, ' ').trim()),
            lyon: n('#fr-regions li'), tout: n('#carte-france'), note: n('#fr-note'), injecte: document.querySelectorAll('#carte-france li b b').length,
            autres: !!document.querySelector('#fr-idf li:nth-child(3) a'), part: document.querySelectorAll('#fr-part i').length,
            boutons: [...document.querySelectorAll('.fr-plus')].filter((b) => b.getClientRects().length).length };
        });
        assert.equal(m.paris, '173 offres à Paris Sièges & Réassurance', 'la pastille est dans la photo (CLAIM-205)');
        assert.equal(m.eco, 'Sièges & Réassurance');
        assert.equal(m.idf, '193 offres en Île-de-France, hors Paris');
        assert.equal(m.reg, '94 offres dans les autres régions');
        assert.equal(m.lignes.length, 4);
        assert.match(m.lignes[0], /^Puteaux Sièges & Conseil 148$/);
        assert.equal(m.lignes[1], 'Malakoff 4');
        assert.equal(m.lignes[2], 'Autres communes Vanves, Clichy, Antony… 19');
        assert.match(m.lignes[3], /^Sans commune indiquée .*22$/);
        assert.equal(m.autres, false, '« Autres communes » n\'ouvre pas de liste');
        assert.equal(m.lyon, 'Lyon <b>Mutuelles</b> 19');
        assert.doesNotMatch(m.tout, /AXA|Covéa|SCOR|Groupama|Piège/, 'aucun nom d\'employeur (CLAIM-159)');
        assert.equal(m.injecte, 0, 'une pastille ne devient jamais du HTML');
        assert.match(m.note, /^À noter : les villes comptent/);
        assert.match(m.note, /17 offres n'indiquent pas de lieu précis\.$/);
        assert.equal(m.part, 3);
        assert.equal(m.boutons, 0, 'au bureau, tout est affiché');
      } finally { await ctx.close(); }
    });

    await t.test('bureau : la photo de Paris descend jusqu\'en bas de la section (CLAIM-162)', async () => {
      const ligne = (i) => lieu(`Ville ${i}`, 5, 'Mutuelles', 'AXA France');
      const { ctx, page } = await ouvrir(BUREAU, { reponse: { ...COMPLET,
        regions: { ...COMPLET.regions, places: Array.from({ length: 13 }, (_, i) => ligne(i)) } } });
      try {
        const m = await page.evaluate(() => {
          const r = (s) => document.querySelector(s).getBoundingClientRect();
          return { h: r('#fr-photo').height, vide: r('.fr-trois').bottom - r('#fr-photo').bottom,
            haut: r('#fr-paris-n').top - r('#fr-photo').top, gauche: r('#fr-paris-n').left - r('#fr-photo').left };
        });
        assert.ok(m.h > 640, `la liste d'essai doit être longue (photo de ${m.h} px)`);
        assert.ok(Math.abs(m.vide) <= 2, `vide de ${m.vide} px sous la photo`);
        assert.ok(m.haut < 20 && Math.abs(m.gauche - 12) <= 1, `chiffre en haut de la photo, à 12 px du bord (${m.haut}, ${m.gauche})`);
      } finally { await ctx.close(); }
    });

    for (const theme of ['jour', 'nuit']) {
      await t.test(`téléphone, ${theme} : 3 lignes puis un bouton, rien ne déborde, textes lisibles`, async () => {
        const { ctx, page } = await ouvrir(PHONE, { theme, reponse: COMPLET });
        try {
          const visibles = () => page.$$eval('#fr-regions li', (l) => l.filter((e) => e.getClientRects().length).length);
          assert.equal(await visibles(), 3);
          assert.equal(await page.isVisible('#fr-idf .fr-plus'), false, 'pas de bouton pour 4 lignes');
          const bouton = page.locator('#fr-regions .fr-plus');
          assert.equal(await bouton.textContent(), 'Afficher les 4 autres lignes');
          await bouton.click();
          assert.equal(await visibles(), 7);
          assert.equal(await bouton.getAttribute('aria-expanded'), 'true');
          await bouton.click();
          assert.equal(await visibles(), 3);
          const m = await page.evaluate(() => {
            const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
            const lum = (c) => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
            const fond = (el) => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length === 3 || c[3] > 0.9) return c; } return [255, 255, 255]; };
            const pire = Math.min(...['.fr-nom', '.etq-bassin', '.ville-acteurs', '.fr-titre .fr-n', '.fr-titre span', '.fr-note', '.fr-plus'].flatMap((s) =>
              [...document.querySelectorAll('#carte-france ' + s)].map((e) => { const a = lum(rgb(getComputedStyle(e).color)); const b = lum(fond(e)); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); })));
            return { pire, deborde: document.documentElement.scrollWidth - document.documentElement.clientWidth,
              cible: Math.min(...[...document.querySelectorAll('#carte-france .fr-trois a, .fr-plus')].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().height)) };
          });
          assert.ok(m.pire >= 4.5, `contraste ${m.pire.toFixed(2)}:1`);
          assert.ok(m.deborde <= 1, `débordement de ${m.deborde} px`);
          assert.ok(m.cible >= 44, `zone tactile de ${m.cible} px`);
        } finally { await ctx.close(); }
      });
    }

    await t.test('sans réponse de l\'API, la section reste cachée', async () => {
      await aide.controler({ statsKO: true });
      const { ctx, page } = await aide.ouvrirPage(BUREAU);
      try {
        await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('.oc', { timeout: 20000 });
        await aide.attendre(page, 800);
        assert.equal(await page.isVisible('#carte-france'), false);
      } finally { await ctx.close(); await aide.controler({ reset: true }); }
    });

    await t.test('page des offres : le lieu filtre, passe dans l\'alerte, et la croix le retire', async () => {
      const { ctx, page } = await aide.ouvrirPage(BUREAU);
      try {
        await page.goto(aide.BASE + '/job-board.html?lieu=lyon', { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('.pl-type', { timeout: 20000 });
        assert.match(await page.textContent('.pl-hd'), /^5 offres disponibles à Lyon/);
        assert.deepEqual(await page.evaluate(() => criteresRecherche().filter((c) => c.cle === 'lieu')),
          [{ libelle: 'à Lyon', cle: 'lieu', valeur: 'lyon' }]);
        assert.deepEqual(await page.evaluate(() => ['le-mans', 'issy-les-moulineaux', 'autres-regions'].map(phraseLieu)),
          ['au Mans', 'à Issy-les-Moulineaux', 'hors Île-de-France']);
        await page.evaluate(() => { const b = document.querySelector('#claim-consentement'); if (b) b.remove(); });
        await page.click('.pl-type-retirer');
        await page.waitForFunction(() => !location.search.includes('lieu'));
        await page.waitForSelector('.pl-hd b', { timeout: 20000 });
        assert.equal(await page.$('.pl-type'), null);
        await page.goto(aide.BASE + '/job-board.html?lieu=' + encodeURIComponent('<img src=x>'), { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('.pl-hd b', { timeout: 20000 });
        assert.equal(await page.$('.pl-type'), null, 'une valeur inattendue est ignorée');
      } finally { await ctx.close(); }
    });
  } finally {
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});
