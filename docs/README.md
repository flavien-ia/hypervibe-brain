# La documentation du plugin

Ce dossier explique comment le plugin fonctionne, sujet par sujet. Il est écrit pour nous aujourd'hui, en français, et servira de base à la documentation publique.

Une page dit ce que fait le plugin et pourquoi, sans recopier le code. Elle se termine par les fichiers concernés et les vérifications du banc qui la couvrent, pour qu'on sache où regarder quand elle ne suffit plus.

## Les pages écrites

| Page | Ce qu'elle explique |
|---|---|
| [Ce qui tourne tout seul est approuvé sur chaque ordinateur](approbations.md) | Les empreintes et les approbations par ordinateur (garde-fous, skills, programmes, juges, registre des données, dossiers suivis), le lanceur des garde-fous, ce qui était déjà en place, les règles d'un juge, les limites |
| [Les journaux du brain](journal.md) | Où va chaque ligne, le fichier par mois, les lignes silencieuses, qui lit quoi |
| [La mémoire de l'IA entre dans le brain](memoire.md) | La sauvegarde, la mise de côté, les registres par lots, la relecture, le verrou et le retour arrière |
| [Les réglages propres à chaque brain](reglages.md) | Où se met chaque sorte de règle propre à une personne, qui la lit et quand, les clés de `brain.json`, les réglages des suggestions et des rappels des leçons |
| [Les clés de l'IA](cles.md) | La liste des clés que le brain tient sans aucune valeur, sa relève depuis le coffre, ce que la vue en montre et pourquoi la page s'ouvre tout de suite |
| [L'oubli](oubli.md) | La durabilité et la vivacité d'une fiche, ce qui compte comme un usage, ce qui n'est jamais proposé, la lettre et les réponses, une fiche archivée |
| [La sauvegarde du brain](sauvegarde.md) | Ce qu'elle prend (tout le brain), ce qu'elle ne prend jamais, le contrôle des secrets avant chaque commit et la façon d'autoriser une ligne retenue à tort |
| [Le rythme du brain](rythme.md) | Les deux horloges, le tic commun, la pile d'un juge, ce qui se passe quand un passage est long, la source qui attend un coffre fermé |
| [Interroger le brain en un appel](interroger.md) | Les champs des fiches indexés quels que soient leurs noms, la liste de toutes les fiches qui passent, plusieurs fiches en un appel, un index à jour sans relire le coffre, le serveur prêt avant la première question |
| [Le banc de performances](performances.md) | Les brains synthétiques, les questions à réponse connue, ce qui est mesuré et comment, les chiffres avant et après le 20 décembre 2026, les limites |

## Les pages à écrire

Ces sujets ne sont expliqués aujourd'hui que dans les commentaires du code et dans `CHANGELOG.md`.

| Sujet | Où est l'explication pour l'instant |
|---|---|
| Les juges : lancement étanche, limites, preuve de lecture | `scripts/judge.mjs`, `scripts/readers/opened.mjs` |
| Les sources : les trois genres, la confiance, les modèles standard | En-tête de `scripts/sources.mjs`, `templates/sources/` |
| L'annulation d'une écriture | `scripts/undo.mjs`, `scripts/before.mjs` |
| La sauvegarde et la synchronisation entre ordinateurs | `scripts/save.mjs`, `scripts/sync.mjs` |
| Le démarrage et la première grande session (les neuf étapes, les cinq blocs, la page) | `scripts/start.mjs`, `scripts/start-page.mjs` (la page du démarrage), `scripts/ledger.mjs`, `skills/_catch-up/` |
| Ce que la machine peut écrire dans une fiche (créer, ajouter un fait, tenir une zone machine, proposer) | En-tête de `scripts/notes.mjs` (la règle post-veto, `factRefusal`), `scripts/fact.mjs`, `templates/brain/*/WRITING_RULES.md` (règle 7) |
| La validation d'une graine | `scripts/promote.mjs`, `scripts/review.mjs` (les promotions de la revue), `live/page/validate.js` |
| Le retrait d'une fiche dont la personne ne veut pas, et ce qui l'empêche de revenir | En-têtes de `scripts/reject.mjs` et `scripts/rejected.mjs`, `live/page/removal.js` |
| Ce qu'une fiche privée laisse sur l'ordinateur | En-têtes de `scripts/engine.mjs` et `scripts/cloud.mjs` |
| L'index et la recherche (la construction de ce qui a changé, les suggestions à chaque message) | En-têtes de `scripts/build.mjs`, `scripts/engine.mjs`, `scripts/suggest.mjs`, `scripts/hook-suggest.mjs` |
| Le logo de ce que lit une source (où il est cherché, ce qui est gardé, les initiales sinon) | En-tête de `scripts/logo.mjs`, `skills/_own-source/` |
| La vue en direct (son jeton, ses routes, sa mise à jour) | `live/README.md`, `live/server.mjs`, `live/page/main.js` |
| Le coffre et les connexions | `scripts/health.mjs`, `scripts/judge-token.mjs`, `scripts/vault-queue.mjs` (l'attente d'une source et la place du jeton des juges sont déjà dans [Le rythme du brain](rythme.md)) |
| Le banc d'essai, ses scènes, ses chapitres et les vérifications par partie | En-tête de `tests/run-all.mjs` (tous les morceaux, de front), de `tests/banc.mjs` (les scènes), `tests/parcours/*.mjs` (les chapitres), `tests/zones/*.mjs` |

## Règles d'écriture de ces pages

- Une page, un sujet, un titre qui le nomme.
- Les faits datés quand ils expliquent un choix (« depuis le 18 novembre 2026 »).
- Les chiffres mesurés sur un vrai brain, pas des ordres de grandeur supposés.
- Quand le code change, la page change dans le même commit.
