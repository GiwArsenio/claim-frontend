# Identité visuelle de Claim!

Rangé le 09/12/2026 (session cloud), à la demande du propriétaire. Ce dossier **n'est pas servi par le site** :
`scripts/prepare-assets.sh` ne copie que les pages `*.html`, `assets/` et `logos/`. Il sert de mémoire.

## Ce qui est en ligne (source de vérité)
- Le logo du site est du **texte « Claim! » plus une bande corail dessinée en CSS** : voir `assets/theme.css`
  (section « CORAIL », classes `.logo`, `.bm-logo`, `.ft-logo`, `.logo-c`). Décision du propriétaire, 08/12/2026.
- Couleurs : teal `#006876` (`--teal-fond`), corail `#d9542f` (`--corail`), corail pâle `#ffe6dc`, blanc `#fff`.
- Police : Inter 900, interlettrage -0,05 em, bande inclinée de -2°, haute de 0,46 em, placée à 48 % de la hauteur.
- `assets/favicon.png` et `assets/apple-touch-icon.png` ont été remplacés le 09/12/2026 par les fichiers de `favicon/`.

## `logo/` : déclinaisons du logo retenu (PNG)
Générées le 09/12/2026 avec la police Inter du site et les mêmes règles que le CSS.
- `claim-logo-clair.png` : texte teal, fond transparent (pour fond clair).
- `claim-logo-sombre.png` : texte blanc, fond transparent (pour fond sombre ou teal).
- `claim-logo-sur-blanc.png`, `claim-logo-sur-teal.png` : mêmes logos avec leur fond.
- `claim-monogramme.png` : « C! » blanc avec bande corail sur carré teal arrondi.
- Pas de SVG : le logo est du texte, un SVG exigerait de convertir les lettres en tracés (non fait).

## `favicon/` : nouveau favicon (branché sur le site le 09/12/2026)
- `favicon-512.png`, `apple-touch-icon-180.png`, `favicon-32.png`, `favicon-16.png`, `favicon.ico` (16, 32, 48 px).
- Monogramme « C! » blanc, bande corail, fond teal. `favicon-512.png` = `assets/favicon.png` ; `apple-touch-icon-180.png`
  = `assets/apple-touch-icon.png`. `og-image.png` (image de partage) n'a pas été changée et montre encore l'ancien logo.
  Pas vérifié : l'aspect du 16 px dans un onglet réel.

## `explorations/` : pistes étudiées le 08/12/2026
- `maquettes-logo/` : les 12 pistes de stylisation (tampon, pastille, surligneur, monogramme, bouton, élan,
  histogramme, relief, plume, et trois variantes de surligneur : trait, plein, double passage) et `canvas.json`
  (position des planches). Ce sont les sources des maquettes, pas des images.
- `gen*.py` : scripts qui ont produit ces fichiers. Servent de trace ; non rejoués.
- Les maquettes de **couleurs** (corail retenu ; vermillon, terracotta, mandarine, bleu nuit, framboise, prune,
  vert sapin, indigo) et de pages complètes (49 Mo) ne sont **pas** dans le dépôt, volontairement. Elles existent en
  artefacts Claude privés du compte du propriétaire, par exemple « Claim! — logo surligné en corail » et
  « Claim! plus chaleureux — accueil et offres ». Seules trois valeurs sont retrouvées avec certitude : corail
  `#d9542f`, framboise `#b4236a`, bleu nuit `#0b1c2c` ; les autres teintes ne sont pas notées ici (non vérifié).
