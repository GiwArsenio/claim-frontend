/* Offres de test de la page « Stages en actuariat » (CLAIM-163). Aucune donnée réelle. */
'use strict';
const VILLES = ['FR, Paris', 'FR, Paris', 'FR, Puteaux', 'FR, Saint Denis', 'FR, Paris', 'FR, Nantes'];
const EMPLOYEURS = [['Assurance Alpha', 'alpha'], ['Mutuelle Bêta', 'beta'], ['Conseil Gamma', 'gamma']];
const STAGES = Array.from({ length: 30 }, (_, i) => ({
  id: `stage-${i}`,
  slug: `stage-actuariat-chargé-${i}`,
  title: i === 0 ? 'STAGE - Chargé d&apos;études <b>S2</b> à 100 $& H/F H/F' : `Stage actuariat ${i} (F/H)`,
  ville: i === 7 ? 'FR, Saint-Denis' : VILLES[i % 6],
  contract_type: 'stage',
  published_at: new Date(Date.now() - i * 86400000).toISOString(),
  expertises: ['Solvabilité II', 'ALM', 'IFRS 17 / IFRS 9', 'Réassurance'].slice(0, i % 5),
  teletravail: i % 2 ? { libelle: 'Télétravail 2 j/sem' } : null,
  source: EMPLOYEURS[i % 3][1],
  companies: { name: EMPLOYEURS[i % 3][0], slug: EMPLOYEURS[i % 3][1], logo_url: null },
}));
module.exports = { STAGES };
