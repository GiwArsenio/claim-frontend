/* ─────────────────────────────────────────────────────────────────────────────
   ACCUEIL — RECHERCHE GUIDÉE « PAR MÉTIER ET PAR BUSINESS » (CLAIM-130)

   Décidée par le propriétaire sur maquette le 15/12/2026 (« amélioration 1 » :
   le résultat en haut, à côté de la phrase). Ce fichier tient :
     • la place de la section (l'ordre de l'accueil, CLAIM-209) ;
     • les choix : 2 métiers, 4 business (dont « Tous »), et les expertises du
       métier choisi, identiques à celles du filtre de job-board.html ;
     • la phrase, le lien du bouton et le nombre d'offres suivent les choix ;
       le nombre est celui que l'API répond pour les mêmes filtres ;
     • le lien remplit bien les filtres de la page des offres ;
     • « — » quand l'API tombe, jamais un faux chiffre ;
     • la mise en page (résultat à droite de la phrase au bureau, dessous sur
       téléphone), le contraste (≥ 4,5:1) de jour comme de nuit, sans débordement.
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const aide = require('./aide-parcours.cjs');

const BUREAU = { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

/* Expertises du filtre de job-board.html, par métier : la section doit proposer
   exactement les mêmes, dans le même ordre. */
function expertisesDuBoard() {
  const html = fs.readFileSync(path.join(__dirname, '..', 'job-board.html'), 'utf8');
  const out = {};
  for (const m of ['actuariat', 'ia_data']) {
    const bloc = html.split(`data-specialite="${m}"`)[1].split('</div></div>')[0];
    out[m] = [...bloc.matchAll(/data-valeur="([^"]+)"/g)].map((x) => x[1]);
  }
  return out;
}

async function totalAPI(params) {
  const r = await fetch(`${aide.BASE}/api/v1/jobs?limit=1&per_page=1&page=1&${params}`);
  return (await r.json()).pagination.total;
}

function lire() {
  const s = document.querySelector('#acces-metiers');
  const norm = (t) => t.replace(/\s+/g, ' ').trim();
  return {
    ordre: [...s.parentElement.querySelectorAll(':scope > section')].map((e) => e.id || e.getAttribute('aria-labelledby')).filter(Boolean),
    titre: norm(s.querySelector('h2').textContent),
    phrase: norm(s.querySelector('#rg-phrase').textContent),
    nombre: norm(s.querySelector('.rg-n').textContent),
    lien: decodeURIComponent(s.querySelector('#rg-bouton').getAttribute('href')),
    metiers: [...s.querySelectorAll('[data-choix="m"]')].map((b) => norm(b.textContent)),
    business: [...s.querySelectorAll('[data-choix="b"]')].map((b) => norm(b.textContent)),
    // Le compteur d'offres d'une pastille (CLAIM-131) n'entre pas dans son nom.
    appuyes: [...s.querySelectorAll('button[aria-pressed="true"]')].map((b) => {
      const c = b.cloneNode(true); c.querySelectorAll('.rg-tc').forEach((e) => e.remove()); return norm(c.textContent);
    }),
    expertises: Object.fromEntries([...s.querySelectorAll('.rg-tags')].map((u) =>
      [u.dataset.metier, { visible: !u.hidden, valeurs: [...u.querySelectorAll('button')].map((b) => b.dataset.valeur) }])),
  };
}

function mesurer() {
  const s = document.querySelector('#acces-metiers');
  const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const fond = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const c = rgb(getComputedStyle(e).backgroundColor);
      if (c.length === 3 || (c.length === 4 && c[3] > 0.9)) return c.slice(0, 3);
    }
    return [255, 255, 255];
  };
  const ratio = (el) => {
    const a = lum(rgb(getComputedStyle(el).color).slice(0, 3)); const b = lum(fond(el));
    return +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2);
  };
  const min = (sel) => Math.min(...[...s.querySelectorAll(sel)].filter((e) => e.offsetParent).map(ratio));
  const p = s.querySelector('#rg-phrase').getBoundingClientRect();
  const r = s.querySelector('.rg-resultat').getBoundingClientRect();
  return {
    resultatADroite: r.left > p.left + 50 && Math.abs((r.top + r.bottom) / 2 - (p.top + p.bottom) / 2) < 60,
    resultatDessous: r.top >= p.bottom - 1,
    contrastes: {
      h2: ratio(s.querySelector('h2')), sousTitre: ratio(s.querySelector('.tete p')),
      phrase: ratio(s.querySelector('#rg-phrase')), mot: min('.rg-mot'), nombre: ratio(s.querySelector('.rg-n')),
      bouton: ratio(s.querySelector('#rg-bouton')), etiquette: min('.rg-etiquette'),
      choix: min('.rg-choix'), tag: min('.rg-tag'),
    },
    deborde: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  };
}

