# Le banc de performances

Ce banc mesure une chose : le temps qu'une IA attend avant d'avoir, du brain, tout ce qu'il lui faut pour répondre juste. Il mesure aussi ce que cette réponse coûte (appels, tokens à lire, lectures du disque, mémoire) et ce qu'elle oublie. Il a servi au chantier du 20 décembre 2026 décrit dans [Interroger le brain en un appel](interroger.md), et il reste dans le dépôt pour chaque changement du moteur ou du serveur MCP : on le joue avant, on le joue après, sur les mêmes brains.

## Ce que le banc ne touche jamais

Le brain de la personne, son dossier personnel, le réseau au-delà de l'ordinateur, une API payante. Chaque brain d'essai est fabriqué sous le dossier temporaire du système, avec un dossier personnel à lui. Les embeddings viennent d'un faux service lancé sur l'ordinateur (`tests/perf/embedder.mjs`), qui ne coûte rien.

## Les brains d'essai

`tests/perf/brains.mjs` fabrique un brain à partir d'une graine : les mêmes options donnent le même brain, à l'octet près, sur tous les ordinateurs. Ses mots sont faits de syllabes, ses personnes tirées d'une courte liste de prénoms et de noms. Il n'appartient à personne.

| Ce qui varie | Valeurs |
|---|---|
| La taille | de 100 à 100 000 fiches (`--sizes`) ; à 100 000, seul le texte est indexé |
| L'ontologie | `speaker-fr` (un brain en français : personnes, organisations, interventions, projets, publications), `lab-en` (un laboratoire, en anglais : people, labs, experiments, projects, papers), `plain-en` (trois types seulement) |
| Les champs | chaque ontologie a ses propres champs, sous ses propres noms : rien dans le plugin ne les connaît d'avance |
| La recherche par le sens | avec ou sans (`--no-vectors`) |
| Le catalogue | sans, ou avec des entrées que le brain retrouve sans les garder (`--catalogue 2000`) |
| Le graphe | peu lié ou dense (`--graph dense`) |
| L'API des embeddings | immédiate, ou avec le délai d'une vraie API (`--delay 300`) |

Parmi les fiches de remplissage, quelques-unes sont écrites exprès, et ce qu'une bonne réponse contient est connu avant toute recherche.

## Les questions

Dix questions sont posées à chaque brain. Aucun modèle n'est appelé : un parcours est la suite d'appels qu'une IA soigneuse fait pour une question, écrite une fois (`tests/perf/scenarios.mjs`). Chaque question a deux parcours, celui des sept outils d'avant le chantier (repris de ce qu'une vraie IA a fait le 20 décembre 2026) et celui des outils d'aujourd'hui. Le banc compte les appels, les millisecondes, les tokens que l'IA doit lire (un token pour 3,5 caractères), et compare ce qui est trouvé à ce qui a été planté (rappel et précision).

| Question | Ce qui est planté |
|---|---|
| Une référence exacte | une fiche dont le titre porte un code unique |
| Une personne parmi des homonymes | plusieurs fiches au même nom de famille, une seule est la bonne |
| Tous les événements d'un mois, et avec qui | des événements d'un même mois, écrits une autre année |
| Les événements d'un trimestre, dans l'ordre | les mêmes, sur trois mois |
| Une idée sans mot commun avec la question | des fiches sur une idée, dites avec d'autres mots |
| Un projet, ses décisions et ses leçons | un projet et les fiches qui pointent vers lui |
| Ce qui pointe vers une fiche | une fiche très liée |
| Plusieurs filtres | une année, un domaine, un nombre au-dessus d'un seuil, une case cochée |
| Une question sans réponse | rien : la bonne réponse est « le brain n'a rien » |
| Une fiche modifiée à l'instant | un mot ajouté à une fiche juste avant la question |

## Ce qui est mesuré

- **Le moteur, étape par étape**, dans un programme qui reste ouvert : le regard sur tout le coffre, l'index ouvert, chaque sorte de recherche (à froid, à chaud, question neuve ou déjà vue), une fiche lue, dix fiches lues, les voisines, une liste, l'état du brain.
- **Chaque question par un vrai serveur MCP**, à qui le banc parle par son protocole : son démarrage, ce que sa poignée de main envoie à chaque connexion, ce que le protocole ajoute à un appel, des appels envoyés ensemble, un appel une seconde après le précédent.
- **Un appel dans un programme lancé pour lui**, et le premier appel après qu'une fiche a changé.
- La mémoire et le temps de processeur du serveur.

Chaque mesure est répétée (`--reps`), et le banc garde la médiane, le 95e centile, le minimum et le maximum.

## Lancer le banc

```bash
node tests/perf/bench.mjs                                    # trois brains de 1 000 fiches, un par ontologie
node tests/perf/bench.mjs --sizes 1000,10000 --reps 11 --out apres.json --label apres
node tests/perf/bench.mjs --scripts <dossier scripts d'une autre copie du plugin> --out avant.json --label avant
node tests/perf/bench.mjs --compare avant.json apres.json    # deux passages côte à côte
node tests/perf/bench.mjs --sizes 100000 --profiles lab-en --no-vectors --reps 5
node tests/perf/bench.mjs --delay 300                        # une API d'embeddings à 300 ms
```

`--scripts` joue le banc avec les scripts d'une autre copie du plugin (la version d'avant) sur les mêmes brains : c'est ce qui donne un avant et un après comparables. Un brain déjà fabriqué avec les mêmes options resservira (`--fresh` le refait), et son index est réécrit par les scripts mesurés. Un passage sur six brains de 1 000 et 10 000 fiches prend une vingtaine de minutes ; 100 000 fiches, plus d'une demi-heure.

