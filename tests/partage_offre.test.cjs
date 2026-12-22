// CLAIM-71 (21/12/2026) — Aperçu d'une fiche partagée (LinkedIn, Google, X).
// Décisions du propriétaire : titre « Poste — Employeur, Ville | Claim! »,
// description factuelle, image A3 « La carte en avant », une par métier.
// Contrôles sans réseau : la fiche est rendue par api/offre.js avec une offre factice.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const racine = path.join(__dirname, '..');
const lire = (f) => fs.readFileSync(path.join(racine, f), 'utf8');

const base = {
  id: 'x1', slug: 'actuaire-test', title: 'Actuaire', source: 'test', description_raw: 'Présentation de l\'entreprise.',
  ville: 'FR, Nanterre', contract_type: 'cdi', companies: { name: 'Acme', slug: 'acme' },
  jev_curation_status: 'done', jev_publishable: { specialty: true }, jev_specialty: 'actuariat',
};
async function rendre(offre) {
  const handler = require('../api/offre.js');
  const fetchOrigine = global.fetch;
  global.fetch = async () => ({ ok: true, json: async () => offre });
  try {
    return await new Promise((resolve) => handler({ query: { slug: offre.slug } },
      { status() { return this; }, setHeader() {}, send(v) { resolve(v); } }));
  } finally { global.fetch = fetchOrigine; }
}
const meta = (h, cle) => {
  const m = h.match(new RegExp(`<meta (?:property|name)="${cle}" content="([^"]*)">`));
  return m ? m[1] : null;
};
const adresse = (h) => JSON.parse(h.match(/ld\+json">([\s\S]*?)<\/script>/)[1]).jobLocation.address;

(async () => {
  // 1. Titre : « Poste — Employeur, Ville | Claim! », sans code pays brut.
  const a = await rendre(base);
  assert.ok(a.includes('<title>Actuaire — Acme, Nanterre | Claim!</title>'), 'titre de l\'onglet');
  assert.equal(meta(a, 'og:title'), 'Actuaire — Acme, Nanterre | Claim!');
  assert.equal(meta(a, 'twitter:title'), 'Actuaire — Acme, Nanterre | Claim!');
  const sansVille = await rendre({ ...base, ville: '' });
  assert.ok(sansVille.includes('<title>Actuaire — Acme | Claim!</title>'), 'sans ville : pas de virgule seule');

  // 2. Description factuelle, pas le début de l'annonce.
  const d = meta(a, 'og:description');
  assert.ok(d.startsWith('CDI · Nanterre · Actuariat. Offre de Acme'), d);
  assert.ok(d.includes('candidature se fait chez l&#39;employeur'), d);
  assert.ok(!d.includes('Présentation'), 'pas le début de l\'annonce');
  assert.equal(meta(a, 'twitter:description'), d);

  // 3. Image : une par métier, adresse directe (sans /fr, pas de 301), dimensions déclarées.
  assert.equal(meta(a, 'og:image'), 'https://claimyourjob.com/assets/partage-actuariat.png');
  assert.equal(meta(a, 'twitter:image'), 'https://claimyourjob.com/assets/partage-actuariat.png');
  assert.equal(meta(a, 'og:image:width'), '1200');
  assert.equal(meta(a, 'og:image:height'), '630');
  assert.ok(meta(a, 'og:image:alt'));
  const ia = await rendre({ ...base, jev_specialty: 'ia_data' });
  assert.equal(meta(ia, 'og:image'), 'https://claimyourjob.com/assets/partage-data-ia.png');
  // Métier « autre » ou non publié : l'image générique, jamais une famille inventée.
  for (const extra of [{ jev_specialty: 'autre' }, { jev_publishable: { specialty: false } }, { jev_specialty: null }]) {
    const h = await rendre({ ...base, ...extra });
    assert.equal(meta(h, 'og:image'), 'https://claimyourjob.com/assets/og-image.png', JSON.stringify(extra));
    assert.ok(!meta(h, 'og:description').includes('Actuariat'), JSON.stringify(extra));
  }
  // Plus jamais le logo de l'employeur comme image de partage.
  const logo = await rendre({ ...base, companies: { ...base.companies, logo_url: 'https://exemple.test/logo.png' } });
  assert.equal(meta(logo, 'og:image'), 'https://claimyourjob.com/assets/partage-actuariat.png');
  for (const f of ['assets/partage-actuariat.png', 'assets/partage-data-ia.png']) {
    const png = fs.readFileSync(path.join(racine, f));
    assert.equal(png.readUInt32BE(16), 1200, `${f} : largeur`);
    assert.equal(png.readUInt32BE(20), 630, `${f} : hauteur`);
  }

  // 4. JobPosting : pays et ville séparés ; rien d'inventé.
  assert.deepEqual(adresse(a), { '@type': 'PostalAddress', addressCountry: 'FR', addressLocality: 'Nanterre' });
  assert.deepEqual(adresse(await rendre({ ...base, ville: 'MA, Casablanca' })),
    { '@type': 'PostalAddress', addressCountry: 'MA', addressLocality: 'Casablanca' });
  assert.deepEqual(adresse(await rendre({ ...base, ville: 'UK, London' })),
    { '@type': 'PostalAddress', addressCountry: 'GB', addressLocality: 'London' });
  assert.deepEqual(adresse(await rendre({ ...base, ville: 'Paris' })),
    { '@type': 'PostalAddress', addressCountry: 'FR', addressLocality: 'Paris' });
  assert.deepEqual(adresse(await rendre({ ...base, ville: '' })), { '@type': 'PostalAddress', addressCountry: 'FR' });

  // 5. Échappement.
  const pirate = await rendre({ ...base, title: 'A"><script>1</script>', companies: { name: 'B"<i>', slug: 'b' } });
  assert.ok(!/<meta[^>]*<script>/.test(pirate) && !pirate.includes('content="A">'), 'échappement des balises de partage');

  // 6. Le Worker rend la même page, et l'image a sa source dans le dépôt.
  const copie = lire('src/pages/_offre-rendu.js');
  for (const m of ['descriptionPartage', 'partage-data-ia.png', 'adresseStructuree(ville)']) assert.ok(copie.includes(m), m);
  const source = lire('tools/og-image/partage-metier.html');
  assert.ok(source.includes('Voir l\'offre sur Claim!') && !/\b\d{2,}\s*(offres|employeurs)/.test(source));
  console.log('OK partage des fiches (CLAIM-71)');
})().catch((e) => { console.error(e); process.exit(1); });
