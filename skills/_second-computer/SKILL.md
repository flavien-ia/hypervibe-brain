---
name: _second-computer
description: Internal - a brain that lives on several computers, kept in sync through its private online copy - fetches it on a computer that receives it, asks whether another computer still has it and which one runs it, sets the synchronisation on each, and repairs it when something is off (the person says "synchronise my brain with my other computer"). Called by /brain:start-brain and /brain:status. Not meant to be invoked directly by users.
user-invocable: false
---

# /brain:_second-computer - One brain, several computers

The person never calls this skill: on a computer that receives their brain they install the plugin and run `/brain:start-brain`, which finds the brain and hands over here. It also serves on a computer that already has the brain, when they ask to synchronise it or when the synchronisation is off.

## Communication
- Reply in the person's language. Plain words: "your laptop gets the brain, and what you write on one appears on the other", never "a rebase" or "a fast-forward".
- Never name a script; describe what you do. You run every command.

## What is true of a brain on several computers

Say it in their words when it helps, never as a lecture:

- **Every computer is a full one for them**: they read, search, write and capture on each, their skills work on each. Nothing is read-only.
- **The computers meet on the brain's private online copy** (GitHub): each sends what it wrote and takes what the others sent, every evening and right after each capture. If the same note was changed on two computers before they met, nothing is overwritten: it stops, says so, and they choose.
- **One computer runs the brain**: it follows the sources (mail, calendar, conversations, documents), computes the search by meaning, keeps the directory, makes the weekly review and the letter, the cold copy. One only, because that work rewrites the same files every night (two computers doing it would collide every evening) and because the background readers cost tokens (they would be paid twice). The best choice is the computer that is on most often.

## A - The brain arrives on this computer (called by the start)

The start found their brain online and none here. Only the computer must be ready first: run the audit (`node "${CLAUDE_SKILL_DIR}/../../scripts/prereqs.mjs" --json`), and if `ready` is false invoke `/brain:_computer`. Then:

1. **The access to the online copy**: `gh auth status` (connected to an account that can read their private brain; the person signs in if needed, as in `/brain:add-backup`). A brain kept on another host: git asks them to sign in at the next step.
2. **The brain, in a folder of their home** (never a synchronised folder such as Dropbox, iCloud or OneDrive): propose `~/brain`, or the folder it had on their other computer when that path makes sense here, and let them say.

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/computers.mjs" clone --url <the brain's address> --dir "<folder>"
```

3. **Is this brain still on another computer?** Read what the brain itself knows:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/computers.mjs" state
```

`runner` is the computer the brain says runs it (or `null`: it never lived on two computers), `known` the other computers that wrote in it, with the last day each did (`lastSeen`). Ask ONE question, built from what it says, for instance: "Your brain was last on **<name>** (it wrote in it on <day>). Do you still use that computer with your brain?" With no other computer known, ask plainly: "Is this brain still in use on another computer?"

   - **No** (the other computer is gone, sold, set up again; or there never was another): this computer is the brain's computer now. When `runner` names another one: `node "${CLAUDE_SKILL_DIR}/../../scripts/computers.mjs" make-runner --take-over`. Nothing more to ask: go back to the start, which goes on in full (the readers, their token, the routines are this computer's).
   - **Yes**: ask the second question, "Which one should run your brain: follow your mail and documents, make the weekly review? The one that is on most often is the best choice", naming the computers.
     - **The other one** (it stays as it is): when `runner` is `null`, write its name: `computers.mjs make-runner --computer <its name, from known>`. This computer reads, writes and synchronises.
     - **This one**: `computers.mjs make-runner --take-over`. Say what it changes on the other one: from its next synchronisation it stops following the sources by itself; its weekly review, if it had one scheduled, is to be removed there (it is now made here). Their mail read during the day needs their mailbox connected here too: `/brain:_mail-calendar`.

4. **Their agreement, on this computer**, that the brain sends and takes its changes by itself, in their words. Only when another computer still has the brain (a brain on one computer needs none: the evening save sends it). Then:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/computers.mjs" allow-sync on
node "${CLAUDE_SKILL_DIR}/../../scripts/sync.mjs"
```

5. **On the other computer, one thing is left**, which cannot be done from here: its own agreement to synchronise. Tell them the sentence to say to their AI there, once: "synchronise my brain with my other computer" (part B below). Until then that computer goes on sending, and takes nothing of what is written here.
6. Go back to the start. It reads the state again and goes on from it: on a computer that does not run the brain it is a short one (the start's part "A second computer"); in both cases it puts back what their AI had (their skills, their scripts, their guards, their instructions, then the scheduled tasks and the plugins they choose), and the evening save on this computer (`/brain:add-routines`; on a computer that does not run the brain, the evening save only).

## B - On a computer that already has the brain ("synchronise my brain with my other computer")

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/computers.mjs" state
```

- No online copy (`remote: null`): the computers meet on it. Invoke `/brain:add-backup` first, then come back.
- `runner` is `null` and another computer now has the brain: ask which one runs it (as in A.3), and write it (`make-runner` here, or `make-runner --computer <name>`).
- **Their agreement on this computer** that the brain sends and takes by itself, in their words, then:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/computers.mjs" allow-sync on
node "${CLAUDE_SKILL_DIR}/../../scripts/sync.mjs"
```

The last line sends what is here and takes what the other one sent; it must answer `ok` or `nothing`. Test it together when they have both at hand: a capture on one (`/brain:capture`), "synchronise my brain" on the other, and the note is there.

## C - When something is off

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/sync.mjs" --state
```

It says whether this computer is the one that runs the brain (`runner`; `computers.mjs state` names it), how far behind or ahead this computer is, and whether something waits:

- **A conflict** (`conflict`): the same note changed on two computers before they met. Nothing is lost and nothing was overwritten. Show the person the two versions (`git diff`, and `git diff HEAD...origin/main -- <file>`), let them choose or merge, write the result in front of them, then `sync.mjs` again. Never choose for them.
- **A stash waiting** (`stash`): the synchronisation set changes aside and could not give them back. `git stash show --stat` shows them; give them back with `git stash pop --index` (by the hash it names), then `sync.mjs`.
- **Offline**: nothing to do, it catches up at the next run.

To stop synchronising on a computer: `computers.mjs allow-sync off`. To make another computer the one that runs the brain (the first one is replaced, for instance): on the new one `computers.mjs make-runner --take-over`, its routines set up with `/brain:add-routines`; on the old one, if it is still used, the weekly review removed.

## End

Two lines: which computer runs the brain, and when they meet (every evening, and at each capture). When the start called, hand back to it instead.