Ce banc ne se joue pas en même temps que les tests du plugin (`tests/run-all.mjs`) : l'un fausse les temps de l'autre. Les tests du plugin vérifient ce que le moteur répond (la zone `tests/zones/champs.mjs`), jamais à quelle vitesse.

## Les chiffres du 20 décembre 2026

Mesurés sur un ordinateur de bureau sous Windows 11 (24 cœurs logiques), que d'autres programmes occupaient pendant les mesures. Un poste occupé ne fait qu'ajouter du temps : chaque côté a donc été joué deux fois, et chaque chiffre est la plus basse des deux médianes. La première ligne des tableaux sert de témoin : le regard sur tout le coffre est le même code avant et après. À 10 000 fiches, les passages « après » ont tourné sur un poste plus occupé (le témoin y est 1,6 à 1,8 fois plus lent) : une ligne qui paraît un peu plus lente après, comme l'état du brain, est dans ce bruit.

### Le moteur et le serveur

Médianes en millisecondes, sur trois brains (un par ontologie) à chaque taille.

| Mesure | 1 000 fiches, avant | après | 10 000 fiches, avant | après |
|---|---|---|---|---|
| Regard sur tout le coffre (témoin) | 48 à 97 | 68 à 82 | 432 à 483 | 715 à 875 |
| Index vérifié, appels espacés d'une seconde | 53 à 142 | 4,6 à 5,8 | 456 à 497 | 4,5 à 10 |
| Recherche par mots | 2,3 à 2,6 | 0,78 à 0,83 | 2,1 à 3,5 | 0,73 à 1 |
| Recherche par mots et par sens, question déjà vue | 7,9 à 9,9 | 2,8 à 3,5 | 19 à 20 | 7,6 à 16 |
| Dix fiches lues | 8,3 à 10 | 2,8 à 3,1 | 7,3 à 14 | 1,8 à 5,1 |
| Liste de 200 fiches | 89 à 105 | 0,67 à 1,3 | 79 à 98 | 0,44 à 0,78 |
| État du brain | 3,4 à 4,4 | 1,6 à 3,6 | 41 à 47 | 61 à 78 |
| Serveur MCP : une recherche une seconde après la précédente | 61 à 65 | 9,4 à 13 | 473 à 807 | 10 à 16 |
| Serveur MCP : cinq recherches envoyées ensemble | 53 à 163 | 34 à 47 | 53 à 82 | 26 à 51 |
| Serveur MCP : ce que le protocole ajoute à un appel | 0,63 à 1,1 | 0,58 à 1 | 0,46 à 0,87 | 0,69 à 1,4 |
| Mémoire du serveur (Mo) | 109 | 98 à 103 | 267 à 277 | 244 à 249 |
| Tokens envoyés à chaque connexion | 2061 à 2124 | 2623 à 2717 | 2076 à 2309 | 2637 à 2902 |

