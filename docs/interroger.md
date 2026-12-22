# Interroger le brain en un appel

Ce que l'IA attend quand elle interroge le brain, ce sont surtout ses propres allers-retours : le protocole MCP ajoute moins d'une milliseconde à un appel, chaque tour du modèle coûte des secondes. Depuis le 20 décembre 2026, les outils du brain sont faits pour qu'une question trouve sa réponse entière en un appel, deux pour une synthèse. Cette page dit ce que chaque outil sait faire depuis, et ce qui garde l'index à jour sans relire le coffre à chaque question. Les mesures sont dans [Le banc de performances](performances.md).

## Les champs d'une fiche

Une fiche porte ce que la personne a décidé qu'elle porte : le jour d'une intervention, un score, une case cochée, une liste. L'index ne gardait rien de tout cela. Aucun outil ne pouvait montrer un tel champ, filtrer dessus ni trier par lui, et « les interventions de mars 2025 » n'avait pas de bonne réponse : la chronologie allait par le jour où la fiche a été écrite.

Chaque champ de l'en-tête qui n'appartient pas au format (titre, statut, dates de la fiche, dans la langue du brain) est maintenant indexé, quel que soit son nom. Rien dans le plugin ne connaît le nom d'un champ : les champs d'un brain sont ceux de ses fiches. Le genre d'une valeur se lit sur la valeur elle-même :

| Genre | Exemples |
|---|---|
| date | `2025-03-18`, `2025-03-18T09:30`, un mois `2025-03` |
| nombre | `412`, `-3.5` (une année seule, `2024`, est un nombre) |
| drapeau | `true`, `false` |
| texte | tout le reste |

Une liste donne une ligne par valeur. Le genre d'un champ est celui de la plupart de ses valeurs.

L'IA apprend les champs sans les demander : le sommaire envoyé à l'ouverture de la conversation les nomme par type, les dates d'abord (« intervention: date_evenement (date), audience (number)... »). `brain_stats` donne le détail (combien de fiches portent le champ, son étendue, ses valeurs quand il y en a peu), et `brain_get` rend les champs de la fiche ouverte (`fields`).

Un brain construit avant ce changement n'a rien à faire : son index est d'une version plus ancienne, il se réécrit seul, une fois, à la première question.

## Les plus proches ou toutes celles qui passent

`brain_search` rend les fiches les plus proches d'une question, dix par défaut. Il ne peut pas dire « les voilà toutes ». Une IA à qui on demandait toutes les interventions d'un mois cherchait, ouvrait les résultats un par un, et en oubliait.

`brain_timeline` rend désormais toutes les fiches qui passent des filtres, dans l'ordre, par pages :

