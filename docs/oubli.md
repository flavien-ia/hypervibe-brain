# L'oubli

Le brain oublie comme une mémoire. Une fiche qui ne sert jamais s'efface lentement, et la lettre de la semaine propose d'archiver celles qui se sont le plus effacées. Cette page dit ce que l'oubli mesure, ce qui compte comme un usage, ce que la personne répond, et ce qu'une fiche archivée devient. Décision du 30 novembre 2026.

## D'où vient le mécanisme

Il reprend quatre travaux, lus avant de l'écrire :

- **La « New Theory of Disuse » de Robert et Elizabeth Bjork** (1992) : un souvenir a une force de stockage, son intégration au reste de la mémoire, qui ne se perd jamais, et une force de rappel, qui baisse quand on ne s'en sert pas. Plus la force de stockage est grande, plus la force de rappel baisse lentement. Et un rappel rapporte d'autant plus que le souvenir était presque oublié.
- **ACT-R** (Anderson et Schooler, 1991) : la chance qu'une information resserve décroît en loi de puissance du temps, pas en exponentielle. C'est ce qu'on observe dans le monde lui-même.
- **FSRS**, l'algorithme de révision d'Anki depuis 2023 : chaque souvenir a une stabilité et une vivacité, et chaque révision augmente la stabilité au lieu de remettre seulement la vivacité au maximum.
- **Les mémoires d'agents IA** (Generative Agents de Stanford, MemoryBank, plusieurs articles de 2026) : un oubli qui décroît avec le temps, renforcé à chaque usage, avec un seuil sous lequel on archive.

## Deux nombres par fiche

| Nombre | Ce qu'il dit | Comment il bouge |
|---|---|---|
| **La durabilité** (en jours) | Combien de temps la fiche tient | 17 jours pour une fiche isolée, jusqu'à six fois plus pour une fiche tissée aux autres (la part « liens » de son poids), deux fois plus pour une fiche validée ; chaque usage la multiplie, entre 1,2 quand la fiche était fraîche et 3 quand elle était presque oubliée |
| **La vivacité** (de 0 à 1) | À quel point la fiche est loin d'être oubliée | 1 / (1 + jours sans usage / (9 × durabilité)) : 0,9 après une durabilité, 0,5 après neuf |

Ce que ça donne : une graine isolée que personne n'ouvre passe sous le seuil (0,5) au bout d'environ cinq mois ; une fiche bien tissée, jamais ouverte, au bout de deux à trois ans ; une fiche qui sert régulièrement, jamais.

La vivacité compte pour moitié dans la part « usage » du poids d'une fiche (son Importance) : une fiche oubliée pâlit sur la carte et pèse moins dans le classement des recherches.

## Ce qui compte comme un usage

Au plus un par jour et par fiche : une conversation qui ouvre dix fois la même fiche ne compte qu'une fois.

- **L'IA l'a ouverte** (`brain_get`, `brain_fetch`). Une fiche seulement listée dans des résultats ne compte pas : c'est le garde-fou contre l'auto-renforcement, le même que pour le poids.
- **Une fiche plus récente la lie** : il a fallu y penser pour écrire la nouvelle. L'usage est daté du jour de création de la fiche qui lie.
- **La personne a dit de la garder** : un usage fort, sa durabilité double en plus.

Toutes les fiches partent pleines le jour où le mécanisme est mis en route (la date est gardée dans l'index, `forgetting_since`). Sans cela, des centaines de fiches jamais ouvertes par une IA seraient proposées le premier dimanche.

## Ce qui n'est jamais proposé pour inutilisation

- **Une fiche éternelle** (`eternal: true` dans ses métadonnées, `eternelle` dans un brain au format français) : sa vivacité reste à 1.
- **Une décision ou une leçon** : une leçon qui sert une fois par an fait gagner des heures ce jour-là. Elle est proposée quand une plus récente la remplace : c'est Claude qui le repère en lisant, pendant la revue de la semaine.
- **Les fiches d'archive et la structure** : interventions, publications, événements, conférences, domaines.
- **Les dossiers que le brain garde hors de la recherche** (l'annuaire des contacts) : c'est de la donnée.
- **Une fiche déjà archivée.**

## La lettre et les réponses

La revue de la semaine demande au plus dix fiches sous le seuil, les plus effacées d'abord, jamais une déjà proposée dans les quatre dernières semaines (`reviews/forgetting-proposed.json`). La lettre les donne dans sa section « À oublier », numérotées, chacune avec ce qu'elle garde et depuis quand elle ne sert plus. La personne répond :

| Réponse | Ce qui se passe | Commande |
|---|---|---|
| « forget 1 et 3 » | La fiche est archivée : son statut passe à `archived`, avec ce qu'elle était (`archived_from`) et le jour (`archived_on`) | `forgetting.mjs archive --note <slug>` |
| « keep 2 » | Un usage fort : le jour est ajouté à `kept` dans ses métadonnées, sa durabilité double. Gardée pour la deuxième fois, la réponse propose de la rendre éternelle | `forgetting.mjs keep --note <slug>` |
| « eternal 2 » | Elle ne s'efface plus jamais | `forgetting.mjs eternal --note <slug>` (`--off` pour revenir) |
| rien | Rien ne change ; elle n'est pas reproposée avant quatre semaines | |

Seule la personne archive, garde ou rend éternelle : ces commandes refusent un Claude de fond (`HVBRAIN_WHO=ai:...`). Chaque réponse est une écriture du journal du brain, et `undo.mjs` la reprend. Les marques sont écrites dans la fiche elle-même, pour suivre la synchronisation entre ordinateurs.

Oublier n'est pas retirer. Une fiche dont la personne ne veut pas du tout quitte le brain par `reject.mjs` (« Retirer du brain » dans la vue), et rien ne la réécrit tout seul.

## Une fiche archivée

- Elle est **mise de côté, jamais effacée** : elle sort de la recherche par défaut et des fiches voisines, se retrouve en demandant tout (`everything`), et `brain_get` la lit toujours.
- Elle **revient d'elle-même** le jour où elle resert : la revue de la semaine lance `forgetting.mjs revive --apply`, qui rend à chaque fiche archivée et rouverte depuis son statut d'avant.
- Son poids est réduit (le facteur 0,3 des fiches archivées) : elle ne se met plus en avant.

## Dans le code

- `scripts/forgetting.mjs` : le calcul (`memoryOf`, `vividness`, `grown`), les réglages (durabilité de base, seuil, dix par semaine, quatre semaines de silence), et les commandes `candidates`, `state`, `archive`, `keep`, `eternal`, `revive`.
- `scripts/weights.mjs` : la mémoire de chaque fiche calculée à chaque calcul des poids, gardée dans la table `memory` de l'index, et la vivacité dans la part « usage ».
- `scripts/build.mjs` : les marques des fiches (éternelle, gardée) passées au calcul.
- `scripts/engine.mjs` : les fiches archivées hors de la recherche par défaut et des voisins.
- `skills/review/SKILL.md` : la section « À oublier » de la lettre et les réponses.
- Les vérifications : la zone `tests/zones/oubli.mjs` (le calcul, l'index, les candidates, les réponses, la recherche, le retour d'une fiche).
