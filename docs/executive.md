# L'étage exécutif du brain

Le brain a deux étages. Le premier, celui des fiches, garde ce que la personne sait, pense et a décidé. Le second garde ce que son IA sait faire : ses skills, et les garde-fous qui les encadrent. On l'appelle l'étage exécutif.

Pourquoi : la mémoire de l'IA est passée dans le brain pour qu'une autre IA branchée dessus ne perde rien. Ce que l'IA sait faire restait dans les dossiers de la plateforme (`~/.claude/skills`, `~/.claude/hooks`). L'étage exécutif l'y range à son tour.

## Ce qu'il contient

```
<brain>/executive/
  skills/<nom>/        une skill, telle quelle (SKILL.md et ses fichiers)
  guards/<fichier>.mjs un garde-fou, tel quel
  guards.json          comment chaque garde-fou est branché (événement, outils visés, délai)
```

Depuis le 4 décembre 2026, il garde aussi ce qui restait sur l'ordinateur (voir « Tout ce qui sert à l'IA est dans le brain », plus bas) :

```
  scripts/                       les scripts de la personne, ceux que ses skills et ses routines appellent
  AGENTS.md                      ses consignes à son IA
  computers/<poste>.md           ce qui est propre à un ordinateur (ses outils, ses chemins)
  computers/<poste>.settings.json  la copie des réglages de la plateforme sur cet ordinateur, pour référence
  scheduled-tasks/<nom>/SKILL.md la copie des consignes de chaque tâche planifiée
  plugins.json                   la liste des plugins installés, par ordinateur, avec d'où installer chacun
```

C'est le seul endroit où un brain garde du code : celui de la personne, qu'aucune mise à jour du plugin ne touche.

## La plateforme les trouve toujours là où elle les cherche

Une skill n'est pas retrouvée comme une fiche : Claude Code la liste dans le contexte de l'IA et l'appelle par `/<nom>`. Le brain en est donc la source, et le dossier de la plateforme garde un lien vers elle (une jonction sous Windows, qui ne demande aucun droit). La skill s'appelle comme avant, et la modifier, c'est la modifier dans le brain.

Un garde-fou reste lancé par les réglages de la plateforme (`~/.claude/settings.json`), au même endroit et dans le même ordre. Depuis le 27 novembre 2026 ils ne lancent plus son fichier directement : ils passent par un petit programme posé à côté des réglages du plugin (`~/.hypervibe-brain/guard.mjs`), qui vérifie que le garde-fou est bien celui que la personne a approuvé sur cet ordinateur avant de le lancer. Voir [Ce qui tourne tout seul est approuvé sur chaque ordinateur](approbations.md).

## Les commandes

```bash
node scripts/executive.mjs state                 # ce que l'étage contient, et si chaque pièce est en place
node scripts/executive.mjs adopt-skill <nom>     # range ~/.claude/skills/<nom> dans le brain, et pose le lien
node scripts/executive.mjs adopt-guard <fichier> # range ~/.claude/hooks/<fichier> dans le brain, et rebranche les réglages
node scripts/executive.mjs adopt-scripts         # range ~/.claude/scripts dans le brain (executive/scripts), et pose le lien
node scripts/executive.mjs place                 # repose les liens et les branchements de ce qui est approuvé sur ce poste (poste neuf, brain déplacé)
node scripts/executive.mjs trust guard|skill <nom>  # (dans le terminal de la personne) approuve un garde-fou ou une skill, puis le pose
node scripts/executive.mjs switch skill <nom> on|off                    # éteint ou rallume une skill de la personne
node scripts/executive.mjs switch harness <plugin@marketplace> on|off   # éteint ou rallume un plugin entier
```

`place` ne pose que ce que la personne a approuvé sur cet ordinateur, et liste le reste (`pending`). Faire entrer une skill ou un garde-fou depuis l'ordinateur (`adopt-*`) l'approuve sur cet ordinateur ; sur un autre, ou après un changement, c'est la personne qui approuve, par le chemin que donne `node scripts/trust.mjs state` dans son champ `how` (la conversation, une fenêtre de terminal, ou la page d'accord là où l'ordinateur demande son geste). Une ligne de `guards.json` mal formée (un nom qui n'est pas un nom de fichier, un moment que la plateforme ne connaît pas, un motif d'outils sur plusieurs lignes) n'est jamais écrite dans les réglages.

**Un garde-fou branché sur `Bash` surveille tous les outils qui lancent une commande** (24 décembre 2026) : `Bash`, `PowerShell` sous Windows, `Monitor` et le terminal de l'app. Claude prend l'un ou l'autre, à son choix : un garde-fou branché sur `Bash` seul ne voyait rien passer par les autres, et rien ne le disait. Le branchement est donc élargi (`hook-guards.mjs`, `watched`), dans les réglages de Claude Code comme dans le hook des autres plateformes. La ligne de `guards.json`, que la personne a approuvée, ne change pas : rien n'est à approuver de nouveau. Un garde-fou déjà en place est remis à niveau la première fois que l'étage est regardé (`state`) ; un hook à elle, rangé dans le même groupe, reste sur `Bash`. Un garde-fou qui compare lui-même le nom de l'outil à `Bash` se corrige à la main.

Rien n'est jamais supprimé sans copie : ce qui bouge est d'abord copié dans `~/.hypervibe-brain/backups/executive/<date>/`, réglages compris. Un garde-fou lancé autrement que par `node <fichier>` n'est pas déplacé : ce qui l'entoure se perdrait.

## Une skill créée dans le dossier de l'IA entre toute seule dans le brain

Décision du 5 décembre 2026. Les skills de la personne vivent dans le brain, et le dossier de la plateforme (`~/.claude/skills`) ne tient que des liens vers elles : écrire un fichier d'une skill « dans le dossier de Claude », son `LEARNINGS.md` par exemple, c'est donc déjà l'écrire dans le brain. Le chemin trompe, pas le rangement.

Restait un trou : une skill **nouvelle**, que l'IA crée là où la plateforme la cherche. Elle restait sur un seul ordinateur, hors de toute sauvegarde, jusqu'à ce que quelqu'un pense à la faire entrer. **La sauvegarde le fait maintenant** (`executive.mjs adoptNewSkills`, appelé par `save.mjs`) : un vrai dossier de `~/.claude/skills` qui porte un `SKILL.md` est déplacé dans le brain et relié, exactement comme par `adopt-skill` (une copie d'abord, approuvé sur cet ordinateur puisqu'il y a été créé, un avertissement s'il semble contenir un secret). La sauvegarde le dit en une ligne, et le journal du brain le note.

Ce qui n'est jamais déplacé :

- un dossier sans `SKILL.md` à sa racine : c'est celui de la plateforme (les skills du compte de la personne), ou un dossier dont d'autres skills se servent, qui demande un jugement ;
- un dossier caché ;
- une skill encore en cours d'écriture (un de ses fichiers a bougé dans les cinq dernières minutes) : la sauvegarde suivante la prend ;
- une skill dont le brain porte déjà le nom : c'est dit, rien ne bouge.

`"adoptSkills": false` dans `brain.json` coupe ce comportement. Pas de verrou sur `~/.claude/skills` : interdire d'y créer une skill casserait la façon dont la plateforme et ses outils en créent ; la laisser se créer là puis la ranger donne le même résultat sans rien refuser.

## Une skill s'améliore, un garde-fou se protège

L'IA peut modifier une skill de l'étage : c'est comme ça qu'une skill s'améliore. Depuis le 22 décembre 2026 elle peut aussi **écrire un garde-fou**, à la demande de la personne : jusque-là le verrou refusait toute écriture dans `executive/guards/`, et il fallait écrire ses garde-fous à la main, ce que peu de gens savent faire. Ce qui tient est ailleurs : une version que la personne n'a pas approuvée ne tourne jamais, celle qu'elle a approuvée tourne à sa place, depuis une copie fermée à l'IA. Un garde-fou réécrit ne change donc rien tant que la personne n'a pas dit oui. **Supprimer, renommer ou déplacer un garde-fou est demandé à la personne** (`hook-executive.mjs`), avec la confirmation de la plateforme.

### Quand un garde-fou attend

