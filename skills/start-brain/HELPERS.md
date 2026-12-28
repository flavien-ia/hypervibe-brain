# What is long is read by a helper

The rule of every skill that brings a lot into the brain, or reads a lot of it. The start is one long conversation: a conversation that reads eighty documents itself has forgotten the parts that were left by the time it ends. So **the conversation with the person keeps the guide's work, and the reading goes to helpers**: subagents, each with a fresh memory, who read their share, write the notes and hand back a short report.

## Who does what

| A helper | This conversation, with the person |
|---|---|
| the batch of a writing (`/brain:ingest`, once the three trial notes are agreed) | what counts and what does not, the trial notes, what was set aside, closing the source |
| the lots of what their AI remembers (`/brain:_memory`) | the warning on the cost, the backup, the lock, what contradicts the brain |
| the months of their mail (`/brain:contacts`) | the period, who deserves a note |
| a first review of the brain (`/brain:review`), its steps and its report | reading the report together, every decision |

Never given to a helper: a question to the person, a yes of theirs, a key or a password, anything that turns on, moves or removes something. A helper cannot ask: what is not settled before it leaves comes back in its report.

Few items (five or fewer, short): do them yourself.

## How to hand a share over

1. **Settle everything first** with the person: the scope, the cost, the model notes.
2. **Cut the work so that no two helpers hold the same item.** For a ledger: `node "${CLAUDE_SKILL_DIR}/../../scripts/ledger.mjs" share <name> --by 15` answers `shares`, each a range of item numbers. One share, one helper. For the mail, one month, one helper.
3. **Start the helper** with your platform's own tool: a subagent (in Claude Code the Agent tool, a general one, in the background; in Codex, spawn a subagent). Four at most at once, eight for the lots of the AI's memory. Give it, in its prompt, nothing but this:
   - the full path of the brief to read first and follow (`brief.md`, in the folder of the skill that sent you here), and the full path of the plugin's `scripts` folder;
   - its share (the ledger's name and its range, or the month), and the person's language;
   - what was agreed with them: the types, the domains, what is set aside and in which words, the names of the trial notes that serve as models;
   - that it must hand back a report of fifteen lines at most, and no text of what it read.
4. **Tell the person** in one sentence: how many helpers are reading, what, and that they can go on with you meanwhile. The reading stops if this conversation is closed; nothing is lost, and it goes on where it stood the next time.
5. **Go on with them** while it reads: the parts that need them and do not depend on this source (in the start: the executive floor, the life of the brain). `next` in the state still names the block being read: it is on its way, do not start it again. Never open a second source of writings meanwhile.
6. **When a report comes**, read the ledger, not the report, to know what is in (`ledger.mjs state`). A share not finished (a limit, a refusal) is handed out again. When nothing is left, do the closing check of that source, with the person.

**No subagent in this AI, or a helper that answers it cannot reach a tool it needs** (the mail connector, for one): do the share yourself, by the same brief, ten items at a time, and read the state of the start again between two tens.

## Never lose the thread

After each part, each source, and each time this conversation goes on over a summary of itself: `node "${CLAUDE_SKILL_DIR}/../../scripts/start.mjs" state`, then `next`. The program knows what is left, a memory does not. The start is finished when `next` is null, and only then.
