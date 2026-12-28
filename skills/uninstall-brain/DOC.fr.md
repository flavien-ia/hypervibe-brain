# /uninstall-brain

Retire proprement le plugin Hypervibe Brain de cet ordinateur. Claude enlève d'abord tout ce que le plugin a posé en dehors de son propre dossier, puis vous montre où cliquer pour retirer le plugin lui-même. **Votre brain n'est jamais touché** : son dossier, ses fiches, son historique et sa copie en ligne restent tels quels.

## Quand l'utiliser

- Vous ne voulez plus utiliser le plugin sur cet ordinateur
- Vous changez d'ordinateur et vous voulez laisser l'ancien propre
- Vous avez retiré le plugin trop vite et quelque chose de lui tourne encore : réinstallez-le, puis lancez ceci

## Comment ça se passe

1. **Ce qui part et ce qui reste** : Claude vous montre deux courtes listes, et attend votre oui.
2. **Ce qui revient à votre IA** : Claude propose de lui rendre sa mémoire (avec ce qu'elle a appris depuis), vos skills, vos scripts, vos consignes et vos garde-fous. Vous choisissez. Tout est copié : votre brain garde tout.
3. **Une dernière sauvegarde** : votre brain est enregistré une fois de plus, et envoyé vers sa copie en ligne si vous en avez une.
4. **Ce qui se décide ensemble** : la tâche de la revue de la semaine est supprimée. Si vous aviez ouvert votre brain à des agents en ligne, Claude vous demande s'il faut fermer cette copie.
5. **La fenêtre** : Claude ouvre une petite fenêtre, où vous tapez le mot qu'elle affiche. Elle arrête la sauvegarde du soir, le programme de fond et la vue en direct, retire les règles du brain des consignes de Claude, rend à Claude sa propre mémoire, efface l'accès des lecteurs en arrière-plan, et ne cherche plus de nouvelle version du plugin. Si vous avez repris la mémoire, elle retrouve ensuite chaque fichier, puis propose d'effacer la copie qui en avait été faite le jour du rangement.
6. **Le plugin** : vous le retirez vous-même dans l'app Claude (Personnalisation > Plugins), puis vous fermez et rouvrez Claude.

## Ce que ça crée pour vous

- Une IA telle qu'avant le brain : ce que vous avez choisi de rendre vit de nouveau dans le dossier de Claude, et n'a plus besoin de celui de votre brain
- Ce que vous n'avez pas rendu continue de marcher aussi : Claude le lit dans le dossier de votre brain, avec ou sans le plugin
- Votre brain reste un dossier de fichiers texte, que vous pouvez ouvrir avec n'importe quel éditeur, Obsidian compris

## Prérequis

- Le plugin encore installé : c'est lui qui sait ce qu'il a posé

## Astuces

{{callout:warning|Gardez le dossier de votre brain}}
Il contient vos fiches, et lui seul garde ce que vous n'avez pas rendu à votre IA. Si vous le supprimez, tout cela part avec lui.
{{/callout}}

{{callout:tip|Une seule partie vous gêne}}
La sauvegarde du soir s'arrête avec `/brain:add-routines` et la vue en direct avec `/brain:live` : inutile de tout désinstaller pour cela.
{{/callout}}

{{callout:info|Revenir}}
Réinstallez le plugin et lancez `/brain:start-brain` : il retrouve votre brain là où vous l'avez laissé, et garde ce que vous avez changé entre-temps.
{{/callout}}