Un garde-fou modifié depuis son accord, introuvable, ou approuvé sans le geste qu'un ordinateur demande, ne tourne pas tel qu'il est : **la dernière version que la personne a approuvée tourne à sa place**, depuis une copie gardée à côté des réglages du plugin (`~/.hypervibe-brain/approved-guards`), et rien n'est bloqué. Un garde-fou jamais approuvé sur cet ordinateur ne tourne pas, et ne bloque rien non plus. Le refus de ce qu'il garde ne reste que lorsque rien d'approuvé ne peut tourner : une copie modifiée, ou aucune copie d'un garde-fou approuvé avant le 17 décembre 2026 et changé depuis. `state` le dit pour chacun (`runs` et `meanwhile`), la vue aussi. Le détail : [Ce qui tourne pendant qu'un garde-fou attend](approbations.md#ce-qui-tourne-pendant-quun-garde-fou-attend).

Depuis le 27 novembre 2026 (`scripts/lock-paths.mjs`, partagé avec le verrou de la mémoire) :

- **Un chemin est résolu avant d'être comparé** : ses segments calculés, puis tel que le disque le connaît (un lien suivi), sans tenir compte de la casse là où le disque n'en a pas. `executive/./guards`, `executive/skills/../guards` ou une autre casse ne passent plus. Tous les outils qui nomment le fichier qu'ils écrivent sont couverts (`MultiEdit`, un outil d'un autre serveur). Depuis le 14 décembre 2026, le verrou est appelé pour tout outil d'un autre serveur, et plus seulement pour ceux dont le nom dit qu'ils écrivent : un outil qui envoie un fichier ailleurs (`publish_files`, `upload_asset`, `file_upload`) aurait pu faire sortir une clé de la vue. Un tel outil passe par tous les verrous, sauf s'il est connu pour seulement lire (un mot qui lit dans son nom, `get`, `read`, `list`, `search`..., aucun qui écrit, aucune commande à lancer, ou un outil du brain lui-même) : celui-là ne rencontre que le verrou des clés, comme `Read`.
- **Une commande est lue morceau par morceau** : celle qui supprime, renomme ou déplace un garde-fou est demandée, qu'il soit nommé par son chemin, par un `cd` dans son dossier puis un nom nu, par une variable, par un motif (`*.mjs`, `{a,b}`), ou dans du code passé à `node` ou à `python`. Un dossier qui les contient compte aussi (`rm -rf` du brain entier). Le mot dans un message de commit, dans un commentaire ou dans un texte qu'on écrit ne compte pas. Depuis le 22 décembre 2026, cette lecture se fait une seule fois, dans l'ordre où le shell la ferait (`scripts/lock-commands.mjs`).
- **Renommer, déplacer ou supprimer le dossier `executive`** est demandé aussi : les garde-fous partiraient avec lui.
- **Un fichier du brain qu'un garde-fou approuvé importe ou lance**, hors de son dossier (un utilitaire de `scripts/`, par exemple), suit la même règle que le garde-fou : l'écrire est libre et fait attendre l'accord de la personne, le supprimer ou déplacer son dossier est demandé.
- **Faire entrer un garde-fou de l'ordinateur l'approuve** (`adopt-guard`). Un nom que l'étage porte déjà, ou qui a été approuvé sur cet ordinateur, n'entre donc pas par là : sans cela, l'IA pourrait retirer un garde-fou de `guards.json` et faire entrer à sa place une version vidée.
- **Les réglages du plugin sur l'ordinateur** (`~/.hypervibe-brain/config.json`, où sont écrits les verrous et les approbations), le lanceur des garde-fous et les copies des garde-fous approuvés (`~/.hypervibe-brain/approved-guards`, depuis le 17 décembre 2026 : écriture, déplacement et suppression) ne sont jamais écrits par l'IA, et **les gestes qui lèvent un verrou ou approuvent** (`memory.mjs lock off`, `restore`, `executive.mjs trust`, `sources.mjs trust`, `trust.mjs approve`) lui sont refusés : ce sont ceux de la personne. Depuis le 14 décembre 2026, aussi écrits autrement (`"lock" off`, `lock of\f`, `trust.mjs "approve"`) : la commande est lue telle que le shell la lit.
- **Fermé dans le doute** : une entrée que le verrou ne peut pas lire, ou une erreur de son propre code, refuse au lieu de laisser passer.

Ses limites, dites franchement :

