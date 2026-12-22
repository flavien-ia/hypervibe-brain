# Les clés de l'IA

La personne garde dans un coffre les clés dont se sert son IA (une clé d'API, un jeton, un compte). Le brain en tient la liste : le nom de chaque clé, son service, les champs que le coffre garde pour elle, à quoi elle sert, comment s'en servir, et les skills qui la nomment. Jamais une valeur. Cette page dit où vit cette liste, comment elle se remplit et ce que la vue en montre. En place depuis le 28 novembre 2026.

## Pourquoi dans le brain

Ce que faisait chaque clé était écrit à la main dans un long fichier d'instructions, chargé à chaque conversation. Le brain tient maintenant cette liste comme il tient les skills et les garde-fous : lue quand on en a besoin, montrée dans la vue, emportée sur les autres ordinateurs avec le brain.

## Où elle vit

`<brain>/executive/keys.json`, à côté des skills et des garde-fous. Des noms, des champs, une description : jamais une valeur. Une description qui ressemble à un secret est refusée (`scripts/secret-scan.mjs`). Le fichier ne part jamais dans la copie en ligne.

## Comment elle se remplit

| Commande | Ce qu'elle fait |
|---|---|
| `keys.mjs sync` | Lit l'inventaire du coffre (les noms et les champs, jamais une valeur) et le range dans le brain. Le coffre doit être ouvert |
| `keys.mjs describe <NOM> --what "..." --how "..."` | Dit à quoi sert une clé et comment s'en servir |
| `keys.mjs state [--name X]` | La liste, avec pour chaque clé les skills qui la nomment, et les clés qu'une skill demande et que le coffre n'a pas |
| `keys.mjs forget <NOM>` | Retire de la liste une clé enlevée du coffre exprès |

Le coffre est celui d'Hypervibe, que le plugin porte. Au démarrage (`/brain:start-brain`), le coffre s'installe dans la partie « La machine », ou plus tard : le démarrage y revient à la fin, ou dès qu'une clé est nécessaire. Il ne s'écarte pas. La relève des clés est une étape de « L'exécutif » : faite une fois la liste lue et chaque clé décrite, elle peut être remise à plus tard.

## Ce que la vue en montre

Le bouton en forme de clé, à côté de l'index, ouvre la page. Chaque clé y dit :

- son nom et son service ;
- **les champs du coffre** : les noms des champs que le coffre garde pour elle (par exemple `client_id`, `refresh_token`, `api_key`), jamais leurs valeurs ; une petite clé dessinée marque un champ secret ;
- à quoi elle sert ;
- **les skills qui la nomment**, visibles sans déplier la clé (depuis le 30 novembre 2026) ;
- dépliée, comment s'en servir.

En bas, les clés qu'une skill demande et que le coffre n'a pas.

La vue ne demande jamais rien au coffre : elle montre ce que le brain a relevé. Le serveur de la vue lit la liste par `keys.mjs state`, dans un programme à part, et rebâtit chaque clé champ par champ, pour qu'aucune autre donnée ne sorte.

**La page s'ouvre tout de suite** (30 novembre 2026). La lecture prend une à deux secondes, parce qu'elle parcourt les skills de tous les plugins. Le serveur la fait donc quelques secondes après son démarrage, garde la dernière réponse et la donne aussitôt, puis relit derrière quand elle a plus de vingt secondes. Quand la liste a changé sur le disque (une relève du coffre), l'ouverture attend la nouvelle lecture. La page lit aussi la liste en avance, trois secondes après l'ouverture de la vue. Seule une toute première ouverture, avant toute lecture, montre un petit indicateur de chargement.

## Dans le code

- `scripts/keys.mjs` : la liste, la relève, les descriptions.
- `scripts/start.mjs` : les étapes `vault` et `keys` du démarrage.
- `live/server.mjs` : la route `/api/keys` (`readAiKeys`, `aiKeys`).
- `live/page/keys-page.js` : la page.
- Les vérifications : la zone `tests/zones/vue.mjs` (la route, les valeurs qui ne sortent jamais, la page) et `tests/zones/cles.mjs`.
