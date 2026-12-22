// CLAIM-71 (22/12/2026) — titre de page « Poste — Employeur, Ville | Claim! »
// et adresse JobPosting avec pays et ville séparés. Sans réseau. L'aperçu de
// partage (og:*) n'est pas modifié ici.
const assert = require('node:assert/strict');
const handler = require('../api/offre.js');

const base = { id: 'x1', slug: 'actuaire-test', title: 'Actuaire', source: 'test', description_raw: 'Texte.',
  ville: 'FR, Nanterre', contract_type: 'cdi', companies: { name: 'Acme', slug: 'acme' } };
async function rendre(ville) {
  const origine = global.fetch;
  global.fetch = async () => ({ ok: true, json: async () => ({ ...base, ville }) });
  try {
    return await new Promise((ok) => handler({ query: { slug: base.slug } },
      { status() { return this; }, setHeader() {}, send: ok }));
  } finally { global.fetch = origine; }
}
const titre = (h) => h.match(/<title>(.*?)<\/title>/)[1];
const adresse = (h) => JSON.parse(h.match(/ld\+json">([\s\S]*?)<\/script>/)[1]).jobLocation.address;

(async () => {
  for (const [ville, pays, localite] of [
    ['FR, Nanterre', 'FR', 'Nanterre'], ['MA, Casablanca', 'MA', 'Casablanca'],
    ['UK, London', 'GB', 'London'], ['Paris', 'FR', 'Paris'], ['', 'FR', undefined],
  ]) {
    const h = await rendre(ville);
    assert.deepEqual(adresse(h), { '@type': 'PostalAddress', addressCountry: pays, ...(localite ? { addressLocality: localite } : {}) }, ville);
    assert.ok(!/\([A-Z]{2}, /.test(titre(h)), titre(h));
  }
  assert.equal(titre(await rendre('FR, Nanterre')), 'Actuaire — Acme, Nanterre | Claim!');
  assert.equal(titre(await rendre('')), 'Actuaire — Acme | Claim!');
  console.log('OK titre et ville des fiches (CLAIM-71)');
})().catch((e) => { console.error(e); process.exit(1); });