Ce qui a le plus changé est ce qu'une IA payait à chaque question espacée de plus d'une seconde de la précédente : la relecture de la date de chaque fiche du coffre.

### Les questions

Par le serveur MCP, sur les brains de 10 000 fiches.

| Question | Appels | Tokens lus | Rappel | Temps du serveur (ms) |
|---|---|---|---|---|
| Une référence exacte | 2 → 1 | 703 à 710 → 527 à 619 | 1 → 1 | 156 à 187 → 139 à 212 |
| Une personne parmi des homonymes | 2 → 1 | 596 à 760 → 426 à 639 | 0 à 1 → 1 | 50 à 79 → 17 à 55 |
| Tous les événements d'un mois, et avec qui | 15 → 1 | 7776 à 8259 → 1033 à 1049 | 1 → 1 | 477 à 503 → 43 à 47 |
| Les événements d'un trimestre, dans l'ordre | 4 → 1 | 3481 à 4944 → 2714 à 4180 | 0 → 1 | 98 à 397 → 38 à 48 |
| Une idée sans mot commun avec la question | 4 → 1 | 1215 à 1642 → 828 à 923 | 0,33 à 0,67 → 0,33 à 0,67 | 68 à 75 → 15 à 35 |
| Un projet, ses décisions et ses leçons | 1 à 8 → 2 | 345 à 2455 → 1545 à 1617 | 0 à 1 → 1 | 46 à 262 → 22 à 51 |
| Ce qui pointe vers une fiche | 1 → 1 | 346 à 388 → 185 à 192 | 1 → 1 | 22 à 37 → 3,9 à 11 |
| Plusieurs filtres | impossible → 1 | n/a → 791 à 902 | n/a → 1 | n/a → 45 à 54 |
| Une question sans réponse | 1 → 1 | 530 à 535 → 555 à 561 | 0 → 1 | 39 à 45 → 13 à 30 |
| Une fiche modifiée à l'instant | 1 → 1 | 55 à 58 → 55 à 58 | 1 → 1 | 1723 à 2002 → 1210 à 2237 |

Sur les brains de 1 000 fiches, les appels et le rappel sont les mêmes ; la question « tous les événements d'un mois » y passe de 10 à 15 appels et 3 900 à 7 200 tokens à un appel et environ 1 000 tokens.

Le temps du serveur n'est pas ce que la personne attend. Chaque appel ajoute un tour du modèle, qui se compte en secondes : une question qui passe de quinze appels à un gagne d'abord ces quatorze tours.

### 100 000 fiches

Un brain (`lab-en`), sans recherche par le sens, un seul passage de chaque côté, cinq répétitions.

| Mesure | Avant | Après |
|---|---|---|
| Index vérifié, appels espacés d'une seconde | 7,8 s | 6 ms |
| Serveur MCP : une recherche une seconde après la précédente | 21 s | 0,45 s |
| Recherche par mots | 11 ms | 3,5 ms |
| Dix fiches lues | 35 ms | 3 ms |
| Liste de 200 fiches | 433 ms | 1,3 ms |
| Tous les événements d'un mois | 15 appels, 96 s, rappel 0 | 1 appel, 2,2 s, rappel 1 |
| Les événements d'un trimestre | 4 appels, 164 s, rappel 0 | 6 appels (six pages), 3,4 s, rappel 1 |

À cette taille, le parcours « plusieurs filtres » du banc a un rappel de 0,9 : la réponse tient en plus d'une page de 200 fiches et le parcours ne lit que la première. Le regard sur tout le coffre prend entre 7 et 11 secondes : c'est ce que paient encore le démarrage du serveur et un programme lancé pour une seule question.

### Les variantes

Sur un brain de 1 000 fiches, un passage de chaque côté.

