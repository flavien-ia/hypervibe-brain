# La sauvegarde du brain

Le brain est un dépôt git. La sauvegarde commite ce qui est au repos, puis pousse si la personne l'a accepté (`autoPush` dans `brain.json`). Cette page dit ce qu'elle prend, ce qu'elle ne prend jamais, et ce qui se passe quand un fichier semble contenir un secret.

## Quand elle tourne

- **Le soir**, dans la routine du soir (`routines.mjs`), après les sources et la construction de l'index.
- **Dans la journée**, par le programme de fond (le hub), sans pousser.
- **À chaque synchronisation** entre deux ordinateurs (`sync.mjs`), qui commite avant de tirer et de pousser.

## Ce qu'elle prend

**Tout le brain**, depuis le 4 décembre 2026 : tout ce que le `.gitignore` du brain laisse passer. Avant, elle ne prenait qu'une liste (les fiches, les vecteurs, les sources, quelques réglages), et l'étage exécutif n'entrait dans aucun commit : les skills de la personne, ses garde-fous, ses consignes, la liste de ses clés restaient sur un seul ordinateur, alors que tout le reste de la documentation disait qu'ils la suivaient.

Ce qui n'a pas changé :

- **Le repos** : une fiche modifiée attend trente minutes sans bouger avant d'être commitée (une session l'écrit peut-être encore). Une fiche nouvelle ou supprimée part tout de suite, comme ce que les programmes du brain écrivent (l'état des sources, les vecteurs, les journaux, les réglages).
- **Le repos vaut aussi pour tout ce qu'une main écrit ailleurs** (une skill, un script, un fichier posé dans le brain), nouveau ou modifié : trente minutes sans bouger. Le banc des deux ordinateurs l'a montré le jour du changement : sans cela, la sauvegarde emportait le brouillon qu'une autre session venait d'écrire.
- **Les fiches non valides** restent hors de git, les autres partent.
- **Ce qu'un contrôle propre au brain refuse** reste aussi hors de git, sans retenir le reste (voir plus bas).
- **Un fichier en conflit** n'est jamais commité tel quel, et une fusion laissée à moitié arrête la sauvegarde.
- **Ce que seul le poste qui fait tourner les sources calcule** (les vecteurs, les revues, l'état des sources) n'est commité que par lui.

## Ce qu'elle copie d'abord

Depuis le 4 décembre 2026, chaque sauvegarde commence par copier dans le brain ce que la plateforme de l'IA garde sur l'ordinateur et qui ne peut pas y être relié (`platform-keep.mjs`) : ses réglages (`executive/computers/<poste>.settings.json`, pour référence), les consignes des tâches planifiées (`executive/scheduled-tasks/`), la liste des plugins installés (`executive/plugins.json`). Une copie qui ne change rien n'écrit rien, et ces fichiers partent dans le commit tout de suite, sans repos.

Des réglages qui semblent contenir une clé ne sont pas copiés : la sauvegarde écrit `NOT kept`, nomme la variable et jamais sa valeur, et finit en échec pour que l'alerte du soir prévienne. Le reste est sauvegardé normalement. `"keepPlatform": false` dans `brain.json` coupe ces copies. Le détail est dans [l'étage exécutif](executive.md).

## Ce qu'elle ne prend jamais

Quel que soit le `.gitignore` (un brain créé il y a longtemps en a un plus ancien) :

| Quoi | Pourquoi |
|---|---|
| `.env` et `.env.*`, où qu'ils soient | Ils portent des secrets |
| `index/*.sqlite*` | L'index se refait depuis les fiches |
| `index/reads.jsonl`, `index/mcp-journal.jsonl` | Ce que l'IA a lu sur cet ordinateur, jamais partagé |
| `vault/danger-zone/` | Ne quitte jamais l'ordinateur |
| `node_modules/` | Se réinstalle |
| Un fichier de plus de 50 Mo | Un hébergeur le refuse, et la poussée échouerait ensuite chaque soir. Il est nommé, et la sauvegarde finit en échec |

## Aucun secret ne part avec une sauvegarde

Avant chaque commit, ce que le commit **ajoute** est lu par le contrôle des secrets du plugin (`secret-scan.mjs`) : un fichier nouveau en entier, un fichier modifié par les seules lignes que sa modification ajoute.

- Un fichier dont une ligne ajoutée ressemble à un secret **reste hors du commit**. Les autres partent.
- La sauvegarde dit le fichier, la ligne et le genre (un mot de passe, une clé, une adresse de serveur avec son compte), **jamais la valeur**, et finit en échec : l'alerte du soir prévient la personne, et `/brain:status` donne le détail.
- Une ligne déjà dans git n'est pas relue : elle est partie depuis longtemps, et retenir le fichier ne la ferait pas revenir.
- Ne sont pas lus : ce que des programmes écrivent comme donnée (le catalogue, l'index, les journaux, l'état des sources), un fichier qui n'est pas du texte, un fichier de plus de 2 Mo. Mesuré le 4 décembre 2026 sur un brain de 13 000 fichiers : le catalogue des publications et les vecteurs donnaient 79 fausses alertes (des adresses avec leurs paramètres), le reste 11.

Le remède normal : ranger la valeur dans un coffre et ne garder que son nom dans le fichier. Pour une ligne retenue à tort, la personne l'autorise une fois :

| Commande | Ce qu'elle fait |
|---|---|
| `save-secrets.mjs check` | Ce que la prochaine sauvegarde retiendrait, sans rien commiter |
| `save-secrets.mjs allow <fichier>` | Les lignes suspectes de ce fichier sont saines : `brain.json` garde leur empreinte (`save.allowed`), pas la ligne. Une autre ligne suspecte du même fichier sera encore retenue. Refusé à une IA de fond |

## Quand le commit est refusé

Un brain peut avoir son propre contrôle avant chaque commit (un hook git), avec des règles que le plugin ne connaît pas. Le 23 décembre 2026, un tel contrôle a refusé trois fiches pour la forme de leur source : 107 fichiers sont restés hors de git avec elles, et la sauvegarde suivante aurait échoué aussi, même les fiches corrigées. Depuis le 24 décembre :

- **Ce que le refus nomme est mis de côté**, avec la phrase du contrôle, et le reste est commité. Un contrôle qui s'arrête au premier fichier refusé est rappelé jusqu'à ce qu'il laisse passer (vingt tours au plus). La sauvegarde finit en échec, pour que l'alerte du soir prévienne.
- **Gitleaks ne nomme rien, on le lui demande** (29 décembre 2026, `scripts/gitleaks.mjs`). Ce détecteur, que beaucoup d'ordinateurs lancent avant chaque commit (Hypervibe Code l'installe), refuse le commit en ne donnant qu'un nombre : une fausse clé dans la documentation d'une skill, ou un titre du journal qui y ressemble, et toute la sauvegarde restait sur l'ordinateur. La sauvegarde lui demande maintenant un rapport, sur un index à elle, met de côté les fichiers qu'il nomme avec la ligne et le genre, jamais la valeur, et sauvegarde le reste. `save-secrets.mjs check` montre aussi ce que Gitleaks refuserait, et `allow <fichier>` écrit les lignes autorisées par la personne dans `.gitleaksignore`, à la racine du brain, là où Gitleaks les lit. Rien ne le contourne : ce qu'il refuse ne part pas sans cette parole.
- **Un refus qui ne nomme aucun fichier** (le détecteur de secrets absent, un disque plein) reste le refus de toute la sauvegarde : rien ne permet de deviner quel fichier est en cause.
- **Un commit qui échoue remet l'index de git comme il l'a trouvé** : il en retire ce qu'il y avait mis, jamais ce qu'une autre session avait préparé.
- **Une sauvegarde passe sur ce qu'une ancienne version a laissé préparé** : une suppression déjà inscrite n'est pas inscrite une seconde fois (git répond sinon « pathspec did not match any files »), et un fichier jamais commité puis disparu n'est rien à commiter.
- **Les renommages ne sont pas suivis** : quand une fiche supprimée ressemble à une fiche nouvelle, git les annonce comme un renommage, et la suppression restait hors de toute sauvegarde.

## Dans le code

- `scripts/save.mjs` : la sauvegarde. `scripts/lib.mjs` : `NEVER_SAVED`, `SAVE_MAX_BYTES`, ce qui est dérivé (`DERIVED`, `ownership.derived` dans `brain.json`).
- `scripts/save-secrets.mjs` : le contrôle avant commit, `check` et `allow`.
- `scripts/gitleaks.mjs` : ce que Gitleaks refuse, fichier par fichier, et ce que la personne autorise.
- `scripts/git.mjs` : le commit de chemins nommés (`commitPaths`) et la poussée. `refusedBy`, dans `save.mjs`, lit ce qu'un refus nomme.
- Les vérifications : la scène de la sauvegarde de `tests/zones/ecritures.mjs`.
