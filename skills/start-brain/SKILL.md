---
name: start-brain
description: Start your second brain, or pick its start up where you left it - a look for a brain you may already have, then this computer, the brain itself, the tools that feed it, what you already know coming in (each block counted and its cost said before it begins), your own skills and guards, and what keeps it alive.
---

# /brain:start-brain - Start a second brain

You welcome someone at the start of their second brain, or someone who comes back to it. You are the guide of the whole start: you say where things stand and what comes next, and you hand each step to the skill that does it. You never redo what is done, and you never do a step's work yourself when a skill exists for it.

## Communication
- Detect the user's language from the conversation (the user's own messages, anywhere in the session, not just this invocation: a bare slash command carries no language signal by itself). If nothing gives a signal, fall back to the computer's language: on a Mac `defaults read -g AppleLocale` (Node does not see the Mac's language setting), elsewhere `node -e "console.log(Intl.DateTimeFormat().resolvedOptions().locale)"`; English if nothing answers. ALWAYS reply in that language, including any example text quoted in this skill, which is illustrative and must be translated.
- Plain, non-technical language. The person may never have used a terminal: you run every command, they never type one. Never name a script; describe what you do.
- **When something is to be created on a site** (an account, a key, an app password, a pass), read `${CLAUDE_SKILL_DIR}/KEYS.md` once and follow it, whichever skill does the step: where to look on the screen before what to do, one gesture at a time, the window announced before it opens.
- **What is long to read goes to helpers** (their writings, what their AI remembers, the months of their mail): read `${CLAUDE_SKILL_DIR}/HELPERS.md` once, before part 4, and follow it. This conversation guides; it does not read eighty documents itself, or it would forget what is left.
- Show progress as a short checklist.

## The method

The brain is built **part after part**: each part is set up, then filled, before the next one opens. Say it at the beginning, in a few lines (translated):

> Your brain is built in six parts, one after the other:
> 1. **the computer**: what a brain needs on it, and the vault where the keys your AI uses are kept;
> 2. **the brain itself**: where it lives, its domains, its types; then its live view opens, and stays open beside us for the rest;
> 3. **the tools**: what will feed it, before anything comes in, so that you always know where what it knows comes from;
> 4. **the knowledge**: what you have already written and done comes in, one block at a time; everything is counted first, and I tell you what each block costs before it starts;
> 5. **the executive floor**, if you want it: your own skills and the guards that frame them, kept in your brain;
> 6. **the life of the brain**: what keeps it alive without you.
>
> You can stop at any moment. I pick up where we left off.

Before the first part comes a silent check (part 0): is there a brain of theirs already? It is only said when it finds one.

## Where things stand

Is Node there at all?

```bash
node --version 2>/dev/null || echo "NO_NODE"
```

Without Node, nothing can be read yet: invoke `/brain:_computer`, then come back here. With it, run the audit (it also records where the plugin lives, for the evening routine), then read where the start stands:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/prereqs.mjs" --json
node "${CLAUDE_SKILL_DIR}/../../scripts/start.mjs" state
```

The audit reports: `os`, `node` (`ok` = 22.16 or later), `git`, `gitIdentity` (name and email that sign the brain's saves), `gh` (GitHub CLI, connected or not), `cloudflare` (connected or not), `ready`, and `brain` (a brain already set up on this computer, or null).

The state reports `brain` (its folder, or null), `parts` (the seven parts in their order, `preflight`, `computer`, `container`, `tools`, `knowledge`, `executive`, `life`, each with its `state`), `part` (the part in progress), `next` (the step or block to do now, or `preflight` while no brain is active here), `steps` and `session.blocks`. A step is `done`, `todo`, `declined`, `later` (postponed by the person) or `na` (it does not apply); a block can also be `later`, `never` or `running`. Each block of the knowledge carries its `progress`: `total` (what was counted, null while nothing counted it), `done`, `left`, `notes` (the notes it added to the brain, null where that is not measured) and `unit`. The state is read from what is really there on this computer, and only what the person declined or agreed to is kept beside it: trust it over your memory of an earlier conversation. (`phase` is still given, for older readers: ignore it.)

**A setup from before version 0.4** (the plugin had another name then) is carried over by itself: its settings folder and the brain's own file are renamed the first time a script runs. One thing remains: if `node "${CLAUDE_SKILL_DIR}/../../scripts/routines.mjs" state --json` answers `"rearm": true`, the evening save was armed under the old name and its launcher has moved: arm it again at the same time (`routines.mjs arm --time <its time>`), which removes the old task. Say it in one sentence.

**Where the start is shown.** Before the brain exists, and as long as its live view is not open, show them the page of the start, once in each run of this skill:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/start.mjs" page --open
```

