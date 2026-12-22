# /uninstall-brain

Retire proprement le plugin Hypervibe Brain de cet ordinateur. Claude enlève d'abord tout ce que le plugin a posé en dehors de son propre dossier, puis vous montre où cliquer pour retirer le plugin lui-même. **Votre brain n'est jamais touché** : son dossier, ses fiches, son historique et sa copie en ligne restent tels quels.

## Quand l'utiliser

- Vous ne voulez plus utiliser le plugin sur cet ordinateur
- Vous changez d'ordinateur et vous voulez laisser l'ancien propre
- Vous avez retiré le plugin trop vite et quelque chose de lui tourne encore : réinstallez-le, puis lancez ceci

## Comment ça se passe

1. **Ce qui part et ce qui reste** : Claude vous montre deux courtes listes, et attend votre oui.
2. **Une dernière sauvegarde** : votre brain est enregistré une fois de plus, et envoyé vers sa copie en ligne si vous en avez une.
3. **Ce qui se décide ensemble** : la tâche de la revue de la semaine est supprimée. Si vous aviez ouvert votre brain à des agents en ligne, Claude vous demande s'il faut fermer cette copie.
4. **La fenêtre** : Claude ouvre une petite fenêtre, où vous tapez le mot qu'elle affiche. Elle arrête la sauvegarde du soir, le programme de fond et la vue en direct, retire les règles du brain des consignes de Claude, rend à Claude sa propre mémoire, et efface l'accès des lecteurs en arrière-plan.
5. **Le plugin** : vous le retirez vous-même dans l'app Claude (Personnalisation > Plugins), puis vous fermez et rouvrez Claude.

## Ce que ça crée pour vous

- Rien : cette skill ne fait qu'enlever. Votre brain reste un dossier de fichiers texte, que vous pouvez ouvrir avec n'importe quel éditeur, Obsidian compris
- Vos skills, vos scripts et vos consignes continuent de marcher : Claude les lit dans le dossier de votre brain, avec ou sans le plugin

## Prérequis

- Le plugin encore installé : c'est lui qui sait ce qu'il a posé

## Astuces

{{callout:warning|Gardez le dossier de votre brain}}
Vos skills, vos scripts et vos garde-fous y vivent. Si vous supprimez ce dossier, ils partent avec lui.
{{/callout}}

{{callout:tip|Une seule partie vous gêne}}
La sauvegarde du soir s'arrête avec `/brain:add-routines` et la vue en direct avec `/brain:live` : inutile de tout désinstaller pour cela.
{{/callout}}

{{callout:info|Revenir}}
Réinstallez le plugin et lancez `/brain:start-brain` : il retrouve votre brain là où vous l'avez laissé.
{{/callout}}