const enNombre = (n) => n.toLocaleString('fr-FR');

test('Recherche guidée — choix, phrase, lien et nombre suivent le visiteur', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    await aide.controler({ reset: true, expertises: true });
    const EXP = expertisesDuBoard();
    assert.equal(EXP.actuariat.length, 13, 'job-board.html : 13 expertises d\'actuariat attendues');
    assert.equal(EXP.ia_data.length, 11, 'job-board.html : 11 expertises IA / Data attendues');
    const { ctx, page } = await aide.ouvrirPage(BUREAU);
    const attendreNombre = (n) => page.waitForFunction((t) =>
      document.querySelector('#acces-metiers .rg-n').textContent.trim() === t, enNombre(n), { timeout: 10000 });
    try {
      await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#acces-metiers');

      /* État de départ : Actuariat, IARD, toutes expertises. */
      await attendreNombre(await totalAPI('specialty=actuariat&branche=IARD'));
      let m = await page.evaluate(lire);
      // Quatre actes : voir, trouver, comprendre le marché, finir de convaincre (CLAIM-209, 01/01/2027).
      assert.deepEqual(m.ordre.slice(m.ordre.indexOf('dernieres-offres')), ['dernieres-offres', 'acces-metiers', 'carriere',
        'ce-qui-change', 'qui-recrute', 'nouvelles-offres', 'observatoire', 'carte-france', 'titre-qui', 'faq'], 'ordre des sections de l\'accueil');
      assert.equal(m.titre, 'Par métier et par business');
      assert.equal(m.phrase, 'Je cherche un poste en Actuariat, branche IARD.');
      assert.equal(m.lien, '/job-board.html?specialite=actuariat&branche=IARD');
      assert.deepEqual(m.business, ['Tous', 'IARD', 'Santé-Prévoyance', 'Épargne-Retraite-Vie']);
      assert.deepEqual(m.expertises.actuariat, { visible: true, valeurs: EXP.actuariat });
      assert.deepEqual(m.expertises.ia_data, { visible: false, valeurs: EXP.ia_data });
      /* Le nombre de chaque métier s'affiche dans son bouton. */
      await page.waitForFunction(() => [...document.querySelectorAll('#acces-metiers .rg-compte')].every((e) => e.textContent));
      m = await page.evaluate(lire);
      assert.deepEqual(m.metiers, [
        `Actuariat · ${enNombre(await totalAPI('specialty=actuariat'))}`,
        `IA / Data · ${enNombre(await totalAPI('specialty=ia_data'))}`,
      ]);

      /* IA / Data, Santé-Prévoyance, une expertise. */
      await page.click('#acces-metiers [data-choix="m"][data-valeur="ia_data"]');
      await page.click('#acces-metiers [data-choix="b"][data-valeur="Santé-Prévoyance"]');
      await page.click('#acces-metiers [data-choix="e"][data-valeur="Data scientist"]');
      await attendreNombre(await totalAPI('specialty=ia_data&branche=Sant%C3%A9-Pr%C3%A9voyance&expertise=Data%20scientist'));
      m = await page.evaluate(lire);
      assert.equal(m.phrase, 'Je cherche un poste en IA / Data, branche Santé-Prévoyance, expertise Data scientist.');
      assert.equal(m.lien, '/job-board.html?specialite=ia_data&branche=Santé-Prévoyance&expertise=Data+scientist');
      assert.deepEqual(m.expertises.ia_data.visible, true);
      assert.deepEqual(m.expertises.actuariat.visible, false);
      assert.ok(m.appuyes.some((t) => t.startsWith('IA / Data')) && m.appuyes.includes('Santé-Prévoyance') && m.appuyes.includes('Data scientist'));

      /* Un second clic retire l'expertise ; « Tous » retire la branche. */
      await page.click('#acces-metiers [data-choix="e"][data-valeur="Data scientist"]');
      await page.click('#acces-metiers [data-choix="b"][data-valeur=""]');
      await attendreNombre(await totalAPI('specialty=ia_data'));
      m = await page.evaluate(lire);
      assert.equal(m.phrase, 'Je cherche un poste en IA / Data, toutes branches.');
      assert.equal(m.lien, '/job-board.html?specialite=ia_data');

      /* Changer de métier efface l'expertise choisie. */
      await page.click('#acces-metiers [data-choix="e"][data-valeur="Data engineer"]');
      await page.click('#acces-metiers [data-choix="m"][data-valeur="actuariat"]');
      m = await page.evaluate(lire);
      assert.equal(m.phrase, 'Je cherche un poste en Actuariat, toutes branches.');
      assert.ok(!m.appuyes.includes('Data engineer'));

      /* Le lien remplit bien les filtres de la page des offres. */
      await page.click('#acces-metiers [data-choix="b"][data-valeur="IARD"]');
      await page.click('#acces-metiers [data-choix="e"][data-valeur="Réassurance"]');
      await Promise.all([page.waitForURL(/job-board/), page.click('#rg-bouton')]);
      await page.waitForFunction(() => document.getElementById('expertise-filter')?.value, null, { timeout: 15000 });
      const filtres = await page.evaluate(() => ({
        m: document.getElementById('specialty-filter').value,
        b: document.getElementById('branche-filter').value,
        e: document.getElementById('expertise-filter').value,
      }));
      assert.deepEqual(filtres, { m: 'actuariat', b: 'IARD', e: 'Réassurance' });
    } finally {
      await ctx.close();
    }
  } finally {
    await aide.controler({ reset: true });
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});

