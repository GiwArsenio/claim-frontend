/* CLAIM-149 (22/12/2026) — Postuler et Créer une alerte au téléphone.
   Aux deux endroits où une offre se lit (page /offre/{slug}, volet du board) :
   côte à côte en haut, flottants quand ils sortent par le haut, jamais en
   double ; Partager en symbole en haut.
   Ordinateur (CLAIM-208, 01/01/2027) : Postuler au-dessus d'Alerte, Partager à
   côté de l'employeur, pastilles sur toute la largeur (CLAIM-206). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const aide = require('./aide-parcours.cjs');

const CAPTURES = process.env.CAPTURES_149 || '';
const FICHE = '/offre/actuaire-confirme-risques-non-vie';
const ENDROITS = [
  { nom: 'page', url: FICHE, defile: 'html', corps: 'main.enveloppe' },
  { nom: 'volet', url: '/job-board.html', defile: '#pr', corps: '#detail .dc' },
];

async function ouvrir(e, width, { consentement = false } = {}) {
  const tel = width <= 768;
  const { ctx, page } = await aide.ouvrirPage({ viewport: { width, height: 700 }, isMobile: tel, hasTouch: tel });
  await page.goto(aide.BASE + e.url, { waitUntil: 'domcontentloaded' });
  await aide.attendre(page, 1200);
  await page.evaluate((garder) => {
    const c = document.querySelector('#claim-consentement');
    if (c) c.hidden = !garder;
  }, consentement);
  if (e.nom === 'volet') { await page.evaluate(() => document.querySelector('.jc').click()); await aide.attendre(page, 1200); }
  /* Les offres de test sont courtes : on allonge l'annonce. */
  await page.evaluate((sel) => {
    const d = document.createElement('div');
    d.innerHTML = '<p>Texte de l\'annonce, allongé pour le test. '.repeat(1) + 'Lorem ipsum dolor sit amet. '.repeat(260) + '</p><p id="fin-test">Fin de l\'annonce.</p>';
    document.querySelector(sel).appendChild(d);
  }, e.corps);
  return { ctx, page };
}
const defiler = async (page, e, y) => {
  await page.evaluate(([s, v]) => { document.querySelector(s).scrollTop = v; }, [e.defile, y]);
  await aide.attendre(page, 250);
};
const mesurer = (page) => page.evaluate(() => {
  const vu = (el) => el && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;
  const b = (el) => { const r = el.getBoundingClientRect(); return { texte: el.innerText.trim(), x: r.x, y: r.y, l: r.width, h: r.height, bas: r.bottom, droite: r.right }; };
  const tous = [...document.querySelectorAll('.bap, .bal')].filter(vu).map(b);
  const p = document.querySelector('.ligne-employeur > .bsh');
  return { boutons: tous, partage: b(p), nomPartage: p.textContent.trim(), icone: vu(p.querySelector('svg')),
    position: getComputedStyle(document.querySelector('.dact')).position,
    zone: document.querySelector('.dact-zone').getBoundingClientRect().height,
    hauteur: innerHeight, debord: document.documentElement.scrollWidth - innerWidth };
});
const photo = (page, nom) => (CAPTURES ? page.screenshot({ path: `${CAPTURES}/${nom}.png` }) : null);

