# /start-brain

Le démarrage de votre second brain, d'un ordinateur où rien n'est encore installé jusqu'à un brain qui connaît déjà votre travail. Claude le construit partie après partie : chacune est mise en place puis remplie avant que la suivante commence, et il reprend là où vous vous êtes arrêté, le jour même ou un mois plus tard. Vous ne tapez rien : il s'occupe de tout et vous montre l'avancement sous forme de petite liste.

## Quand l'utiliser

- Juste après avoir installé le plugin, avant toute autre skill.
- Pour reprendre le démarrage là où vous l'aviez laissé : Claude vous dit dans quelle partie vous en êtes et continue à partir de là.
- Quand une autre skill vous dit que l'ordinateur n'est pas prêt.
- Sur un nouvel ordinateur, même si vous avez déjà un brain ailleurs : Claude le retrouve avant de créer quoi que ce soit.
- Pour remonter votre IA sur un ordinateur qui reçoit votre brain : installez le plugin, lancez cette commande, et le même démarrage remet vos skills, vos scripts, vos garde-fous et vos consignes, puis vous propose vos tâches planifiées et vos plugins, que vous choisissez un par un.

## Comment ça se passe

Avant tout, Claude vous dit ce qui va changer sur votre ordinateur, notamment que **ce qu'il retient de vous quitte sa propre mémoire pour votre brain**, et vous demande votre accord pour l'ensemble. Rien n'est créé ni déplacé avant votre oui.

1. **Un brain existe-t-il déjà ?** Avant tout, Claude regarde, sans rien modifier, si vous avez déjà un brain : sur cet ordinateur (dans votre dossier personnel et ses sous-dossiers, dans `C:\DEV` ou `~/dev`), ou sur votre GitHub s'il y est connecté (une seule question posée à GitHub, rien n'est copié). Il ne vous en parle que s'il trouve quelque chose.
  - Un brain dans un dossier de cet ordinateur : Claude vous dit où, et le reprend tel quel avec votre accord.
  - Un brain sur votre GitHub : c'est votre brain, qui arrive sur cet ordinateur. Claude le récupère, puis vous demande une chose : l'utilisez-vous encore sur un autre ordinateur ? Si non, cet ordinateur devient celui du brain et il n'y a rien d'autre à décider. Si oui, vous dites lequel des deux le fait tourner (suit vos mails et vos documents, fait la relecture de la semaine) ; les deux restent des ordinateurs complets, où vous lisez et écrivez, et ils se retrouvent par la copie en ligne.
  - Rien trouvé : Claude vous demande une fois si vous gardez un brain ailleurs, par exemple une copie froide sur un disque, qu'il restaure plutôt que de repartir de zéro.
