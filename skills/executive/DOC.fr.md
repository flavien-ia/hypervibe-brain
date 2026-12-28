# /executive

Range dans votre brain **ce que votre IA sait faire** : vos propres skills, les scripts qu'elles appellent, les garde-fous qui les encadrent, et vos consignes à votre IA. C'est l'étage exécutif du brain, à côté de l'étage du savoir (vos fiches). Claude Code les retrouve là où il les cherche toujours, et une autre IA branchée sur votre brain les trouve aussi.

## Quand l'utiliser

- Vous avez écrit des skills à vous et voulez qu'elles vivent dans votre brain, sauvegardées et synchronisées avec lui
- Vous avez des garde-fous (des hooks qui demandent ou refusent avant un geste risqué) et voulez qu'aucun changement n'y tourne sans votre oui
- Vous installez votre brain sur un nouvel ordinateur et voulez y retrouver vos skills et vos garde-fous
- Vous voulez savoir où en est l'étage exécutif : ce qui est rangé, ce qui reste dans les dossiers de Claude Code, ce qui n'est plus en place
- Vous voulez que vos consignes à votre IA (qui vous êtes, vos règles, votre façon de travailler) vivent dans votre brain, et vous suivent sur un autre ordinateur ou une autre IA
- Vous allez changer d'ordinateur et voulez que rien des réglages de votre IA ne reste derrière : vos scripts, vos tâches planifiées, la liste de vos plugins
- Vous voulez éteindre une de vos skills, ou un plugin entier, sans le perdre : « désactive la skill X », « coupe le harnais Y », et plus tard « rallume X »

## Comment ça se passe

1. **Le point** : Claude vous dit combien de skills et de garde-fous vivent déjà dans votre brain, ce qui reste dans les dossiers de Claude Code, et ce qui n'est pas en place.
2. **Le choix** : Claude vous propose de ranger ce qui reste, et vous répondez oui ou non : tout vient, ou rien ne bouge.
3. **Le rangement** : chaque skill choisie part dans votre brain, une copie est gardée avant, et un lien reste à sa place : vous l'appelez par sa /commande comme avant.
4. **Les garde-fous** : Claude les interroge sur quelques cas sans risque avant et après le déplacement, pour vérifier qu'ils répondent pareil. Un garde-fou qui appelle un fichier à côté de lui (une fenêtre de confirmation) part avec ce fichier.
5. **Vos scripts** : les programmes que vos skills appellent partent dans votre brain d'un seul geste, et restent joignables là où ils étaient. Rien ne vous est demandé quand un script tourne ; une seule fois, sur un autre ordinateur qui les reçoit.
6. **Sur un nouvel ordinateur** : Claude repose les liens de vos skills et de vos scripts, rebranche vos garde-fous, remet vos tâches planifiées, et vous lit la liste de vos plugins avec l'endroit d'où installer chacun. Vos skills sont là à la session suivante. Ce que vous avez éteint reste éteint.
7. **Vos consignes** : Claude lit les instructions générales de Claude Code et les trie avec vous. Ce qui vous concerne (qui vous êtes, vos règles, vos conventions) part dans votre brain ; ce qui est propre à cet ordinateur (ses chemins, ses outils installés) part dans un fichier de votre brain qui porte le nom de cet ordinateur ; les blocs que tiennent les plugins restent où ils sont. Deux lignes les relient : Claude Code lit les deux depuis votre brain à chaque conversation. Une copie est gardée avant.
8. **Éteindre et rallumer** : vous dites quoi éteindre, Claude le fait et vous dit quand cela prend effet. Une de vos skills disparaît de Claude Code tout de suite et reste dans votre brain ; un plugin s'éteint à votre prochaine session. Si le plugin vérifie certaines actions avant qu'elles se fassent, Claude vous demande d'abord, puisque cette protection part avec lui.

## Ce que ça crée pour vous