test('CLAIM-149 — boutons de l\'offre au téléphone', async (t) => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    for (const e of ENDROITS) {
      for (const largeur of [320, 390]) {
        await t.test(`${e.nom}, ${largeur} px : en haut, puis flottants, puis de retour`, async () => {
          const { ctx, page } = await ouvrir(e, largeur);
          try {
            const haut = await mesurer(page);
            await photo(page, `${e.nom}_${largeur}_haut`);
            assert.deepEqual(haut.boutons.map((x) => x.texte), ['Postuler', 'Créer une alerte']);
            assert.equal(haut.position, 'static');
            assert.ok(Math.abs(haut.boutons[0].y - haut.boutons[1].y) < 1, 'sur la même ligne');
            assert.ok(Math.abs(haut.boutons[0].l - haut.boutons[1].l) < 1, 'même largeur');
            assert.ok(haut.partage.y < haut.boutons[0].y - 60 && haut.partage.droite > largeur - 40, 'partage en haut à droite');
            assert.ok(haut.partage.l >= 44 && haut.partage.h >= 44 && haut.icone, 'partage : symbole de 44 px');
            assert.equal(haut.nomPartage, 'Partager', 'le symbole garde un nom lu par un lecteur d\'écran');

            await defiler(page, e, 900);
            const lecture = await mesurer(page);
            await photo(page, `${e.nom}_${largeur}_lecture`);
            assert.equal(lecture.position, 'fixed');
            assert.equal(lecture.boutons.length, 2, 'jamais en double');
            for (const x of lecture.boutons) assert.ok(x.bas <= lecture.hauteur && x.bas > lecture.hauteur - 40, `en bas de l'écran : ${JSON.stringify(x)}`);
            assert.ok(Math.abs(lecture.zone - haut.zone) < 1, 'la place reste réservée, le texte ne saute pas');
            assert.ok(lecture.debord <= 0, 'pas de défilement horizontal');

            await defiler(page, e, 1e6);
            const fin = await page.evaluate(() => {
              const dernier = document.querySelector('#ft') && !document.querySelector('#split')
                ? [...document.querySelectorAll('#ft a')].filter((a) => a.getClientRects().length).pop() : document.querySelector('#fin-test');
              return { fin: dernier.getBoundingClientRect().bottom, boutons: document.querySelector('.dact').getBoundingClientRect().top };
            });
            await photo(page, `${e.nom}_${largeur}_fin`);
            assert.ok(fin.fin <= fin.boutons, `la fin reste lisible au-dessus des boutons : ${JSON.stringify(fin)}`);

            await defiler(page, e, 0);
            assert.equal((await mesurer(page)).position, 'static', 'de retour dans la fiche');
          } finally { await ctx.close(); }
        });
      }

      await t.test(`${e.nom} : le bandeau de cookies passe avant`, async () => {
        const { ctx, page } = await ouvrir(e, 390, { consentement: true });
        try {
          await defiler(page, e, 900);
          assert.equal((await mesurer(page)).position, 'static');
          await page.evaluate(() => { document.querySelector('#claim-consentement').hidden = true; });
          assert.equal((await mesurer(page)).position, 'fixed', 'les boutons arrivent dès que le bandeau part');
        } finally { await ctx.close(); }
      });

      await t.test(`${e.nom} : sans lien pour postuler, l'alerte prend la largeur`, async () => {
        const { ctx, page } = await ouvrir(e, 390);
        try {
          await page.evaluate(() => document.querySelector('.dact .bap').remove());
          assert.ok((await mesurer(page)).boutons[0].l > 330);
        } finally { await ctx.close(); }
      });

      for (const largeur of [769, 979, 980, 1199, 1200, 1280, 1920]) {
        const aCote = e.nom === 'page' || largeur >= 980;
        await t.test(`${e.nom}, ordinateur ${largeur} px : ${aCote ? 'Postuler au-dessus d\'Alerte' : 'sous les pastilles'} (CLAIM-208)`, async () => {
          const { ctx, page } = await ouvrir(e, largeur);
          try {
            /* Les offres de test n'ont pas toutes des pastilles. */
            await page.evaluate(() => { document.querySelector('.fiche-haut .pastilles').innerHTML = '<span class="pastille">Actuariat</span><span class="pastille">IARD</span>'; });
            const m = await mesurer(page);
            await photo(page, `${e.nom}_${largeur}`);
            const [postuler, alerte] = m.boutons;
            assert.deepEqual([postuler.texte, alerte.texte, m.partage.texte], ['Postuler', 'Alerte', 'Partager']);
            assert.ok(m.icone, 'Partager porte son symbole');
            assert.equal(await page.evaluate(() => [...document.querySelectorAll('.bsh')].filter((x) => /Partager/.test(x.textContent)).length), 1, 'un seul Partager');
            assert.ok(Math.abs(postuler.l - alerte.l) < 1, 'Postuler et Alerte : même largeur');
            assert.ok(m.partage.h >= 24, 'Partager : 24 px de haut au moins');
            for (const x of [postuler, alerte]) assert.ok(Math.abs(x.h - 40) < 1, `40 px de haut : ${JSON.stringify(x)}`);
            assert.ok(await page.evaluate(() => [...document.querySelectorAll('.bap, .bsh')].every((x) => x.scrollWidth <= x.clientWidth)), 'aucun texte ne déborde de son bouton');
            const p = await page.evaluate(() => {
              const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { x: b.x, y: b.y, l: b.width, bas: b.bottom, droite: b.right }; };
              return { titre: r('.dtitle, .tete-offre h1'), pastilles: r('.fiche-haut .pastilles'), employeur: r('.dco, .societe') };
            });
            const milieu = (p.employeur.y + p.employeur.bas) / 2;
            assert.ok(Math.abs(m.partage.y + m.partage.h / 2 - milieu) < 2 && m.partage.x >= p.employeur.droite && m.partage.x < p.employeur.droite + 12, 'Partager à côté de l\'employeur');
            if (aCote) {
              /* 124 px ; davantage seulement si la police du système l'exige. */
              assert.ok(postuler.l > 123 && postuler.l < 150, `largeur du bloc : ${postuler.l}`);
              assert.ok(Math.abs(postuler.x - alerte.x) < 1, 'alignés verticalement');
              assert.ok(alerte.y >= postuler.bas, 'Postuler au-dessus');
              assert.ok(p.titre.droite <= postuler.x, 'le titre ne passe pas sous les boutons');
              assert.ok(p.pastilles.y >= alerte.bas, 'les pastilles sous les boutons');
              assert.ok(Math.abs(p.pastilles.droite - postuler.droite) < 1, 'les pastilles ont toute la largeur');
            } else {
              assert.ok(postuler.l > 90 && postuler.l < 150, `largeur de Postuler : ${postuler.l}`);
              assert.ok(Math.abs(postuler.y - alerte.y) < 1, 'côte à côte');
              assert.ok(postuler.y >= p.pastilles.bas, 'sous les pastilles');
              assert.ok(alerte.droite <= p.pastilles.droite + 1, 'dans la fiche');
            }
            await defiler(page, e, 900);
            assert.ok(await page.evaluate(() => getComputedStyle(document.querySelector('.dact')).position !== 'fixed'), 'rien ne flotte');
          } finally { await ctx.close(); }
        });
      }

      await t.test(`${e.nom}, ordinateur : une ligne de pastilles se remplit avant la suivante (CLAIM-206)`, async () => {
        const { ctx, page } = await ouvrir(e, 1280);
        try {
          const lire = () => page.evaluate(() => {
            const c = document.querySelector('.fiche-haut .pastilles');
            const lignes = [];
            for (const x of [...c.children].filter((k) => k.getClientRects().length)) {
              const r = x.getBoundingClientRect(); const d = lignes[lignes.length - 1];
              if (d && Math.abs(d.y - r.y) < 2) d.droite = r.right; else lignes.push({ y: r.y, premiere: r.width, droite: r.right });
            }
            return { lignes, bord: c.getBoundingClientRect().right, ecart: parseFloat(getComputedStyle(c).columnGap), plus: !!c.querySelector('.plus-pastille') };
          });
          await page.evaluate(() => {
            const c = document.querySelector('.fiche-haut .pastilles');
            c.innerHTML = Array.from({ length: 24 }, (_, i) => `<span class="pastille">Expertise ${i % 3 ? 'numéro ' : ''}${i}</span>`).join('');
            if (window.CARTES_LIGNES) CARTES_LIGNES.ajusterFiche(document.querySelector('.fiche-haut')); else dispatchEvent(new Event('resize'));
          });
          await aide.attendre(page, 400);
          const plie = await lire();
          assert.ok(plie.plus && plie.lignes.length === 2, `deux lignes et « +X » avant de dérouler : ${JSON.stringify(plie)}`);
          await page.locator('.fiche-haut .plus-pastille').click();
          const tout = await lire();
          assert.ok(tout.lignes.length > 2 && !tout.plus);
          tout.lignes.slice(0, -1).forEach((l, i) => assert.ok(l.droite + tout.ecart + tout.lignes[i + 1].premiere > tout.bord, `ligne ${i + 1} pas remplie : ${JSON.stringify(tout)}`));
        } finally { await ctx.close(); }
      });
    }

    /* Les boutons s'écrivent dans la police du système : chez GitHub (31/12/2026), plus
       large, Alerte et Partager n'avaient plus la même largeur. DejaVu Sans rejoue ce cas partout. */
    for (const e of ENDROITS) {
      for (const largeur of e.nom === 'page' ? [769, 1280] : [769, 979, 980, 1200]) {
        await t.test(`${e.nom}, ordinateur ${largeur} px : une police système large agrandit les boutons (CLAIM-208)`, async () => {
          const { ctx, page } = await ouvrir(e, largeur);
          try {
            const r = await page.evaluate(() => {
              const f = new CSSStyleSheet(); f.replaceSync('.bap, .bsh { font-family: "DejaVu Sans", Verdana, sans-serif !important; }');
              document.adoptedStyleSheets = [...document.adoptedStyleSheets, f];
              const b = (x) => document.querySelector(x).getBoundingClientRect();
              return { deborde: [...document.querySelectorAll('.bap, .bsh')].filter((x) => x.scrollWidth > x.clientWidth).map((x) => x.textContent.trim()),
                alerte: b('.bal').width, postuler: b('.bap').width, droite: b('.bal').right,
                bord: b('.d-entete, .tete-offre').right };
            });
            assert.deepEqual(r.deborde, [], JSON.stringify(r));
            assert.ok(Math.abs(r.postuler - r.alerte) < 1, `parts égales : ${JSON.stringify(r)}`);
            assert.ok(r.droite <= r.bord, `dans la fiche : ${JSON.stringify(r)}`);
          } finally { await ctx.close(); }
        });
      }
    }

    await t.test('les boutons flottants gardent leurs gestes et leur mesure', async () => {
      const page1 = await ouvrir(ENDROITS[0], 390);
      try {
        await page1.page.evaluate(() => {
          window.__clics = [];
          const g = window.gtag; window.gtag = function (...a) { window.__clics.push(a.slice(0, 2).join(':')); return g && g.apply(this, a); };
          document.querySelector('.bap').addEventListener('click', (ev) => ev.preventDefault());
        });
        await defiler(page1.page, ENDROITS[0], 900);
        await page1.page.locator('.dact .bap').click();
        const vus = await page1.page.evaluate(() => window.__clics);
        assert.equal(vus.filter((x) => x === 'event:job_apply_click').length, 1, `un clic compté une fois : ${vus}`);
        assert.match(await page1.page.locator('.dact .bal').getAttribute('href'), /#alerte$/);
      } finally { await page1.ctx.close(); }

      const volet = await ouvrir(ENDROITS[1], 390);
      try {
        await volet.page.evaluate(() => {
          window.__postuler = 0; window.mesurerClicPostuler = () => { window.__postuler += 1; };
          document.querySelector('.bap').addEventListener('click', (ev) => ev.preventDefault());
        });
        await defiler(volet.page, ENDROITS[1], 900);
        await volet.page.locator('.dact .bap').click();
        assert.equal(await volet.page.evaluate(() => window.__postuler), 1);
        await volet.page.locator('.dact .bal').click();
        assert.ok(await volet.page.locator('#voile-alerte').isVisible(), 'la création d\'alerte s\'ouvre');
        await volet.page.evaluate(() => { document.querySelector('#voile-alerte').hidden = true; closeDetail(); });
        await aide.attendre(volet.page, 500);
        const restes = await volet.page.evaluate(() => { const r = document.querySelector('.dact').getBoundingClientRect(); return r.left < innerWidth; });
        assert.ok(!restes, 'fiche fermée : plus aucun bouton à l\'écran');
      } finally { await volet.ctx.close(); }
    });
  } finally { await aide.arreterNavigateur(); await aide.arreterServeur(); }
});
