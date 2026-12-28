/* CLAIM-194 (28/12/2026) : recherche en plein écran sur téléphone, boutons
   « Voir plus » en corail, mêmes textes dans les deux barres, teintes du filet
   de l'en-tête reprises par « Partout en France ». */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const aide = require('./aide-parcours.cjs');

const TELEPHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const PETIT = { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true };
const BUREAU = { viewport: { width: 1440, height: 900 } };
const total = async (page) => Number((await page.locator('.pl-hd b').first().innerText()).trim());
const bouton = async (page) => { await page.waitForFunction(() => /\d|Aucune|l'offre/.test(document.querySelector('.rt-voir').textContent)); return page.innerText('.rt-voir'); };
const nombreDe = (t) => (/l'offre/.test(t) ? 1 : parseInt(t.replace(/\D/g, ''), 10));

async function avecPage(format, adresse, faire) {
  await aide.controler({ reset: true, expertises: true });
  const { ctx, page } = await aide.ouvrirPage(format);
  try {
    await page.goto(aide.BASE + adresse, { waitUntil: 'domcontentloaded' });
    if (adresse.includes('job-board')) await page.waitForSelector('.pl-hd b', { timeout: 15000 });
    await faire(page);
  } finally { await ctx.close(); }
}

test('recherche plein écran et réglages du lot', async (t) => {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    for (const [nom, format] of [['390 px', TELEPHONE], ['360 px', PETIT]]) {
      await t.test(`${nom} — toucher la barre ouvre tout l'écran, sans rien couper`, () => avecPage(format, '/job-board.html', async (page) => {
        await page.tap('#q-input');
        await page.waitForSelector('.rt[open] .rt-ligne');
        // La fenêtre entre en glissant : on mesure une fois qu'elle est en place.
        await page.evaluate(() => Promise.all(document.querySelector('.rt').getAnimations().map((a) => a.finished)));
        const m = await page.evaluate(() => {
          const b = document.querySelector('.rt').getBoundingClientRect();
          const v = document.querySelector('.rt-voir').getBoundingClientRect();
          return { l: b.width, h: b.height, W: innerWidth, H: innerHeight, bas: v.bottom, actif: document.activeElement.id,
            deborde: document.querySelector('.rt-liste').scrollWidth - document.querySelector('.rt-liste').clientWidth,
            champ: document.querySelector('#rt-q').getBoundingClientRect().width };
        });
        assert.deepEqual([m.l, m.h, m.actif], [m.W, m.H, 'rt-q']);
        assert.ok(m.bas <= m.H && m.deborde <= 0);
        assert.ok(m.champ > 240, `champ de ${m.champ} px`);
      }));
    }

    await t.test('choix, nombre annoncé, liste et étiquettes', () => avecPage(TELEPHONE, '/job-board.html', async (page) => {
      const tout = await total(page);
      await page.tap('#q-input');
      await page.locator('#rt-q').pressSequentially('reass');
      await page.locator('.rt-ligne', { hasText: 'Réassurance' }).tap();
      assert.equal(await page.evaluate(() => document.activeElement.id), 'rt-ville', 'après le métier, le lieu');
      await page.waitForFunction((n) => { const x = parseInt(document.querySelector('.rt-voir').textContent.replace(/\D/g, ''), 10); return x > 0 && x < n; }, tout);
      const annonce = nombreDe(await bouton(page));
      assert.equal(await total(page), tout, 'rien ne change avant le bouton');
      await page.tap('.rt-voir');
      await page.waitForSelector('[data-filtre="expertise-filter"].pl-type-retirer');
      assert.equal(await total(page), annonce);
      assert.equal(await page.locator('.rt[open]').count(), 0);
      assert.equal(new URL(page.url()).searchParams.get('expertise'), 'Réassurance');
      // Rouvrir montre le choix ; l'enlever et valider rend toute la liste.
      await page.tap('#q-input');
      await page.tap('.rt-choix .sugg-choix');
      await page.waitForFunction((n) => parseInt(document.querySelector('.rt-voir').textContent.replace(/\D/g, ''), 10) === n, tout);
      await page.tap('.rt-voir');
      await page.waitForFunction((n) => document.querySelector('.pl-hd b')?.textContent === String(n) && !document.querySelector('.pl-type-retirer'), tout);
    }));

    await t.test('retour et Échap ne changent rien ; la ville s\'ouvre sur la ville', () => avecPage(TELEPHONE, '/job-board.html', async (page) => {
      const tout = await total(page); const adresse = page.url();
      for (const fermer of [() => page.tap('.rt-retour'), () => page.keyboard.press('Escape')]) {
        await page.tap('#city-input');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'rt-ville');
        await page.locator('.rt-ligne').first().tap();
        await fermer();
        assert.equal(await page.locator('.rt[open]').count(), 0);
        assert.equal(page.url(), adresse);
        assert.equal(await total(page), tout);
      }
    }));

    await t.test('texte écrit et validé au clavier, contrat choisi gardé', () => avecPage(TELEPHONE, '/job-board.html?contrat=cdi', async (page) => {
      const contrat = await page.inputValue('#contract-filter');
      await page.tap('#q-input');
      await page.locator('#rt-q').pressSequentially('actuaire');
      const annonce = nombreDe(await bouton(page));
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => new URL(location.href).searchParams.get('q') === 'actuaire');
      await page.waitForFunction((n) => document.querySelector('.pl-hd b')?.textContent === String(n), annonce);
      assert.equal(await page.inputValue('#contract-filter'), contrat);
    }));

    await t.test('ordinateur : la barre garde ses champs ; mêmes textes et même police qu\'à l\'accueil', async () => {
      const lire = (page, q, v) => page.evaluate(([a, b]) => {
        const s = (e) => { const c = getComputedStyle(e); return [c.fontFamily.split(',')[0], c.fontSize, c.fontWeight, c.paddingLeft].join('|'); };
        const x = document.querySelector(a); const y = document.querySelector(b); const z = document.querySelector('.btn-srch');
        return [x.placeholder, y.placeholder, s(x), s(y), s(z), x.scrollWidth <= x.clientWidth];
      }, [q, v]);
      let accueil; let offres;
      await avecPage(BUREAU, '/index.html', async (page) => { accueil = await lire(page, '#q', '#ville'); });
      await avecPage(BUREAU, '/job-board.html', async (page) => {
        offres = await lire(page, '#q-input', '#city-input');
        await page.click('#q-input');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'q-input');
        assert.equal(await page.locator('.rt[open]').count(), 0);
      });
      assert.deepEqual(offres, accueil);
      assert.deepEqual(offres.slice(0, 2), ['Métier, expertise, employeur', 'Ville ou région']);
    });

    for (const [nom, format] of [['téléphone', TELEPHONE], ['ordinateur', BUREAU]]) {
      await t.test(`${nom} — les boutons « Voir… » ont les couleurs de celui de l'accueil`, async () => {
        const couleurs = (page, s) => page.locator(s).first().evaluate((e) => { const c = getComputedStyle(e); return [c.color, c.borderTopColor, c.backgroundColor]; });
        let modele;
        await avecPage(format, '/index.html', async (page) => { modele = await couleurs(page, '.lien--bouton'); });
        await avecPage(format, '/job-board.html', async (page) => { assert.deepEqual(await couleurs(page, '#load-more-btn'), modele); });
        for (const [adresse, s] of [['/entreprises', '#en-plus'], ['/stage-actuariat', '#st-tout'], ['/emploi-actuaire', '#st-tout'], ['/actuaire-paris', '#st-tout'],
          ['/actuaire-junior', '#st-tout'], ['/charge-etudes-actuarielles', '#st-tout']]) {
          await avecPage(format, adresse, async (page) => { assert.deepEqual(await couleurs(page, s), modele, adresse); });
        }
        // Boutons pleins : même corail que « Rechercher » (CLAIM-195).
        for (const adresse of ['/contact.html', '/a-propos.html']) {
          await avecPage(format, adresse, async (page) => {
            for (const c of await page.locator('.bouton').evaluateAll((l) => l.map((e) => getComputedStyle(e).backgroundColor))) assert.equal(c, 'rgb(176, 60, 23)', adresse);
          });
        }
      });
    }

    await t.test('« Partout en France » : les trois teintes du filet, dans l\'ordre, jour et nuit', () => avecPage(BUREAU, '/index.html', async (page) => {
      for (const theme of ['jour', 'nuit']) {
        const c = await page.evaluate((th) => {
          document.documentElement.dataset.theme = th;
          const bloc = document.createElement('div');
          bloc.innerHTML = '<div class="ligne-releve"><i></i><i></i><i></i></div>';
          document.querySelector('#hd').append(bloc.firstChild);
          const part = document.createElement('div');
          part.className = 'fr-part';
          part.innerHTML = '<i class="fr-p0"></i><i class="fr-p1"></i><i class="fr-p2"></i>';
          document.body.append(part);
          const lire = (n) => [...n.children].map((e) => getComputedStyle(e).backgroundColor + getComputedStyle(e).opacity);
          const r = [lire(part), lire([...document.querySelectorAll('#hd .ligne-releve')].pop())];
          part.remove();
          return r;
        }, theme);
        assert.deepEqual(c[0], c[1]);
        assert.equal(new Set(c[0]).size, 3);
      }
    }));
  } finally {
    await aide.controler({ reset: true });
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
});