- Des réglages de la plateforme (`~/.claude/settings.json`), il ne ferme que ce qui débrancherait un garde-fou ou déplacerait les verrous (plus bas, « Ce qui fait tourner les garde-fous est fermé à l'IA ») : le reste doit rester ouvert aux autres outils.
- Il lit le texte d'une commande : un nom qu'aucun texte de la commande ne contient (fabriqué par un programme que la commande lance) lui échappe.
- Un programme qui ne démarre pas du tout ne refuse rien. La plateforme laisse aussi passer l'action quand elle arrête un verrou trop lent : il surveille donc son propre temps, et au-delà de huit secondes de lecture il refuse de lui-même, en demandant de couper la commande.

## Le dossier du brain est un dossier de travail pour l'IA

Depuis le 6 décembre 2026 (`scripts/access.mjs`). Pour la plateforme, le brain est un dossier hors de celui où une conversation travaille : chaque modification que l'IA y faisait à la main (une skill qu'elle améliore, une fiche qu'elle corrige, une ligne des consignes) était demandée à la personne, dans tous les projets. Un brain est fait pour être écrit par l'IA de la personne. Son dossier est donc déclaré à la plateforme comme un dossier de travail de plus, pour toutes les conversations de l'ordinateur (dans Claude Code : `permissions.additionalDirectories`, dans les réglages du compte).

- **Ce que ça change** : une modification dans le brain est traitée comme une modification dans le dossier de la conversation. Elle est demandée ou non selon le mode que la personne a choisi, jamais plus.
- **Ce que ça n'ouvre pas** : rien n'est autorisé « toujours », le mode de la personne n'est pas touché. Un garde-fou qui a changé n'est pas lancé tel quel par son lanceur, quels que soient les hooks chargés dans la session. Ce qui tourne tout seul et a changé attend l'accord de la personne, comme avant. Les accords et les réglages du plugin ne sont pas dans le brain (`~/.hypervibe-brain`) : ils ne sont pas déclarés.
- **Posé tout seul, une fois** : à la création d'un brain (`init.mjs`), quand un brain devient celui de l'ordinateur (`adopt.mjs`), et il suit un brain déplacé (`move.mjs`). Un brain qui était là avant le reçoit une fois, au démarrage du serveur du brain (`HVBRAIN_ACCESS=off` l'en empêche). Rien n'est demandé : le démarrage le dit en une phrase.
- **Respecté ensuite** : ce que le plugin a posé est noté dans les réglages de l'ordinateur (`access`). Une entrée que la personne retire à la main n'est pas remise. `access.mjs off` retire ce que le plugin a posé (jamais un dossier que la personne avait déclaré elle-même) et le garde retiré, `access.mjs on` le remet, `access.mjs state` dit où on en est.
- **Seulement le brain de l'ordinateur** : le programme ne prend aucun dossier en argument, et ni `HVBRAIN_DIR` ni `--brain` ne le détournent. Un dossier qui contient le dossier personnel (le dossier personnel lui-même, un dossier au-dessus, un disque entier où un `brain.json` aurait été posé) n'est jamais déclaré.
- **Sans casse** : le dossier de la plateforme n'est jamais créé, des réglages illisibles ne sont jamais réécrits, et une copie du fichier est gardée avant chaque changement (`~/.hypervibe-brain/backups/access/`).
- **Dans une autre plateforme** (Codex, OpenCode, Antigravity, Mistral Vibe), rien n'est déclaré pour l'instant : chacune a son propre réglage, pas encore relevé.

**Une skill se modifie à son adresse dans le brain.** Le dossier de la plateforme (`~/.claude/skills/<nom>`) n'est qu'un lien vers elle, et la plateforme protège son propre dossier : une modification passée par le lien est demandée à chaque fois, quel que soit le réglage. Le bloc de règles du plugin le dit à l'IA dès que le brain garde des skills ou des scripts (`scripts/rules-block.mjs`).

Limite dite : la déclaration vaut pour les outils de fichiers de la plateforme. Elle ne change rien à ce qu'une commande du terminal peut écrire, qui dépend du mode de la personne comme avant.

Tests : `tests/zones/acces.mjs`.

## Allumer et éteindre

Depuis le 27 novembre 2026, la personne peut éteindre une de ses skills, ou un harnais entier, sans rien perdre : la skill reste dans le brain, le plugin reste installé. Trois mots à ne pas confondre :

- **Une skill** est un savoir-faire écrit : l'IA la suit quand on l'appelle. Elle ne lance rien toute seule.
- **Un harnais** est un plugin installé : un lot de skills, avec parfois des hooks, de petits programmes qui tournent autour du travail de l'IA.
- **Un garde-fou** est un hook de la personne qui encadre l'IA : il demande ou refuse avant un geste risqué.

L'état vit dans le brain, dans `executive/switches.json` :

```json
{ "skills": { "<dossier de la skill>": "off" }, "harnesses": { "<plugin>@<marketplace>": "off" } }
```

Seul ce qui est éteint y est écrit : un fichier absent veut dire que tout est allumé. Il suit le brain sur un autre ordinateur, et une autre IA branchée sur le brain en tient compte. Seul `executive.mjs switch` l'écrit. Chaque geste est noté dans le journal du brain, avec qui l'a demandé (la personne depuis la vue, ou son IA).

| Quoi | Ce que fait l'interrupteur | Quand le changement prend effet |
|---|---|---|
| Une skill de la personne | Éteinte : son lien dans `~/.claude/skills` est retiré, la skill reste intacte dans le brain. Rallumée : le lien est reposé | Tout de suite, y compris dans une session ouverte (Claude Code surveille ce dossier ; sinon `/reload-skills`) |
| Un harnais (un plugin entier) | `claude plugin disable` ou `enable` ; si la commande manque ou ne fait rien, la clé `enabledPlugins` des réglages de Claude Code, après une copie du fichier | À la session suivante, ou tout de suite avec `/reload-plugins` |
| Un harnais installé par l'app Claude elle-même (un plugin téléversé dans l'app, ou pris dans son catalogue) | Pas d'interrupteur dans le brain : l'app tient sa propre liste de plugins, hors du registre de Claude Code, et c'est elle qui décide de ce qu'une session reçoit. Le brain le montre avec les autres (ses skills, ses hooks, sa version) et dit où l'éteindre : dans l'app, Personnaliser > Plugins | |
| Une skill précise d'un plugin | Pas d'interrupteur : elle suit son harnais | |
| Un garde-fou | Pas d'interrupteur, pour personne | |

**Une skill ne se rallume jamais sans approbation.** Le lien n'est reposé que si la skill est approuvée sur cet ordinateur telle qu'elle est (voir [les approbations](approbations.md)). Sinon elle est allumée dans le brain et attend l'accord de la personne, comme toute skill qui arrive. Une précision : une skill reliée au moment où on l'éteint est gardée approuvée telle qu'elle était à cet instant (c'est le texte que l'IA avait sous les yeux). Elle revient donc tout de suite, sauf si elle a changé pendant qu'elle était éteinte, par une synchronisation par exemple : là, elle attend.

**Le plugin du brain ne s'éteint pas d'ici.** Il porte les verrous des clés, des approbations et de la mémoire, et le serveur du brain. La commande refuse, la vue grise l'interrupteur.

**Un harnais qui protège demande un oui.** Un harnais qui déclare des hooks lancés avant une action (`PreToolUse`, lus dans son `hooks/hooks.json`) vérifie quelque chose : l'éteindre retire cette protection. La commande refuse alors, nomme les hooks concernés, et ne passe qu'avec `--confirmed`, que l'IA n'ajoute qu'après une question claire à la personne. Dans la vue, c'est une fenêtre de confirmation. Dit franchement : c'est une règle tenue par l'IA et non un verrou, puisque rien n'empêche un programme de lancer `claude plugin disable` lui-même. Pour le plugin du brain, c'est un verrou depuis le 14 décembre 2026 : `claude plugin disable`, `uninstall` (ou `remove`, `rm`) qui le nomme, et `claude plugin disable --all`, sont refusés à l'IA (plus bas, « Ce qui fait tourner les garde-fous est fermé à l'IA »).

**Sur un autre ordinateur**, `place` applique les interrupteurs des skills (une skill éteinte n'y est pas reliée, et le lien qu'elle y avait encore est retiré). Pour les harnais, il dit seulement lesquels sont éteints dans le brain alors qu'ils sont installés et actifs ici, avec la commande pour les éteindre, et n'éteint rien de lui-même : un plugin installé sur un ordinateur est le choix de cet ordinateur.

**Pour une autre IA**, une skill éteinte n'est plus servie : ni par `brain_skill`, ni en prompt, ni dans la phrase de connexion. La copie en ligne la retire à sa synchronisation suivante.

### Ce qui n'a pas d'interrupteur

**La skill d'un plugin.** Claude Code n'offre rien de documenté pour éteindre une seule skill d'un plugin (documentation relue le 27 novembre 2026) : le réglage `skillOverrides` ne concerne pas les skills des plugins, et une règle de permission `deny` sur l'outil Skill (`Skill(nom)`) n'a aucune forme documentée pour une skill de plugin (`plugin:nom`), ni la garantie qu'elle la retire de ce que l'IA voit. Faute de pouvoir le prouver, rien ici ne fait semblant d'éteindre : la fiche d'une telle skill dit qu'elle suit son harnais et y renvoie.

**Un garde-fou.** Aucune commande ne met un garde-fou en pause, et une clé `guards` écrite à la main dans `switches.json` n'est pas lue. La vue n'a pas non plus de bouton pour cela, et c'est voulu. Un tel bouton ne vaudrait que si la personne seule pouvait l'actionner, or la vue ne sait pas distinguer la personne d'un programme de son compte :

- le jeton de la vue est un fichier de son compte (`~/.hypervibe-brain/live-token.json`), que le plugin lit lui-même pour ses suggestions. Il est fermé aux autres comptes et aux pages web, pas à un programme du compte. Depuis le 28 novembre 2026, le verrou refuse les outils et les commandes de l'IA qui nomment ce fichier ; un programme écrit pour le trouver sans le nommer passe encore, puis appelle n'importe quelle route : le verrou ralentit, il ne garde pas ;
- une IA qui pilote un navigateur clique dans la vue et tape une confirmation comme n'importe qui.

Le verrou du plugin lit le texte d'une commande et ne peut fermer ni l'un ni l'autre avec certitude. Mettre un garde-fou en pause passe donc par la personne : elle retire sa ligne des réglages de Claude Code, ou dit oui quand l'IA, à sa demande, propose de le faire. Le jour où un vrai geste existera, il passera par le même chemin que les approbations (une fenêtre de terminal de la personne), pas par la vue.

### Un secret dans une skill

Une skill s'écrit vite, et il arrive qu'on y laisse une clé ou un mot de passe. Or un brain est sauvegardé, synchronisé, parfois copié en ligne. `adopt-skill` prévient donc quand la skill qui entre semble contenir un secret, `state` porte pour chaque skill ce qui y ressemble (`secrets` : le nombre, puis le fichier, la ligne et le genre), `/brain:status` le signale et la fiche de la skill dans la vue le dit. Jamais la valeur elle-même. Tous les fichiers texte du dossier de la skill sont lus (`scripts/secret-scan.mjs`). Ce n'est qu'un avertissement : la skill marche comme avant. Seul l'envoi vers la copie en ligne est refusé, et il l'était déjà.

## Dans la vue en direct

**Il suit le choix de la personne** (27 décembre 2026). Coché pour tout le monde, il montrait les plugins de l'ordinateur dès l'ouverture de la vue, dans la deuxième partie du démarrage, avant qu'on ait demandé à la personne si elle voulait d'un étage exécutif. La couronne vient maintenant d'elle-même à qui a un étage : elle a dit oui, ou l'étage contient déjà quelque chose d'elle (`scripts/floor-choice.mjs`, la même lecture pour la sauvegarde du soir et pour la vue). Elle apparaît au moment du oui, sans recharger la page. Après un non, elle reste absente. La case reste dans les filtres pour qui veut voir ses plugins quand même ; cochée ou décochée à la main, elle l'emporte et la page s'en souvient.

