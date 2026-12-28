# Ce qui tourne tout seul est approuvé sur chaque ordinateur

Un brain est un dossier qui voyage : un second ordinateur, une copie restaurée, une synchronisation. Une partie de ce qu'il contient n'est pas du savoir, elle décide de ce qui s'exécute. Depuis le 27 novembre 2026 (audit de sécurité), rien de cela ne tourne sur un ordinateur avant que la personne l'y ait approuvé, et tout changement redemande son accord.

## Ce qui est approuvé

| Quoi | Ce que couvre son empreinte | Tant que ce n'est pas approuvé |
|---|---|---|
| Un garde-fou de l'étage exécutif | Son fichier, les fichiers qu'il nomme à côté de lui (`with`), les fichiers du brain qu'il importe, et son branchement (moment, outils visés) | Il n'est pas branché. S'il l'était et qu'il a changé, la version approuvée tourne, depuis sa copie gardée à côté des réglages ; jamais approuvé ici, il ne tourne pas et ne bloque rien (plus bas, « Ce qui tourne pendant qu'un garde-fou attend ») |
| Une skill de l'étage exécutif | Tous les fichiers de son dossier | Elle n'est pas reliée au dossier de la plateforme |
| Un programme du brain (source de genre `script` ou `step`) | Son `run.mjs`, les fichiers du brain qu'il importe ou lance, et ce qui dans son `source.json` décide de ce qui tourne | Il n'est pas lancé |
| Un juge (source de genre `claude`, `live`) | Ses instructions, ses outils (`allowedTools`), les programmes du brain que ses règles lui permettent de lancer | Il ne lit rien, sa pile continue de se remplir |
| Une entrée du registre des données (`brain.json`, `data`) | Les services nommés (schéma, hôte, port), les noms des clés envoyées, les fichiers ouverts | Elle n'est ni interrogée chaque soir ni lue par `brain_fetch`, qui dit pourquoi |
| Un dossier suivi (`sources.watch`) | Son chemin | Il n'est pas parcouru, et aucun juge ne reçoit le droit de l'ouvrir |

Les approbations vivent dans les réglages de l'ordinateur (`~/.hypervibe-brain/config.json`, clé `trusted`), jamais dans le brain : ce qui arrive par une synchronisation ne peut pas s'approuver lui-même.

Ce qui ne redemande rien : une pause, un rythme, un plafond, un modèle, la taille d'un lot, une route ajoutée vers un service déjà approuvé. Ce sont des réglages que le plugin écrit lui-même, et ils ne changent ni ce qui s'exécute ni où partent les clés.

## Qui approuve

La personne, jamais l'IA. **Le chemin dépend de l'ordinateur, et une seule commande le connaît** (27 décembre 2026) : `node scripts/trust.mjs state`. Quand quelque chose attend, son champ `how` dit quoi faire (`do`) et donne les commandes à lancer. Le bloc de règles du brain, les refus du verrou, le lanceur des garde-fous et les skills renvoient tous là, et aucun ne nomme un chemin lui-même :

| L'ordinateur | Ce que dit `how` |
|---|---|
| Il demande le geste de la personne | `open` : la page d'accord, et elle seule |
| Il ne le demande pas, dans Claude Code | `chat`, puis `window` si aucune confirmation ne peut être montrée |
| Il ne le demande pas, dans une autre IA | `window` |

Avant, chacun le disait à sa façon, sans connaître l'ordinateur : là où le geste est demandé, une session qui saute les confirmations était renvoyée vers une fenêtre de terminal qui ne pouvait rien approuver.

Les deux chemins d'un ordinateur qui ne demande pas le geste, depuis le 29 novembre 2026 :

**Dans la conversation, par défaut.** La personne dit à Claude « approuve ce qui attend dans mon brain ». Claude lance `node scripts/trust.mjs chat`, seule sur sa ligne. Le verrou du plugin (`hook-locks.mjs`) reconnaît cette commande et elle seule : il liste ce qui attend, avec, pour ce qui a changé, les fichiers modifiés depuis l'approbation et le dernier commit qui les touche (le brain est un dépôt git) ; il écrit un ticket à côté des réglages (`~/.hypervibe-brain/approval-ticket.json` : ce qui a été montré, avec l'empreinte de chaque chose, pour dix minutes) ; et il répond « ask ». La plateforme montre alors ce texte à la personne dans sa propre demande de confirmation, à laquelle l'IA ne peut pas répondre. Si elle clique sur Autoriser, la commande tourne : elle prend le ticket (il ne sert qu'une fois) et approuve ce qu'il montre, chaque chose seulement si elle n'a pas changé depuis qu'elle a été montrée. Si elle refuse, rien n'est approuvé.

