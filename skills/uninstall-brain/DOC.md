# /uninstall-brain

Removes the Hypervibe Brain plugin cleanly from this computer. Claude first takes away everything the plugin laid outside its own folder, then shows you where to click to remove the plugin itself. **Your brain is never touched**: its folder, its notes, its history and its online copy stay as they are.

## When to use it

- You no longer want to use the plugin on this computer
- You are changing computers and want to leave the old one clean
- You removed the plugin too quickly and something of it is still running: install it again, then run this

## How it works

1. **What goes, what stays**: Claude shows you two short lists, and waits for your yes.
2. **A last save**: your brain is saved once more, and sent to its online copy if you have one.
3. **What is decided together**: the task of the weekly review is deleted. If you had opened your brain to online agents, Claude asks whether to close that copy.
4. **The window**: Claude opens a small window, where you type the word it shows. It stops the evening save, the background program and the live view, takes the brain's rules out of Claude's instructions, gives Claude its own memory back, and deletes the access of the background readers.
5. **The plugin**: you remove it yourself in the Claude app (Customize > Plugins), then close and reopen Claude.

## What it creates for you

- Nothing: it only takes away. Your brain stays a folder of text files that you can open with any editor, Obsidian included
- Your skills, your scripts and your instructions go on working: Claude reads them from your brain's folder, with or without the plugin

## Prerequisites

- The plugin still installed: it is what knows what it laid

## Tips

{{callout:warning|Keep your brain's folder}}
Your skills, your scripts and your guards live in it. If you delete the folder, they go with it.
{{/callout}}

{{callout:tip|Only one part is in the way}}
The evening save is stopped with `/brain:add-routines` and the live view with `/brain:live`: no need to uninstall everything for that.
{{/callout}}

{{callout:info|Coming back}}
Install the plugin again and run `/brain:start-brain`: it finds your brain where you left it.
{{/callout}}