Le calque **Harnais** (dans la boîte des filtres) ajoute l'étage exécutif aux vues Domaines et Sémantique, sur un seul plan : le savoir au centre, l'anneau des outils autour, comme sur la carte, et autour de l'anneau, au-delà des noms des outils, **la couronne des harnais**. Chaque harnais y est un arc (tes skills, puis chaque plugin installé), ses skills en points. Les deux échanges qui comptent sont côte à côte : les outils nourrissent le savoir (de l'anneau vers le centre), les harnais agissent sur les outils (de la couronne vers l'anneau). Chaque arc est tourné vers les outils que ses skills nomment le plus, pour que leurs liens restent courts.

Chaque skill est reliée aux outils que son SKILL.md nomme : un repérage par le texte, donc une estimation. Un clic sur une skill n'allume que ses liens et entoure ses outils. Sa carte a un bouton **Lire la skill**, qui l'ouvre en entier dans une fenêtre, et montre sa description dans la langue de la page : traduite par Claude la première fois (une vingtaine de secondes), puis gardée dans `~/.hypervibe-brain/translations.json`. Le serveur ne lit que les fichiers des skills que l'étage liste.

**Quand l'IA se sert d'une skill** (l'outil Skill, ou une `/commande` tapée), son point s'allume dans la couronne, son nom apparaît et ses liens vers ses outils s'éclairent, puis tout s'éteint en une minute. Le hook `hook-skill.mjs` du plugin ne note que le nom de la skill et la conversation, jamais le texte, dans `~/.hypervibe-brain/skills-used.jsonl`.

Tes garde-fous et hooks se tiennent au bord intérieur de la couronne : en face de l'outil qu'ils gardent quand on le devine d'après leur nom (un garde-fou `gmail-...` est en face de Gmail), sinon le long de tes skills. Les hooks de chaque plugin se tiennent le long de son arc ; leur carte dit à quel moment ils tournent. Un garde-fou qui appelle un fichier à côté de lui (la fenêtre de confirmation de WhatsApp) déménage avec lui : `adopt-guard <fichier> --with <compagnon>`.

**L'interrupteur est dans la fiche** (27 novembre 2026) : celle de chacune de tes skills, et celle d'un harnais, qu'un clic sur le nom de son arc ouvre. L'état change tout de suite à l'écran, puis le serveur confirme, et une ligne sous l'interrupteur dit quand le changement prend effet. Ce qui est éteint reste dessiné : une skill éteinte est un point creux, un harnais éteint un arc pâle au bord en pointillés, et le nom de l'arc compte ce qui est éteint. La fiche d'une skill de plugin dit qu'elle suit son harnais ; celle d'un garde-fou, qu'il n'a pas d'interrupteur. La route est `POST /api/executive/switch`, protégée par le jeton comme les autres, et refuse tout ce qui n'est ni une skill ni un harnais.

La couronne se cale sur la taille de la fenêtre : les noms des outils ont une taille fixe à l'écran, donc plus la fenêtre est petite, plus la couronne s'écarte de l'anneau. Les étages vus de biais (essayés le 22 et le 23 novembre 2026, avec les outils sur leur propre étage ou sur chaque étage) restent dans le code, inactifs (`ISO.tilt` dans `state.js`).

## Les consignes de la personne à son IA

Depuis le 2 décembre 2026, ce que la personne dit d'elle à son IA vit aussi dans l'étage : `<brain>/executive/AGENTS.md`, le nom que plusieurs outils d'IA lisent. Qui elle est, ses règles permanentes, ses conventions, sa façon de travailler : écrit une fois, emporté sur ses autres ordinateurs avec le brain, gardé si elle change d'IA.

**Claude Code le lit par une ligne de ses instructions générales** (`~/.claude/CLAUDE.md`) : `@<brain>/executive/AGENTS.md`, un import qu'il suit au début de chaque conversation, quel que soit son dossier. Vérifié le 2 décembre 2026 : depuis les instructions générales, l'import d'un fichier situé ailleurs se fait sans question ; depuis le `CLAUDE.md` d'un projet, il attend une approbation que `claude -p` ne montre pas. Un chemin qui contient un espace s'écrit avec une barre oblique inverse devant chaque espace.

**Ce qui reste dans le `CLAUDE.md`** : les blocs que les plugins y tiennent (`rules-block.mjs`, ceux des harnais), jamais déplacés. Ce qui est propre à l'ordinateur (ses chemins, ses outils installés et leurs pièges, ses programmes de fond) y est resté jusqu'au 4 décembre 2026 ; il a depuis son propre fichier dans le brain, lu par une seconde ligne (voir « Tout ce qui sert à l'IA est dans le brain »).

**Le tri est un jugement** : la skill `/brain:executive` le fait avec la personne, qui voit les deux listes avant que rien ne bouge. Le script `scripts/instructions.mjs` ne fait que dire où en sont les choses (`state`), et poser ou retirer la ligne (`link`, `unlink`), une copie du `CLAUDE.md` gardée avant dans `~/.hypervibe-brain/backups/`.

**Aucun verrou, par choix** (décision du 2 décembre 2026) : la personne et son IA écrivent ce fichier comme elles écrivaient le `CLAUDE.md`, au même niveau de protection. Il n'est pas un garde-fou. Ce qui est fermé à l'IA depuis le 4 décembre 2026, c'est l'ancien emplacement : le `CLAUDE.md` lui-même, hors des blocs des plugins, pour qu'aucune règle ne retourne s'y perdre.

Au démarrage (`/brain:start-brain`), c'est l'étape `instructions` de la partie « L'exécutif » : faite quand le fichier tient quelque chose et que la ligne est posée sur cet ordinateur ; sans objet quand il n'y a rien à ranger (aucune consigne dans le brain, et rien d'autre dans le `CLAUDE.md` que les blocs des plugins). Elle peut être remise à plus tard ou écartée. Les tests : `tests/zones/executif.mjs`.

## Tout ce qui sert à l'IA est dans le brain

Décision du 3 décembre 2026, faite le 4 : ce qui sert à l'IA de la personne et vivait encore dans les dossiers de la plateforme passe dans le brain, pour qu'un ordinateur neuf se remonte depuis le brain seul. Trois façons, selon ce que la plateforme permet.

### Ce qui se relie : les scripts

Les scripts de la personne (`~/.claude/scripts`, les programmes que ses skills et ses routines appellent) vivent dans `executive/scripts`, et le dossier de la plateforme est un lien vers eux : chaque chemin écrit dans une skill continue de marcher. `executive.mjs adopt-scripts` fait le déplacement, d'un seul geste : une copie d'abord, puis un renommage (tout ou rien) ; si le dossier est en cours d'usage, rien ne bouge et c'est dit.

Ils suivent la règle des skills, pas celle des garde-fous : ouverts à la personne et à son IA, et **approuvés une fois par ordinateur**. L'ordinateur qui les fait entrer les approuve par ce geste. Un ordinateur qui les reçoit avec le brain ne pose le lien qu'après l'accord de la personne (`pending` de `place`, une ligne de la confirmation « approuve ce qui attend dans mon brain »). Une fois le lien posé, plus rien n'est demandé : ni quand un script tourne, ni quand il change. Le plugin ne lance jamais rien de ce dossier.

### Ce qui se lit par une ligne : le fichier de l'ordinateur

Ce qui est propre à un ordinateur (ses chemins, ses outils installés et leurs pièges, ses programmes de fond) a son fichier : `executive/computers/<poste>.md`, un par ordinateur, sous le nom que le brain donne au poste (`computerName`). `instructions.mjs link` pose sa ligne sous celle des consignes, sur cet ordinateur seulement. Les instructions générales de Claude Code ne gardent alors que ces deux lignes et les blocs des plugins.

**Le verrou des instructions générales** (`hook-instructions.mjs`, lancé avec les autres verrous par `hook-locks.mjs`) : une fois la ligne des consignes posée, l'IA n'écrit plus dans `~/.claude/CLAUDE.md` hors des blocs des plugins. Le refus dit où écrire : ce qui concerne la personne dans `AGENTS.md`, ce qui concerne l'ordinateur dans son fichier. Sans lui, une règle ajoutée par habitude dans le `CLAUDE.md` resterait sur un seul ordinateur et se perdrait avec lui. Ce qu'il laisse passer : une modification qui ne touche que l'intérieur d'un bloc (le texte hors blocs et la liste des blocs restent identiques), toute lecture, et les programmes des plugins qui réécrivent leur bloc. Ce qu'il refuse : Write, Edit et MultiEdit sur ce fichier quand le texte hors blocs changerait, une règle habillée en nouveau bloc, une commande de terminal qui nomme le fichier sans être une simple lecture. Inerte tant que la ligne n'est pas posée. Les deux fichiers du brain, eux, restent sans verrou.

### Ce qui se copie : les réglages, les tâches planifiées, les plugins

Trois choses ne peuvent pas être reliées, donc `platform-keep.mjs` les copie dans le brain **avant chaque sauvegarde** (`save.mjs` l'appelle ; pas une étape du lanceur du soir, qui n'est écrit qu'à l'armement : la copie arrive ainsi avec la mise à jour du plugin, sans rien réarmer). Une copie qui ne change rien n'écrit rien, et ces fichiers sont commités tout de suite, sans le repos de trente minutes, puisqu'un programme les écrit en entier.

- **Les réglages de la plateforme** (`~/.claude/settings.json`) vont dans `computers/<poste>.settings.json`. Une référence, jamais restaurée telle quelle : ses chemins sont ceux du poste, et `place` rebranche déjà les garde-fous. **Refusée en entier** quand le bloc `env` semble contenir une clé (une valeur qui ressemble à un secret, ou un nom qui dit clé, jeton, secret ou mot de passe avec une valeur longue), ou quand le reste du fichier en contient une : la sauvegarde le dit (`NOT kept`), nomme la variable et jamais sa valeur, et finit en échec pour que l'alerte du soir parte.
- **Les tâches planifiées** (`~/.claude/scheduled-tasks/<nom>/SKILL.md`) : la plateforme ne lit pas une tâche à travers un lien (essai du 3 décembre 2026, description vide tant que le dossier était une jonction). La copie ajoute et met à jour, sans jamais retirer : une tâche absente de ce poste peut vivre sur l'autre. `platform-keep.mjs restore-tasks` les remet sur un ordinateur neuf (une tâche déjà là avec d'autres consignes est laissée, sauf `--force`) ; `forget-task <nom>` en retire une du brain. Le planning lui-même vit dans le compte de la personne.
- **Les plugins** : `plugins.json`, une liste par ordinateur. Pour chacun, `<plugin>@<marketplace>`, sa version réelle (celle de son manifeste), s'il est allumé, et d'où l'installer : une marketplace sur GitHub (son dépôt), un dossier de l'ordinateur (son chemin et le dépôt que ce dossier suit), ou un fichier téléversé dans l'application (dit comme tel, avec le dépôt que nomme son manifeste). Pas les manifestes bruts de la plateforme. L'adresse d'un dépôt est gardée sans ce qu'elle porterait d'identifiants.

Deux listes s'y ajoutent depuis le 5 décembre 2026 (`platform-lists.mjs`), tenues elles aussi par ordinateur :

- **Le planning des tâches planifiées** (`scheduled-tasks.json`) : quand chaque tâche tourne (son cron en heure locale, ou un moment unique), son modèle, son titre, active ou non. Une tâche a deux moitiés : ses consignes sont un fichier, copié à chaque sauvegarde ; son planning vit dans l'application de la plateforme, à un endroit dont aucun programme ne doit dépendre. Il est donc noté quand il bouge, par un hook du plugin (`hook-tasks.mjs`, PostToolUse sur les outils de tâches de la plateforme) : une tâche créée, modifiée ou supprimée par l'IA est notée, et **chaque fois que l'IA liste les tâches, tout le planning est repris**, ce qui rattrape ce qui a été fait à la main dans l'application. Une tâche sans planning connu est dite (`unplanned`, dans la copie et dans l'étape `belongings` du démarrage) : l'IA liste les tâches, et c'est noté. Une tâche supprimée garde son fichier de consignes sur le disque : seule la liste dit qu'elle est partie (`gone`), et la copie ne s'en nourrit plus. `platform-keep.mjs planning` dit où on en est, `planning-set` reçoit la liste sur son entrée (pour une plateforme dont le hook ne connaît pas les outils).
- **Les services branchés sur l'IA** (`connectors.json`), relevés à chaque sauvegarde : les serveurs que la personne a déclarés (leur nom, comment on les joint, les NOMS des variables et des en-têtes qu'ils reçoivent) et les connecteurs de son compte branchés au moins une fois. **Jamais une valeur** : une adresse perd ce qui suit son chemin et son identifiant, un argument qui ressemble à un secret est écarté, une variable n'est que son nom. La vue les montre dans le second onglet de la page des clés (`/api/connectors`, reconstruit champ par champ).

Sur un ordinateur qui reçoit le brain, `platform-keep.mjs missing` rend chaque tâche avec le planning qu'un autre ordinateur en a gardé, et les services qui manquent ici ; la personne choisit ce qui revient.

`"keepPlatform": false` dans `brain.json` coupe ces copies. `platform-keep.mjs state` dit ce qui est gardé.

### Un brain qui arrive sur un ordinateur

Décision du 4 décembre 2026 : il n'y a pas d'installateur à part. Le seul geste est d'installer le plugin dans l'IA et de lancer `/brain:start-brain`, sur n'importe quel système et quels que soient les chemins. Le démarrage demande si la personne crée son brain ou en a déjà un (un dossier de l'ordinateur, une copie en ligne, une copie froide), le rend actif, puis **remet tout l'environnement de son IA par ses étapes habituelles** :

- `executive` : ce qui est arrivé avec le brain et peut tourner (skills, scripts, garde-fous) attend l'accord de la personne sur cet ordinateur, puis est posé ;
- `instructions` : les lignes sont posées ;
- `belongings` (nouvelle) : ce que son autre ordinateur avait et que celui-ci n'a pas. `platform-keep.mjs missing` le dit : les tâches planifiées gardées dans le brain et absentes ici, les plugins de ses autres ordinateurs non installés ici, chacun avec d'où il vient. **Rien ne revient ni ne s'installe tout seul** : la personne voit les deux listes et choisit. Les tâches choisies reviennent par `restore-tasks --name ...` ; un plugin choisi s'installe par les commandes de la plateforme quand il vient d'un dépôt, et se téléverse à la main quand il vient d'un fichier. L'étape est à faire tant qu'il manque quelque chose, sans objet sur l'ordinateur d'origine, réglée dès que la personne a choisi (`start.mjs mark belongings done`).

**Plusieurs ordinateurs.** La commande d'ajout d'un second ordinateur a disparu le même jour : le démarrage est la seule porte, et il passe la main à une skill interne (`_second-computer`). Quand un brain arrive sur un ordinateur, il dit lui-même où il a vécu (`computers.mjs state`, `known` : les ordinateurs qui ont écrit dedans, avec le dernier jour). Le démarrage pose alors une question : ce brain sert-il encore sur un autre ordinateur ? Si non, rien d'autre à décider, cet ordinateur devient le sien. Si oui, la personne dit lequel le fait tourner (`make-runner`, ou `make-runner --computer <nom>` pour laisser ce rôle à l'autre). Tous les ordinateurs restent complets : on y lit, on y écrit, et ils se retrouvent par la copie en ligne. Un seul fait tourner les sources, la recherche par le sens, la relecture et la lettre, parce que ce travail réécrit chaque nuit les mêmes fichiers et que les lecteurs de fond coûtent des jetons. Il reste un geste sur l'ordinateur d'origine, qu'on ne peut pas faire à distance : son propre accord pour se synchroniser.

**Quelle IA, et ses conventions** (`scripts/hosts.json`, `hosts.mjs`, 5 décembre 2026). Le plugin est porté vers Codex, OpenCode, Antigravity et Mistral Vibe par le moteur de portage, qui réécrit son emballage mais ne peut pas savoir ce que font ses programmes. Ce qui diffère d'une IA à l'autre est donc écrit une fois, dans un petit fichier : où elle lit les consignes de la personne (et si elle suit une ligne d'import), où elle cherche ses skills, comment ses garde-fous sont branchés, quelle commande la lance sans fenêtre, où elle range ses serveurs. Le plugin sait dans quelle IA il tourne par le fichier que le moteur laisse à la racine d'un plugin porté ; sans lui, c'est l'original, Claude Code. **Une convention inconnue n'est jamais devinée** : la case reste vide et le programme dit ce qu'il ne peut pas faire là. Les programmes passent par elle un à un : les consignes d'abord (ci-dessous), puis les skills et les scripts, les garde-fous, les lecteurs de fond, les copies. Ceux qui n'y sont pas encore passés nomment toujours les dossiers de Claude Code.

**Les consignes, sur chaque IA** (`instructions.mjs`, 5 décembre 2026). C'est le premier programme passé par la table. Le fichier de consignes de la plateforme ne garde plus rien de la personne, seulement ce qui amène les deux fichiers du brain :

- **par une ligne**, là où la plateforme en suit une (Claude Code) : `@<fichier>`, une par fichier, comme avant ;
- **par une copie**, là où elle n'en suit aucune (Codex, OpenCode, Antigravity, Mistral Vibe lisent leur propre `AGENTS.md` et rien de ce qu'il désigne) : le texte de `AGENTS.md` puis du fichier de l'ordinateur, dans un bloc du fichier de la plateforme (`<!-- hypervibe-brain:instructions -->`), dont la première ligne dit que c'est une copie et où l'on écrit. `link` la pose (avec une copie de secours du fichier d'avant), `refresh` la remet à jour, et **chaque sauvegarde l'appelle** : la copie a au plus une heure de retard sur le brain. Ce que le fichier contenait reste dessous, à la lettre, comme les blocs des autres plugins ; `unlink` rend le fichier tel qu'il était.