Le verrou refuse cette commande sous toute autre forme : enchaînée ou redirigée, tapée dans le terminal de la personne (qui a un clavier devant lui), ou d'un script du même nom ailleurs que dans le plugin. Il refuse aussi à l'IA toute écriture du ticket. Une session qui saute les confirmations (`bypassPermissions`, `dontAsk`) est renvoyée vers la fenêtre : personne n'y verrait la demande.

**La fenêtre, en secours.** Quand aucune confirmation ne peut être montrée (les hooks du plugin ne sont pas chargés, un autre outil que Claude Code, une session qui saute les confirmations), `node scripts/trust.mjs window` ouvre un terminal à la personne. Il montre chaque chose en attente dans les mêmes mots, et demande oui ou non : Entrée seule n'est plus une réponse (elle laissait tout en attente à qui la prenait pour un oui), et « détails » montre d'abord les fichiers et les outils. Les commandes qui approuvent depuis un terminal (`trust.mjs approve`, `trust.mjs guide`, `sources.mjs trust`, `executive.mjs trust`) refusent de tourner sans clavier devant elles, et le verrou du plugin les refuse à l'IA. **Une fenêtre qui ne demanderait rien n'est pas ouverte** (27 décembre 2026) : sur un ordinateur qui demande le geste, `trust.mjs window` ouvre la page d'accord (`opened: "accord"`) ; si rien n'attend, il le dit (`opened: false`). Avant, la fenêtre s'ouvrait, disait une phrase et se refermait aussitôt, et la réponse annonçait `opened: true`.

**Ce qui attend pour la même raison est demandé une fois** (6 décembre 2026). Un fichier partagé du brain avait changé de deux lignes ; douze sources s'en servaient, et le terminal posait douze questions à la suite. Les deux chemins regroupent maintenant ce qui attend par cause :

- **Un fichier a changé.** Les choses dont les fichiers approuvés ont changé sont regroupées par les fichiers qui ont changé. La cause est dite une fois : le fichier, son dernier enregistrement, les lignes retirées et ajoutées depuis l'approbation (huit au plus, « détails » montre le reste), puis la liste de ce qui s'en sert, avec ce que chacun dit faire. Un oui approuve le lot.
- **C'est nouveau sur cet ordinateur.** Ce qui n'a jamais été approuvé ici est regroupé par genre : les garde-fous, les skills, les programmes, les dossiers suivis.
- **Le reste est demandé seul.** Une entrée du registre des données surtout : où partent les clés se lit entrée par entrée, jamais dans un lot.

Dans le terminal, un lot se répond par oui, non, détails ou « choisir », qui pose alors la question pour chaque chose du lot. Dans la conversation, la confirmation montre huit causes au plus, et Autoriser approuve tout ce qu'elles contiennent ; le reste est demandé la fois suivante.

Quels fichiers ont changé se lit dans les empreintes gardées fichier par fichier avec chaque approbation (`prints`, depuis le 6 décembre 2026) : c'est exact, et un brain sans git le sait aussi. Une approbation d'avant cette règle n'en a pas : git dit alors quels fichiers ont bougé depuis sa date. Ce qui a changé dans un fichier, seul git le sait : les lignes sont comparées à l'enregistrement dont le fichier était celui approuvé. `node scripts/trust.mjs state --causes` donne ces causes en JSON.

Ce qu'un brain écrit (une description, un nom, le sujet d'un enregistrement, une ligne de code) est montré sur une ligne, sans caractère de commande : un texte arrivé par une synchronisation ne pilote ni le terminal ni la confirmation.

**Quand personne n'est là.** La sauvegarde du soir ne compte plus une chose qui attend un accord comme une panne : son mail le dit en clair (« Le programme « x » a changé, ou il est nouveau sur cet ordinateur ») et donne la phrase à dire à Claude. La relecture de la semaine fait de même en tête de sa lettre, et n'essaie jamais d'approuver elle-même.

Ce qui échappe encore : un programme que l'IA écrirait et lancerait peut, comme pour les autres verrous, écrire le ticket ou les réglages sous un nom qu'aucune commande ne contient (`docs/executive.md`). La confirmation protège contre l'IA qui suit les règles et contre un texte lu qui voudrait la faire approuver, pas contre un programme écrit pour contourner les verrous.

