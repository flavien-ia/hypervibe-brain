---
name: executive
description: Keeps the person's own skills, guards, scripts and instructions to their AI in the brain, beside the notes - brings in what is left in Claude Code's folders, puts everything back on a new computer, and switches a skill or a whole harness off and on. When the person says /brain:executive, "my skills", "range mes skills", "switch off the skill X", "désactive la skill X", "coupe le harnais Y", "rallume X".
---

# /brain:executive - What the AI knows how to do

The brain has two floors. The knowledge (the notes) is what the person knows, thinks and decided. The executive floor is what their AI knows how to do: their own skills, the scripts those skills call, the guards (hooks) that frame them, and their instructions to it (who they are, their standing rules, how they like to work, and what is each computer's own). It lives in the brain (`executive/` of its folder) so that another computer, or another AI plugged into the brain, finds it. Claude Code still finds each skill where it looks for it: its folder holds a link to the brain, and the skill is called by `/name` as before.

## Communication
- Reply in the person's language. Plain words: "your skill now lives in your brain, and Claude finds it as before", never "a junction" or "a symlink".
- Never name a script; describe what you do. You run every command.

## Gather

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/executive.mjs" state
node "${CLAUDE_SKILL_DIR}/../../scripts/executive.mjs" candidates
```

`state`: what the floor holds. `skills` (each with `on`: false when the person switched it off; `placed`: `linked` when Claude Code finds it, `missing` when it does not, `other` when another skill of the same name holds its place; and `secrets`: how many lines of its files look like a key or a password, with the file, the line and the kind, never the value), `shared` (folders other skills use, without a SKILL.md of their own), `guards` (each with `placed`: wired or not, `approved`, `what` it does, in its own words, and `runs`/`meanwhile`: what runs for it on this computer, see "What waits for their approval"), `pending` (what waits for the person's approval on this computer, each with `why`), `harnesses` (the plugins installed, with their skills and hooks: shown, never moved; each with its `key`, `<plugin>@<marketplace>`, `on`: false when it is switched off in the brain, `enabledHere`: what Claude Code's settings say on this computer, `own`: true for the brain's own plugin, `protects`: how many of its hooks check an action before it happens), `switches` (what the brain keeps switched off). `carried`, when it is there: what was already in use on this computer before approvals existed, approved once as it was; say it in one line.

`state` also carries `scripts`: the person's own scripts, the programs their skills and routines call (`inBrain`, how many `files`, `placed`: `linked` when Claude Code's folder leads to the brain, `missing`, or `other` when that folder is still a folder of its own).

`candidates`: what is left in Claude Code's folders. `skills` (folders of their own; `hasSkill: false` is a folder other skills use), `hooks` (the ones the settings run, with what each says it does), `loose` (files of the hooks' folder that no setting runs: a file a guard uses beside it, or a leftover), and `scripts` when their folder of scripts (`~/.claude/scripts`) is not in the brain yet, with its number of files.

## Tell

In a few lines: how many skills and guards live in the brain, how many are left in Claude Code's folders, and anything not in place (a skill `missing` while it is on, a guard not wired). A skill that is off (`on: false`) is not a problem: say it in one line, with the harnesses that are off. The plugins are shown, not moved: each is a product with its own repository.

**On another AI platform than Claude Code** (`guardsWiring: "plugin"`): their skills are linked in that platform's own folder of skills, their scripts where the skills name them, and their guards are run by this plugin itself, with the same rules (approved once on this computer, its approved copy run while a new version waits). Read "Claude Code" below as the platform this runs in. One limit to say when `place` answers `guardsNotWired`: there the plugin runs a guard before an action, when a message is sent, at the end of an answer and at the start of a session; a guard wired at another moment is not run at that moment, name it to the person.

**A skill that seems to hold a secret** (`secrets.count` above zero): say which skill, which file and line, and what kind (a password, a key), never the value, and do not print the line. It works as before; their brain is saved and synchronised, so offer to move the value where secrets belong (a vault, a settings file kept out of the brain) and leave only its name in the skill. A false alarm (an example, a placeholder that looks real): say so and move on.

## Switch off and on

Three words the person may mix up; tell them apart in plain words when it helps:

- **A skill** is know-how written down: Claude follows it when it is called. It runs nothing by itself.
- **A harness** is a plugin they installed: a set of skills, sometimes with hooks (small programs that run around Claude's work).
- **A guard** is a hook of their own that frames you: it asks or refuses before a risky step.

When they ask to switch something off or on ("switch off the skill X", "désactive la skill X", "coupe le harnais Y", "rallume X"), find it in `state` first, then:

**One of their own skills** (in `skills`):

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/executive.mjs" switch skill <folder> off
node "${CLAUDE_SKILL_DIR}/../../scripts/executive.mjs" switch skill <folder> on
```

Off: Claude Code stops seeing it at once, in this session too, and another AI plugged into their brain is no longer given it. **Nothing is deleted**: the skill stays in their brain, and comes back when they say so. On: it is back at once, unless the answer says `here: "pending"`: the skill changed while it was off (or was never approved on this computer), so it waits for their approval. Open the window where they give it, as in "What waits for their approval" below; never approve it yourself.

**A whole harness** (in `harnesses`, by its `key`):

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/executive.mjs" switch harness <plugin@marketplace> off
node "${CLAUDE_SKILL_DIR}/../../scripts/executive.mjs" switch harness <plugin@marketplace> on
```

Say when it takes effect: **at their next session of Claude Code**, or at once in this one if they type `/reload-plugins`. The plugin stays installed.

- **A harness that protects** (the answer is refused with `confirm: true` and lists `protects`): it runs hooks before an action, so switching it off takes a protection away. Do not go on by yourself. Ask them one clear question that names what will no longer be checked (what each hook says it does, in their words), for instance "Switching X off also stops the check it makes before each command you let me run. Switch it off anyway?". Only on a clear yes, run the same command with `--confirmed`. Anything else than a yes: leave it on.
- **The brain's own plugin** (`own: true`) is never switched off from here: it carries the locks of their keys, their approvals and their memory. Say so; if they really want to stop it, they do it in Claude Code (`/plugin`), or `/brain:uninstall-brain` takes it away cleanly.

**One skill of a plugin** cannot be switched off alone: Claude Code offers no setting for it, and nothing here pretends to. The command refuses and names its harness. Say it plainly, and offer the whole harness if that is what they want.

**A guard is never switched off behind their back.** No command does it: a guard frames what you do. If they ask for one to be paused or removed, say in one sentence what it will no longer stop, then do it: its line taken out of Claude Code's own settings, with the Edit tool. The platform asks them before it happens, and only they answer. Never propose it yourself to get past a refusal.

**They can ask you to write or change a guard.** Write it in the brain (`executive/guards/<name>.mjs`, and how it is wired in `executive/guards.json`; one wired for `Bash` is also run for PowerShell, Monitor and the app's terminal, so it reads `tool_input.command` whatever the tool), try it on a few harmless cases, then have them approve it (see "What waits for their approval"): until they do, it does not run, and the version they approved goes on running.

Never edit `executive/switches.json` by hand: the command writes it, and does what goes with it.

## What waits for their approval

A skill or a guard runs on a computer only once the person said yes **on that computer**, and a guard asks again when it changed: their brain travels (a second computer, a restored copy), and what arrives with it must not start running by itself. `pending` lists what waits. Say it first, in plain words:

- a guard that `changed since its approval` **is not run as it is now**: a guard that may have been rewritten must not decide. **The version they approved runs meanwhile**, from its copy kept beside the plugin's settings (`runs: "copy"`), so nothing is blocked. If they changed it themselves, they only have to approve it again for the new version to run;
- one `never approved on this computer` arrived with the brain: it does not run, and blocks nothing meanwhile (`runs: "none"`);
- say `meanwhile` as it is when `runs` is `refused`: then what the guard guards IS refused (its copy was altered, or it was approved before copies were kept and changed since), until they approve it again.

Show them what each one says it does (`what` for a guard, its description for a skill), and for a guard that changed, offer to show them the change (read its file; `git diff` in the brain's folder says what moved). **The approval is theirs to give, never yours.** Ask for it here, in the conversation:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/trust.mjs" chat
```

Run it alone on its line, nothing chained to it: the platform shows them what waits and what changed, and they click Allow themselves (never you: you do not answer that confirmation for them). If it is refused because no confirmation can be shown (the session skips confirmations, or the plugin's hooks are not loaded), open the window instead, where they type yes or no: `node "${CLAUDE_SKILL_DIR}/../../scripts/trust.mjs" window`; if no window opened (`opened: false`), give them the line of `byHand` to paste in a terminal of their own. Then read `state` again: what they approved is placed.

## Bring in what is left

**The move is their choice, all of it.** Before the first skill moves, say what moves, what does not change (each skill is called as before, a copy is kept, an uninstall gives everything back) and that a no costs nothing; then wait for their yes. It is **all or none**: one question, yes or no, never a list to tick. (When `/brain:start-brain` calls you with their yes, do not ask again.) Their answer is written down, for the evening save reads it: `node "${CLAUDE_SKILL_DIR}/../../scripts/start.mjs" mark executive done` once everything is in, `declined` when they say no. Someone who had said no and now wants it: bring everything in, then `mark executive done`. A person who asks by themselves for one skill gets that one (`adopt-skill`): it is no yes for the others.

**A skill made since comes in by itself**, once they agreed to the floor. Then a skill you (or they) make in Claude Code's skills folder is moved into their brain at the next save and linked back, as soon as it has rested five minutes: nothing to do, and nothing to ask. So make a new skill where Claude Code looks for it, as usual. What the save leaves alone, and what this part is still for: a folder without a `SKILL.md` (a folder other skills use: `--shared`, a judgement), a skill whose name the brain holds already (the save says so: choose with them which one stays), and the hooks.

Offer to bring in the skills, the scripts and the hooks that are left, all together. Say what it changes: the skill moves into their brain (a copy is kept first), Claude Code finds it as before, and from now on an improvement of the skill is an improvement in their brain. For a guard: it moves too, the settings run it from the brain, and **no change of it runs before they approve it** (see "What waits for their approval"): you may improve it when they ask, never change what it does without them. That is the point of a guard. Bringing one in from this computer is its approval here.

On their yes, for each skill:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/executive.mjs" adopt-skill <folder>
```

A folder other skills use (`hasSkill: false`): add `--shared`. When the answer carries a `warning` (the skill seems to hold a secret, with the file, the line and the kind), tell the person as said in "Tell" above: the skill is in and works, it is only a warning.

For each hook, first check what it calls beside it: read its file, and look for another file of the hooks' folder it names (a window, a list). If it names one by a full path in the hooks' folder, tell the person the guard must find it beside itself wherever it lives, and with their agreement change that one line so the path is worked out from the guard's own place. Then:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/executive.mjs" adopt-guard <file> [--with <file it uses>]
```

**Check that a guard answers the same before and after**: before moving it, run it on two or three harmless cases (a command it lets through, one it refuses), the same cases after, from the brain. Never a case that sends, buys or opens a window. A different answer: say it, and give the guard back from its copy (the result names the copy).

A file the settings run but that is not a guard (a sound at the end of an answer): it can come in the same way, if the person wants; a change of it waits for their approval too.

**Their scripts** (`candidates` carries `scripts`): the programs their skills and routines call. Brought in whole, in one go:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/executive.mjs" adopt-scripts
```

The folder moves into their brain (a copy is kept first) and Claude Code's folder leads to it: every path written in a skill goes on working. They stay open to the person and to you, like a skill. Say it in their words: "your scripts now live in your brain, and everything that calls them finds them as before". If the answer says the folder is in use, nothing moved: a routine or a terminal stands in it; try again once it is closed. A `warning` (a script seems to hold a secret): tell them as for a skill; the save leaves such a file out and says so.

**An approval is never asked when a script runs.** It is asked once, on a computer that receives the scripts with the brain, before they are put in place there. On the computer that brought them in, nothing is asked, and changing a script asks nothing either.

## Their instructions to their AI

What their global CLAUDE.md (`~/.claude/CLAUDE.md`) says of them lives in the brain too, in `executive/AGENTS.md`, the name several AI tools read: written once, carried to their other computers with the brain, kept if they change AI. Claude Code reads it through one line of their CLAUDE.md, an import it follows in every conversation.

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/instructions.mjs" state
```

`host` and `mode`: the AI platform this runs in, and how it reads the brain's files. `line`: it follows a line that names each file (Claude Code). `copy`: it follows none, so it is given a copy of their text in a block of its own file (`hostFile`), which each save brings up to date; `fresh` says whether the copy is. Everything below is the same in both, but for the words: where it says "the line", read "the copy" on such a platform, and where it says CLAUDE.md, read the platform's own file.

`exists` and `lines`: what the brain holds of them; `linked`: whether the line (or the copy) is laid on this computer. `computerFile`, `computerFileExists`, `computerLinked`: the same for what is this computer's own, one file per computer (`executive/computers/<computer>.md`). `claudeMdLines`: the size of their CLAUDE.md; `claudeMdOwnLines`: what is left in it that is neither a line of the brain nor a plugin's block.

**Bringing them in**, when `claudeMdOwnLines` is above zero: read their CLAUDE.md whole, and sort it in two.
- **Theirs**, which goes into `executive/AGENTS.md`: who they are and what they do, their standing rules ("always", "never", the words they use), their conventions of writing and of code, where their memory lives, what they decided about how their AI works with them. Kept in their words, in their language, in the same order; nothing summarised away.
- **This computer's**, which goes into the file `computerFile` names: its paths, the tools installed on it and how to call them, its services and their pitfalls, the background programs it runs. Kept in their words too.
- **The blocks the plugins keep there** (between their marks, such as the brain's own rules) stay in the CLAUDE.md: never moved, never touched.

When a line is both (a rule that names a path of this computer), it goes with the computer. Show the person the two lists (titles of sections, and what is split), and only on their yes: write the two files, take what moved out of the CLAUDE.md (a copy of it is kept first: say where), then lay the lines:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/instructions.mjs" link
```

It lays `@<brain>/executive/AGENTS.md` at the top of their CLAUDE.md, then the line of this computer's file when the brain holds one, each once, and keeps a copy of the CLAUDE.md before. Their CLAUDE.md then holds only those lines and the plugins' blocks. Say that a new conversation reads everything at once, and that the conversations already open keep what they read when they opened.

**Do the sorting before laying the line.** Once it is laid, the brain's plugin refuses you any write in that CLAUDE.md outside the plugins' blocks, and says where to write instead. So from then on: a rule the person gives in a conversation ("from now on...") that is about them goes into `executive/AGENTS.md`; one about this computer goes into its file. If something is still to take out of the CLAUDE.md after the line is laid, `unlink` takes the lines off (the file is open again), you finish, then `link` again.

**On another computer**, the brain already holds their instructions: lay the line (`link`), then read that computer's CLAUDE.md with them, before or after as above: what repeats the AGENTS.md goes, what is that computer's own moves into its own file.

**On a platform that reads a copy**, three more things. The copy is written again from the brain at each save: never write in it, write in the brain (the plugin refuses a change in the copy where it can see it). `shadowedBy`, when the state carries it: the platform reads another file first, so the copy would not be read; say which file, and decide with them what to do of it (bring its content into the brain, then remove it). `large`: the platform's file is larger than what that platform finds comfortable (it may warn at each conversation); say both sizes, and offer to shorten what is in the brain rather than the copy.

There is no lock on the two files of the brain, on purpose: the person and their AI write them as they wrote their CLAUDE.md.

## What is copied from this computer

Some things cannot be linked to the brain, so each save copies them into it: Claude Code's settings (`executive/computers/<computer>.settings.json`, a reference to read, never put back as it is), the instructions of their scheduled tasks (`executive/scheduled-tasks/`), the list of the plugins installed with where to install each one from (`executive/plugins.json`), and the services plugged into their AI (`executive/connectors.json`: the servers they declared and the connectors of their account, by name and address, never a value). When each scheduled task runs is kept too (`executive/scheduled-tasks.json`), noted by itself each time you create, change, delete or list a task. None of it ever goes to the brain's online copy.

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/platform-keep.mjs" state
```

It says what is kept, for which computers, the tasks that are on this computer and not in the brain yet (`notKept`: the next save takes them) and those the brain keeps that are not here (`notHere`).

- **Settings not copied** (the save says `NOT kept`, and names a variable or a kind, never a value): they seem to hold a key. Tell the person which variable, and offer to move its value to a vault; the next save copies them.
- **Tasks whose planning the brain does not know** (the state's `tasks.unplanned`, or `unplanned` in `platform-keep.mjs planning`): they were made by hand in the application, or before the brain kept the planning. **List the scheduled tasks with the platform's own tool**: the listing records the planning of all of them, and catches up with whatever was created or deleted by hand since. Nothing else to do. Without that tool, hand the list to `node "${CLAUDE_SKILL_DIR}/../../scripts/platform-keep.mjs" planning-set` on its standard input (a JSON array, each task with its `taskId`, its `cronExpression` or `fireAt`, its `model`, `enabled`).
- **A task no longer wanted anywhere** stays in the brain until asked: `platform-keep.mjs forget-task <name>`, on the person's word.
- **They do not want this copy**: `"keepPlatform": false` in the brain's `brain.json`.

## A new computer, or a brain moved

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/executive.mjs" place
```

It puts back the link of every skill, the link of their scripts and the wiring of every guard the brain holds **that the person approved on this computer**, and touches nothing that is someone else's (`left` names a folder of its own that holds the place of a skill or of the scripts: say it, never remove it). On a computer that has just received the brain, nothing is approved yet: `pending` lists every skill, every guard and the scripts, and "What waits for their approval" above says how they approve them (one window, a yes for each, or for all the skills at once). Claude Code reads its skills when a session opens: say that the new skills will be there at the next session.

Then, on a new computer, with the person:

- **Their instructions**: lay the lines (see "Their instructions to their AI"); this computer has no file of its own yet, write one with them as its tools get installed.
- **What their other computer had**: the part below.
- **The settings of their last computer** (`executive/computers/<that computer>.settings.json`) are a reference: read them to set the same options and permissions here with the person, never copy the file over this computer's.

## What their other computer had

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/platform-keep.mjs" missing
```

It answers what the brain keeps that this computer does not have: `tasks` (the scheduled tasks whose instructions are in the brain and not here, each with what it says it does and, when another computer noted it, its `planning`: when it runs, with which model, on or off), `plugins` (the plugins their other computers had that are not installed here, each with its version, whether it was on, the computer it was on, and `from`: where it comes from) and `connectors` (the services plugged into their AI elsewhere and not here: `servers` they declared, `account` connectors). `unplanned` names the tasks of THIS computer whose planning the brain does not know yet: list the scheduled tasks, it records them (see "What is copied from this computer"). **Nothing comes back by itself: show the lists and let the person choose**, one question for the tasks, one for the plugins, one for the services, each offering all, some (they name which) or none.

**The tasks they chose**:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/platform-keep.mjs" restore-tasks --name <task> --name <another>
```

(Without `--name`, all of them.) It writes back the instructions of each one; one already on this computer with other instructions is left as it is and named (`--force` writes the brain's over it, on their word). Then each task has to exist in the platform, with its planning: list the scheduled tasks; one that is not there is created again with the platform's own tool, with the instructions the brain keeps (the text of its file, under its head) and the `planning` the answer gave (its cron, its model, its title; switched off afterwards when it was off). A task with no `planning`: ask them when it should run. Say each one as you create it. A task they no longer want anywhere: `platform-keep.mjs forget-task <name>`, on their word.

**The plugins they chose**, one at a time. Before each one, say where it comes from (`from.repository` or `from.path`): a plugin is a program that will run on their computer, and the list came with the brain.

- `from.kind` is `marketplace`: `claude plugin marketplace add <from.repository>`, then `claude plugin install <plugin>`.
- `from.kind` is `folder` (it was installed from a folder of their other computer, which follows a repository): ask where that folder should live here (the same path when it makes sense on this computer), `git clone <from.repository> <that folder>`, then `claude plugin marketplace add <that folder>` and `claude plugin install <plugin>`. Without a repository, the folder has to be brought from the other computer: say so.
- `from.kind` is `upload` (a file uploaded in the app): no command installs it. Tell them where the file is published (`from.repository`) and where to click in the app (Customize, Plugins, Upload a plugin).
- `unknown`: say so, and ask them where it came from.

A plugin that was off on their other computer (`wasOn: false`): say it, and ask whether they want it at all. Say that a plugin installed now is there at their next session of Claude Code.

**The services they chose**:

- A server reached online (`reach` is `http` or `sse`, with its `url`): `claude mcp add --transport <reach> <name> <url>`. It signs in by itself the first time it is used (a page opens for the person). When it lists `headers` or `variables`, it is given a key: those are names only, the values are in their vault; read each one there and pass it to the command, never print it.
- A server the computer starts (`reach` is `program`, with its `command`): it needs that program on this computer first. Say what it is and install it with them, then `claude mcp add <name> -- <command> <its arguments>`. An argument the list says was left out looked like a secret: ask the vault, or them.
- A connector of their account (`account`): no command plugs it in. Give them the names and where to click (in the application, the connectors of their account); the list holds every connector that was plugged in at least once, some of which they may have dropped since: they choose.

When they have chosen, whatever they chose, the start's step is settled: `node "${CLAUDE_SKILL_DIR}/../../scripts/start.mjs" mark belongings done`.

**What is switched off stays off on the new computer.** A skill that is off in the brain is not linked here (`skillsOff`). For the harnesses nothing is switched off by itself, since a plugin installed on a computer is that computer's choice: `harnessesToOffer` lists those that are off in their brain while installed and on here. Name them, ask which ones they want off on this computer too, and run `switchOff` only for those.

## End

Two lines: what lives in the brain now, and that the live view shows it (`/brain:live`, the "Harnesses" layer: the skills in a crown around the tools, lighting up when the AI uses them).
