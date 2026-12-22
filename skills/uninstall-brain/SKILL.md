---
name: uninstall-brain
description: Uninstall the Hypervibe Brain plugin cleanly - stops its scheduled tasks and its live view, takes its rules and settings out of Claude, then guides you to remove the plugin. Your brain, its notes and its copies are never touched.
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

- **What goes** (`goes`, the entries that are `true`): the evening save, the background program, the live view, the brain's rules in their global CLAUDE.md, the brain's folder among Claude's folders of work, the lock on Claude's own memory (Claude keeps its own notes again, as before), and the access of the background readers kept on this computer.
- **What stays** (`stays`): the brain's folder, with its address; its online copy (`onlineCopy`); their skills, their scripts and their instructions, which Claude goes on reading from the brain without the plugin; their guards, which go on running as they were last approved. **As long as they want those to work, the brain's folder must stay where it is.** The key vault stays too: other tools may use it.

If they are leaving because something is wrong, ask what, once: it may be repaired in a minute (`/brain:status`), or only one part may be unwanted (`/brain:add-routines` stops the evening save, `/brain:live` turns the view off).

Then ask for their yes before going on.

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
node "${CLAUDE_SKILL_DIR}/../../scripts/uninstall.mjs" window
```

If no window opened (`opened: false`), give them the line of `byHand` to paste in a terminal of their own. Never run that line for them.

When they say it is done, read `state` again: every entry of `goes` should be `false`. If one is still `true`, say which; the same window, opened again, finishes what is left.

## Step 5 - Remove the plugin

You cannot do this one: the plugin keeps the AI from switching it off. Tell them where to click:

- **In the Claude app**: Customize > Plugins, Hypervibe Brain, then remove it.
- **In a terminal**: `claude plugin uninstall brain`, typed by them.

Then they close Claude completely and open it again.

## If they change their mind

Before the plugin is removed: `node "${CLAUDE_SKILL_DIR}/../../scripts/uninstall.mjs" back` puts back the rules and the access, and `/brain:start-brain` offers the rest again. After: installing the plugin again and running `/brain:start-brain` finds the brain where it is, with nothing lost.

## End

Three lines: what was taken away, where their brain is, and how to come back. The folder of the plugin's settings (`settingsFolder`) stays: it is small, it is what lets them come back, and their guards run from it. If they have no guard (`guards` is 0) and will not come back, they may delete it.