- Un dossier `executive/` dans votre brain : vos skills, vos garde-fous, et la façon dont chacun est branché
- Vos skills, appelées comme avant, mais dont chaque amélioration est une amélioration de votre brain
- Des garde-fous qui ne changent jamais dans votre dos : une nouvelle version ne tourne qu'une fois approuvée par vous, et en supprimer un vous est demandé
- Vos consignes à votre IA dans `executive/AGENTS.md`, et ce qui est propre à chaque ordinateur dans `executive/computers/`, que vous et votre IA modifiez librement, comme avant
- Vos scripts dans `executive/scripts/`, sauvegardés avec votre brain
- À chaque sauvegarde, une copie de ce qui ne peut pas être déplacé : les réglages de Claude Code sur cet ordinateur (pour référence), les consignes de vos tâches planifiées, et la liste de vos plugins avec l'endroit d'où vient chacun
- Dans la vue en direct, le calque **Harnais** : vos skills et vos plugins en couronne autour des outils, une skill qui s'allume quand l'IA s'en sert. Il apparaît une fois que vous avez dit oui à cet étage ; la case des filtres le montre ou le cache à tout moment
- Une copie de tout ce qui a été déplacé, dans les sauvegardes de votre ordinateur
- La liste de ce que vous avez éteint, gardée dans votre brain : elle vous suit sur un autre ordinateur, et une autre IA branchée sur votre brain laisse aussi ces skills de côté
- Un avertissement quand une de vos skills semble contenir une clé ou un mot de passe (où il se trouve, jamais sa valeur), pour que vous puissiez le ranger ailleurs

## Prérequis

- Un brain déjà créé (`/brain:create`)
- Claude Code, dont les skills et les hooks sont rangés dans ses dossiers habituels

## Astuces

- Les plugins que vous installez ne sont pas déplacés : chacun est un produit, avec son propre dépôt. La vue les montre à côté de vos skills.
- Une fois que vous avez accepté que vos skills vivent dans votre brain, celle que votre IA crée plus tard y entre d'elle-même, à la sauvegarde suivante. Si vous avez dit non, aucune ne bouge.
- Pour changer un garde-fou, demandez-le à votre IA ou ouvrez son fichier vous-même : dans les deux cas, la nouvelle version attend votre accord.
- Un garde-fou que vous avez modifié attend votre accord, mais ne bloque rien : en attendant, c'est la version que vous aviez autorisée qui tourne. Un garde-fou arrivé avec le brain et jamais autorisé sur cet ordinateur ne tourne pas, et ne bloque rien non plus.
- Une fois vos consignes dans votre brain, votre IA n'écrit plus dans les instructions générales de Claude Code : une nouvelle règle va dans votre brain, où elle vous suit. Les plugins y tiennent toujours leurs propres blocs.
- Des réglages qui semblent contenir une clé ne sont pas copiés dans votre brain : la sauvegarde vous dit quelle variable, jamais sa valeur. Rangez la clé dans un coffre et la copie se fait.
- Rien de tout cela ne part dans la copie en ligne de votre brain : cela décrit un ordinateur et ce qui y tourne.
- `/brain:status` vous dit si une skill ou un garde-fou n'est plus en place.
- Trois mots : une **skill** est un savoir-faire écrit, que votre IA suit quand vous l'appelez ; un **harnais** est un plugin que vous avez installé, un lot de skills avec parfois ses propres vérifications ; un **garde-fou** est une vérification à vous, qui encadre votre IA.
- Dans la vue en direct, l'interrupteur est dans la fiche de chacune de vos skills et de chaque harnais (cliquez sur le nom de son arc). Ce qui est éteint reste dessiné, estompé.
- Une seule skill d'un plugin ne s'éteint pas à part : Claude Code n'a pas de réglage pour cela. Le plugin entier, oui.
- Un garde-fou n'a pas d'interrupteur dans la vue en direct : pour en mettre un en pause, demandez-le à votre IA, et Claude vous fait confirmer. Le plugin de votre brain ne s'éteint pas non plus depuis le brain, il porte les verrous.
- Une autre IA branchée sur votre brain (Codex, Cursor, Claude Desktop...) reçoit vos skills du brain lui-même, traduites pour elle. Vos garde-fous ne peuvent pas arrêter ses gestes : elle les reçoit comme des règles, et vous demande avant.
