/* ─────────────────────────────────────────────────────────────────────────────
   ACCUEIL — « QUESTIONS FRÉQUENTES » (CLAIM-128, 15/12/2026)

   Décidée par le propriétaire sur maquette : une FAQ seule, sans bloc
   comparatif ailleurs, au design « retravaillé ». Ce fichier tient :
     • la place de la section (juste après « Qui est derrière Claim! ? ») ;
     • les dix questions, dans l'ordre, chacune avec sa réponse ;
     • seule la première question est ouverte au chargement, et un clic sur une
       question fermée l'ouvre (<details> natif, sans script) ;
     • le design : deux colonnes au bureau, une sur téléphone ; filets entre les
       questions, sans fond de bloc ; trait corail devant la question ouverte ;
     • les liens « Écrivez-nous » et « dites-le nous » mènent au contact ;
     • le contraste du texte (≥ 4,5:1) de jour comme de nuit, sans débordement.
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
  'Une offre que j\'ai vue ailleurs n\'apparaît pas : pourquoi ?',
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
  const ratioCouleurs = (a, b) => {
    const la = lum(a); const lb = lum(b);
    return +((Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)).toFixed(2);
  };
  const ratio = (el) => ratioCouleurs(rgb(getComputedStyle(el).color).slice(0, 3), fond(el));

  const avant = section.previousElementSibling;
  const details = [...section.querySelectorAll('details.faq-question')];
  const ouverte = details[0];
  const colonnes = [...section.querySelectorAll('.faq-grille > *')].map((e) => e.getBoundingClientRect());
  return {
    precedente: avant ? norm((avant.querySelector('h2') || {}).textContent || '') : null,
    titre: norm(section.querySelector('h2').textContent),
    questions: details.map((d) => norm(d.querySelector('summary').textContent)),
    reponses: details.map((d) => norm((d.querySelector('p') || {}).textContent || '').length),
    ouvertes: details.map((d) => d.open),
    fondQuestion: getComputedStyle(ouverte).backgroundColor,
    filet: getComputedStyle(details[1]).borderBottomStyle,
    trait: getComputedStyle(ouverte, '::before').backgroundColor,
    traitFerme: getComputedStyle(details[1], '::before').backgroundColor,
    liensContact: [...section.querySelectorAll('a')].map((a) => a.getAttribute('href')),
    contactExiste: !!document.querySelector('#contact'),
    colonnes: colonnes.map((r) => ({ haut: Math.round(r.top), gauche: Math.round(r.left) })),
    contrastes: {
      h2: ratio(section.querySelector('h2')),
      sousTitre: ratio(section.querySelector('.tete p')),
      aide: ratio(section.querySelector('.faq-aide')),
      question: Math.min(...details.map((d) => ratio(d.querySelector('summary')))),
      reponse: ratio(ouverte.querySelector('p')),
    },
    deborde: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  };
}

for (const [nom, format] of [['bureau 1440 px', BUREAU], ['téléphone 390 px', PHONE]]) {
  for (const theme of ['jour', 'nuit']) {
    test(`Questions fréquentes — ${nom}, ${theme} : place, textes, ouverture, lisibilité`, async () => {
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
          assert.ok(m, 'la section #faq est introuvable');
          assert.equal(m.precedente, 'Qui est derrière Claim! ?', 'la FAQ suit « Qui est derrière Claim! ? »');
          assert.equal(m.titre, 'Questions fréquentes');
          assert.deepEqual(m.questions, QUESTIONS);
          assert.ok(m.reponses.every((n) => n > 20), 'chaque question a une réponse');
          assert.deepEqual(m.ouvertes, QUESTIONS.map((_, i) => i === 0), 'seule la première question est ouverte');

          /* Design : liste à filets sans fond de bloc, trait corail sur la question ouverte. */
          assert.equal(m.fondQuestion, 'rgba(0, 0, 0, 0)', 'pas de fond de bloc sous les questions');
          assert.equal(m.filet, 'solid', 'un filet sépare les questions');
          assert.notEqual(m.trait, 'rgba(0, 0, 0, 0)', 'la question ouverte porte un trait');
          assert.equal(m.traitFerme, 'rgba(0, 0, 0, 0)', 'une question fermée ne porte pas de trait');

          /* Les deux liens mènent au contact, qui existe sur la page. */
          assert.deepEqual(m.liensContact, ['#contact', '#contact']);
          assert.ok(m.contactExiste, 'la section #contact existe');

          /* Deux colonnes au bureau, une sur téléphone. */
          const [g, d] = m.colonnes;
          if (format === BUREAU) assert.ok(d.gauche > g.gauche && d.haut === g.haut, `deux colonnes attendues : ${JSON.stringify(m.colonnes)}`);
          else assert.ok(d.gauche === g.gauche && d.haut > g.haut, `une colonne attendue : ${JSON.stringify(m.colonnes)}`);

          for (const [cle, v] of Object.entries(m.contrastes)) {
            assert.ok(v >= 4.5, `contraste « ${cle} » ${v}:1 sous 4,5:1 (${theme})`);
          }
          assert.equal(m.deborde, false, 'la page déborde horizontalement');

          /* Un clic sur une question fermée l'ouvre. */
          await page.locator('#faq details.faq-question').nth(1).locator('summary').click();
          const ouvertes = await page.$$eval('#faq details.faq-question', (ds) => ds.map((d) => d.open));
          assert.deepEqual(ouvertes, QUESTIONS.map((_, i) => i <= 1));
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