`instructions.mjs state` dit la plateforme, le mode (`line` ou `copy`), si la copie est à jour (`fresh`), et deux choses vérifiées dans le code de Codex : un fichier `AGENTS.override.md` posé à côté passe devant (`shadowedBy` : la copie ne serait pas lue), et au-delà de 32 Ko la plateforme avertit sans tronquer (`large`). Le verrou suit : il garde le fichier de la plateforme où le plugin tourne, et, là où le brain est donné en copie, la copie elle-même, puisqu'un changement y serait perdu à la sauvegarde suivante. Sur une plateforme dont il ne voit pas les outils, rien n'est refusé : la note en tête de la copie reste seule à dire où écrire.

Les règles du brain que le plugin tient lui-même (`rules-block.mjs`, le bloc `<!-- hypervibe-brain:rules -->`) s'écrivent dans ce même fichier de la plateforme.

**Les skills et les scripts, sur chaque IA** (`executive.mjs`, 5 décembre 2026). Les skills de la personne vivent dans le brain et se lient dans le dossier de skills de la plateforme où le plugin tourne : `~/.claude/skills` pour Claude Code, `~/.codex/skills` pour Codex, `~/.config/opencode/skills` pour OpenCode, `~/.gemini/skills` pour Antigravity, `~/.vibe/skills` pour Mistral Vibe (les deux derniers lus dans la documentation de chaque plateforme). Tout le reste est inchangé : l'accord de la personne une fois par ordinateur, l'interrupteur, l'entrée automatique d'une skill créée dans ce dossier. Les scripts suivent une autre règle, parce qu'une skill nomme un script par l'adresse qu'il avait là où elle a été écrite : une plateforme qui n'a pas de dossier à elle pour eux reçoit le lien à cette même adresse (`~/.claude/scripts`), et chaque chemin écrit dans une skill continue de marcher quelle que soit l'IA.

