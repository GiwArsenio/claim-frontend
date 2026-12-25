// src/ouverture.js — ouvrir ou masquer l'Observatoire (CLAIM-61) et la page Entreprises (CLAIM-62).
//
// observatoire
// false : /observatoire et ses articles répondent, mais en noindex, hors sitemap et
//         sans lien vers eux ; le menu mène à la page « en construction ».
// true  : tout s'ouvre d'un coup. Le menu mène à /observatoire, l'ancienne adresse
//         /claim-observatoire.html y redirige, Google peut indexer les pages.
// entreprises : même principe, entre /entreprises et l'ancienne /claim-entreprises.html.
//
// Un objet et non une constante : les tests vérifient les deux positions.
export const ouverture = { observatoire: true, entreprises: true };
