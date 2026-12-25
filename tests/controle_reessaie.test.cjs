/* Le contrôle lancé après une mise en ligne relit une adresse en échec avant de
   conclure (tests-portage/verifier-rendu.js), mais signale toujours un vrai défaut. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const RACINE = path.join(__dirname, '..');
const REDIRIGEES = ['/fr/index.html', '/fr/claim-entreprises.html', '/fr/claim-observatoire.html', '/fr/claim-job-board.html'];

// Un site conforme, sauf /fr/entreprises : 404 pendant ses `rates` premières lectures.
async function controler(rates) {
  const lectures = {};
  const serveur = http.createServer((q, r) => {
    const n = lectures[q.url] = (lectures[q.url] || 0) + 1;
    r.statusCode = REDIRIGEES.includes(q.url) ? 301
      : q.url === '/fr/adresse-inexistante' || (q.url === '/fr/entreprises' && n <= rates) ? 404 : 200;
    r.end(q.url === '/fr/sitemap.xml' ? '<loc>https://claimyourjob.com/fr/offre/essai</loc>' : 'page');
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
  const site = `http://127.0.0.1:${serveur.address().port}/fr`;
  try {
    const p = spawn(process.execPath, ['tests-portage/verifier-rendu.js', '--worker', site, '--ref', site, '--attente', '0'], { cwd: RACINE });
    let sortie = '';
    p.stdout.on('data', (d) => { sortie += d; });
    p.stderr.on('data', (d) => { sortie += d; });
    const code = await new Promise((ok) => p.on('close', ok));
    return { code, sortie, lectures };
  } finally { serveur.close(); }
}

test('un 404 passager est relu : le contrôle passe et le dit', async () => {
  const { code, sortie, lectures } = await controler(2);
  assert.equal(code, 0, sortie);
  assert.equal(lectures['/fr/entreprises'], 3);
  assert.equal(lectures['/fr/job-board.html'], 1, 'une adresse conforme n\'est pas relue');
  assert.match(sortie, /à l'essai 3/);
});

test('un 404 qui dure reste un échec', async () => {
  const { code, sortie, lectures } = await controler(Infinity);
  assert.equal(code, 1, sortie);
  assert.equal(lectures['/fr/entreprises'], 6);
  assert.match(sortie, /statut 404 \(attendu 200\), après 6 essais/);
});