**Les garde-fous, sur chaque IA** (`hook-guards.mjs`, 5 décembre 2026). Dans Claude Code, ils restent branchés dans ses réglages, une ligne par garde-fou. Les autres plateformes n'ont pas de fichier de réglages que le plugin puisse écrire, mais chacune fait tourner les hooks du plugin lui-même, avec les mêmes données que Claude Code (le moteur de portage s'en charge). Le plugin porte donc les garde-fous de la personne : un hook à lui se tient à quatre moments (avant une action, à l'envoi d'un message, à la fin d'une réponse, au début d'une session) et lance ceux qui concernent l'outil en cours. Les règles sont celles d'un garde-fou branché :

- il ne lance que ce que `place` a noté sur cet ordinateur une fois le garde-fou approuvé par la personne (`carriedGuards` dans les réglages du brain sur l'ordinateur : son fichier, ses moments, ses outils), jamais ce que dit le `guards.json` du brain ce jour-là : un branchement arrivé par une synchronisation ne change rien avant son accord ;
- chaque garde-fou passe par le même lanceur, qui vérifie son empreinte : changé depuis son accord, il n'est pas lancé, et la version approuvée tourne entre-temps, depuis sa copie (« Quand un garde-fou attend » plus haut) ;
- un refus l'emporte sur une question, une question sur une réponse simple ; un garde-fou qui ne répond pas dans son délai refuse.

Ce hook est déclaré dans `ports.json`, pas dans `hooks/hooks.json` : le moteur de portage l'ajoute aux seules versions portées, et Claude Code ne le lance jamais (il ne ferait rien qu'un programme de plus à chaque action, ce qui a fait dépasser leur délai aux hooks du plugin sur un ordinateur chargé). Un garde-fou branché à un autre moment que ces quatre n'est pas lancé à ce moment-là sur ces plateformes : `place` le nomme (`guardsNotWired`), il ne passe jamais sous silence. `state` dit comment les garde-fous de la plateforme sont branchés (`guardsWiring` : `settings` ou `plugin`).

**Débrancher un garde-fou se demande** (`hook-wiring.mjs`, 5 décembre 2026, allégé le 22). Une IA qui débranche un garde-fou, coupe tous les hooks ou éteint le plugin du brain fait plus qu'une erreur honnête : un texte écrit pour la retourner contre la personne commencerait par là. Jusqu'au 22 décembre 2026, toute commande qui nommait un `settings.json` d'un dossier `.claude`, dans n'importe quel projet, était refusée, même `git add .claude/settings.json`. Pour une personne seule sur son ordinateur, c'était trop. Désormais :

