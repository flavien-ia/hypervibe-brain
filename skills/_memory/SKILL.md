---
name: _memory
description: Internal - brings what the person's AI remembers of them into their second brain, in Claude Code, Codex, OpenCode and Antigravity. Counts the files of that AI's own memory, makes a whole backup a program checks, moves them aside, brings each one in as notes that name it as their source (one ledger per lot, several readers side by side), shows what was set aside and what contradicts the brain, and locks the AI's own memory so that what it learns is written in the brain from now on. Called by /brain:_catch-up. Not meant to be invoked directly by users.
user-invocable: false
---

# What their AI remembers of them

Claude Code keeps a memory of its own: files it writes by itself, one folder per working folder, with what it learnt of the person, of their projects, of their decisions and of its own mistakes. None of it is in the brain: another AI plugged into the brain tomorrow would know nothing of it. This skill brings it in, and from then on the AI keeps its memory in the brain.

**It is part of the brain, not an option.** The person agreed to it with the whole, at the welcome of `/brain:start-brain`: do not ask them again whether they want it, and never offer to leave it out. **The pace is not a question either**: everything is read in one go. When something stops it on the way (the limit of their plan, a closed window), nothing is lost: the ledgers keep the place, each conversation is told where the files not read yet are, and the first one to open takes the reading up by itself. They can always tell you to wait: `start.mjs pause --note "<their words>"` keeps it, and nothing is taken up before they come back.

**In Codex**, everything below is the same but for three things: its memory is one folder (`~/.codex/memories`, or `memories_v2`) instead of one per working folder, its files go to `~/.codex/memory-archive/`, and the lock turns off the memory in its settings (no page is left in its folder: it would read none). Say "Codex" where the text says "Claude". Many people never turned that memory on: there is then nothing to bring in, only the lock to set.

**In OpenCode**, it is the same as in Codex: one folder shared by all projects (`~/.local/share/opencode/files/memory`), files put aside in `~/.local/share/opencode/memory-archive/`, a switch in its settings. It is a recent and experimental memory: most people have none. The `docs` and `scripts` folders beside it are documents of theirs, not a memory: they stay where they are, say so if they are not empty.

**In Antigravity**, its memory is its Knowledge Items (`~/.gemini/antigravity/knowledge`, and `antigravity-cli/knowledge`): one folder per item, with a `metadata.json` that sums it up and its texts under `artifacts`. They go to `~/.gemini/memory-archive/`. **It has no switch the plugin knows** (`keepsWriting: true` in the state): the guard and the rule are set, but the app may still write new items by itself. Say it in one sentence, without alarm: what it writes is brought in as it comes, at the start of a next conversation. The lock being on and new files being found is then an ordinary case: go through the steps below for them, without the reminder of step 1.

**In another AI** (`known: false` in the state), where it keeps its memory is not known: nothing is counted nor moved, say so in one sentence, and set the lock, which gives it the rule to write in the brain.

## Communication
- Reply in the person's language. Plain words: "what Claude remembers of you", never "the auto memory".
- Every cost is an **estimate**, said as one.
- Nothing is deleted at any step, and you say so: the files are copied, then moved aside, and one command puts everything back.

## Where things stand

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/memory.mjs" state
```

`found` (the files still in Claude's memory folders, per working folder), `estimate`, `backedUp` (true when a checked backup holds every one of them as it is now), `ledgers` and `left` (the lots already opened, and how many files they still hold), `lock`, `ai` (whose memory it is), `known`. **Take up what is open before anything else**: ledgers with something `left` go straight to "Bring them in".

**`hooksOff: true`: stop here, before the backup.** The settings of Claude Code on this computer keep the plugin from running its hooks, the small programs that suggest the notes and hold the locks. Closing Claude's memory would take it away with nothing in its place, so `archive` and `lock on` refuse (`reason: "hooks-off"`). Run `memory.mjs lock on` once all the same: it changes nothing, and the start then keeps this step for later. Tell the person, in plain words:

- Claude's memory stays exactly as it is, nothing was moved;
- their brain works all the same for what they ask of it (search, write, the live view), but it suggests nothing by itself and guards nothing;
- why: most often a computer managed by their company, where whoever manages it can let this plugin through by enabling it in the managed settings; or hooks switched off in their own settings (`disableAllHooks`), which they can switch back on. A plugin installed in this very conversation may only need a new one: have them open it first;
- what next: once the hooks run, `/brain:start-brain` takes this step up again by itself.

Never change those settings yourself, and look for no way around. Then hand back.

**Nothing found, and the lock is off**: the AI has kept nothing yet. Set the lock (step 4), say in one sentence that what it learns from today goes into the brain, and hand back.

`elsewhere` in `memory.mjs find` means the AI was told to keep its memory in another folder: say so, and bring that folder in as a writing instead (`/brain:ingest`).

## 1. Say what it is and what it costs

**First, a reminder of what they agreed to**, before anything moves, in two or three sentences:

- what Claude remembers of them becomes notes of their brain, which they can read, correct and find again;
- it no longer depends on one AI: another one plugged into their brain, or another computer, knows the same things;
- from then on, what Claude learns is written in the brain only;
- nothing is lost: the files are kept, and uninstalling the plugin gives Claude its memory back, with what it learnt meanwhile.

Then what it costs, in one short paragraph, with the figures of `found`: how many files, in how many working folders, and the estimate (about fifteen thousand tokens a file, the order measured on a real memory of 157 files; a file gives two notes on average, a long one many more). It is read now, by helpers working side by side, while this conversation stays open. **Warn them plainly that this is going to be done now, and that it may use a good part of the credits of their plan**: with many files, the limit of the plan can be reached before the end, and they then wait for it to open again. Say in the same breath that nothing is lost if that happens: the reading goes on by itself in their next conversation, and what is not read yet stays within the AI's reach meanwhile. It is a warning, not a question: do not offer to spread it out, and go on. Someone who answers that they want to wait is heard (the pause above).

**An AI that is told not to touch its own memory files** (Codex is: its instructions say so) does not do steps 2 to 4 itself, and never looks for a way around: the files are the person's, and so is the gesture. Say it in one sentence, then open them a window, where one yes does the three at once:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/memory.mjs" window
```

