# /review

The weekly review of your second brain: what is new, the seeds that took root and become trusted, orphan notes, broken links, and proposed links. It is done with you when you run it, or on its own when the weekly routine runs it. In both cases, it leaves a dated report in the brain.

## When to use it

- When you say "review my brain", or `/brain:review`.
- Every week, automatically, if you set up the routine with `/brain:add-routines`.
- A first time with Claude before setting up that routine, to see concretely what it brings.
- To answer the weekly letter, for instance "brain-review: remove seeds 3 and 8".

## How it works

1. **Catching up**: if the evening save has not run for more than a day, Claude runs it first, so that the week is told whole.
2. **Checking the brain**: Claude checks the notes and the links. If it finds errors, it notes them for the report and makes no promotion this time; with you, it offers to fix them together.
3. **The report and the promotions**: the report lists the new notes, the seeds that became trusted, the orphans, the broken links, the sources that no longer exist or changed since their note, and the coverage of your domains. Depending on your sources, it adds the projects worked on with Claude, on all your computers and with each session's title, and the files that moved in the watched folders.
4. **Claude's thinking**: it reads the report and completes it. Before creating a note, it asks three questions: will you still want it in six months, is it absent from the brain, does it make sense outside this week? One no, and it does not create it.
  - Sources gone or changed: each becomes a proposal (archive, re-read), once.
  - Proposed links for the new notes and the orphans (ten at most), and the duplicates it suspects, each with its reason. These are proposals: it does not apply them.
  - Work with Claude: a note proposed for each project that has none; for the others, what moved.
  - Notes that grow: for a note buried under the facts added to it, a shorter synthesis or a split into several notes is proposed, never applied without you.
  - What fades: a note that never serves fades slowly, more slowly when it is woven into the others, and comes back each time it is used. The ten that faded most are proposed for archiving (never a decision nor a lesson for disuse: only when a newer one replaces it). An archived note is set aside, never deleted, and comes back by itself the day it serves again. A note you call eternal is never proposed.
  - Watched folders: the files that deserve a note.
  - Mail and calendar: a seed for each new person who matters, each meeting worth remembering and each decision taken, never copying the text of an email.
  - Contacts directory: the week's exchanges, and a note proposed for anyone who rose to the core.
  - Your own sources: the ones done by Claude are carried out; a source in trouble is flagged at the top of the report.
5. **The letter**, if you chose to have one. It is short: first what waits for your answer (the proposals, the notes to forget), numbered, then three figures for what was done without you, and the brain's health. A link opens the page of the week in the live view, with a tab for the new seeds, a tab for what the machine wrote (each write can be taken back there), and a tab for the promotions and the "collision" (two notes close in meaning that nothing links). The link opens on the computer where your brain lives.
6. **Saving**: the brain is saved.
7. **Afterwards with you**: you go through the report together. The promotions first (a disagreement sends the note back to seed), then the proposals one by one. A link you accept is added in front of you. A seed you read and find right does not have to wait: tell Claude, or validate it yourself in the live view (the "Seeds" filter, then the "Validate" button on the note).

## What it creates for you

- The **report of the week**, dated, stored in the brain
- **Seeds that became trusted**, each with its reason kept
- **New seeds** drawn from your sources
- A list of **proposals** (links, merges, notes) waiting for your answer
- The **letter**, kept in the brain and sent to your own address, nobody else

## Prerequisites

- A brain already created
- For mail, calendar and the contacts directory: your Claude's connectors present in the session. Without them, the report says so in one line and nothing is created on that side.
- For the letter and the automatic run: `/brain:add-routines`

## Tips

{{callout:info|How a seed becomes trusted}}
It must be at least two weeks old, and either be linked by hand from a note born on another day, or have been read by Claude while consulting the brain. An idea is never promoted by the machine: its maturity is yours to judge.
{{/callout}}

{{callout:tip|Answering the letter}}
In any conversation: "brain-review: remove seeds 3 and 8", "undo 3" (takes back one thing the machine wrote in a note), "apply proposals 1 and 4", "back to seed 1", "link 2". Saying nothing keeps the seeds, and a proposal left unanswered is not repeated the following week.
{{/callout}}

{{callout:warning|What the review never does on its own}}
In an automatic run, Claude asks no question, modifies no trusted note and applies no proposal. On a note you validated, the machine never rewrites your text: it may only add a fact that says where it comes from, which the letter lists and which you can undo. On a validated concept, idea, decision or lesson, it adds nothing: it proposes the change in the letter. And only a seed can be removed.
{{/callout}}
