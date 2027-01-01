# Les tests du site : lesquels lancer ?

Document écrit le 26/11/2026 à partir de la lecture de `tools/run-tests.cjs`, `package.json`,
`.github/workflows/deploy.yml`, `.github/workflows/nuit.yml` et de `tests/`. Tout se lance depuis la racine du dépôt.

## 1. Les familles

Le lanceur `tools/run-tests.cjs` range chaque fichier `tests/*.test.cjs` dans une famille (`node tools/run-tests.cjs --liste`
les affiche). Chaque fichier tourne dans son propre processus. Un fichier rangé dans aucune famille fait échouer le lanceur.
Il y a 64 fichiers `*.test.cjs` : 27 + 34 + 1 + 2 (deux ajoutés le 04/12/2026 pour CLAIM-74, voir 6).

| Option | Fichiers | Ce que ça vérifie |
|---|---|---|
| `--famille=statique` | 27 | Le code et les fichiers du site, sans réseau et sans navigateur (cartes, texte, dates, consentement, jetons de design, hooks de l'agent…). |
| `--famille=navigateur` | 34 | Le site ouvert dans un vrai Chromium (Playwright) sur un serveur local : parcours, accessibilité, affichage selon la largeur, survol, thème. |
| `--famille=visuel` | 1 | Le rendu comparé au pixel aux images de `captures/reference/`. Jamais lancé par défaut. |
| `--famille=production` | 2 | Le site en ligne (SEO des offres, Google Analytics). Jamais lancé par défaut. |

Autres options : `--fichier=tests/x.test.cjs` (un seul fichier), `--liste` (affiche sans lancer),
`--shard=2/10` (la deuxième des dix parts de la sélection, découpée par poids), `--delai=<ms>` (délai maximal par fichier ;
12 minutes par défaut), `--live` (voir « Pièges »).

Sans option (`npm test`) : toutes les familles sauf `visuel` et `production`, soit 27 + 34 = 61 fichiers (59 au relevé du 26/11/2026).

Un fichier absent, vide ou sans code de sortie compte comme un échec, jamais comme une réussite.

## 2. Quelle famille lancer ?

| Ma tâche | Je lance |
|---|---|
| Retouche de texte ou de style, document | `--famille=statique` |
| Un test précis que je viens d'écrire ou de modifier | `--fichier=tests/x.test.cjs` |
| Changement de comportement dans le navigateur (clic, filtre, fiche, mise en page) | `statique` puis `--fichier=` sur les tests concernés, puis `--famille=navigateur` si le changement est large |
| Avant de demander une fusion | `statique` en local. La CI relance ensuite `statique` et l'alignement du rendu sur la PR (`pr.yml`, voir 3), mais **pas le navigateur** : pour un changement de comportement, lance aussi les tests navigateur concernés. La suite complète seulement si on le demande. |
| Vérifier le site en ligne | `--famille=production` (parle au vrai site, ne bloque rien) |
| Comparer le rendu au pixel | `--famille=visuel` (voir « Pièges ») |

Les tests navigateur demandent Chromium (`npx playwright install chromium`).

## 3. Ce que fait la CI

`pr.yml` « Contrôles sur PR » (ajouté le 27/11/2026) se déclenche sur chaque pull request vers `main` (`pull_request`, rien d'autre). Un seul job `statique` (délai 10 min), mêmes étapes et mêmes versions que le job du même nom de `deploy.yml` : `--famille=statique`, puis `npm run aligner:rendu:verifier`. Un nouveau commit sur la PR annule le contrôle précédent. Ce workflow ne publie rien, ne reçoit aucun secret et n'a que le droit de lire le dépôt. Il ne lance ni le navigateur, ni la production, ni le visuel : ceux-là, comme la mise en ligne, n'ont lieu qu'après la fusion.

Après la fusion, c'est la chaîne ci-dessous (`deploy.yml`) qui s'exécute, déploiement compris.

`deploy.yml` (se déclenche à chaque push sur `main`, et à la main via `workflow_dispatch`) :

1. `statique` « Contrôles statiques » : `--famille=statique`, puis `npm run aligner:rendu:verifier`. C'est la porte : tout attend ce job.
2. `tests` « Navigateur 1/10 à 10/10 » (après `statique`) : `--famille=navigateur --shard=i/10`, dix parties en parallèle depuis le 01/01/2027 (CLAIM-214), équilibrées par la table `POIDS` de `tools/run-tests.cjs` : y ajouter tout nouveau fichier de plus de 30 secondes. Largeurs d'écran : `LARGEURS: '360,768,1280'`.
3. `production` « Contrôles de production » (après `statique`) : `--famille=production`, `continue-on-error: true`, ne bloque pas.
4. `visuel` « Rendu visuel (indicatif) » (après `statique`) : `--famille=visuel`, `continue-on-error: true`, ne bloque pas.
5. `deploy` « Déployer sur Cloudflare » : attend seulement `statique` et `tests`. Il prépare les assets, déploie avec wrangler, puis vérifie le site en ligne et les redirections.

`nuit.yml` (tous les jours à 03:12 UTC, ou à la main) : `statique`, `navigateur` en dix parties parallèles (« Nuit 1/10 à 10/10 », avec les six largeurs 360, 390, 768, 769, 1280, 1920 car `LARGEURS` n'est pas défini), `visuel` et `production` (ces deux-là sans bloquer). Le job « Suite complete » donne le verdict : vert seulement si les statiques et les dix parties le sont. Il ne publie rien et ouvre une issue GitHub « Suite de nuit rouge » si la nuit échoue.

## 4. Durées

- Famille `statique` : **environ 2 secondes** (bilan du lanceur : 2,0 s puis 1,8 s sur deux lancements, 26 fichiers sur 26 réussis ; 1,83 s mesurées au chronomètre), mesurée le 26/11/2026 dans la copie de travail de l'agent, après `npm ci`, avec ce document présent.
- Suite complète `npm test`, relevé du propriétaire du 26/11/2026 : 59 fichiers sur 59 réussis en 21 min 17 s (session de test sur l'environnement de développement) ; fichier le plus lent : `survol-a07-lisibilite`, environ 240 s.
- Source du lanceur : un fichier a 12 minutes au plus (`DELAI_DEFAUT`).

## 5. Pièges connus

- `deploy.yml` : le job `deploy` n'a pas de condition de branche (relu aujourd'hui : le seul `if:` du fichier est sur la dernière étape). Constat antérieur, non revérifié aujourd'hui : il ne faut jamais lancer un workflow à la main (`workflow_dispatch`).
- Constat antérieur, non revérifié aujourd'hui : le job « visuel » échoue par conception. Le code dit qu'une référence appartient à la machine qui l'a produite (`tests/captures-visuel.test.cjs`) ; ne pas le « corriger », ne pas régénérer `captures/reference/*.png` (`CLAUDE.md`).
- `npm run test:production` lance `--live`, qui exécute **tous les fichiers** (64 aujourd'hui), y compris `visuel` et toute la famille navigateur, pas seulement `production`. Pour la production seule : `--famille=production`.
- Les listes de `tools/run-tests.cjs` ne déclarent plus que des fichiers qui s'exécutent (26 `statique`, 2 `production`). Avant le 26/11/2026 elles en annonçaient 30 et 5 : 7 fichiers de `tests/` qui ne se terminent pas par `.test.cjs`, donc jamais lancés par `--famille`, avaient été retirés des listes. Ce ne sont pas des tests : `aide-parcours.cjs`, `captures-reference.cjs` et `survol-a07-aide.cjs` sont des aides importées par les tests navigateur ; `audit-survol.cjs`, `verifier-production.cjs`, `verifier-reference-prod.cjs` et `verifier-chrome-prod.cjs` sont des outils à lancer à la main (`node tests/<nom>.cjs`), qui affichent un constat sans jamais rendre de code d'échec. Aucun n'est lancé par un workflow (`nuit.yml` ne cite `aide-parcours.cjs` que dans un commentaire). Pour savoir ce qui s'exécute vraiment, se fier au compte de `--liste`.
- Les commentaires de `deploy.yml` sont en retard : « dix-huit fichiers » pour la porte statique et « 37 fichiers » pour l'ancienne chaîne ; la porte en exécute 26 aujourd'hui.
- Les poids de `POIDS` (secondes, « machine locale ») ne servent qu'à équilibrer les parties de la CI ; un fichier absent compte pour 15.
- Les mesures de largeur faites en local ne prouvent rien : les polices de la CI sont plus larges (`CLAUDE.md`).

## 6. Mesure d'audience et tests (CLAIM-74, 04/12/2026)

Les tests qui ouvrent le vrai site comptaient comme des visiteurs dans Google Analytics. Règle : tout navigateur ouvert
dans `tests/`, `tools/` ou `scripts/` appelle `bloquerMesure(contexte ou page)` de `tests/aide-mesure.cjs` (un seul
endroit, liste des domaines de mesure). `tests/mesure_hors_tests.test.cjs` (statique) échoue sinon. Côté site, la balise
Google et Clarity ne se chargent pas quand `navigator.webdriver` est vrai ; `tests/mesure_automatise.test.cjs`
(navigateur) vérifie qu'un navigateur automatisé n'envoie aucune requête de mesure. Si un test navigateur a besoin que
Clarity se charge, il simule un humain (`webdriver` faux), voir `tests/clarity-consentement.test.cjs`.

## 7. Non vérifié

- La durée de `navigateur` et de la suite complète : seul le relevé du propriétaire ci-dessus existe, je ne l'ai pas rejoué.
- Les tests `navigateur`, `visuel` et `production` n'ont pas été lancés pour ce document.
- Le contenu de `npm run aligner:rendu:verifier` (script Python) n'a pas été lu ni lancé.
- Les durées en CI : non relevées. Seuls les réglages (délais, découpage) ont été lus.
- Si les jobs de CI passent réellement aujourd'hui : non observé.