- `total` dit combien il y en a, `next` où commence la page suivante (`offset`). Une liste vide veut dire qu'il n'y en a pas.
- `by` nomme la date qui ordonne les fiches et que `since` et `until` bornent : le jour où la fiche a été écrite par défaut, `updated`, ou un champ des fiches (le jour où l'événement a eu lieu). Un champ de nombre ordonne par lui. Demandée par un champ, la liste ne rend que les fiches qui le portent.
- `where` filtre sur les champs : `{"audience": {"gte": 300}, "remuneree": true}`. Les comparaisons : égal, `gte`, `gt`, `lte`, `lt`, `ne`, `in`, `prefix`, `exists`. Un mois (`2025-03`) vaut pour le mois entier. Les clés du format se filtrent de la même façon (`created`, `updated`, `status`, `title`, sous leurs deux noms dans un brain français), et `{"links": "<slug>"}` rend les fiches qui pointent vers une fiche.
- `type`, `domain`, `nature` comme dans la recherche ; `order: "asc"` pour les plus anciennes d'abord.
- Demandée entre deux dates sans `by`, la liste dit aussi quelles autres dates des fiches tombent dans la période (`also`, avec l'argument à passer) : la question « que s'est-il passé en mars » porte rarement sur le jour où une fiche a été écrite.

Un filtre sur un champ que le brain n'a pas répond par une erreur qui nomme les champs qu'il a, jamais par une liste vide.

La ligne de commande pose la même liste : `query.mjs timeline --by <champ> --where '<json>' --order asc --offset <n>`.

La copie en ligne du brain y répond aussi, depuis le 20 décembre 2026. Les questions posées à sa base sont celles de l'ordinateur, écrites une seule fois (`listSql`, dans `scripts/fields.mjs`), et un test compare les deux réponses. Ce qui diffère :

- Elle rend les fiches sans leur texte : `show` et la lecture de plusieurs fiches en un appel restent à l'ordinateur.
- Elle ne garde pas les natures : `nature` y répond par une erreur qui le dit.
- Les champs d'une fiche partent avec son texte, jamais sans lui. Ceux d'une fiche privée ne partent que si la personne a choisi de copier ses fiches privées, et un lecteur sans le droit aux fiches privées ne les lit jamais : pour lui, aucun filtre ni aucun ordre sur un champ ne fait passer une fiche privée, et l'état du brain ne décrit que les champs des autres fiches.
- Une copie faite avant cette version reçoit la table des champs à la synchronisation suivante ; son serveur se remet à jour par `cloud.mjs deploy`, que la synchronisation réclame.

## Plusieurs fiches en un appel

- `brain_get` prend `slugs` : jusqu'à 50 fiches en un appel, dans un budget de caractères partagé entre elles (40 000 par défaut). Un texte qui ne tient pas est coupé à un paragraphe et dit où reprendre. `missing` nomme les fiches qui n'existent pas.
- `show: "text"`, sur une recherche ou une liste, rend chaque fiche avec son texte, ses champs et ses liens : ce qu'un `brain_get` aurait apporté au tour suivant. `show: "fields"` rend seulement les champs.
- `brain_search` prend `where` comme la liste.

Une fiche rendue avec son texte compte comme lue par l'IA, comme une fiche ouverte (le journal des lectures, l'oubli, le poids).

## Quand le brain n'a rien

La recherche par le sens rend toujours les fiches les moins éloignées, même quand rien ne répond à la question. Un résultat trouvé par le sens seul porte maintenant `closeness`, entre 0 et 1 : des résultats tous trouvés par le sens seul, avec une proximité basse, veulent dire que le brain n'a sans doute rien sur le sujet. Les instructions du serveur le disent à l'IA. La copie en ligne du brain dit la même proximité.

## Une fiche demandée par son titre

Une question qui est le titre d'une fiche, à la casse, aux accents et à la ponctuation près, rend cette fiche en premier. Sur un brain d'essai de dix mille fiches, une personne demandée par son nom arrivait derrière une fiche qui la citait souvent, et un projet demandé par son titre exact n'était pas dans les six premiers résultats. La copie en ligne suit la même règle.

## Un index à jour sans relire le coffre

Avant chaque réponse, le brain vérifie que son index est à jour. Il le faisait en lisant la date de chaque fiche du coffre : 50 à 150 millisecondes pour mille fiches, une demi-seconde pour dix mille, près de huit secondes pour cent mille, à chaque appel espacé de plus d'une seconde du précédent.

Le serveur MCP, qui reste ouvert le temps d'une conversation, surveille maintenant le coffre sous Windows et Linux (`fs.watch`, un par dossier, sans option récursive). Tant que rien n'a bougé, il ne relit rien. Ce qui tient la garantie :

- Un dossier est surveillé avant d'être lu : une fiche écrite entre les deux est vue.
- Avant de se fier à la surveillance, le serveur laisse au système un tour de boucle pour dire ce qui a bougé : une fiche modifiée l'instant d'avant un appel est vue par cet appel.
- Toutes les 30 secondes au plus, le coffre est relu en entier quand même, au cas où le système aurait manqué un changement (un disque réseau, un dossier synchronisé).
- Si la surveillance échoue (trop de dossiers, un système qui la refuse), le coffre est relu à chaque appel. `HVBRAIN_WATCH=off` la coupe.
- **Sur un Mac, le coffre n'est jamais surveillé : il est relu à chaque appel.** macOS signale ce qui a bougé avec un retard qu'il choisit, et une fiche modifiée juste avant une question manquait à la réponse sans un mot (vu sur les Mac de GitHub, version 0.26.0).
- Une lecture commencée après l'arrivée d'une question vaut pour elle : des questions envoyées ensemble ne relisent le coffre qu'une fois.
- Un programme lancé pour une seule question (la ligne de commande) lit toujours le coffre lui-même.
- Une question n'attend jamais qu'un autre programme ait fini d'écrire l'index : elle répond avec l'index tel qu'il est, et sa réponse dit alors qu'une fiche écrite à l'instant peut manquer.
- Ce cas ne dure plus que le temps d'écrire le texte. Un programme qui calcule des vecteurs tenait le verrou de construction pendant tout son travail, l'attente de l'API des embeddings comprise : une fiche écrite pendant ce temps manquait aux réponses. Depuis le 20 décembre 2026, il écrit le texte, relâche ce verrou, puis fait ce qui est long (l'API, les fichiers de vecteurs à réparer) sous un second verrou, celui des vecteurs, qui sert seulement à ce que deux programmes ne paient jamais les mêmes vecteurs. Un vecteur qui revient pour une fiche partie entre-temps n'est pas gardé, et une fiche modifiée entre-temps reste due.