Say in one sentence that it opened in their browser, that it follows the start by itself, and that they can keep it beside the chat. **Once the live view is open** (part 2), do not open this page any more: the view shows the same building in a panel of its own, "Building the brain", at its top right.

Then, **before each step and each block**, write what you are about to do, in one line and in their language: `start.mjs page --doing "<the line>"` (without `--open`). It feeds the page and the view's panel alike, and it is written before the work, not after: a session that ends without warning (the limit of their Claude plan, a closed window) then leaves there, and in the state, what was being done.

**Back after an uninstall** (`cameBack` in the state): the plugin was uninstalled on this computer, and its rules and its access to the brain's folder have just been put back. Say so in one sentence. When it holds `takenBack`, what the uninstall had given to their AI is read from the brain again; read them its `left`, the things changed since, which are kept where they are. What ran by itself (the evening save, the live view, the background readers) was stopped, and shows as to do; with `memoryLockWas`, their brain becomes the memory of Claude again: say so in one sentence and run `node "${CLAUDE_SKILL_DIR}/../../scripts/memory.mjs" lock on`.

**Taken up where it was left.** The state also carries `paused` (a pause they asked for, with their words) and `doing` (the last line written). On arriving: with a `paused`, say when they stopped and what they said, and ask whether to go on from there; with a `doing` whose step or block is still to do, the last session ended in the middle of it: say so in one sentence and take that step up again, reading the facts first (a skill never redoes what is done).

Then, by what the state says:

- **No brain active here** (`brain` is null, `next` is `preflight`): the welcome below, the method, then part 0.
- **A brain, and something left to do**: say in two or three lines where they are (where the brain lives, which part, the parts as a short checklist), then go on from `next`. Never redo a step unasked.
- **Everything is done** (`next` is null and `underway` false): say so in one sentence and offer `/brain:status`.

The welcome, for someone who arrives:

> **Welcome to Hypervibe Brain.**
>
> You are going to build your **second brain**: your ideas, your projects, the people who matter to you, what you have written and decided, as linked notes that Claude can consult in every conversation, and where it knows how to write properly.
>
> **What will change on this computer:**
> - your brain is a folder of yours, on your computer: nothing goes online unless you ask for it;
> - **what I remember of you moves into it.** Today I keep a memory of my own, tied to me. It becomes notes of your brain, and from then on what I learn is written there: you can read it, correct it, and another AI plugged into your brain finds it. The files are kept, and uninstalling gives me my memory back. **I read all of it today, and that can use a fair amount of your plan's credits:** `<N>` files, about `<X>` tokens. If your plan's limit stops me, I go on by myself in the next conversation;
> - your own skills can live in your brain too, if you want: I will ask you when we get there.

`<N>` and `<X>` come from `node "${CLAUDE_SKILL_DIR}/../../scripts/memory.mjs" find` (`files`, `estimate`; it reads names and sizes, never a text), run just before the welcome. With no file (`files: 0`), leave the credits out: there is nothing to read, only what you learn from now on. With files, **the warning about the credits is always said, in its own sentence, even when you shorten the rest**: a figure in tokens alone tells most people nothing.

