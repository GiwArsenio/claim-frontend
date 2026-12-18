/* ─────────────────────────────────────────────────────────────────────────────
   HAUT DE FICHE : LIGNES LIMITÉES ET « +X » (CLAIM-140, décision du 18/12/2026)

   Sur la fiche (page /offre du Worker et fiche du board), les infos sans pastille
   tiennent sur 2 lignes au téléphone et 1 sur ordinateur ; les pastilles sur 2
   lignes. Le reste est derrière un bouton « +X » (X = éléments cachés) ; un
   toucher montre tout. La règle est assets/cartes-lignes.js (ajusterFiche).

   Les fixtures portent peu d'éléments : on en ajoute dans la page, puis on refait
   la mesure, comme le ferait un changement de largeur.
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const aide = require('./aide-parcours.cjs');

const FICHE = '/offre/actuaire-confirme-risques-non-vie';
const TEL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const BUREAU = { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false };
const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('CLAIM-140 — la fiche charge la règle des lignes (Worker, source et board)', () => {
  for (const f of ['src/pages/_offre-rendu.js', 'api/offre.js']) {
    const src = lire(f);
    assert.ok(src.includes('<script src="/assets/cartes-lignes.js" defer></script>'), `${f} : script absent`);
    assert.ok(src.includes("CARTES_LIGNES.ajusterFiche(document.getElementById('contenu'))"), `${f} : mesure absente`);
    assert.ok(src.includes('class="enveloppe fiche-haut"'), `${f} : repère .fiche-haut absent`);
  }
  const board = lire('job-board.html');
  assert.ok(board.includes("CARTES_LIGNES.ajusterFiche(haut)") && board.includes('d-entete-corps fiche-haut'), 'board : mesure de la fiche absente');
});

/** Ajoute des infos et des pastilles au haut de fiche, refait la mesure, lit le résultat. */
async function charger(page, nbInfos, nbPastilles) {
  return page.evaluate(([nbInfos, nbPastilles]) => {
    const racine = document.querySelector('.fiche-haut');
    const faits = racine.querySelector('.faits-offre');
    const pastilles = racine.querySelector('.pastilles');
    const modele = faits.querySelector('.fait-offre');
    for (let i = 0; i < nbInfos; i++) {
      const e = modele.cloneNode(true);
      e.setAttribute('aria-label', 'Avantage : Avantage ' + i);
      e.querySelector('span').textContent = 'Avantage numéro ' + i;
      faits.appendChild(e);
    }
    for (let i = 0; i < nbPastilles; i++) {
      const e = document.createElement('span');
      e.className = 'pastille pastille-expertise';
      e.textContent = 'Expertise numéro ' + i;
      pastilles.appendChild(e);
    }
    window.CARTES_LIGNES.ajusterFiche(racine);
    const lignes = (c) => {
      const cs = [...c.children].filter((e) => !e.hidden).map((e) => { const r = e.getBoundingClientRect(); return (r.top + r.bottom) / 2; }).sort((a, b) => a - b);
      let n = 0; let d = -Infinity; cs.forEach((x) => { if (x - d > 6) { n++; d = x; } }); return n;
    };
    const lire = (c, cls) => {
      const plus = c.querySelector('.' + cls);
      return { lignes: lignes(c), cachees: c.querySelectorAll(':scope > [hidden]').length, total: c.children.length - (plus ? 1 : 0),
        plus: plus ? { texte: plus.textContent, tag: plus.tagName, dernier: plus === c.lastElementChild, aria: plus.getAttribute('aria-label') } : null };
    };
    return { faits: lire(faits, 'plus-fait'), pastilles: lire(pastilles, 'plus-pastille'), deborde: document.documentElement.scrollWidth > innerWidth };
  }, [nbInfos, nbPastilles]);
}

function verifier(ou, r, maxInfos) {
  for (const [nom, b, max] of [['infos', r.faits, maxInfos], ['pastilles', r.pastilles, 2]]) {
    assert.ok(b.lignes <= max, `${ou} : ${nom} sur ${b.lignes} lignes (au plus ${max})`);
    assert.ok(b.cachees >= 1, `${ou} : ${nom} : des éléments passent derrière « +X »`);
    assert.ok(b.plus && b.plus.tag === 'BUTTON' && b.plus.dernier, `${ou} : ${nom} : « +X » est un bouton, en dernier`);
    assert.equal(b.plus.texte, '+' + b.cachees, `${ou} : ${nom} : « ${b.plus.texte} » = ${b.cachees} cachés`);
    assert.match(b.plus.aria, /^\d+ de plus : .+\. Tout afficher$/, `${ou} : ${nom} : nom accessible`);
  }
  assert.equal(r.deborde, false, `${ou} : défilement horizontal`);
}

async function ouvrirToutPlus(page) {
  for (const sel of ['.plus-fait', '.plus-pastille']) await page.click('.fiche-haut ' + sel);
  return page.evaluate(() => {
    const r = document.querySelector('.fiche-haut');
    return { caches: r.querySelectorAll('.faits-offre > [hidden], .pastilles > [hidden]').length, boutons: r.querySelectorAll('.plus-fait, .plus-pastille').length };
  });
}

test('CLAIM-140 — page /offre : 2 lignes d\'infos au téléphone, 1 sur ordinateur, 2 de pastilles ; « +X » montre tout', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    for (const [nom, format, maxInfos] of [['téléphone', TEL, 2], ['ordinateur', BUREAU, 1]]) {
      const { ctx, page } = await aide.ouvrirPage(format);
      try {
        await page.goto(aide.BASE + FICHE, { waitUntil: 'load' });
        await page.evaluate(() => { const b = document.querySelector('#claim-consentement'); if (b) b.remove(); });
        await page.waitForFunction(() => !!window.CARTES_LIGNES);
        verifier(`/offre ${nom}`, await charger(page, 12, 14), maxInfos);
        assert.deepEqual(await ouvrirToutPlus(page), { caches: 0, boutons: 0 }, `/offre ${nom} : un toucher sur « +X » montre tout`);
      } finally { await ctx.close(); }
    }
  } finally { await aide.arreterNavigateur(); await aide.arreterServeur(); }
});

test('CLAIM-140 — fiche du board (ordinateur) : mêmes règles', async () => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    const { ctx, page } = await aide.ouvrirPage(BUREAU);
    try {
      await page.goto(aide.BASE + '/job-board.html', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#feed .jc');
      await page.evaluate(() => { const b = document.querySelector('#claim-consentement'); if (b) b.remove(); });
      await page.click('#feed .jc .csub');
      await page.waitForSelector('#detail .fiche-haut .faits-offre .fait-offre');
      await aide.attendre(page, 800);
      verifier('board ordinateur', await charger(page, 12, 14), 1);
      assert.deepEqual(await ouvrirToutPlus(page), { caches: 0, boutons: 0 }, 'board : un clic sur « +X » montre tout');
    } finally { await ctx.close(); }
  } finally { await aide.arreterNavigateur(); await aide.arreterServeur(); }
});
