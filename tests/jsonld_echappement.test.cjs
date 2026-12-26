/* CLAIM-178 — Un nom d'employeur contenant « </script> » ne casse ni la fiche
   ni ses données structurées, dans les deux copies du rendu. */
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const EMPLOYEUR = 'Acme </script><i id=pirate>';
const offre = {
  id: 'x1', slug: 'actuaire-test', title: 'Actuaire', source: 'test', contract_type: 'cdi',
  description_raw: 'Un texte assez long pour servir de description. '.repeat(3),
  companies: { name: EMPLOYEUR, slug: 'acme' },
};

async function parApi() {
  const handler = require('../api/offre.js');
  const origine = global.fetch;
  global.fetch = async () => ({ ok: true, json: async () => offre });
  try {
    return await new Promise((fin) => handler({ query: { slug: offre.slug } },
      { status() { return this; }, setHeader() {}, send: fin }));
  } finally { global.fetch = origine; }
}
async function parWorker() {
  const m = await import(pathToFileURL(path.join(__dirname, '../src/pages/_offre-rendu.js')).href);
  m.configurerUrls('https://api.test', 'https://claimyourjob.com/fr');
  return (await m.construire(offre, 'https://claimyourjob.com/fr/offre/actuaire-test')).html;
}

(async () => {
  for (const [nom, rendre] of [['api/offre.js', parApi], ['src/pages/_offre-rendu.js', parWorker]]) {
    const html = await rendre();
    const bloc = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];
    assert.equal(JSON.parse(bloc).hiringOrganization.name, EMPLOYEUR, nom);
    assert.ok(!html.includes('<i id=pirate>'), nom + ' : balise injectée');
  }
  console.log('OK données structurées échappées (statique)');
})().catch((e) => { console.error(e); process.exit(1); });