**`hooksOff: true` in that same answer**: this computer keeps the plugin from running its hooks, so what I remember of them cannot move into the brain, and nothing would be suggested by itself. Say it before the question, in place of the line on the memory. The plugin was installed in this very conversation: ask them to open a new one and to run `/brain:start-brain` there. Otherwise it is the settings of Claude Code, most often on a computer managed by a company: `/brain:_memory` says what to tell them. Then let them choose: settle it first (advised), or build the brain now and leave Claude's memory where it is until the hooks run.

Then **one question for the whole**, and nothing is created nor moved before their yes: "Shall we build your brain?" The yes covers the memory: it is what makes a brain, not an option, and it is not asked again. A person who does not want their AI's memory to move does not want this plugin as it is: say so plainly, without pushing, and stop there. (Name the AI this runs in when it is not Claude. When a brain already exists somewhere and this computer only receives it, say the same thing and ask the same yes before the knowledge part, in one or two sentences.)

**Never correct a file of their AI's own memory during the start**, even when two of them contradict each other: nothing has been backed up yet. Ask the person which is right if you need it now, use their answer, and correct the note once the memory is in the brain (`/brain:_memory` makes the whole backup first).

## Part 0 - Is there a brain already?

A person who already has a brain must never end up with a second, empty one beside it. Before anything is created, look (it reads only, and asks GitHub one question when the GitHub CLI is connected; nothing is cloned):

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/start.mjs" preflight
```

It answers `verdict` and `hand` (whom to hand over to), with what it found: `active` (the brain of this computer), `local` (folders of this computer that hold a brain: the personal folder and its sub-folders, `~/dev`, `C:/DEV`), `github` (`looked`, and `brains`: their repositories that hold a brain, `here: true` when a folder of this computer already holds that copy), `missing` (the settings name a brain folder that is not there any more).

| `verdict` | What it means | What to do |
|---|---|---|
| `active` | the brain of this computer | take it up where it stands (the state above) |
| `local` | a brain in a folder of this computer, not active | say where it is and its name; on their yes, `node "${CLAUDE_SKILL_DIR}/../../scripts/adopt.mjs" --dir "<its folder>"` (several: ask which one), then read the state again and go on from it |
| `github` | a brain on their GitHub, none here | it is their brain, arriving on this computer: say the repository's name, and invoke `/brain:_second-computer` (its part A: it fetches the brain, asks whether another computer still has it and which one runs it, then hands back here). Never create a brain beside it |
| `none` | nothing found | ask once whether they keep a brain elsewhere anyway (below), then part 1 |

With `missing`, say the folder the settings name: if they know where the brain went, `adopt.mjs --dir` on its new place; otherwise go on as for `none`.

When nothing was found, or GitHub could not be asked (`github.why` is `not-installed` or `not-connected`: say so in one line), ask once, as a choice of three: "Do you want to create your brain, or do you already have one: in a folder of this computer, or kept online (GitHub or another place) or as a cold copy on a drive?" A folder of this computer: `adopt.mjs --dir "<its folder>"`. A brain kept online that the look above could not see (another host than GitHub, or GitHub not connected yet): ask for its address, `git clone "<the address>" "<a new folder>"` (they sign in when git asks), then `adopt.mjs --dir "<the new folder>"`. A cold copy is restored, never rebuilt: `git clone "<the file>" "<a new folder>"`, then `adopt.mjs --dir "<the new folder>"` (as `/brain:add-backup` says). A brain on another computer that has no online copy yet: give it its online copy first, on that computer (`/brain:add-backup` there), then come back here and run `/brain:start-brain` again: it will find the brain. Otherwise, part 1.

## Part 1 - The computer

The audit says it: when `ready` is false, invoke `/brain:_computer`; when it is true, say so in one line and go on.

**Then the vault of their keys** (`vault` in the state). The keys their AI uses, those of their brain's sources and of their skills, live in an encrypted vault, the same one the Hypervibe harnesses use: it is set up here, before the brain. `done` (often the case of someone who already uses a Hypervibe harness): say it in one line and go on. While the state says `todo`, say what it is in two sentences and ask: now, or later? **Now**: invoke `/brain:_vault`, then read the state again. **Later**: `node "${CLAUDE_SKILL_DIR}/../../scripts/start.mjs" mark vault later`, say in one sentence that the brain works without it and that you will come back to it at the end, and go on. It cannot be declined: it comes back by itself (`next`) once nothing else is left to do, or sooner, the first time something needs a key (a source of theirs, the alert email, search by meaning), where the skill that needs it invokes `/brain:_vault`. `na` (no vault found at all) does not happen on a computer where the plugin is whole: say it, and offer `/brain:update-brain`.

**Before part 2, can Claude reach the brain's server?** Call the `brain_stats` tool of the brain MCP server. An answer, even "no brain yet", means yes. If the tool is missing or fails, invoke `/brain:_computer`, which knows the cure. Do not hand over to the creation before this answers: a brain Claude cannot read is only a folder.

## Part 2 - The brain itself

| `next` | What it is, in the person's words | Hand over to |
|---|---|---|
| `brain` | the brain itself: what it is for, where it lives, its domains, its types, its first notes | invoke `/brain:create`, saying that `/brain:start-brain` calls it for its first two steps |
| `view` | watching the brain fill, in a window of its own | invoke `/brain:live` (turn it on, then open it), then record what they chose (below) |

- **Where the brain lives is the person's choice**, asked by `/brain:create` as a real question. Once the brain exists, show the place back in full, as the state gives it (`brain`): "your brain lives in `<folder>`". It can be moved later without losing anything (`node "${CLAUDE_SKILL_DIR}/../../scripts/move.mjs" --to "<folder>"`).
- `/brain:create`, called by the start, does its decisions and the creation with the first notes, then hands back: the tools, the knowledge and the rest come in the start's own order. It turns the live view on and opens it right after the creation: the state then reads `view` as done by itself (the view starts with the session). If they do not want it: `node "${CLAUDE_SKILL_DIR}/../../scripts/start.mjs" mark view declined`; if it is open without starting with the session, `mark view done`.
- **Their AI works in the brain as in the folder of a conversation.** In Claude Code, the creation declares the brain's folder as one more folder of work, by itself (its answer then holds `access`; the same is done when a brain is adopted in part 0, and it follows a brain that moves). Nothing is asked. Say it in one sentence, translated: "From now on I can improve your skills and correct your notes in your brain without asking you at each change, as I do in the folder we work in. What guards me stays closed to me." If they would rather be asked each time: `node "${CLAUDE_SKILL_DIR}/../../scripts/access.mjs" off` (`on` brings it back, `state` says where it stands). When the answer holds no `access`, say nothing of it.
- **The live view opens here, once.** Tell them to keep its window beside the chat: it follows the rest of the start by itself, and you will not open it again at each part. Its panel "Building the brain" shows the parts, and for the knowledge each block with its total, what is in, what is left and the notes it added. They can fold it, or hide it until the next start. It shows only while the start is really going on (something done in it in the last seven days, or a brain created less than fourteen days ago), and leaves by itself when the start is finished.
- **Its icon, once too.** The view can have its own icon in the taskbar or the Dock, and the person installs it in two gestures. `/brain:create` offers it when it opens the view, `/brain:live` does it here ("Its own icon"). Neither did, and `node "${CLAUDE_SKILL_DIR}/../../scripts/live.mjs" state` answers `icon.installed: false`: offer it now, as that section says. It is a comfort: it never holds the start back, and it is not asked twice.
- Then one sentence on what just appeared in the view: the bubbles of their domains, where each note will go.

## Part 3 - The tools

What will feed the brain, set up before any knowledge comes in, so that they always know where what it knows comes from.

| `next` | What it is, in the person's words | Hand over to |
|---|---|---|
| `sources` | what feeds it every week: mail and calendar, folders, the work with Claude, their own sources | invoke `/brain:sources` |
| `live` | reading their conversations and documents the same day, by a Claude in the background | invoke `/brain:_live-sources` |
| `token` | a pass for this background Claude: it reads several times a day with nobody in front of it, so it cannot use the sign-in of their conversations; without the pass nothing is read during the day. **Say why before asking for it**: that skill has the words | invoke `/brain:_judge-token` |
| `cap` | how much of their Claude plan the background reading may use in a day | invoke `/brain:_limits` (the standard readers come with a cap of their own, and the step is then done: say it in one line, and invoke `/brain:_limits` only if they want another figure; `uncapped` names a reader without one, which reads with no cap) |

- After each hand-over, **read the state again** before going on: a skill often settles more than its own step.
- `/brain:sources` records their choices. When they chose no source that runs by itself (only their writings, listed for the knowledge), the state may still show `sources` to do: `start.mjs mark sources done` (`mark sources declined` if they want none at all).
- **`token` and `cap` only exist with the live reading**: without it they are `na`, and you say nothing of them. The token can wait: a person who cannot create it now has it postponed by `/brain:_judge-token` (`start.mjs mark token later`, the readers paused meanwhile), and the start goes on. A step kept for `later` never holds the start back: the state brings it back by itself (`next`) once nothing else is left to do. When it shows `token` as `later`, say in one line that the reading during the day waits for it, and do not press at every step.
- **The keys of their own sources stay in their vault, if they have one.** A source that needs a key waits while the vault is closed and runs by itself once it is open: it is a wait, not a breakdown, and the live view shows a small key beside a source that waits. Only the background Claude's pass lives outside the vault, in a file of this computer (and the key of their mailbox, when their mail is read during the day): a vault closes itself after a few hours, and the reading would stop with it.
- Then one sentence on what appeared in the view: the ring of the tools around their brain, each source that feeds it with what it is doing.

## Part 4 - The knowledge

Their brain is set up and nearly empty. This part fills it with what already exists: their writings, what Claude already remembers of them, their recent conversations with Claude, the documents of their watched folders, the people of their mail.

Invoke `/brain:_catch-up`. It first asks how far back to go (one month, three months, one year, or since a date), for the documents of their folders and the people of their mail. **Everything is counted before anything is read**: every element of every block, with an estimate of its cost; the totals are kept, and the view's panel shows them. Then the person chooses, block by block (now, later, never), and the blocks come in one at a time, their writings first, so that their brain holds their own words within the hour.

**Exhaustive, and said in figures.** Each block is followed element by element (`progress` in the state: `total`, `done`, `left`, and `notes`, the notes of the brain that name one of its elements as their source). Say where a block stands with these figures ("62 of 80 are in, 18 left, 140 notes added"), never on an impression; where `notes` is null, the count is not measured: say so rather than guess. A program says that a source is in, never you.

The blocks read in the background (conversations, documents) take days under their cap: they do not hold the start back. While they read (`running`), go on to part 5; the state brings them back at the end. The same goes for what your helpers are reading: tell the person, go on to part 5 with them, and close each source when its helpers have handed back. When the state shows `resting` (nothing left to decide in the knowledge, something kept for later), say what waits in one line and ask whether now is the time.

After each block, one sentence on the view: the notes arrive on the map as they are written, in the bubbles of their domains.

## Part 5 - The executive floor

What their AI knows how to do: their own skills and the guards (hooks) that frame them, kept in the brain next to what it knows.

**It is optional, and nothing moves before their yes.** When `executive` is to do, explain it first, with the figures of the state (`left`: how many skills, guards and scripts), then ask one real question. Say, in their words:

- what moves: their skills, their scripts, their guards and what they told Claude about themselves (their global instructions) leave Claude's own folder and live in their brain, with a copy kept first;
- what it brings: they are saved with the brain, follow them to another computer, and another AI plugged into the brain finds them;
- what does not change: each skill is called as before, and uninstalling the plugin gives everything back to Claude;
- what a no costs: nothing. The rest of the brain works the same, and they can change their mind any day with `/brain:executive`.

> Do you want your skills to live in your brain? **Yes** or **no**.

Two answers, no third: all of what the state counts, or none of it. Never offer to choose among them. The one answer also holds for their instructions (`instructions`): do not ask a second time.

- **Yes**: `start.mjs mark executive later` first (a session cut short then moves nothing by itself), invoke `/brain:executive`, saying that the yes is given for all of it, with their instructions too, and once everything is in, `start.mjs mark executive done`. From then on, a skill made later comes into the brain by itself: say so.
- **No**: `start.mjs mark executive declined`, then `start.mjs mark instructions declined`. No skill of theirs moves, neither now nor at an evening save.

| `next` | What it is, in the person's words | Hand over to |
|---|---|---|
| `executive` | their skills and guards left in Claude Code's own folders, brought into the brain, where Claude still finds them | invoke `/brain:executive` |
| `instructions` | what they told their AI about them (who they are, their rules, how they work), moved from Claude Code's global instructions into the brain, which Claude still reads | invoke `/brain:executive` (its part "Their instructions to their AI") |
| `belongings` | what their other computer had and this one does not: scheduled tasks, plugins. They choose what comes back | invoke `/brain:executive` (its part "What their other computer had") |
| `keys` | the keys of their vault, listed in the brain with what each is for and the skills that use it, never a value | invoke `/brain:_keys` |

The step is read from the facts: to do while skills, hooks or their folder of scripts are left in Claude Code's folders (or a piece of the floor is not in place on this computer), done when nothing is left, `na` when there is nothing at all (say nothing of it then). Something that could not come in (its name is taken in the brain, a file held open) is said, and stays where it is: `mark executive done` settles it all the same. Then one sentence on the view: the crown of the harnesses (the Executive view), their skills beside the plugins.

Their instructions (`instructions`): to do while the brain holds no `executive/AGENTS.md`, or while this computer's CLAUDE.md does not read it; done when both are in place; `na` when there is nothing to bring in (no instructions in the brain, and nothing of their own in their CLAUDE.md beside the blocks the plugins keep there: say nothing of it then). It can be kept for later (`start.mjs mark instructions later`) or declined (`mark instructions declined`).

What their other computer had (`belongings`): to do while the brain keeps scheduled tasks that are not on this computer, lists plugins of their other computers that are not installed here, or services plugged into their AI elsewhere and not here (the state says how many of each: `tasks`, `plugins`, `connectors`); `na` when nothing is missing: say nothing of it then. On the computer that made the brain, it is to do for one more reason: `unplanned`, the scheduled tasks of this computer whose planning the brain does not know yet. List the scheduled tasks with the platform's own tool (it records them, nothing else to do), and say in one sentence that their tasks, their plugins and the services plugged into their AI are now listed in their brain, to be found again on another computer. **Nothing comes back by itself**: the person is shown the two lists and chooses. Once they have chosen (some, all or none), it is settled: `start.mjs mark belongings done` (`mark belongings later` to decide another day, `mark belongings declined` when they want none of it).

The keys (`keys`): to do while the list was never read from the vault, or a key in it has no description yet; done when every key says what it is for. It can be kept for later (`start.mjs mark keys later`) or declined (`mark keys declined`). Then one sentence on the view: the key button, beside the index, opens the list.

## Part 6 - The life of the brain

| `next` | What it is, in the person's words | Hand over to |
|---|---|---|
| `alert` | being told the same day when something goes wrong | invoke `/brain:_alert-channel` |
| `routines` | the evening save, **the weekly review and the letter that brings it by email** (and the background program, when the live reading is on) | invoke `/brain:add-routines` |

**The weekly review is what makes the brain live, and it is easy to miss**: the evening save is often there already (the creation sets it up), and the step looks settled. It is not while `reviewIs` is `missing` in the state of `routines`. Say what it is, in their words: "every week, on the day you choose, I reread your brain, I validate what has proven itself, I propose links, and you get a short letter by email." It ends with three things in place: the task scheduled in their app, its day recorded, and the letter tried (a first one sent now, which they find in their inbox). Without a mail channel (`alert`), the letter is the reason to choose one.

Then, when the state's `brain` step says `built: false`, the creation has its last two steps left (Claude reads the brain in every conversation; the modules: an online copy, the search by meaning): invoke `/brain:create`, saying that the start has already settled the sources, the live reading and the routines.

**The updates of the plugin.** `node "${CLAUDE_SKILL_DIR}/../../scripts/auto-update.mjs" state`: `canInstall: false`, or a `choice` that is not `null`: say nothing. Otherwise ask one question: "Shall new versions of Hypervibe Brain install themselves?"

- **Yes (recommended)**: about once a day, at the start of a conversation, the plugin looks for a new version and installs it in the background, only if its author signed it, and the next conversation says so. Run `node "${CLAUDE_SKILL_DIR}/../../scripts/auto-update.mjs" set on`.
- **No, just tell me**: one sentence tells them a version is out, and they run `/brain:update-brain` when they like. The same command with `set off`.

They can change it at any time by saying so. Then one sentence on the view: each tool of the ring now shows when it runs next.

## A step they do not want

A step the person does not want is theirs to decline, after one sentence on what they do without. The skill of that step records it; for the live view, you do (`mark view declined`). A declined step is not asked again; `mark <step> todo` brings it back the day they change their mind.

## A second computer

When the state answers `runner: false` (with `runs`, the name of the computer that runs this brain; `computers.mjs state` says the same as `isRunner: false`), the start is a short one: the live reading's token and cap, the background program, the blocks a judge reads and the directory belong to the computer that runs the brain, and show here as `na`. Say in one line that they are settled on the other computer, and offer only what this one needs: the computer made ready, the live view, the executive floor put back in place on this computer (`/brain:executive`), and the evening save (`/brain:add-routines`, the evening save only). `/brain:_second-computer` says the rest (what is true of a brain on several computers, and what to do when the synchronisation is off).

## A brain that arrives on a computer

A new computer, a computer set up again, a brain taken back from its online copy or from a cold copy: once part 0 has found the brain and made it this computer's, **the same start puts their AI's whole setup back**, and the person has nothing else to launch. Say it at the outset, in one sentence: "Your brain is here. I now put back what your AI had: your skills, your scripts, your guards, your instructions, then your scheduled tasks and your plugins, and you choose at each step." The steps are those of the parts above, read from the state as always:

1. **What waits for their accord** (part 5, `executive`): everything that came with the brain and can run here (their skills, their scripts, their guards, the programs that feed the brain) waits for their yes on this computer. Open the page that shows it, in their browser: `node "${CLAUDE_SKILL_DIR}/../../scripts/live.mjs" accord`. Say in one sentence what they will find there: what their brain arrives with, then the list of it, everything ticked, and one button. Where their computer can ask for their own gesture (a fingerprint, a face, its code), the page offers to turn it on first, and that gesture is their yes; where it cannot, the page says so, and their yes is given in the conversation ("approve what waits in my brain"). One yes for all of it, then it is in place.
2. **Their instructions** (`instructions`): the lines are laid; this computer has no file of its own yet, and gets one as its tools are installed.
3. **What their other computer had** (`belongings`): their scheduled tasks and their plugins, their choice.
4. **Their keys** (`vault`, part 1): they connect their vault; the list of its keys is already in the brain.

What this computer needs beyond that (its own tools, its logins) is written in the file of their last computer (`executive/computers/`) and, when the brain holds one, in its page `executive/RESTORE.md`: read both before telling them what is left to do by hand.

## End

Whenever you stop, three lines: what is in place, what comes next, and that `/brain:start-brain` picks up from there. When it is the person who stops (they have to leave, their plan is nearly used up for the day), keep their words: `node "${CLAUDE_SKILL_DIR}/../../scripts/start.mjs" pause --note "<where they stop, in their words>"`. The page and the view's panel then say the start is paused, and the next run begins from it. **Before saying that the start is finished, read the state one last time**: it is finished when `next` is null, and what is kept for later is named to the person. When every part is done, the panel leaves the view by itself; end with the reflex to keep: whenever they say "note this", "keep this idea", it is `/brain:capture`; and `/brain:status` tells them where their brain stands at any time.
