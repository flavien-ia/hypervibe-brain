---
name: uninstall-brain
description: Uninstall the Hypervibe Brain plugin cleanly - stops its scheduled tasks and its live view, takes its rules and settings out of Claude, gives your AI back its memory, your skills and your guards if you want, then guides you to remove the plugin. Your brain, its notes and its copies are never touched.
---

# /brain:uninstall-brain - Remove the plugin, keep the brain

Removing the plugin from the app leaves behind what it laid elsewhere on the computer: a save that looks for it every evening, a program that starts with the session, rules in the global CLAUDE.md for tools that are gone, and Claude's own memory still turned off. This takes all of it away first, then the person removes the plugin.

**The brain is never deleted here**, whatever is asked: its folder, its notes, its history and its online copy stay. If the person wants the notes gone too, tell them which folder it is: deleting it is theirs to do.

## Communication
- Reply in the person's language. Plain words: "the evening save", "the program that runs in the background", never "scheduled task", "hub" or "hook" without saying what it is.

## Step 1 - What goes, what stays

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/uninstall.mjs" state
```

Say it in two short lists, only what is there:

- **What goes** (`goes`, the entries that are `true`): the evening save, the background program, the live view, the brain's rules in their global CLAUDE.md, the brain's folder among Claude's folders of work, the lock on Claude's own memory (Claude keeps its own notes again, as before), the look for new versions of the plugin (`updatesLook`), and the access of the background readers kept on this computer.
- **What stays** (`stays`): the brain's folder, with its address, its online copy (`onlineCopy`) and its cold copy (`coldCopy`), when there is one. The key vault stays too: other tools may use it.
- **What stays, and they may have forgotten**: `memoryBackup`, the whole copy of what their AI remembered, made on the day it moved into the brain. **Always name it when it is there**, with its number of files and its folder, and say that it holds everything: the memory of the projects they left out of the brain, and any password or key that was written in it. When the memory is given back (next step), the window checks that each file is found again and offers to erase this copy. Then, in one sentence, the small files: `settingsBefore` (their AI's settings as they were before the brain) and `reviewTaskFile` (the text of the weekly review's task, which stays on the disk when the task is deleted): they may delete them once the plugin is gone.

If they are leaving because something is wrong, ask what, once: it may be repaired in a minute (`/brain:status`), or only one part may be unwanted (`/brain:add-routines` stops the evening save, `/brain:live` turns the view off).

Then ask for their yes before going on.

## Step 1b - What goes back to their AI

The brain had taken in what lived in Claude's own folder. Offer to give it back: `canGiveBack` counts what there is. Name only the parts that hold something, in plain words, and **recommend all of them**:

- `memory`: Claude's own notes, back where they were (`files`), and what it learnt since in the brain (`learnt`: lessons, decisions, feedback), which it will read as a list;
- `skills` and `scripts`: theirs, as real folders of Claude again;
- `instructions`: their text written in the global CLAUDE.md itself;
- `guards`: run by Claude from its own folder again.

Everything is **copied**: the brain keeps it all. Say what changes with their choice, in one sentence: given back, their AI works without the brain's folder, which they may then move or put away; not given back, a part goes on working as today, read from the brain, **whose folder must then stay where it is**.

Keep their choice for Step 4: `all`, or the names above separated by commas. They may also refuse everything.

## Step 2 - A last save

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/save.mjs" --now
```

Say what was saved. If it could not be sent to the online copy, say so before going on.

## Step 3 - What only you and they can take away

- **The weekly review** (`withThePerson.weeklyReview`): it is a task of Claude. Delete the one recorded (`brain-weekly-review`, or the `id` given) with the platform's scheduled tasks tool, then `node "${CLAUDE_SKILL_DIR}/../../scripts/routines.mjs" note-review --off`. No such tool here: tell the person where to delete it in the app.
- **The copy in the cloud** (`withThePerson.cloudCopy`, for the online agents): nothing updates it once the plugin is gone, and the agents that hold a key can still read it. Ask: keep it as it is, or close it? To close it, revoke each key first (`node "${CLAUDE_SKILL_DIR}/../../scripts/cloud.mjs" token list`, then `token revoke <name>`): nobody enters any more. Then the person deletes, on dash.cloudflare.com, the three things named there: the Worker (`worker`), the D1 database (`database`) and the R2 bucket (`bucket`). It cannot be undone, so it is theirs to do; the notes on the computer are not concerned.

## Step 4 - Take it away

It is the person's own gesture: it lifts the lock of the memory. You open the window, they type the word it shows:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/uninstall.mjs" window --give all
```

(`--give memory,skills` for some of them only; without `--give`, nothing is given back.)

If no window opened (`opened: false`), give them the line of `byHand` to paste in a terminal of their own. Never run that line for them.

**The copy of the old memory** (`memoryBackup`), when the memory is given back: tell them, before they go to the window, that it will ask a second question. It offers to erase that copy, on another word to type; Enter alone keeps it. It only offers it when every file of the copy was found again, the same. Never erase it yourself. If it was kept because files were not found again, say so: they were changed or moved since, and the copy alone holds them as they were.

When they say it is done, read `state` again: every entry of `goes` should be `false`, and what they asked for in `canGiveBack` at zero or `false`. If something is left, say which; the same window, opened again, finishes it. Ask them what the window listed as left as it is today: a skill switched off, a guard that waits for their approval or that uses other files of the brain. Those stay in the brain; a guard among them goes on running from there.

**If the instructions were given back**, read the global CLAUDE.md with them: the lines that send their AI to the brain ("search the brain before...", its tools, its commands) speak of something that is going. Show those lines, and take them out on their yes.

## Step 5 - Remove the plugin

You cannot do this one: the plugin keeps the AI from switching it off. Tell them where to click:

- **In the Claude app**: Customize > Plugins, Hypervibe Brain, then remove it.
- **In a terminal**: `claude plugin uninstall brain`, typed by them.
- **In Codex**: `/plugins`, "Personal", brain, then uninstall it; then they delete the folder `plugins/brain` of their home folder.
- **In OpenCode**: they delete, in `.config/opencode` of their home folder, the folder `skills/brain` and the file `plugins/brain-guard.js`.
- **In Antigravity**: they delete the folder `.gemini/config/plugins/brain` of their home folder.
- **In Mistral Vibe**: they delete the folder `.vibe/plugins/brain` of their home folder.

Give only the line of the AI they are talking to. Then they close it completely and open it again.

## If they change their mind

Before the plugin is removed: `node "${CLAUDE_SKILL_DIR}/../../scripts/uninstall.mjs" back` puts back the rules and the access, and `/brain:start-brain` offers the rest again. After: installing the plugin again and running `/brain:start-brain` finds the brain where it is, with nothing lost. What had been given back is read from the brain again; what they changed meanwhile is kept, and said.

## End

Three lines: what was taken away, where their brain is, and how to come back. The folder of the plugin's settings (`settingsFolder`) stays: it is what lets them come back, and a guard that was not given back runs from it. **While `stays.memoryBackup` is there, say once more that this folder holds the copy of their AI's old memory.** If no guard is left there (`canGiveBack.guards` is 0) and they will not come back, they may delete the folder; when the memory was not given back, advise them to take it back first.
