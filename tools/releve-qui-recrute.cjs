/* Calcule les chiffres de l'article « Qui recrute des actuaires » (src/pages/articles.js).
   Lecture seule de l'API publique. Usage : node tools/releve-qui-recrute.cjs
   Affiche l'objet RELEVE à recopier, puis les annonces écartées, à relire. */
'use strict';
const API = 'https://claim-api-production-06b3.up.railway.app/api/v1/jobs?contract=cdi,cdd&specialty=actuariat&per_page=300&limit=300';
const nu = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const lire = async (lieu) => {
  const r = await fetch(API + (lieu ? `&lieu=${lieu}` : ''));
  if (!r.ok) throw new Error(`API : HTTP ${r.status}`);
  const d = await r.json();
  if (d.pagination.total > d.data.length) throw new Error('plus de 300 offres : ajouter la pagination');
  return d.data;
};
const compter = (cles) => {
  const m = new Map();
  for (const c of cles) m.set(c, (m.get(c) || 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'));
};
const ASSUREURS = ['assureur', 'mutuelle', 'bancassureur', 'groupe_protection_sociale', 'reassureur'];
const TYPES = { cabinet_conseil: 'Cabinets de conseil', cabinet_recrutement: 'Cabinets de recrutement', courtier: 'Courtiers', insurtech: 'Insurtechs', autorite_publique: 'Autorité publique' };
const DOMAINES = { 'Tarification / Pricing': 'Tarification', 'Provisionnement / Réserves': 'Provisionnement', 'Modélisation / Modèle interne': 'Modélisation', 'IFRS 17 / IFRS 9': 'IFRS 17 et IFRS 9', ALM: 'ALM (gestion actif-passif)' };

(async () => {
  const [toutes, paris, idf] = await Promise.all([lire(), lire('paris'), lire('ile-de-france-hors-paris')]);
  const stage = (o) => /\bstag/.test(nu(o.title));
  // Souscription, visite de risques et grands comptes : un autre métier, sauf si le titre dit « actuaire ».
  const autre = (o) => /souscri|underwrit|inspecteur risques|client executive/.test(nu(o.title)) && !/actuair|actuari/.test(nu(o.title));
  const ecartes = toutes.filter((o) => !stage(o) && autre(o));
  const offres = toutes.filter((o) => !stage(o) && !autre(o));
  const ville = (o) => nu(o.ville).replace(/^[a-z]{2}, /, '');
  const dans = (...v) => offres.filter((o) => v.includes(ville(o))).length;
  const parmi = (liste) => { const ids = new Set(liste.map((o) => o.id)); return offres.filter((o) => ids.has(o.id)).length; };
  const nParis = parmi(paris);
  const employeurs = compter(offres.map((o) => o.companies.name));
  console.log(JSON.stringify({
    date: new Date().toISOString().slice(0, 10), total: offres.length, employeurs: employeurs.length, ecartes: ecartes.length,
    paris: nParis, idf: nParis + parmi(idf), laDefense: dans('puteaux', 'courbevoie', 'la defense', 'defense', 'paris la defense'),
    boisColombes: dans('bois-colombes'), nanterre: dans('nanterre'), lyon: dans('lyon', 'villeurbanne', 'tassin-la-demi-lune'), sansVille: dans('', 'france'),
    premiers: employeurs.slice(0, 10),
    types: compter(offres.map((o) => ASSUREURS.includes(o.companies.company_type) ? 'Assureurs, mutuelles et assimilés' : TYPES[o.companies.company_type] || `À CLASSER : ${o.companies.company_type}`)),
    domaines: compter(offres.flatMap((o) => [...new Set(o.expertises || [])])).slice(0, 7).map(([d, n]) => [DOMAINES[d] || d, n]),
  }, null, 1));
  console.log(`\nStages écartés : ${toutes.filter(stage).map((o) => o.title).join(' | ') || 'aucun'}`);
  console.log(`Autres métiers écartés :\n${ecartes.map((o) => `- ${o.companies.name} : ${o.title}`).join('\n')}`);
})().catch((e) => { console.error(e.message); process.exit(1); });
