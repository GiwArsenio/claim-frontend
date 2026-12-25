// src/ouverture.js — l'interrupteur de l'Observatoire (CLAIM-61).
//
// false : /observatoire et ses articles répondent, mais en noindex, hors sitemap et
//         sans lien vers eux ; le menu mène à la page « en construction ».
// true  : tout s'ouvre d'un coup. Le menu mène à /observatoire, l'ancienne adresse
//         /claim-observatoire.html y redirige, Google peut indexer les pages.
// Un objet et non une constante : les tests vérifient les deux positions.
export const ouverture = { observatoire: true };