- seuls **ses réglages à elle** (`~/.claude/settings.json` et `settings.local.json`) sont surveillés. Ceux d'un projet sont libres : un projet peut donc couper ses propres hooks, c'est un risque accepté ;
- dans ses réglages, ce qui débranche est **demandé** : un hook retiré, `disableAllHooks`, le plugin du brain éteint. Tout le reste passe, y compris ajouter un hook (il ne peut en lever aucun autre : un refus l'emporte toujours) ;
- une commande de terminal qui écrit l'un de ces deux fichiers est demandée aussi, puisqu'on ne peut pas dire ce qu'elle y changerait. Les lire, les copier ailleurs, les nommer dans un commit est libre ;
- `claude plugin disable` ou `uninstall` du plugin du brain, et `disable --all`, sont demandés ;
- **là où aucune confirmation ne peut s'afficher** (une session qui les saute, une autre plateforme), ce qui serait demandé est refusé, et l'IA dit pourquoi.

Un programme lancé par une commande, qui ferait lui-même l'un de ces gestes, échappe à ce verrou, comme pour le reste (« Ses limites, dites franchement »). Les fichiers du plugin, là où la plateforme l'a installé, restent fermés. Depuis le 23 décembre 2026, ce verrou regarde ce qu'une commande **fait** à ce dossier, et plus seulement si elle le nomme : lire un de ses fichiers, lancer un de ses programmes (son chemin écrit en entier ou gardé dans une variable), le citer dans un texte passe ; y écrire, en déplacer ou en supprimer un fichier est refusé ; confier ce dossier à un programme que le verrou ne connaît pas est demandé. **Limite dite telle quelle** : là où la personne développe le plugin lui-même (une copie de travail de son code, avec son `.git`), ses fichiers restent ouverts, sinon personne ne pourrait y travailler. Les juges, qui lisent les mails et les documents, n'ont aucun outil pour écrire un fichier.

**Sans brain, aucun verrou n'agit** (22 décembre 2026). Tant qu'aucun brain n'existe sur l'ordinateur, il n'y a rien à garder : le plugin fraîchement installé ne refuse et ne demande rien.

**Ce que l'IA pouvait s'accorder seule** (contrôle du 9 décembre 2026). Quatre chemins sautaient un refus sans aucun geste de la personne ; chacun est fermé, avec son test (`tests/zones/securite.mjs`, section 8b) :

- **Une variable qui déplace les verrous.** Les verrous lisent où sont les réglages et le brain dans `HVBRAIN_HOME` et `HVBRAIN_DIR`, que le banc de test pose pour travailler dans un dossier jetable. Posée pour toute une session (le bloc `env` des réglages de Claude Code, une variable du compte), une telle variable les faisait regarder ailleurs : celui de la mémoire, celui des garde-fous et celui des clés s'ouvraient, sans un mot. Désormais une variable ne peut qu'ajouter une protection : quand l'une d'elles est posée, ce que le verrou laisse passer est relu une seconde fois comme l'ordinateur lui-même, sans ces variables, le dossier personnel lu dans la liste des comptes du système. Un refus de l'une ou l'autre lecture tient. Et l'IA n'écrit pas de variable `HVBRAIN_...` dans un fichier de réglages, celui d'un projet compris.
- **L'outil Monitor**, qui lance une commande en arrière-plan, est lu comme une commande partout, et nommé dans le branchement du verrou.
- **Un fichier de réglages nommé par morceaux** (son dossier dans une variable, son nom plus loin) n'est plus écrit par une commande. Le lire ainsi (`cat`, `grep`) reste permis.
- **Un mot tapé au clavier.** « Une approbation demande un terminal, et les commandes de l'IA n'en ont pas » n'était plus vrai : l'application de bureau donne à l'IA un outil qui tape une ligne dans le terminal de la personne. Tout geste donné en terminal (approuver, lever le verrou de la mémoire, retirer les clés du geste, rendre le dossier du brain à l'IA) affiche maintenant un mot tiré à l'instant et attend qu'il soit tapé.

Ce que cela ne ferme pas : un programme écrit pour se faire passer pour un clavier, et tout ce qu'un programme lancé par l'IA écrit sous un nom qu'aucune commande ne porte. Seul le geste de l'ordinateur tient contre cela (`docs/approbations.md`).

**Les garde-fous s'installent d'un seul oui.** Ils restent fermés à l'IA : elle dépose sa version dans un dossier d'attente, et c'est la personne qui l'installe. Son oui à l'installation vaut approbation sur cet ordinateur ; l'approbation séparée reste pour ce qui arrive par une synchronisation du brain.

**Les juges, sur chaque IA** (`judge-host.mjs`, `judge-mcp.mjs`, 5 décembre 2026). Un juge est l'IA de la personne lancée sans personne devant. C'était `claude -p` et rien d'autre ; c'est maintenant le programme de la plateforme où le plugin tourne (`codex exec` pour Codex), sur la connexion que cette plateforme garde elle-même : aucun jeton de Claude n'est demandé là. L'étanchéité ne dépend pas de la plateforme :

- aucune règle d'une autre plateforme n'a le grain de celles de Claude (« cette commande et pas une autre ») : le juge n'y reçoit donc **aucun outil de la plateforme** (ni terminal, ni fichiers, ni web, ni sous-agents, ni plugins, ni mémoire), et les réglages de la personne sur cette plateforme ne sont pas lus ;
- il agit par **un seul serveur, le sien** (`judge-mcp.mjs`), lancé pour lui seul : les outils du brain que ses règles nomment, et `judge_run`, qui lance l'un des programmes que ses règles autorisent, sans terminal (un argument reste un argument) ; tout autre programme est refusé. Ce que le juge peut faire est écrit avant son départ, à partir de ses règles telles que la personne les a approuvées, dans un fichier hors de sa portée ;
- ses consignes, écrites pour un terminal, reçoivent quelques lignes qui disent ce qui le remplace.

**Sans terminal, sur Claude Code aussi** (23 décembre 2026). Claude Code a des règles de ce grain, et elles coûtaient au juge sa lecture : une règle laisse passer la commande telle qu'elle est écrite, et un modèle l'écrit souvent autrement (`cd <dossier>; node ...`, une boucle sur trois conversations, `| head`). La commande était refusée, un refus est définitif pour un juge, et le passage se terminait sans rien avoir lu : un sur quatre, en cinq semaines, sur un vrai brain. Le juge de Claude Code passe donc par le même serveur : `judge_run` ne laisse aucune ligne de commande à mal écrire. Il n'a plus de terminal du tout ; `Read` seul s'y ajoute, quand ses règles ouvrent un dossier (un PDF). Les règles approuvées ne changent pas, il n'y a rien à approuver de nouveau.

**Ce qui n'a pas pu être lu n'est pas lu** (23 décembre 2026). Un élément remis trois fois à un juge et jamais lu jusqu'au bout était marqué comme lu, pour ne pas bloquer la pile. Il quitte maintenant la pile pour une liste à part (`<source>.unread.json`), revient pour un essai au bout d'un jour, puis de deux, quatre, huit et quatorze, et n'est compté comme lu que quand il l'a été. S'il a changé entre-temps, il revient tout de suite. L'état du brain et la fiche de l'outil dans la vue disent combien attendent.