Trois gestes approuvent d'eux-mêmes, parce que la personne vient de les demander sur cet ordinateur : faire entrer dans le brain une skill ou un garde-fou de l'ordinateur (`executive.mjs adopt-*`), installer une source standard (`sources.mjs install`, le code du plugin lui-même), suivre un dossier (`components.mjs watch add`).

`node scripts/trust.mjs state` liste ce qui attend. `/brain:status` le dit en premier.

## Le geste de la personne (6 décembre 2026)

Un accord était une ligne dans un fichier du compte (`~/.hypervibe-brain/config.json`), tenue loin de l'IA par un verrou du plugin. Tout programme du compte pouvait écrire cette ligne, et le verrou est un hook : le 6 décembre 2026, il n'était pas chargé dans une session. La personne a demandé un accord qu'aucun programme ne peut donner à sa place, sans rien de plus lourd que ce qu'elle fait déjà pour ouvrir son ordinateur (ni clé à brancher, ni droits d'administrateur).

**Le geste.** L'ordinateur garde lui-même une clé qu'il n'utilise qu'après le geste de la personne : Windows Hello, Touch ID ou le code de l'ordinateur, par WebAuthn avec vérification de l'utilisateur. Sa moitié publique est enregistrée une fois (`~/.hypervibe-brain/presence.json`). À partir de là :

- ce qui attend est demandé en un **lot** : chaque chose par sa clé et l'empreinte de ce qui serait approuvé ;
- le geste signe un défi fait de ce lot et d'un nombre tiré pour la question ;
- la signature est gardée avec le lot dans les réglages (`accords`), et chaque accord nomme la sienne ;
- **elle est revérifiée chaque fois que la chose va tourner** : par le lanceur des garde-fous avant chaque lancement, par `trust.mjs` pour une source, une skill, une entrée de données, un dossier suivi. Rien ne dépend d'un hook chargé dans la session.

Un ordinateur sans clé continue comme avant : le terminal et la confirmation dans la conversation y approuvent. Sur un ordinateur qui a une clé, ils n'approuvent plus rien et disent où le geste se donne. Ce qui avait été approuvé avant la clé attend le geste une fois, en une seule question (`state --causes`, cause `gesture`). Les gestes qui approuvaient d'eux-mêmes (faire entrer une skill, installer une source standard) y attendent aussi le geste.

**La porte** (`scripts/presence.mjs`) donne un défi et reprend ce que le navigateur rend après le geste. La page qui porte les deux vit dans la vue en direct, à l'adresse `http://localhost:<port>` : WebAuthn connaît un nom, pas l'adresse `127.0.0.1`. Les défis vivent dans la mémoire du programme qui les a donnés, deux minutes, et ne servent qu'une fois. La porte vérifie à chaque fois : la sorte de réponse, le défi, la page (celle de cet ordinateur, port compris), le site, la personne présente **et** vérifiée, la signature par une clé enregistrée ici. Avant d'approuver, elle relit ce qui a été montré : si un fichier a changé entre la question et le geste, rien n'est approuvé.

**Une seconde clé** (un autre lecteur, un nouveau code) s'enregistre avec le geste d'une clé déjà là. Une personne qui a perdu toutes ses clés les retire depuis son clavier (`presence.mjs reset`), ce qu'un programme ne peut pas faire pour elle ; les accords tiennent alors comme sur un ordinateur sans clé, jusqu'à un nouvel enregistrement.

**Un fichier de clés illisible ou disparu ferme** : rien ne tient tant que la personne n'y est pas revenue. Les réglages retiennent quelles clés la porte a enregistrées ; un fichier qui ne correspond plus (`replaced`) ou qui a disparu (`gone`) est dit en premier par tout ce qui dit ce qui attend (`trust.mjs state`, champ `presence`).

### La page d'accord et le bandeau de la vue

La vue en direct dit maintenant ce qui attend. Un **bandeau** sous sa barre annonce « N choses attendent ton accord » (`live/page/accord-banner.js`, lu à l'ouverture, chaque minute et au retour de la fenêtre) ; son bouton ouvre la **page d'accord** (`live/page/accord.html`, `accord.js`).

- **Par cause** : la cause est dite une fois (le fichier qui a changé, la dernière modification, ce qui a changé dedans), puis ce qui s'en sert, chaque élément coché. Ce qui est nouveau sur l'ordinateur est regroupé par sorte. Un seul bouton dit oui à ce qui est coché.
- **En mots simples** : la page ne parle ni d'empreinte ni d'approbation. Elle dit ce qui tournerait tout seul sur cet ordinateur, ce que chaque élément est, et ce qu'il dit faire ; ses fichiers, ses outils et, pour une source de données, où partent les clés, sont dans ses détails. Le serveur donne des faits (`GET /api/accord/state`, `trust.mjs` `causesForPage`), la page les met en mots dans la langue du brain.
- **Le oui est le geste de l'ordinateur** : la page demande un défi pour ce qui est coché (`POST /api/accord/begin`), le navigateur demande le geste, la page rend la réponse (`POST /api/accord`). Pendant la demande, le bouton attend : un second clic annulerait le premier geste.
- **Activer le geste** se fait sur la même page, une fois (`POST /api/accord/register/begin`, puis `/api/accord/register`). Sur un ordinateur qui ne peut pas le donner dans ce navigateur, la page le dit et renvoie à la conversation (« approuve ce qui attend dans mon brain »), qui reste la façon d'approuver sur un ordinateur sans clé.
- **La page vit à `localhost`.** WebAuthn connaît un nom, pas l'adresse `127.0.0.1` (mesuré le 6 décembre 2026 : refus sans aucune fenêtre). Le cookie de la vue n'y est pas envoyé : la vue demande un code à usage unique et ouvre la page avec. Les routes du geste ne répondent qu'à cette page : son `Host` et son `Origin`, port compris. Elles demandent le jeton de la vue, sont en POST et ne prennent que du JSON.
- **La page a sa propre clé, et la clé de la vue ne va jamais à `localhost`** (version 0.20.1). Un cookie connaît un nom, jamais un port : celui donné à `localhost` est renvoyé par le navigateur à tout serveur ouvert à `localhost`, quel que soit son port (un projet en développement, un serveur distant joint par un tunnel). La version 0.20.0 y donnait la clé de la vue. La page d'accord reçoit maintenant une clé tirée de celle de la vue, bonne seulement pour ses routes (ce qui attend, les échanges du geste, le retour vers la vue) ; tout autre document demandé à `localhost` est renvoyé à l'adresse `127.0.0.1`, et la clé de la vue qu'un navigateur portait encore à `localhost` est retirée à la visite suivante.
- **Le bouton est dans la page, en haut** (0.20.1). Une barre fixée en bas de la fenêtre sortait de l'écran quand la fenêtre était plus haute que lui, et ne se voyait pas. Le bloc du bouton reste en vue pendant que la liste défile.
- **Deux gestes, jamais trois** (0.20.1). Activer le geste en est un (l'ordinateur fabrique sa clé : cette réponse ne signe rien de ce qui attend), dire oui en est un autre. Dès que le geste est activé, ce qui avait été autorisé avant l'attend, et rien du brain ne tourne tout seul entre-temps. Quand seul cela attend, le second geste est demandé tout de suite. Quand autre chose attend aussi (du nouveau, ou du changé, qui se lit d'abord), rien n'est demandé tout seul : la liste porte tout, coché, et son bouton dit oui à l'ensemble d'un geste. Là où le navigateur refuse d'enchaîner, la page dit qu'il reste un geste et que rien ne tourne en attendant.
- **« Revenir à mon brain » ouvre la vue dans sa propre fenêtre** (0.20.1). La page demande au serveur d'ouvrir la vue comme la personne l'ouvre (son application installée, sinon une fenêtre du navigateur), puis se ferme : la vue n'est plus affichée dans la fenêtre de la page d'accord, à la mauvaise adresse.
- **La vue écoute aussi sur `::1`.** Un navigateur joint `localhost` par `::1` d'abord : un serveur qui n'écoutait que sur `127.0.0.1` laissait cette place à un autre programme, qui aurait pu servir sa propre page sous le nom auquel le geste est lié.

Cela renverse, pour l'accord seulement, la décision du 27 novembre 2026 (aucune route de la vue ne donnait d'accord, parce qu'une route ne distingue pas la personne d'un programme de son compte) : ce que ces routes reçoivent n'est pas un clic mais une signature, revérifiée à chaque lancement. Aucune route ne met toujours un garde-fou en pause.

**Un brain qui arrive** (rien de ce qui attend n'a jamais été autorisé sur l'ordinateur) est dit en tête de la page, en une phrase (« Ce brain arrive avec 12 programmes, 3 garde-fous et 35 skills »), au-dessus de la liste par cause, tout coché, et du bouton qui autorise d'un geste. La liste reste toujours sous les yeux : un premier écran à part, avec « Tout autoriser » et la liste un clic plus loin, cachait ce à quoi on disait oui (essayé le 6 décembre 2026). Le démarrage d'un brain qui arrive y mène (`/brain:start-brain`, « A brain that arrives on a computer »).

**Ouvrir la page depuis une conversation** : `node scripts/live.mjs accord` démarre la vue si besoin et ouvre la page d'accord dans le navigateur, avec son code. Les refus qui demandent le geste (le lanceur d'un garde-fou, la confirmation dans la conversation, le terminal) donnent cette commande à l'IA, et `trust.mjs state` la donne dans `page` dès que quelque chose attend.

Un essai à la main, avec le vrai geste de l'ordinateur sur un brain jetable : `node tests/essai-accord.mjs` (`--arrival` pour le premier écran d'un brain qui arrive).

## Un garde-fou n'est plus lancé directement

Les réglages de la plateforme ne lancent plus le fichier du brain. Ils lancent un petit programme posé à côté des réglages du plugin (`~/.hypervibe-brain/guard.mjs`, copie de `scripts/hook-guard.mjs`), qui vérifie l'empreinte du garde-fou à chaque lancement. Si elle correspond, il le lance (dans le même programme pour un module, sans démarrage de plus). Sinon il ne le lance pas : un garde-fou réécrit ne décide jamais.

### Ce qui tourne pendant qu'un garde-fou attend

Jusqu'au 17 décembre 2026, un garde-fou qui attendait l'accord de la personne refusait tout ce qu'il garde. Or la plupart des garde-fous sont branchés sur toutes les commandes du terminal : un seul en attente coupait toutes les commandes, dans toutes les conversations, jusqu'à ce que la personne vienne. Depuis, c'est **la dernière version qu'elle a approuvée** qui décide (décision de la personne du 17 décembre 2026) :

- **à chaque approbation**, les fichiers du garde-fou (le sien, ceux qu'il nomme à côté de lui, ceux qu'il importe ou lance) sont copiés à côté des réglages, dans `~/.hypervibe-brain/approved-guards/<empreinte>/`, avec l'approbation et, là où le geste est demandé, l'accord signé (`seal.json`). Un garde-fou déjà approuvé avant cette règle reçoit sa copie à son lancement suivant, ou, s'il a changé depuis, à la lecture suivante de l'étage, retrouvée dans l'historique git du brain quand ses fichiers y donnent l'empreinte approuvée ;
- **modifié depuis son accord** : la version approuvée tourne, depuis sa copie. Rien n'est bloqué ; la nouvelle version attend l'accord comme avant ;
- **introuvable** (brain déplacé, disque absent) : la copie approuvée tourne ;
- **approuvé sans le geste** sur un ordinateur qui le demande, ou **son approbation retirée des réglages** : la dernière version approuvée **avec** le geste tourne, depuis sa copie, dont l'accord est revérifié contre la clé de l'ordinateur comme tout accord. S'il n'y en a aucune : comme ci-dessous ;
- **jamais approuvé ici** : il ne tourne pas, et ne bloque rien en attendant, comme avant son arrivée ;
- **rien d'approuvé ne peut tourner** : la copie n'est plus la version approuvée (modifiée) ; aucune copie d'un garde-fou approuvé avant cette règle et changé depuis ; la version approuvée nomme un paquet (un `import` d'un nom nu qui n'est pas un module de Node), qu'elle irait chercher autour de sa copie, là où personne ne l'a approuvé ; la copie échoue en tournant (un fichier qu'elle lit n'est pas dans la copie) ; les réglages du plugin sont là mais illisibles ; les clés du geste sont illisibles. Alors le refus reste, le seul cas où il reste : un garde-fou qui échoue laisserait passer l'action. L'approuver de nouveau y met fin (le réglage illisible, lui, se répare, `/brain:status`).

Ce qui ne change pas : **aucune version que la personne n'a pas approuvée ne tourne jamais**. Le lanceur ne lit une copie que si ses fichiers donnent, à l'octet près, l'empreinte de l'approbation, et cette empreinte est lue dans les réglages (ou dans l'accord signé), jamais dans la copie elle-même. Une copie signée n'est jamais remplacée par une approbation qui ne porte pas le geste. Le verrou du plugin ferme le dossier des copies à l'IA comme il lui ferme les réglages : écriture, déplacement et suppression. Il ferme aussi ce qu'une copie trouverait autour d'elle (`node_modules` et `package.json` à côté des réglages), et le dossier des réglages lui-même passé à une commande qui n'est pas une simple lecture (`find ... -delete`, `tar -C`, `unzip -d`).

L'état le dit pour chaque garde-fou (`executive.mjs state` et `trust.mjs state` : `runs`, `approved`, `copy`, `none` ou `refused`, et `meanwhile`, la phrase que l'IA transmet), la question d'accord l'ajoute à ce que fait le garde-fou (« en attendant, la version que vous avez autorisée tourne »), et la fiche du garde-fou dans la vue porte une ligne « Ce qui tourne ».

Ce qui reste ouvert, dit tel quel. Un fichier que le garde-fou lit en tournant sans que son texte le nomme n'est pas dans sa copie : la copie échoue, et ce qu'elle garde est refusé. Sur un ordinateur qui demande le geste, un programme du compte qui effacerait les copies signées ferait passer le garde-fou à « ne tourne pas » au lieu de « refusé » ; un tel programme peut aussi bien retirer la ligne du garde-fou des réglages de Claude Code, et le verrou tient l'IA hors des deux. Le verrou ne voit pas non plus un chemin assemblé à l'exécution par un programme (comme pour le reste, « Ses limites, dites franchement » dans [executive.md](executive.md)). Enfin, un garde-fou approuvé et intact tourne depuis le brain, comme avant : ses fichiers sont lus pour l'empreinte, puis de nouveau pour tourner. L'IA ne peut pas les changer entre les deux, puisque le verrou les ferme tous, ceux du dossier des garde-fous comme ceux qu'ils importent ailleurs dans le brain ; un programme du compte le pourrait, ce qui était déjà vrai avant les copies.

Le programme vit à côté des réglages et non dans le plugin : une mise à jour peut déplacer le dossier du plugin, et un hook qui pointe vers un dossier disparu ne tourne pas du tout.

## Ce qui était déjà en place

Sur un ordinateur qui faisait déjà tourner le brain, ce qui tournait est approuvé une fois, tel quel, à la première exécution, et c'est écrit dans le journal du brain (`approved`, `how: migration`) :

- une skill déjà reliée. Un garde-fou que les réglages lançaient directement depuis le brain ne l'est plus depuis le 22 décembre 2026 : l'IA peut écrire un garde-fou et ajouter un hook, et les deux ensemble l'auraient fait approuver sans que personne l'ait lu. Il est rebranché par le lanceur, et attend ;
- un programme approuvé selon l'ancienne règle (son `run.mjs` seul), s'il est encore tel qu'approuvé ;
- un juge qui a déjà tourné sur cet ordinateur (son prompt système y est gardé) ;
- le registre des données et les dossiers suivis, tels qu'ils sont.

Ensuite la date est écrite (`trustSince`) et plus rien ne s'approuve tout seul. Un brain créé (`init.mjs`) ou reçu (`adopt.mjs`, donc `computers.mjs clone`) est sous la règle dès son premier jour : rien n'y est approuvé d'office.

## Les règles d'un juge

Un juge ne reçoit que des règles d'une forme connue ; tout le reste est refusé et nommé, avec la raison (`judge.mjs state`, `refusedTools`) :

- un outil du serveur du brain (`mcp__plugin_brain_brain__brain_search`...) ;
- une commande du plugin parmi quatre : les deux lecteurs, `fact.mjs`, `capture.mjs`, écrite `Bash(node {plugin}/scripts/<script>:*)` ;
- `Bash(printf:*)`, par lequel les instructions passent le texte d'une fiche à la capture ;
- un programme du brain, `Bash(node {brain}/<chemin>.mjs [mots]:*)`, qui fait alors partie de ce qui est approuvé ;
- `Read(...)` sous un dossier suivi (`{watch}`) ou une racine de l'ordinateur (`{root:<nom>}`), sans `..`, et jamais un dossier qui contient le brain ou les réglages du plugin.

## Ce qu'un juge ne peut plus faire avec ses commandes

- La capture d'un juge ne lit aucun fichier (`--body-file`, une entrée redirigée depuis un fichier) : son texte lui est donné (`--body`) ou passé par un tube.
- Elle n'écrit jamais une clé que son environnement contient.
- La source d'une fiche est une des références que le juge a reçues pour ce passage, pas ce qu'il dit.
- Une leçon ou une décision est proposée : la fiche entre comme une graine ordinaire, marquée, et la lettre de la semaine la montre à la personne.
- Le lecteur de documents refuse, pour un juge, le brain lui-même, les réglages du plugin, les noms à point, `danger-zone`, les dossiers de clés et les fichiers dont le nom dit un secret.
- Un juge démarre avec le chemin, les dossiers du système et les variables du plugin, et rien des clés de la session qui l'a lancé.

## Ce que l'IA lit d'une graine

Une suggestion glissée devant l'IA dit ce qu'est chaque fiche : « validée », ou « graine, non validée, d'après <source> ». Une graine n'est rangée sous « Leçons » que si elle vient des conversations de la personne (une capture qu'elle a demandée, la mémoire de son IA) : une leçon qu'un lecteur de fond a tirée de ce qu'il a lu attend sa validation, et reste montrée parmi les autres fiches, comme une graine. `brain_search` donne le statut de chaque résultat ; demandé par nature (les leçons, les décisions), il ajoute pour une graine d'où elle vient (`care`). La copie en ligne n'a pas encore la recherche par nature.

## Les limites, dites franchement

- **L'analyse des fichiers lus par un programme est une lecture de son texte.** Un chemin fabriqué à l'exécution, à partir de quelque chose qui n'est pas écrit dans le fichier, lui échappe.
- **Une skill déjà reliée suit son dossier.** La plateforme lit le dossier de la skill directement : un changement arrivé par une synchronisation est lu à la session suivante. L'approbation est demandée avant de relier une skill, pas à chaque modification, parce qu'une skill est faite pour être améliorée par l'IA.
- **Ce que la plateforme laisse passer sous une règle `Bash(node ...:*)` n'a pas pu être vérifié sur le vrai programme** le 27 novembre 2026 (sa connexion avait expiré sur l'ordinateur de l'essai). `tests/essai-regles-claude.mjs` fait cet essai à la main, sur une commande sans effet. Les refus ci-dessus ne dépendent pas de sa réponse, sauf un : une substitution de commande dans un argument (`--body "$(...)"`), qu'aucun programme ne peut distinguer d'un texte.
- **Les réglages de la plateforme** (`~/.claude/settings.json`) restent ouverts pour tout ce qui ne débranche rien : d'autres outils doivent pouvoir les changer. Depuis le 5 décembre 2026, l'IA n'y retire plus un hook, n'y coupe plus les hooks et n'y éteint plus le plugin du brain ; depuis le 9, elle n'y pose plus de variable `HVBRAIN_...` (`docs/executive.md`).
- **Une approbation en terminal demande un mot tapé au clavier** (9 décembre 2026), tiré au moment de la question. Cela arrête une ligne écrite d'avance et lancée dans le terminal de la personne, pas un programme écrit pour se faire passer pour un clavier : sur un ordinateur sans le geste, celui-là peut encore approuver.

- **Le geste ne protège pas d'un programme écrit exprès pour tromper.** La clé publique est un fichier du compte : un tel programme peut y mettre sa propre clé et tout signer à nouveau, ou montrer à la personne une page à lui. C'est dit (`replaced`, `gone`), pas empêché : c'est le prix d'un accord sans clé à brancher ni droits d'administrateur, choisi le 6 décembre 2026.
- **Un accord signé vaut pour ce qui a été signé.** Un fichier remis exactement dans un état déjà approuvé, avec l'accord de l'époque, tient à nouveau : c'était approuvé.
- **Un brain déplacé redemande le geste une fois** : la signature porte le dossier du brain.
- **La vérification du geste n'a été faite que sur un poste** (Chrome, Windows Hello, le 6 décembre 2026). Un poste avec un code seul, un poste sans rien, Mac, Linux, Firefox et Safari restent à vérifier.

### Quand la vue est fermée : la fenêtre du brain

Le bandeau ne parle qu'à une vue ouverte. Vue fermée, la personne apprenait que quelque chose attendait son accord quand une commande de son IA était refusée. Le hub, qui bat chaque minute avec ou sans vue, regarde maintenant ce qui attend et le dit (`scripts/accord-notice.mjs`, appelé entre deux battements).

Il le dit par **une fenêtre du brain** (`scripts/accord-window.mjs`) : une petite fenêtre dans un coin de l'écran, au-dessus des autres, sans son, qui ne prend pas le clavier. Deux boutons : « Voir et autoriser » ouvre la page d'accord, « Plus tard » la ferme. Elle ne passe pas par les notifications du système, donc elle s'affiche aussi en « Ne pas déranger » (que Windows allume de lui-même pour une application en plein écran) : mesuré le 12 décembre 2026, une notification y part dans le centre de notifications sans un mot. Une seule à la fois ; elle se ferme d'elle-même quand plus rien n'attend. Sous Windows, un formulaire dessiné par PowerShell ; sur Mac, une boîte de dialogue du système (`osascript`) ; sous Linux, `zenity` quand le bureau l'a.

Là où cette fenêtre ne peut pas s'afficher, une notification de l'ordinateur le dit (`scripts/notify.mjs`, que la sauvegarde du soir utilisait déjà). Sous Windows, le clic ouvre la page d'accord (un petit fichier `accord-open.vbs` écrit à chaque notification) ; sur Mac et sous Linux une notification n'ouvre rien de nous, son texte dit quoi faire.

Du 12 au 24 décembre 2026, les Réglages de la vue laissaient choisir la notification, ou rien. Ce réglage n'existe plus, et ce qui avait été choisi (`accordNotice`) n'est plus lu.

Quand il parle, et quand il se tait :

- **Une fois par cause.** Ce qui a été annoncé est gardé (`~/.hypervibe-brain/accord-notice.json`) et n'est pas redit tant que cela attend. Approuvé puis modifié de nouveau, c'est de nouveau neuf.
- **Après deux minutes.** Un programme peut modifier un fichier puis le remettre en quelques secondes, et la personne qui vient de changer quelque chose est souvent déjà en train de l'approuver. Ce qui arrive ensemble est annoncé ensemble.
- **Pas pendant que la page d'accord est ouverte**, ni dans les dix minutes qui suivent son ouverture : la commande qui l'ouvre (`live.mjs accord`) et la vue, quand cette page demande ce qui attend, le notent (`accord-page.json`).
- **Un rappel par jour, au plus**, pour ce qui attend encore.

**Rien ne s'approuve là** : la fenêtre et la notification ouvrent la page d'accord, où reste le geste. Le texte tient en deux ou trois lignes, dans la langue du brain, sans mot technique : ce qui attend, ce que cela empêche en attendant.

**Seulement quand le hub tourne** : arrêté, il ne dit rien (les Réglages montrent s'il tourne). Non vérifié sur Mac ni sous Linux à ce jour (12 décembre 2026).

## Fichiers et vérifications

- `scripts/trust.mjs` : les empreintes, les approbations, la fenêtre de la personne.
- `scripts/hook-guard.mjs` : le lanceur des garde-fous.
- `scripts/executive.mjs`, `scripts/sources.mjs`, `scripts/judge.mjs`, `scripts/fetch.mjs`, `scripts/health.mjs`, `scripts/watch.mjs` : chacun demande l'approbation de ce qu'il lance.
- `tests/zones/securite.mjs` : une vérification au moins par point de l'audit.
- `scripts/accord-notice.mjs` : dire ce qui attend, vue fermée (la règle dans `decide`, les mots, le regard du hub) ; `scripts/accord-window.mjs` : la fenêtre du brain ; `scripts/notify.mjs` : la notification du système ; `tests/zones/hub-juges.mjs` les éprouve sans rien afficher (la fenêtre y est dessinée dans une image).
- `tests/zones/accords.mjs` : ce qui attend est demandé par cause, dans le terminal et dans la conversation.
- `scripts/presence.mjs` : la porte du geste (enregistrer une clé, donner un défi, reprendre la réponse, dire si la clé a changé).
- `scripts/hook-guard.mjs`, « the gesture » : ce qui est signé et la vérification de la signature, sans rien importer du plugin.
- `live/server.mjs`, « the person's accord » : les routes du geste et l'écoute sur `::1` ; `live/page/accord.html`, `accord.js`, `accord-banner.js` : la page et le bandeau.
- `tests/zones/accord-page.mjs` : la page d'accord demandée par HTTP sur un vrai serveur (le document et son code, ce qui attend, les refus de la porte, le parcours entier).
- `tests/essai-accord.mjs` : l'essai à la main, jamais lancé par le banc.
- `tests/zones/presence.mjs` : les attaques, écrites avant le code (réglages écrits directement, tout le compte lu, rejeu, porte appelée directement, autre clé, autre port, autre site, texte réécrit, lot changé entre la question et le geste, seconde clé sans le geste de la première, clé remplacée ou retirée).