| Variante | Ce qu'elle montre |
|---|---|
| 100 fiches | les mêmes gains, à plus petite échelle : une recherche une seconde après la précédente passe de 117 à 9 ms |
| Sans recherche par le sens | « tous les événements d'un mois » : rappel de 0,8 à 1, de 9 appels à 1 ; « une idée sans mot commun » reste sans réponse, comme attendu |
| Avec un catalogue de 2 000 entrées | l'index vérifié passe de 471 à 41 ms, cinq recherches envoyées ensemble de 1,8 s à 69 ms |
| Graphe dense | « tous les événements d'un mois » : de 15 appels et 9 500 tokens à 1 appel et 1 000 tokens |
| API des embeddings à 300 ms | une question neuve attend l'API (335 ms avant, 350 ms après) ; déjà vue, elle prend 5,5 ms ; cinq questions neuves envoyées ensemble ont leurs réponses en 2 à 3 s avant, 0,4 à 0,6 s après |

### Face aux objectifs

| Objectif | Mesuré à 10 000 fiches, à chaud |
|---|---|
| Recherche structurée sous 50 ms | 0,44 à 0,78 ms (liste de 200 fiches filtrée et triée) |
| Recherche par mots sous 100 ms | 0,73 à 1 ms |
| Dix fiches lues sous 100 ms | 1,8 à 5,1 ms |
| Recherche par mots et par sens sous 300 ms, embedding en cache | 7,6 à 16 ms |
| Une question factuelle simple en un appel | oui : neuf questions sur dix en un appel, la synthèse en deux |
| Récupération complète sous 3 s | oui jusqu'à 10 000 fiches (moins de 0,3 s de serveur, 1 à 2 s juste après une modification) ; 2 à 5 s à 100 000 |

## Les limites

- **Aucune vraie IA n'a été mesurée.** Les parcours sont écrits à la main, d'après ce qu'une IA a fait une fois. Une vraie IA peut faire moins bien (ne pas penser à `brain_timeline`) ou mieux. Mesurer cela demande des appels payants à un modèle, que le banc s'interdit.
- **Le poste n'était pas isolé.** Les petits écarts (une à quelques millisecondes) sont dans le bruit ; seuls les écarts d'un ordre de grandeur sont sûrs. La ligne témoin des tableaux dit le bruit d'un passage.
- **Le rappel de « une idée sans mot commun » (0,33 à 0,67) ne dit rien d'un vrai modèle d'embeddings.** Le faux service du banc fabrique ses vecteurs à partir des mots du texte : il sert à mesurer le temps, et la qualité de la recherche par le sens se juge avec un vrai modèle.
- **Un programme lancé pour une seule question** relit toujours tout le coffre. La ligne de commande n'a donc pas gagné ce que le serveur a gagné (elle a reçu la liste de toutes les fiches qui passent, pas la surveillance du coffre).
- **Le démarrage du serveur** n'a pas changé (0,3 à 0,4 s, plus le regard sur le coffre que la première question payait déjà).
- **Après une modification**, le serveur réécrit l'index avant de répondre : 0,2 à 0,3 s pour 1 000 fiches, 1 à 2 s pour 10 000, comme avant. Seules les fiches modifiées sont réécrites, mais tout le coffre est relu pour les trouver.
- **La copie en ligne** (le Worker) n'a pas été mesurée. Elle a reçu la proximité, la règle du titre et la liste de toutes les fiches qui passent, vérifiées par comparaison avec l'ordinateur sur une fausse base, jamais sur Cloudflare.
- **Le verrou des vecteurs** (un programme qui calcule des vecteurs ne tient plus le verrou de construction pendant l'appel à l'API) est vérifié par un test avec une API lente, pas mesuré par le banc : il ne change pas la vitesse d'une réponse, il change ce qu'elle contient.
- **macOS et Linux** : le banc n'a tourné que sous Windows. Linux surveille le coffre de la même façon. Un Mac ne le surveille pas (voir `docs/interroger.md`) : il relit la date de chaque fiche à chaque appel, un coût qui grandit avec le nombre de fiches et qui n'a pas été mesuré sur un Mac.

## Dans le code

- `tests/perf/brains.mjs` : les brains d'essai et ce qui y est planté.
- `tests/perf/scenarios.mjs` : les questions, leurs deux parcours, le jugement d'une réponse.
- `tests/perf/bench.mjs` : le banc, ses options, le tableau et le fichier qu'il écrit.
- `tests/perf/worker.mjs` : les mesures du moteur dans un programme à part.
- `tests/perf/embedder.mjs` : le faux service d'embeddings, avec un délai réglable.
