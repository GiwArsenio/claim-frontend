/* CLAIM-180 — Accueil : la section Observatoire dit la même chose que les articles,
   et ses liens passent sous /fr. Sans navigateur. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const section = html.match(/<section class="obs"[\s\S]*?<\/section>/)[0];
const texte = section.replace(/<[^>]+>/g, '|').replace(/&nbsp;/g, ' ');

test('les chiffres de l\'accueil sont ceux des articles', async () => {
  const { RELEVE: r, SALAIRES: s, METIER: m } = await import('../src/pages/articles.js');
  const part = (n) => `${Math.round(n / r.total * 100)} %`;
  const outils = Object.fromEntries(m.outils);
  const autres = m.outils.filter(([nom]) => nom !== 'Python').slice(0, 2).map(([nom, n]) => `${nom} (${part(n)})`);
  const date = new Date(r.date + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  for (const attendu of [
    `|${s.apec.mediane} 000 €|`, `|1 sur ${Math.round(s.total / s.affichent)}|`, `${s.affichent} offres sur ${s.total}`,
    `|${part(outils.Python)}|`, `Devant ${autres.join(' et ')}`, `|${part(r.idf)}|`,
    `${r.total} annonces d'actuariat`, `relevé Claim! du ${date}`, `sur ${r.total} CDI et CDD`,
    `${s.annonces.length} salaires affichés`, `${m.total} offres analysées`,
  ]) assert.ok(texte.includes(attendu), `accueil à mettre à jour : « ${attendu} »`);
  assert.equal(m.outils[0][0], 'Python', 'Python n\'est plus l\'outil le plus cité');
});

test('chaque article ouvert est présenté, avec son titre, et les liens existent', async () => {
  const { ARTICLES } = await import('../src/pages/articles.js');
  const { cheminMarche } = await import('../src/maillage.js');
  const liens = [...section.matchAll(/href="(\/observatoire\/[^"]+)">([^<]+)</g)].map((x) => [x[1], x[2].replace(/&nbsp;/g, ' ')]);
  const nu = (t) => t.replace(/&nbsp;|\u00a0/g, ' ').replace(/&#39;|’/g, "'");
  for (const [chemin, titre] of liens) {
    assert.ok(ARTICLES[chemin] && ARTICLES[chemin].ouvert, chemin);
    assert.equal(titre, nu(ARTICLES[chemin].titre), chemin);
  }
  assert.equal(liens.length, 3);
  assert.equal(cheminMarche('/observatoire'), '/fr/observatoire');
  assert.equal(cheminMarche('/claim-entreprises.html'), '/fr/entreprises');
});