Quand rien n'a bougé, l'index n'est plus ouvert qu'en lecture. Il était ouvert en écriture à chaque appel, ses tables déclarées à nouveau, puis fermé et rouvert en lecture.

## Prêt avant la première question

La première question d'une conversation payait ce que le serveur n'avait pas encore fait : le regard sur tout le coffre et, pour une recherche par le sens dont la clé est dans un coffre de clés, la lecture de cette clé, qui prend des secondes et tenait tout le serveur arrêté. Le serveur fait maintenant les deux dès qu'il a répondu à la poignée de main : il met l'index à jour, surveille le coffre, et demande la clé sans s'arrêter. Une question qui arrive pendant ce temps attend ce même travail, jamais un second. Rien n'est demandé au coffre de clés quand la clé est dans le `.env` du brain. `HVBRAIN_WARM=off` rend le comportement d'avant.

## Plusieurs questions à la fois

Le serveur prenait ses questions l'une après l'autre : trois recherches envoyées ensemble par une IA attendaient l'API des embeddings trois fois de suite. Seule la mise à jour de l'index passe encore à tour de rôle. Chaque réponse lit ensuite l'index par sa propre connexion, et plusieurs attendent l'API ensemble.

## Ce que chaque conversation paie

Les instructions du serveur et les descriptions de ses outils entrent dans le contexte de l'IA à chaque conversation. Les nouveaux arguments les ont fait passer de 2 100 à 2 300 tokens à 2 600 à 2 900, selon le brain d'essai. C'est le prix d'une question en un appel : la question « toutes les interventions d'un mois » coûtait à elle seule entre 3 900 et 8 300 tokens de réponses, elle en coûte environ 1 000. La copie en ligne, qui annonce maintenant la liste de toutes les fiches qui passent, paie environ 340 tokens de plus par connexion. Un test borne la taille des deux jeux d'outils.

Les réglages de `brain.json` ne sont plus relus à chaque ligne d'une réponse : ils le sont quand le fichier change.

## Dans le code

- `scripts/fields.mjs` : le genre d'une valeur, les lignes d'une fiche, le schéma par type, les filtres (`whereSql`), les questions de la liste (`listSql`), partagées avec la copie en ligne.
- `scripts/build.mjs` : la table `field` et ses index, le schéma écrit dans l'index (`meta.fields`), la surveillance du coffre (`vaultStamp`, `vaultMoved`, `looks`), les deux verrous (`buildLock`, `vectorsLock`), le texte écrit sous le premier (`pass`) et les vecteurs calculés sous le second (`vectorWork`).
- `scripts/engine.mjs` : `freshDb` (l'index ouvert en lecture quand rien n'a bougé), `list` (toutes les fiches qui passent), `search` (`where`, `show`, `closeness`), `get` (`fields`).
- `scripts/tool.mjs` : les outils (`brain_timeline`, `brain_get` avec `slugs`), la mise à jour à tour de rôle (`freshInTurn`), le préchauffage (`warmUp`).
- `scripts/query.mjs` : la même liste en ligne de commande.
- `templates/cloud/worker.js` (`list`) et `scripts/cloud.mjs` (la table `field` de la copie, les champs envoyés avec leur fiche) : la même liste en ligne.
- `scripts/tools.mjs` : les descriptions (`LOCAL`, les arguments du serveur de l'ordinateur) et la consigne de routage des instructions.
- `scripts/summary.mjs` : la ligne des champs du sommaire.
- `scripts/embeddings.mjs`, `scripts/lib.mjs` : la clé demandée sans arrêter le serveur (`warmKey`, `hypervibeVaultLater`), les réglages lus une fois (`config`).
- `scripts/mcp.mjs` : les réponses de front, le préchauffage après la poignée de main.
- `templates/cloud/worker.js` : la proximité et la règle du titre, pour que la copie en ligne réponde comme l'ordinateur (la parité est vérifiée par `tests/banc-cloud.mjs`).
- Les vérifications : la zone `tests/zones/champs.mjs`.