`opened: false`: give them the line of `byHand`, to paste in a terminal of their own. When they say it is done, read `memory.mjs state` (`lock: true`, and the files in `ledgers`) and go on at step 5: reading the files set aside and writing notes in the brain is yours to do.

## 2. The whole backup, before anything moves

**No file of that memory is corrected before this step.** You may see earlier that two of them contradict each other, or the brain: ask the person which is right if it matters now, and keep their answer for the note (step 6 corrects the note, with `rewrite.mjs`). The files themselves stay as they are: the backup is worth something only if it holds what was there before you came. If the person asks for a file to be changed all the same, run the command below first.

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/memory.mjs" backup
```

Every file is copied into this computer's settings, and each copy is read again and compared with its original. Say where the backup is (`folder`) and that it was checked (`verified`). **If it answers `ok: false`, stop here**: nothing was moved, say what it said.

## 3. The files move aside

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/memory.mjs" archive
```

Each file moves to a folder named `memory-archive-<day>` beside its memory folder, a short page takes its place (it says the memory now lives in the brain, and where the old files are), and every file is listed in a ledger: lots of twenty-five files at most (`ledgers`). The command refuses to move a file that no checked backup holds.

## 4. The lock, set now

While the files come in, Claude would go on writing new ones. Set the lock before bringing anything in, and say what it does, in their words: Claude's own memory is switched off in its settings (the former setting is kept, to be given back), a guard refuses any write into those folders, and a rule in their global instructions says where to write instead. It can be lifted at any time, by them.

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/memory.mjs" lock on
```

`ok: false` says why, and what the person does by hand (a settings file written in a way the plugin does not touch). The guard only acts in conversations opened after this one.

## 5. Bring them in, all the lots

The rules of the work are in `brief.md`, beside this file: read it. A lot is brought in by whoever holds the brief and the lot's name, so **several lots can be read side by side**: hand each lot to a helper (a subagent), with the full path of `brief.md` to read first, that of the plugin's `scripts` folder, the lot's name and the person's language, and at most eight at once (`${CLAUDE_SKILL_DIR}/../start-brain/HELPERS.md` says how, and what to do with the person meanwhile). Even one lot goes to a helper: twenty-five files would fill this conversation. Go on until no lot is left: never stop between two lots to ask whether to continue. A helper stopped by a limit leaves its lot open: hand it again.

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/ledger.mjs" next <lot> --n 10
```

A file leaves its lot by a fact: a note of the brain names it as its source, a note that already said it all is named (`ledger.mjs done`), or it is set aside with a reason the person will read (`ledger.mjs skip`): the only fair reason is an index whose every line points to a file of the memory. "Too long", "outdated" or "of little interest" are not reasons: an old state of a project is history, written with its date.

**You never say the memory is in. The ledgers do.**

## 6. The closing check

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/ledger.mjs" state
node "${CLAUDE_SKILL_DIR}/../../scripts/lint.mjs"
```

- Every lot shows `left: 0`. A lot that does not goes back to step 5, with its figure said.
- **What was set aside is shown to the person**, file by file with its reason, before its lot is closed: `ledger.mjs close <lot> --agreed` only after they have seen it.
- **A link to a note that does not exist** (the check names it) is a name a reader guessed: put it right with `rewrite.mjs`, never by hand. A title in two halves, joined by a comma or a colon, is put right with `rewrite.mjs --title`.
- **What the readers reported** is read in full and sorted with the person, never summed up as "all went well":
  - *what contradicts a note of the brain*: the new note follows the file, the old one was not touched. Show each pair, and let them say which is true; correct on their word, with `rewrite.mjs` (a validated note is shown before it is rewritten);
  - *a sentence a reader added of its own* (a reason, a cause the file does not give): take it out;
  - *a secret met in a file*: say in which file, never its value. A secret pasted in an old conversation is theirs to renew;
  - *what is outdated to the point of misleading*: it was written with its date; name it.

## 7. Tell them

A short account, with the figures the ledgers gave: files counted, covered by a note, set aside and why, left; how many notes were written; where the backup and the archives are; whether the lock is on. Then the reflex to keep: what Claude learns is now written with `/brain:capture`, and a search of the brain comes before a task.

Everything written is a seed with its source, and each write can be undone. To put the whole memory back where it was (and lift the lock): `node "${CLAUDE_SKILL_DIR}/../../scripts/memory.mjs" restore`, or `restore --backup` when the archives are gone. **Lifting the lock is theirs to do, never yours**: this command (and `lock off`) is refused when you run it. Give them the line with the plugin's real folder in place of the variable, and tell them to paste it in a terminal of their own. The notes already written stay in the brain: they are theirs to keep.

Hand back to the skill that called you.
