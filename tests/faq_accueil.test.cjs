/* ─────────────────────────────────────────────────────────────────────────────
   ACCUEIL — RÉPERTOIRE FAQ EN 2 COLONNES + BANDEAU « QUI EST DERRIÈRE »
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const aide = require('./aide-parcours.cjs');

const BUREAU = { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

const QUESTIONS = [
  'Quelle différence avec LinkedIn, Indeed ou Welcome to the Jungle ?',
  'D\'où viennent les offres ?',
  'Les offres sont-elles à jour ?',
  'Quels employeurs et recruteurs sont suivis ?',
  'Comment trouver les offres qui me correspondent ?',
  'Puis-je recevoir les nouvelles offres par e-mail ?',
  'Comment arrêter une alerte ?',
  'Comment postuler ?',
  'Est-ce gratuit ? Faut-il créer un compte ?',
];

function mesurer() {
  const section = document.querySelector('#faq');
  if (!section) return null;
  const norm = (t) => t.replace(/\s+/g, ' ').trim();
  const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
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
    const a = lum(rgb(getComputedStyle(el).color).slice(0, 3));
    const b = lum(fond(el));
    return +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2);
  };

  const avant = section.previousElementSibling;
  const details = [...section.querySelectorAll('details.faq-question')];
  const ouverte = details[0];
  const cols = [...section.querySelectorAll('.faq-col')].map((e) => e.getBoundingClientRect());
  return {
    aPanneau: !!section.querySelector('.panneau'),
    precedente: avant ? norm((avant.querySelector('h2') || {}).textContent || '') : null,
    titre: norm(section.querySelector('h2').textContent),
    questions: details.map((d) => norm(d.querySelector('summary').textContent)),
    reponses: details.map((d) => norm((d.querySelector('p') || {}).textContent || '').length),
    ouvertes: details.map((d) => d.open),
    fondQuestion: getComputedStyle(ouverte).backgroundColor,
    filet: getComputedStyle(details[1]).borderBottomStyle,
    trait: getComputedStyle(ouverte, '::before').backgroundColor,
    traitFerme: getComputedStyle(details[1], '::before').backgroundColor,
    liensContact: [...section.querySelectorAll('a[href="#contact"]')].map((a) => a.getAttribute('href')),
    contactExiste: !!document.querySelector('#contact'),
    colonnes: cols.map((r) => ({ haut: Math.round(r.top), gauche: Math.round(r.left) })),
    contrastes: {
      h2: ratio(section.querySelector('h2')),
      sousTitre: ratio(section.querySelector('.tete p')),
      question: Math.min(...details.map((d) => ratio(d.querySelector('summary')))),
      reponse: ratio(ouverte.querySelector('p')),
      colophon: ratio(section.querySelector('.colophon-contact p')),
    },
    deborde: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  };
}

for (const [nom, format] of [['bureau 1440 px', BUREAU], ['téléphone 390 px', PHONE]]) {
  for (const theme of ['jour', 'nuit']) {
    test(`Questions fréquentes — ${nom}, ${theme} : répertoire 2 colonnes sans panneau blanc`, async () => {
      await aide.demarrerServeur();
      await aide.demarrerNavigateur();
      try {
        const { ctx, page } = await aide.ouvrirPage(format, { theme });
        try {
          await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
          await page.waitForSelector('#faq');
          await aide.attendre(page, 500);
          await page.evaluate(() => { const b = document.querySelector('#claim-consentement'); if (b) b.remove(); });

          const m = await page.evaluate(mesurer);
          assert.ok(m);
          assert.equal(m.aPanneau, false, 'aucun .panneau blanc autour de la FAQ');
          // « Qui est derrière Claim! ? » est remonté après la recherche par métier (CLAIM-181).
          // Le bandeau du fondateur précède les questions (CLAIM-209, 01/01/2027).
          assert.equal(m.precedente, 'Qui est derrière Claim! ?');
          assert.equal(m.titre, 'Questions fréquentes');
          assert.deepEqual(m.questions, QUESTIONS);
          assert.ok(m.reponses.every((n) => n > 20));
          // Au téléphone, toutes les questions sont fermées à l'arrivée (CLAIM-159).
          const premiere = format === BUREAU;
          assert.deepEqual(m.ouvertes, QUESTIONS.map((_, i) => premiere && i === 0));
          assert.equal(m.fondQuestion, 'rgba(0, 0, 0, 0)');
          assert.equal(m.filet, 'solid');
          assert.equal(m.trait !== 'rgba(0, 0, 0, 0)', premiere);
          assert.equal(m.traitFerme, 'rgba(0, 0, 0, 0)');
          assert.deepEqual(m.liensContact, [], 'l\'encadré du dessous suffit pour écrire (CLAIM-156)');
          assert.ok(m.contactExiste);

          const [g, d] = m.colonnes;
          if (format === BUREAU) assert.ok(d.gauche > g.gauche && d.haut === g.haut);
          else assert.ok(d.gauche === g.gauche && d.haut > g.haut);

          for (const [cle, v] of Object.entries(m.contrastes)) {
            assert.ok(v >= 4.5, `contraste « ${cle} » ${v}:1 sous 4,5:1 (${theme})`);
          }
          assert.equal(m.deborde, false);

          await page.locator('#faq details.faq-question').nth(1).locator('summary').click();
          const ouvertes = await page.$$eval('#faq details.faq-question', (ds) => ds.map((d) => d.open));
          assert.deepEqual(ouvertes, QUESTIONS.map((_, i) => i === 1 || (premiere && i === 0)));
        } finally { await ctx.close(); }
      } finally { await aide.arreterNavigateur(); await aide.arreterServeur(); }
    });
  }
}
