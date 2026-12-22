---
name: _vault
description: Internal - sets up the key vault of a second brain on this computer (installs its tool, connects the account, opens it) or just opens it when it is closed, every typed password staying in a window of its own. Called by /brain:start-brain, its first part, and by any skill that needs a key. Not meant to be invoked directly by users.
user-invocable: false
---

# /brain:_vault - The vault of your keys

## Communication
- Detect the user's language from the conversation (the user's own messages, anywhere in the session, not just this invocation). If nothing gives a signal, fall back to the computer's language (`node -e "console.log(Intl.DateTimeFormat().resolvedOptions().locale)"`), English if nothing answers. ALWAYS reply in that language, including any example text quoted in this skill, which is illustrative and must be translated.
- Plain, non-technical language. You run every command; the person never types one. Never name a script; describe what you do.
- Show progress as a short checklist.

The keys the person's AI uses (the services their skills call, the keys of their brain's sources) live in an encrypted vault on this computer, never in a file in clear nor in the conversation. The brain carries the vault: the same one as the Hypervibe harnesses, which share it when they are installed. Its default is Bitwarden, free; 1Password is supported too. /brain:start-brain sets it up in its first part. **It can be kept for later, not declined**: a brain without any key works, and the start comes back to it at its end. If the person would rather wait: `node "${CLAUDE_SKILL_DIR}/../../scripts/start.mjs" mark vault later`, and hand back to the skill that called you.

Which copy of the vault answers on this computer (the brain's, or a Hypervibe harness's when one is newer) is asked first, and every command below uses it:

```bash
VAULT_DIR=$(node "${CLAUDE_SKILL_DIR}/../../scripts/vault-here.mjs" where | node -e "process.stdin.on('data', (d) => process.stdout.write(JSON.parse(d).dir ?? ''))")
VAULT="$VAULT_DIR/vault.mjs"
LAUNCH="$VAULT_DIR/launch.mjs"
```

An empty `VAULT_DIR` means the plugin is damaged (its own copy is missing): say so, and offer `/brain:update-brain`.

## Step 1 - Is it already open?

```bash
node "$VAULT" status 2>/dev/null
```

- `unlocked`: the vault is ready. Go to the end (Step 4), without offering to sign in or to open it.
- `locked` or `expired`: is it set up on this computer at all? Ask without opening anything:
  ```bash
  node "$VAULT" account
  ```
  `"signedIn": true`: it is set up, only closed. Say in one line that a small window will open for their master password, then Step 3's last part (open it). `"signedIn": false`: it was never set up here: Step 2.
- No answer, or an error: the vault's own code could not answer (its message says why, an unreadable choice of vault for instance). Show the message; there is nothing to set up or to open until it is fixed.

## Step 2 - Only if they say they keep their keys elsewhere

Never bring up the choice of a vault yourself, and never show a list of vaults: someone who has no opinion gets the default one, without a question. ONLY when the person says on their own that they already use another password manager and want their keys there:

```bash
node "$VAULT" providers
```

It answers `{"current": "...", "available": [{"provider": "...", "displayName": "..."}]}`. Theirs is in `available`: record the choice (`node "$VAULT" use <provider>`), then go on; it is not: say plainly that it is not supported yet, and go on with the default one.

## Step 3 - Install, connect, open

Install the vault's tool (it does nothing when the tool is there):

```bash
node "$VAULT" install
```

- `OK`: say nothing. `INSTALLED ...`: say that you installed the vault's tool; when the answer names a folder (`PATH refresh needed: <folder>`), add it to this session's `PATH` before going on.
- `ERROR: ...`: say it, and offer the official manual install named at the end of the vault's procedure below. **Never download the tool yourself** by another way; a transient failure (the network) is retried once with the same command.

Then the vault says how it is set up: its name (`displayName`) and its procedure.

```bash
node "$VAULT" status --json
```

**Read and follow** the procedure that ships with that vault, from its first step to its last: `$VAULT_DIR/providers/<provider>/SETUP.md`. It says how to know whether an account is connected here, how to create one when there is none, how to sign in and how to open the vault, always in a window of its own so that nothing the person types ever reaches you. Name the vault to the person by its `displayName`.

To open it (the last part of every procedure):

```bash
node "$LAUNCH" unlock --lang <their language>
```

The window asks for the master password up to three times, so a typo is fixed on the spot. **Exit 8 is no internet**: no attempt was used; say that the vault needs internet to open, and wait for them to say they are connected before opening the window again. Any other failure means the three attempts were wrong: say so and ask before opening another window. Never open one again on your own.

Come back here once `node "$VAULT" status` answers `unlocked`. A procedure that ends on a failure stops here, said plainly: do not look for another way in.

## Step 4 - The end

Say it in two or three lines, in their language:

> Your vault is ready. The keys your AI uses live there, encrypted: when it needs one, it reads it, you have nothing to copy. When the vault is closed, a small window asks for your master password; the default vault stays open twelve hours, then closes itself.

If the vault's `SETUP.md` has a section "What to say at the end", say that one instead. Called by /brain:start-brain: hand back to it.

## For Claude, not for the person

- A key is read into a shell variable and used at once, never shown: `VAL=$(node "$VAULT" get <ITEM> <field>)`. Exit 2 or 3: closed, open it (Step 3's last part). Exit 4 or 5: the key or its field is not in the vault: say so and offer to add it.
- A key is added in its window, its value never through you: `node "$LAUNCH" add --name <ITEM> --service <Service> --fields "api_key:secret,account:text"`. Then `/brain:_keys` lists it in the brain.
- The keys of ONE project (its database address, its own secrets) stay in that project's `.env`, never in the vault.
