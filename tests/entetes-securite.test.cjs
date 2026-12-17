// CLAIM-72 : en-têtes de sécurité sur toutes les réponses du Worker.
// CLAIM-135 : CSP en mode rapport seul (Report-Only), jamais bloquante.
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
  assert.equal(reponse.headers.get('content-security-policy'), null, `${cas} : pas de CSP bloquante`);
  verifierPolitique(reponse.headers.get('content-security-policy-report-only'), cas);
}

// Contenu minimal de la politique : chaque directive porte au moins ces sources.
const MINIMUM = {
  'default-src': ["'self'"],
  'script-src': ["'self'", 'https://www.googletagmanager.com', 'https://www.clarity.ms'],
  'style-src': ["'self'"],
  'font-src': ["'self'"],
  'img-src': ["'self'", 'data:', 'https://logos.hunter.io', 'https://www.google.com', 'https://*.gstatic.com'],
  'connect-src': ["'self'", 'https://claim-api-production-06b3.up.railway.app', 'https://*.google-analytics.com', 'https://*.clarity.ms'],
  'object-src': ["'none'"],
  'frame-ancestors': ["'self'"],
};

function verifierPolitique(politique, cas) {
  assert.ok(politique, `${cas} : Content-Security-Policy-Report-Only présente`);
  const directives = Object.fromEntries(politique.split(';').map((d) => d.trim().split(/\s+/)).map(([n, ...v]) => [n, v]));
  for (const [nom, sources] of Object.entries(MINIMUM)) {
    assert.ok(directives[nom], `${cas} : directive ${nom}`);
    for (const source of sources) assert.ok(directives[nom].includes(source), `${cas} : ${nom} contient ${source}`);
  }
  // Mode rapport seul sans envoi externe : ni report-uri ni report-to.
  assert.ok(!('report-uri' in directives) && !('report-to' in directives), `${cas} : aucun envoi de rapport`);
  // Aucun joker large : pas de « * » seul ni de « https: » seul.
  for (const [nom, sources] of Object.entries(directives)) {
    assert.ok(!sources.includes('*') && !sources.includes('https:'), `${cas} : ${nom} sans joker large`);
  }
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

test('la CSP rapport seul ne remplace pas une politique posée par une page', async () => {
  const { avecEntetesSecurite } = await import('../src/index.js');
  const r = avecEntetesSecurite(new Response('x', { headers: { 'Content-Security-Policy-Report-Only': "default-src 'none'" } }));
  assert.equal(r.headers.get('content-security-policy-report-only'), "default-src 'none'");
  assert.equal(r.headers.get('strict-transport-security'), 'max-age=86400', 'durée HSTS inchangée');
});