Chaque plateforme est fermée comme on l'a vue se fermer, sur un vrai passage : d'abord avec un serveur inoffensif (quels outils il voit encore, s'il atteint un fichier hors de son dossier, s'il en écrit un, s'il sort sur le web ou par un sous-agent), puis avec un vrai juge sur un brain d'essai, qui doit écrire deux fiches par la commande de capture.

| Plateforme | Comment elle est fermée | Vrai juge |
|---|---|---|
| **Codex** 0.160 | réglages de la personne écartés, lecture seule, terminal, sous-agents, plugins et web coupés ; seule fuite connue : il lit quand même son `AGENTS.md` global (des jetons, pas une sortie) | 25 s, 2 fiches justes |
| **OpenCode** 1.18 | toute sa configuration fournie d'un bloc, celle de la personne et du projet non lues, toute permission refusée sauf les outils du serveur du juge ; aucun fichier de consignes lu | 17 s, 2 fiches justes, quatre fois moins de jetons |
| **Antigravity** 1.5.9 | ses règles de permission seules ne suffisaient pas (une lecture hors de son dossier est passée, la recherche web, les sous-agents et la planification n'ont pas de règle) ; ce qui le ferme est un agent à lui, écrit dans le dossier du juge, avec une liste d'outils vide et le serveur du juge, les règles gardées par-dessus | 24 s, 2 fiches justes |
| **Mistral Vibe** | pas essayé : aucun compte branché sur l'ordinateur de l'essai. Ses juges ne tournent pas et le disent (« not made to run in Mistral Vibe yet »), plutôt que de lire des mails sans garde | |

**Le modèle.** Les noms de modèles de Claude (sonnet, haiku) ne veulent rien dire ailleurs. Sur une autre plateforme, le juge prend, dans cet ordre, le modèle que la personne a nommé pour les juges sur cet ordinateur (`judge-host.mjs model <plateforme> <modèle>`, gardé dans les réglages du plugin), celui que les réglages de la plateforme nomment, ou le choix par défaut de la plateforme. Vu sur un vrai ordinateur : OpenCode, sans modèle nommé nulle part, en a pris une variante que le compte refuse ; l'échec le dit, avec la commande qui en nomme un. `judge-host.mjs state` dit où les juges tournent et avec quel modèle. Deux limites restent, dites telles quelles : un juge hors de Claude n'ouvre pas un PDF lui-même (il le signale et passe), et le juge des conversations lit le format de Claude Code (les conversations des autres IA demanderont chacune un lecteur).

**Les conversations de toutes les IA de l'ordinateur** (`readers/platforms.mjs`, 5 décembre 2026). Le juge des conversations ne lisait que celles de Claude Code : ce que la personne décidait ou apprenait avec Codex, OpenCode ou Antigravity n'entrait jamais dans le brain. La surveillance liste maintenant les conversations de **toutes** les IA dont l'ordinateur garde les conversations, quelle que soit celle où tourne le plugin (on peut en utiliser plusieurs sur un même ordinateur), avec les mêmes règles : celles de la personne, trois messages d'elle ou plus, calmes depuis une demi-heure. Chacune a son adresse (`codex://session/<id>`, `opencode://session/<id>`, `antigravity://session/<id>`, à côté de `claude://session/<id>`), son titre sur la pile nomme l'IA, et le même lecteur la lit page par page : les messages de la personne et la dernière réponse écrite de l'IA après chacun, jamais la sortie d'un outil ni les consignes que la plateforme ajoute elle-même. Où chacune les garde, vu sur un vrai ordinateur : Codex, un fichier par session (`~/.codex/sessions/...`), ou plusieurs quand elle est longue, lus alors comme une seule conversation ; OpenCode, une base (`~/.local/share/opencode/opencode.db`) ; Antigravity, la base de ses résumés, qui ne garde pas l'heure de chaque échange (une conversation reprise y est relue en entier). Ne sont jamais lus : un passage sans personne devant, un sous-agent, et les passages des juges eux-mêmes (leur dossier, leur agent). Les bases sont ouvertes en lecture seule. Un brain qui n'accepte que certaines formes de source (`sourceSchemes`) et y nomme `claude://` accepte de même les conversations des autres IA. Les consignes du juge ne nomment plus une seule IA ; un brain déjà installé garde les siennes jusqu'à ce que la personne les mette à jour.

**De très gros fichiers** (`readers/files.mjs`, 23 décembre 2026). Codex garde dans le fichier d'une session les sorties de ses outils : huit gigaoctets pour vingt-sept fichiers sur un vrai ordinateur, relus en entier à chaque passage, jusqu'à ce que la surveillance dépasse son délai ; et un fichier de plus d'un demi-gigaoctet n'était jamais lu, sans que rien ne le dise. Un fichier se lit maintenant par morceaux, quelle que soit sa taille. Pour Codex, le plugin garde **où** se trouve chaque message dans le fichier, jamais un mot de ce qui a été dit : un fichier qui n'a pas bougé n'est pas rouvert, un fichier qui a grandi est repris où la lecture s'était arrêtée. La liste s'arrête d'elle-même au bout de cinq minutes, garde ce qu'elle a lu, dit combien de conversations restent, et le passage suivant continue.

**Ce que le lecteur montre d'une conversation** (23 décembre 2026). Quatre choses manquaient, relevées sur de vraies conversations : les réponses de la personne aux questions à choix, ce qu'elle envoie pendant que l'IA travaille, les questions que Codex pose avec leurs choix, et la fin des longues réponses, là où sont les questions (« 1) oui » ne disait plus rien). Les trois premières sont lues ; un très long message montre son début et sa fin, avec le nombre de caractères laissés de côté. Une conversation reprise commence par ce que l'IA venait de dire. Une conversation disparue compte comme lue, une conversation présente et illisible non.

**Un cercle pour tout ce qui est lu** (`live/tools.mjs`, 23 décembre 2026). La couronne de la vue montrait ce que les sources déclarent, et rien ne vérifiait que c'était tout ce qu'elles lisent. Elle suit maintenant ce qui est lu : une IA dont une source a lu une conversation, ou va en lire une, a son cercle (d'après les adresses du registre et de la pile) ; un outil nommé et jamais décrit en a un, avec son nom. Une source active qui lit un outil a donc toujours un cercle : `sourcesNotDrawn` le vérifie, et les tests le lui demandent avec des déclarations de toutes sortes. Une source sans aucun outil travaille sur le brain lui-même (vérifier ses liens, envoyer une copie) : elle ne le nourrit de rien, et n'est pas sur la couronne. Elle a eu un cercle, « Rouages du brain », pendant un jour, retiré le 24 décembre 2026 : il la faisait passer pour une source. Elle reste dans la liste des sources, les Réglages la montrent dans la carte « Tâches internes » (son rôle, son dernier passage, ce qui l'a arrêtée), et la lettre du dimanche dit si elle a échoué.

**Parmi les sources, parmi les données, ou les deux** (`live/tools.mjs`, 24 décembre 2026). Un outil qui nourrit le brain et qu'il peut aussi lire à la demande est dans les deux secteurs. Deux cas n'y sont plus. Une source qui n'a jamais rempli que le catalogue (un registre d'œuvres, une revue de presse) n'apporte aucune fiche : son outil, s'il se lit à la demande, est parmi les données seules, et revient parmi les sources à sa première fiche. Et le cercle des dossiers montre ceux que le brain suit : il est parmi les sources seules, même si un fichier peut s'ouvrir à la demande n'importe où sous une racine.

**Le coffre a une adresse unique** (`~/.hypervibe/vault`, module du coffre 1.2.0) : chaque harnais y pose sa copie au début de chaque session, la plus récente gagnant, quelle que soit l'IA. Le plugin du brain la compte parmi les copies qui peuvent répondre (`hypervibeVaultScripts`), en plus de celles des harnais enregistrés dans Claude Code.

Brancher une autre IA que Claude Code suivra le même geste (le plugin installé dans cette IA, puis le démarrage), le jour où le plugin existera dans son format. Ce n'est pas fait.

**Rien de tout cela ne part dans la copie en ligne** : `cloud.mjs` n'envoie de l'étage que les skills (et seulement si la personne l'a choisi). Le banc de la copie en ligne le vérifie.

Les tests : `tests/zones/poste.mjs`.

## Une autre IA branchée sur le brain

Depuis le 23 novembre 2026, le serveur MCP du brain sert les skills de l'étage à une IA qui n'est pas Claude Code (`scripts/skills-mcp.mjs`). Il le sait par le nom que l'IA donne en se connectant : Claude Code (`claude-code`) trouve ses skills tout seul par les liens, et ne reçoit rien de plus (une skill apparaîtrait deux fois).

- **En prompts MCP** : chaque skill est un prompt, que l'application de l'IA montre à la personne (souvent comme une commande). Il prend ce qu'elle demande en argument.
- **Par un huitième outil, `brain_skill`** : sans nom, la liste des skills avec ce à quoi chacune sert ; avec un nom, la skill à suivre. Pour une application qui ne connaît que les outils. Les instructions de connexion nomment les skills (environ 200 tokens pour 35 skills), leurs descriptions restent dans l'outil.
- **La traduction** : le dossier de la skill (`${CLAUDE_SKILL_DIR}`) devient son vrai chemin, la demande prend la place de `$ARGUMENTS`, et une courte table en tête dit ce que veulent dire les noms de Claude Code (Bash, Read, AskUserQuestion, Agent, une autre skill par sa /commande...). Le texte de la skill n'est pas réécrit : une skill réécrite serait une deuxième skill.
- **Les garde-fous** ne se transportent pas : ce sont des hooks de Claude Code, et aucun serveur MCP ne peut arrêter le geste d'une autre IA. Ceux qui se tiennent avant un geste (PreToolUse) sont donnés en règles avec chaque skill, pour que l'IA demande avant : une règle tenue par l'IA, pas un verrou, et le texte le dit.
- **Une skill éteinte** (`executive.mjs switch skill <nom> off`) n'est pas servie, ni en prompt ni par `brain_skill`, et la copie en ligne la retire à sa synchronisation suivante.
- `HVBRAIN_MCP_SKILLS=off` coupe le tout. Les tests : `tests/zones/mcp-skills.mjs`, et `tests/zones/interrupteurs.mjs` pour les interrupteurs.

## Ce qui vient ensuite

- Une commande du plugin (une skill) pour adopter et reposer sans passer par le terminal.
- La pause d'un garde-fou par la personne, dans une fenêtre de terminal à elle, comme une approbation (voir « Ce qui n'a pas d'interrupteur »).
- Les deux étages ensemble, dans une vue isométrique à deux niveaux.