2. **La machine** : Node en version 22.16 ou plus récente (le moteur qui fait tourner la recherche du brain), git (l'outil qui garde l'historique de vos fiches) et votre identité git (le nom et l'email qui signent chaque enregistrement) sont vérifiés, puis installés ou mis à jour si nécessaire. Sous Windows, Claude installe et l'application vous demande votre accord à chaque étape. Sur Mac, c'est vous qui installez et Claude qui guide, parce que les installeurs demandent le mot de passe du Mac dans leur propre fenêtre. Sous Linux, ce qui exige les droits d'administrateur est saisi par vous. Tant que le brain n'existe pas, Claude ouvre dans votre navigateur une page qui montre tout le démarrage : chaque partie, ce qui est fait, ce qui est en cours, ce qui attend.
3. **Le brain lui-même** : Claude vous demande à quoi il servira, ses domaines et ses types de fiches, puis où vous voulez qu'il vive, en proposant un dossier nommé `brain` dans votre dossier personnel dont il écrit le chemin complet. Il le construit avec vous par `/brain:create`, avec ses premières fiches.
  - Sa vue en direct s'ouvre alors dans sa propre fenêtre. Gardez-la à côté de la conversation : elle suit tout le reste du démarrage d'elle-même, et Claude ne la rouvre pas à chaque partie. Il vous montre aussi comment lui donner sa propre icône, dans la barre des tâches ou le Dock, si vous le voulez.
  - Son panneau « Construction du brain », en haut à droite, montre les parties et, pour le savoir, chaque bloc avec son total, ce qui est entré, ce qui reste et les fiches ajoutées. Vous pouvez le replier.
  - Dans la vue, les bulles de vos domaines apparaissent : chaque fiche ira dans l'une d'elles.
4. **Les outils** : ce qui nourrira le brain, mis en place avant que le savoir entre, pour que vous sachiez toujours d'où vient ce qu'il sait.
  - Vos sources, choisies avec `/brain:sources` : vos mails et votre agenda, les dossiers où vous travaillez, votre travail avec Claude, des sources bien à vous.
  - La lecture en direct : un Claude en arrière-plan peut lire vos conversations et vos documents le jour même. Claude vous dit ce que cela consomme de votre forfait Claude avant de l'activer. Si vous la voulez, vous créez vous-même son accès, dans une fenêtre que Claude ouvre pour vous, et vous choisissez ce qu'elle peut consommer par jour. Si vous ne pouvez pas créer cet accès tout de suite, il peut attendre, et le démarrage continue.
  - Dans la vue, l'anneau des outils apparaît autour de votre brain.
5. **Le savoir** : ce qui existe déjà entre dans le brain, bloc par bloc.
  - Claude vous demande d'abord depuis quand rattraper : un mois, trois mois, un an, ou depuis une date. Votre réponse vaut pour les documents de vos dossiers et pour les personnes de vos mails (un an au plus pour celles-ci). Vos conversations avec Claude remontent à trente jours au plus, car Claude Code n'en garde pas de plus anciennes ; vos écrits entrent en entier.
  - Claude compte d'abord tout, sans rien lire : vos écrits, ce que Claude retient déjà de vous (la mémoire qu'il tient de lui-même, d'une conversation à l'autre), vos conversations avec Claude des trente derniers jours, les documents de vos dossiers suivis sur la période choisie, les personnes avec qui vous échangez par email.
  - Ce que Claude retient de vous vient toujours avec le brain : vous l'avez accepté au tout début. Ces souvenirs deviennent des fiches, que toute IA branchée sur votre brain peut lire, et ce que Claude apprend ensuite s'y écrit. Tout est lu à la suite, le jour même, et Claude vous prévient avant : s'il y a beaucoup de souvenirs, cela peut consommer une bonne part des crédits de votre forfait. Si la limite est atteinte en route, rien n'est perdu : la lecture reprend toute seule à la conversation suivante, et en attendant votre IA sait où retrouver ce qui n'est pas encore lu. La désinstallation rend sa mémoire à Claude. Dans Codex, OpenCode et Antigravity, c'est la même chose avec leur propre mémoire. Celle d'Antigravity n'a pas d'interrupteur connu : ce qu'il y écrit encore de lui-même entre dans votre brain au fur et à mesure.
  - Pour chaque bloc, il donne une estimation de ce que sa lecture consommerait de votre forfait Claude et du temps qu'elle prendrait, et vous choisissez : maintenant, plus tard, ou jamais (la mémoire de Claude mise à part, comme dit plus haut).
  - Vos écrits passent en premier, pour que votre brain contienne vos propres mots dans l'heure. Chaque bloc est suivi élément par élément : combien sont entrés, combien restent, combien de fiches ils ont ajoutées. Un bloc n'est dit entré que lorsqu'un programme l'a compté.
  - Ce qui est long à lire (vos écrits, ce que Claude retient de vous, les mois de vos mails) est confié à des sous-agents. La conversation du démarrage garde ainsi toute sa place pour vous guider, et vous avancez sur la suite pendant qu'ils lisent. Gardez-la ouverte ; si elle se ferme, rien n'est perdu et la lecture reprend où elle en était. Si votre IA n'a pas de sous-agents, elle lit elle-même.
  - Les conversations et les documents sont lus en arrière-plan, quelques-uns à la fois, sur autant de jours qu'il le faut : le démarrage continue pendant ce temps, et les fiches arrivent sur la carte à mesure qu'elles s'écrivent.
6. **L'exécutif**, la seule partie facultative : vos propres skills et les garde-fous qui les encadrent quittent les dossiers de Claude Code pour vivre dans votre brain, avec `/brain:executive`. Claude vous explique d'abord ce qui change, puis vous pose une question : oui, et toutes vos skills viennent ; non, et aucune ne bouge. Dans les deux cas, elles s'appellent comme avant. Si vous n'en avez pas, Claude n'en parle pas. Dans la vue, la couronne des harnais apparaît.
7. **La vie du brain** : l'alerte, qui vous prévient le jour même quand quelque chose ne va pas (avec un email d'essai pour que vous voyiez où il arrive), puis ce qui se fait sans vous, mis en place avec `/brain:add-routines` : la sauvegarde du soir, **la revue de la semaine**, et la lettre qui vous l'apporte par email, dont une première part tout de suite. Les derniers modules de la création vous sont ensuite proposés, comme la copie en ligne ou la recherche par le sens. Une question vous demande aussi si les nouvelles versions du plugin doivent s'installer toutes seules. Sur l'anneau de la vue, chaque outil montre alors son prochain passage.
8. **S'arrêter et revenir** : vous pouvez vous arrêter à tout moment. Ce qui est fait reste fait, ce que vous avez gardé pour plus tard attend, et `/brain:start-brain` reprend à partir de là.

