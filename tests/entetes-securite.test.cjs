// CLAIM-72 : en-têtes de sécurité sur toutes les réponses du Worker (sans CSP).
const assert = require('node:assert/strict');
const { test } = require('node:test');

const ATTENDUS = {
  'strict-transport-security': 'max-age=86400',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'SAMEORIGIN',
  'referrer-policy': 'strict-origin-when-cross-origin',
};

function verifier(reponse, cas) {
  for (const [nom, valeur] of Object.entries(ATTENDUS)) {
    assert.equal(reponse.headers.get(nom), valeur, `${cas} : ${nom}`);
  }
  assert.equal(reponse.headers.get('content-security-policy'), null, `${cas} : pas de CSP pour l'instant`);
}

test('redirection, page absente, domaine inconnu et page statique portent les en-têtes', async () => {
  const { default: worker } = await import('../src/index.js');
  const env = { ASSETS: { fetch: async () => new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } }) } };
  verifier(await worker.fetch(new Request('https://claimyourjob.fr/'), env), 'redirection .fr');
  verifier(await worker.fetch(new Request('https://exemple.workers.dev/'), env), 'domaine non configuré');
  const page = await worker.fetch(new Request('https://claimyourjob.com/fr/'), env);
  assert.equal(page.status, 200);
  verifier(page, 'page statique');
  const absente = await worker.fetch(new Request('https://claimyourjob.com/page-inconnue.html'),
    { ASSETS: { fetch: async () => new Response('', { status: 404 }) } });
  verifier(absente, 'page absente');
});

test("un en-tête déjà posé par une page n'est pas écrasé", async () => {
  const { avecEntetesSecurite } = await import('../src/index.js');
  const r = avecEntetesSecurite(new Response('x', { headers: { 'X-Frame-Options': 'DENY' } }));
  assert.equal(r.headers.get('x-frame-options'), 'DENY');
});
