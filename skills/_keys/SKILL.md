---
name: _keys
description: Internal - lists the keys of the person's vault in their second brain - names and fields, what each is for, how to use it, which skills name it - and never a value. Reads the vault's inventory, then writes what each new key is for from what their skills say of it. Called by /brain:start-brain (the executive floor) and after a key is added. Not meant to be invoked directly by users.
user-invocable: false
---

# /brain:_keys - The keys of the vault, listed in the brain

## Communication
- Detect the user's language from the conversation (the user's own messages, anywhere in the session, not just this invocation). If nothing gives a signal, fall back to the computer's language, English if nothing answers. ALWAYS reply in that language, including any example text quoted in this skill, which is illustrative and must be translated.
- Plain, non-technical language. You run every command; the person never types one. Never name a script; describe what you do.

The brain keeps the list of the keys in the person's vault: for each, its name, its fields (secret or not), what it is for, how to use it, and the skills that name it. **Never a value**: the list is made from the vault's inventory, which carries none, and a description that seems to hold a secret is refused. Their AI reads this list before saying it has no access to a service, and the live view shows it behind its key button.

## Step 1 - Read the vault's inventory

The vault must be open: invoke `/brain:_vault` first if it is closed. Then:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/keys.mjs" sync
```

It answers `keys` (how many), `added`, `gone` (a key that left the vault: kept in the list, marked) and `undescribed` (the keys that have no description yet). Exit 2: the vault closed in between: open it, then again.

## Step 2 - Say what each new key is for

For each name in `undescribed`, find what it is for, from the facts and never from a guess:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/keys.mjs" state --name <NAME>
```

It gives the key's fields, its service and `usedBy`, the skills of the brain that name it: read the lines of those skills that use it. A key no skill names: say what its name and its service tell, and ask the person in one question for all such keys together, rather than invent.

Then write them, several at once from a JSON file of the scratchpad (`{"NAME": {"what": "...", "how": "...", "service": "..."}}`), or one by one:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/keys.mjs" describe --from "<the file>"
node "${CLAUDE_SKILL_DIR}/../../scripts/keys.mjs" describe <NAME> --what "<what it is for>" --how "<how it is used: its fields, where it is read>"
```

`what`: one sentence, what the key gives access to. `how`: its fields and how a skill uses it, never a value, never a fragment of one.

## Step 3 - The services plugged in

Beside the keys, their AI may have services plugged in (a mailbox, a calendar, an accounting tool). At the start of each conversation it is told which, and what each allows, as far as the brain knows it:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/at-start.mjs" connectors
```

For each name in `undescribed` whose tools you can see in this conversation, say in one sentence what it allows, from those tools and never from a guess, and what it must not be used for when the person said so:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/at-start.mjs" describe "<name>" --what "<what it allows>"
```

A service whose tools you cannot see waits: the AI that uses it one day describes it then. Never a value, an account number or a password: a text that seems to hold one is refused.

A note that says how a tool is used, and that must be in sight in every conversation, can be pinned: `at-start.mjs pin <slug>` (20 at most; `unpin` takes it out).

## Step 4 - Say it

One or two lines: how many keys are listed, what was described, what waits for their answer. Then that their AI now finds them in their brain, and that a key added later is listed the same way. Called by /brain:start-brain: hand back to it.

A key removed from the vault on purpose leaves the list with `keys.mjs forget <NAME>` (it refuses a key the vault still has).