## Ce que ça crée pour vous

- Un ordinateur prêt : Node et git installés ou mis à jour si nécessaire
- Votre **identité** (nom et email) enregistrée, pour signer les enregistrements du brain
- Si vous aviez déjà un brain, ce brain repris tel quel, et jamais un second à côté
- Votre **brain**, à l'endroit que vous avez choisi, construit avec `/brain:create`
- Sa **vue en direct**, avec le panneau de la construction pendant tout le démarrage
- Ce que vous avez choisi en chemin : vos sources, la lecture en direct avec son accès et son plafond par jour, ce qui existait déjà, vos skills et vos garde-fous, l'email d'alerte, les tâches automatiques
- Un **relevé de l'avancement de votre démarrage**, gardé sur cet ordinateur : ce qui est en place, ce que vous avez refusé, ce que vous avez gardé pour plus tard, et ce que chaque bloc du savoir comptait au départ
- La **page du démarrage**, dans votre navigateur, qui montre ce relevé et le suit toute seule
- L'emplacement du plugin, noté pour la sauvegarde du soir

## Prérequis

- Claude Code (l'application de bureau ou la ligne de commande), avec le plugin Hypervibe Brain installé
- Une connexion internet, pour les installations
- Sous Windows : l'installateur d'applications de Windows (« App Installer », gratuit dans le Microsoft Store). S'il manque, Claude vous le dit, vous l'installez, puis vous relancez `/brain:start-brain`.
- Sur Mac : le mot de passe de votre Mac, que les installeurs vous demanderont
- Pour retrouver un brain sur GitHub : le programme GitHub en ligne de commande, connecté à votre compte (facultatif : sans lui, Claude vous pose la question)
- Pour la lecture en direct seulement : un abonnement Claude. Il faut aussi le programme Claude en ligne de commande, que Claude installe tout seul s'il manque

## Astuces

{{callout:warning|Après une installation, quittez vraiment l'application}}
L'application Claude ne cherche Node qu'à son démarrage. Si Claude n'arrive pas à joindre le brain, il vous demande de quitter complètement l'application (sur Mac : menu Claude, Quitter, et pas seulement fermer la fenêtre), de la rouvrir, puis de relancer `/brain:start-brain`.
{{/callout}}

{{callout:info|Sur Mac, préférez l'installeur officiel de Node}}
L'installeur officiel place Node là où l'application Claude le trouve. Avec Homebrew, il arrive que l'application ne le voie pas, même après un redémarrage : passer par l'installeur officiel règle en général le problème.
{{/callout}}

{{callout:info|Pourquoi le démarrage vous demande un laissez-passer}}
Si vous voulez que vos conversations et vos documents soient lus le jour même, c'est un autre Claude qui s'en charge : il démarre tout seul, plusieurs fois par jour, même quand aucune conversation n'est ouverte. Votre connexion habituelle finit par expirer, et personne n'est là pour la refaire à sa place : il lui faut donc son propre laissez-passer vers votre compte Claude, valable un an. Il utilise le forfait que vous payez déjà, sans rien de plus à payer. Sans lui, votre brain fonctionne quand même, mais rien n'est lu pendant la journée. Vous pouvez le créer plus tard.
{{/callout}}

{{callout:warning|Ne collez jamais ce laissez-passer dans la conversation}}
Vous le créez (Claude l'appelle un « jeton ») et le rangez vous-même, dans une fenêtre que Claude ouvre, qui dit chaque geste et montre des étoiles quand vous collez : il reste sur votre ordinateur, dans un fichier que votre compte est seul à pouvoir lire, et Claude ne le voit jamais. Il n'est pas rangé dans un coffre, à dessein : un coffre se referme au bout de quelques heures, et la lecture en arrière-plan s'arrêterait avec lui. S'il se retrouve un jour dans une conversation, Claude vous dit de le révoquer et d'en créer un autre.
{{/callout}}

{{callout:info|Les coûts annoncés sont des estimations}}
Lire une conversation ou un document consomme environ 100 000 à 200 000 jetons de votre forfait Claude, la plupart étant du contexte relu. Avec un abonnement, rien n'est facturé pour cela, mais cela compte dans les limites de votre forfait. C'est pourquoi le savoir est compté avant toute lecture, et pourquoi la lecture en arrière-plan s'arrête d'elle-même chaque jour à un plafond que vous choisissez.
{{/callout}}

{{callout:tip|Vous pouvez vous arrêter à tout moment}}
Répondre « plus tard » ne fait rien perdre. Chaque étape et chaque bloc peut attendre, et `/brain:start-brain` commence toujours par vous dire où vous en êtes.
{{/callout}}
