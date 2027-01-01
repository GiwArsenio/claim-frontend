const assert = require('node:assert/strict');
const test = require('node:test');
const { corpsNormalise, construireCorps } = require('../src/pages/_offre-normalise.js');

test('corpsNormalise utilise les sections prêtes et conserve les blocs', () => {
  const html = corpsNormalise({
    status: 'ready',
    sections: [
      { key: 'overview', block_ids: ['b001'] },
      { key: 'missions', block_ids: ['b002'] },
    ],
    blocks: [
      { id: 'b001', kind: 'paragraph', text: 'Contexte exact' },
      { id: 'b002', kind: 'list', ordered: false, items: [{ kind: 'list_item', text: 'Mission exacte' }] },
    ],
  });
  assert.match(html, /section-overview/);
  assert.match(html, /Présentation du poste/);
  assert.match(html, /<li><p>Mission exacte<\/p><\/li>/);
});

test('corpsNormalise rejette une référence inconnue et laisse le repli intact', () => {
  assert.equal(corpsNormalise({ status: 'ready', sections: [{ key: 'missions', block_ids: ['missing'] }], blocks: [] }), null);
  assert.equal(construireCorps({ normalized: { status: 'fallback' } }, '<p>Legacy</p>'), '<p>Legacy</p>');
});

test('la fiche ne répète pas l\'annonce dans un bloc « texte original » (CLAIM-207)', async () => {
  const { construire } = await import('../src/pages/_offre-rendu.js');
  const html = await construire({
    title: 'Actuaire', slug: 'actuaire', source: 'test', companies: { name: 'Test' },
    description_raw: 'Tarifer les risques du portefeuille.',
    original: { available: true, kind: 'description_raw', content: 'Tarifer les risques du portefeuille.' },
  }, 'https://claimyourjob.com/fr/offre/actuaire');
  const page = typeof html === 'string' ? html : html.html || JSON.stringify(html);
  assert.match(page, /Tarifer les risques du portefeuille/);
  assert.doesNotMatch(page, /texte original|texte-original|original-sure/i);
});

test('contrat legacy conservé sans normalized', () => {
  assert.equal(construireCorps({}, '<p>Ancien corps</p>'), '<p>Ancien corps</p>');
});

test('un bloc dupliqué ne produit pas deux affectations visibles', () => {
  const html = corpsNormalise({
    status: 'ready',
    sections: [
      { key: 'overview', block_ids: ['b001'] },
      { key: 'missions', block_ids: ['b001'] },
    ],
    blocks: [{ id: 'b001', kind: 'paragraph', text: 'Texte unique' }],
  });
  assert.equal(html.match(/Texte unique/g).length, 1);
});

test('corpsNormalise garde un titre qui porte du contenu (aucune perte)', () => {
  const normalized = {
    status: 'ready',
    blocks: [
      { id: 'b001', kind: 'heading', inlines: [{ text: 'Vos missions principales seront' }] },
      { id: 'b002', kind: 'paragraph', inlines: [{ text: 'Encadrer les equipes' }] },
    ],
    sections: [{ key: 'missions', block_ids: ['b001', 'b002'] }],
  };
  const html = corpsNormalise(normalized);
  assert.match(html, /Vos missions principales seront/,
    'un titre porteur de contenu doit rester visible');
  assert.match(html, /Encadrer les equipes/);
});

test('corpsNormalise ne double pas un titre identique au libelle de rubrique', () => {
  const normalized = {
    status: 'ready',
    blocks: [
      { id: 'b001', kind: 'heading', inlines: [{ text: 'Vos missions' }] },
      { id: 'b002', kind: 'paragraph', inlines: [{ text: 'Encadrer les equipes' }] },
    ],
    sections: [{ key: 'missions', block_ids: ['b001', 'b002'] }],
  };
  const html = corpsNormalise(normalized);
  const titres = html.match(/<h2>Vos missions<\/h2>/g) || [];
  assert.equal(titres.length, 1, 'le libelle ne doit apparaitre qu une fois');
  assert.match(html, /Encadrer les equipes/);
});

test('corpsNormalise reconnait un titre egal au libelle malgre casse et accents', () => {
  const normalized = {
    status: 'ready',
    blocks: [
      { id: 'b001', kind: 'heading', inlines: [{ text: 'PROFIL RECHERCHÉ' }] },
      { id: 'b002', kind: 'paragraph', inlines: [{ text: 'Actuaire confirme' }] },
    ],
    sections: [{ key: 'profile', block_ids: ['b001', 'b002'] }],
  };
  const html = corpsNormalise(normalized);
  const titres = html.match(/<h2>/g) || [];
  assert.equal(titres.length, 1, 'un seul h2 attendu');
  assert.match(html, /Actuaire confirme/);
});