for (const [nom, format] of [['bureau 1440 px', BUREAU], ['téléphone 390 px', PHONE]]) {
  for (const theme of ['jour', 'nuit']) {
    test(`Recherche guidée — ${nom}, ${theme} : mise en page et lisibilité`, async () => {
      await aide.demarrerServeur();
      await aide.demarrerNavigateur();
      try {
        await aide.controler({ reset: true });
        const { ctx, page } = await aide.ouvrirPage(format, { theme });
        try {
          await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
          await page.waitForFunction(() => !document.querySelector('#acces-metiers .rg-n.attente'), null, { timeout: 15000 });
          await page.evaluate(() => { const b = document.querySelector('#claim-consentement'); if (b) b.remove(); });
          /* Un choix appuyé de chaque sorte, pour mesurer aussi leur contraste. */
          if (format === PHONE) await page.click('#rg-deplier');  // repliées au téléphone (CLAIM-159)
          await page.click('#acces-metiers [data-choix="e"][data-valeur="ALM"]');
          const m = await page.evaluate(mesurer);
          if (format === BUREAU) assert.ok(m.resultatADroite, 'au bureau, le résultat est à droite de la phrase');
          else assert.ok(m.resultatDessous, 'sur téléphone, le résultat passe sous la phrase');
          for (const [cle, v] of Object.entries(m.contrastes)) {
            assert.ok(v >= 4.5, `contraste « ${cle} » ${v}:1 sous 4,5:1 (${theme})`);
          }
          assert.equal(m.deborde, false, 'la page déborde horizontalement');
        } finally {
          await ctx.close();
        }
      } finally {
        await aide.arreterNavigateur();
        await aide.arreterServeur();
      }
    });
  }
}

test('Recherche guidée — API en panne : « — » reste, le bouton mène quand même aux offres', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    await aide.controler({ reset: true, pannes: ['/jobs'] });
    const { ctx, page } = await aide.ouvrirPage(BUREAU);
    try {
      await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#acces-metiers');
      await aide.attendre(page, 1500);
      const m = await page.evaluate(lire);
      assert.equal(m.nombre, '—');
      assert.deepEqual(m.metiers, ['Actuariat', 'IA / Data']);
      assert.equal(m.lien, '/job-board.html?specialite=actuariat&branche=IARD');
    } finally {
      await ctx.close();
    }
  } finally {
    await aide.controler({ reset: true });
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});
