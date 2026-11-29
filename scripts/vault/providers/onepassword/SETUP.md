# Setting up 1Password as the vault

Read by the vault setup skill when `vault.mjs status --json` says the provider is `onepassword`. The skill that sent you here has already installed the tool (`vault.mjs install`) and checked that the vault is not open yet. It defines `$VAULT` (the vault facade) and `$LAUNCH` (the window launcher); use them as they are. Speak to the person in their language, in plain words, and come back to the skill's conclusion once Step D says `unlocked`.

1Password is a hosted, end-to-end encrypted vault. **It is a paid service** (with a free trial), where the harness's default vault is free: this procedure is for someone who **already uses 1Password**, or whose organisation does. Never suggest 1Password to someone who has no vault yet.

## What is particular to this vault

- **It closes after 30 minutes without use.** Each read pushes that limit back, so a working session stays open; after a real pause, the unlock window comes back. Say so at the end (see "What to say at the end"): the person must not expect one password a day.
- **The first sign-in on a machine asks for more than a password**: the sign-in address of the account (`my.1password.eu`, `my.1password.com`, `my.1password.ca`, or the organisation's own, like `acme.1password.eu`), the email, the **Secret Key** (it is in the person's Emergency Kit, and in the 1Password application under their account) and the password. Later unlocks only ask for the password, plus the six-digit code when two-step verification is on. 1Password's tool asks these questions itself, in the window, once: the Secret Key shows while it is typed (the window is cleared right after), the password shows nothing, not even stars. That tool refuses answers handed by another program, so the window cannot ask them in its place.
- **Keys live in a space of their own**, a 1Password vault named `Hypervibe`, created at the first key stored. Each key is a secure note titled like the item (`MY_SERVICE`), with one field per value. The person can see them in the application; they must not rename the notes or the fields.
- **The Secret Key is typed in the window, never in the conversation.** If the person pastes it into the conversation anyway, say so plainly and advise regenerating it (on the web, in their profile, "Regenerate Secret Key"), then follow "The Secret Key was regenerated" below. Never repeat it, never store it.
- **Two ways to be signed in.** The one used unless the person asks otherwise is the **session**: a window asks for the password, and the session it opens is kept in `~/.hypervibe/op-session`. The other is the **application** (fingerprint, face, Windows Hello): see "The application way" below before offering it, it does not suit every machine.

## Step A - Is an account connected on this machine?

```bash
node "$VAULT" account
```

It answers `{"signedIn": true|false, "account": ..., "server": ...}` without opening anything.

- `"signedIn": true`: the account is known on this machine, only the unlock is missing. Go to **Step D**. **Do NOT sign in again.**
- `"signedIn": false`: go to **Step B**.
- **error** output: the tool is not reachable here. Run `node "$VAULT" install` again, and if it answers `ERROR`, give the manual install of the notes below.

## Step B - The account (ask BEFORE opening anything)

`"signedIn": false` only means "not connected on this machine". Ask via the **AskUserQuestion** tool:

> **Question**: "Do you already have a 1Password account?"
> - **Yes**: we connect it (below).
> - **No, not yet**: see "No account yet".
> - **My organisation has one, I was invited**: same as Yes, once the invitation has been accepted in the person's browser.

### The sign-in address

Ask for the **sign-in address** of the account. It is not a secret: it is the address of the page where the person signs in to 1Password on the web, it is written on their Emergency Kit, and the application shows it under the account's name. Record it, so that every later call reaches the right account:

```bash
node "$VAULT" use onepassword --account <sign-in address>
```

(`my.1password.eu` for an individual or family account hosted in Europe, `my.1password.com` in the United States, `my.1password.ca` in Canada; a team has its own, like `acme.1password.eu`.) If the person does not know it, run the command without `--account`: the window will ask.

### No account yet

Say it plainly before anything else:

> 1Password is a paid service (it offers a free trial). The vault this tool sets up by default is free and does the same job here. Do you want to keep 1Password, or go with the free one?

- **The free one**: `node "$VAULT" use bitwarden`, then start the setup skill again from its Step 1.
- **1Password**: open the plans page and let the person create their account. **Never create it for them, never choose a plan for them.**

  ```bash
  node "${CLAUDE_SKILL_DIR}/../../scripts/open-url.mjs" "https://1password.com/pricing" 2>/dev/null
  ```

  Tell them two things: to pick the **region** where they want their data hosted if the sign-up offers the choice (it decides the sign-in address, and moving an account to another region later is laborious), and to **save the Emergency Kit** the sign-up hands them: it holds the Secret Key this machine will ask for once. Wait for them to confirm the account exists, then record the sign-in address as above.

## Step C - Connection (dedicated window)

> A window will open to connect this machine to your 1Password account: a text window, often black. **That is expected, and nothing in it can break**: a typo is undone by starting again. If you do not see it, it opened behind this one: look for it in the taskbar at the bottom of the screen (Windows) or in the Dock (Mac). 1Password asks for your email, your Secret Key (it is in your Emergency Kit, it starts with A3-) and your password, once. **Everything you type stays in the window, I never see it.**
>
> - The Secret Key shows while you type it: the window is cleared right after. **Never copy the content of that window.**
> - The password shows nothing at all while you type it, not even stars: that is how 1Password's tool works. Type it, then Enter.
> - If **two-step verification** is on, a six-digit **code** is asked right after the password.

```bash
node "$LAUNCH" login --lang <LANG>
```

The command **blocks until the window is closed and returns the real exit code** (0 = success). **NEVER assume success just because the window closed.** Re-check:

```bash
node "$VAULT" status
```

- `unlocked`: the account is connected **and** the vault is open (signing in opens the session at once). Skip Step D, go back to the skill's conclusion.
- `locked` / `expired`: the connection failed. The window already asked **3 times**: ask the person before opening another one, never relaunch it on reflex. The usual causes, in order: a wrong sign-in address (`.com` instead of `.eu`), a Secret Key mistyped (it starts with `A3-`), a wrong password.

## Step D - Unlock (dedicated window)

> We open the vault. A window will open: type your **1Password password** (nothing shows while you type it, not even stars: that is how 1Password's tool works), then the six-digit code if you use two-step verification.

```bash
node "$LAUNCH" unlock --lang <LANG>
```

Blocks until closed. Then confirm:

```bash
node "$VAULT" status
```

- `unlocked`: success, go back to the skill's conclusion.
- `locked` / `expired`: the unlock did not complete. The window already asked **3 times**, so offer Step D again **once** only, and only after asking. If the window said that no account is set up on this machine, it is a connection problem: go back to **Step B**, do not insist on the unlock. If the person says the password is right and they regenerated their Secret Key, see just below.

### The Secret Key was regenerated

The machine keeps its own copy of the account, Secret Key included: after a regeneration, that copy is stale and the right password no longer opens anything. Forget the copy and connect the account again, in one window (email, the NEW Secret Key, password):

```bash
node "$LAUNCH" login --lang <LANG> --again
```

Only the copy kept on this machine is forgotten: the account, its vaults and its keys are untouched.

## What to say at the end

In the skill's conclusion, the sentence about how often the password is asked is, for this vault:

> 1Password closes the vault after **half an hour without use**. When that happens, I will ask you for your password again (a small window will open). While we work, it stays open.

## The application way (fingerprint, face, Windows Hello)

Offer it **only if the person asks** to unlock without typing their password, and tell them the limit first: the 1Password application authorises **one terminal at a time**, for 10 minutes without use (12 hours at most). On macOS and Linux that authorisation covers the programs started from that terminal. **On Windows it does not**: each program started asks again, which with an assistant means a prompt at nearly every step. On Windows, keep the session way.

To switch:

1. The person opens the 1Password application, unlocks it, goes to **Settings, Developer**, and turns on **Integrate with 1Password CLI** (and, in **Settings, Security**, Touch ID on a Mac, Windows Hello on Windows, system authentication on Linux).
2. `node "$VAULT" use onepassword --account <sign-in address> --auth app`
3. `node "$LAUNCH" unlock --lang <LANG>`: the application shows its own prompt. Then `node "$VAULT" status`.

If prompts then come back at every step, switch back: the same `use` command with `--auth session`, then Step D. Nothing is lost, the keys do not move.

## Notes for this provider

- The session lives in `~/.hypervibe/op-session` (outside the plugin folder, it survives updates). 1Password ends it after 30 minutes without use; the file cannot know that, `node "$VAULT" status` asks 1Password itself.
- **A deletion archives.** `vault.mjs delete` moves the note to the application's **Archive**: it leaves every listing, and the person can restore it from there. Emptying the Archive is theirs to do.
- **The space cannot be created** (some team accounts do not let members create vaults): ask the person to create a vault named `Hypervibe` in the application, or to have an administrator do it and share it with them. To use a vault that already exists under another name: `node "$VAULT" use onepassword --account <sign-in address> --space "<its name>"`.
- **Adding a key by hand in the application** works if it follows the same shape: a **Secure Note**, in the space, titled exactly like the item (capitals, digits, underscores), with one field per value whose label is the field's name (type "password" for a secret, "text" otherwise).
- Two notes with the same title in the space make a read fail with "Ambiguous" rather than pick one: the person removes or renames the extra one in the application.
- A service account token or a Connect server present in the environment are **ignored** on purpose: the personal side always answers for the person who signed in.
- If the automatic installation of the tool fails, the official manual install is https://www.1password.dev/cli/get-started. **NEVER improvise a download of `op` / `op.exe` yourself** (ad-hoc PowerShell `Invoke-WebRequest`, direct `curl`, etc.): running an unscripted external binary triggers an authorization prompt and is not reliable.

## Seen on a real account, and what is left (maintainers)

Run on 18/09/2026 against an individual account on `my.1password.eu` (Windows, CLI 2.39.0, the session way), with `_outils/essai-coffre.mjs` of the working copy (24 checks) and the three windows (sign-in, unlock, add). All of it passed: installation through the package manager, prompts visible in the window, a session accepted from another process, secure notes whose fields have no section, values byte for byte (multi-line JSON, quotes, accents, 4000 characters), merge keeping the real values, archive on delete (the items show as `ARCHIVED` and leave the listing), a refused session answered `expired` and exit 3. A read takes about two seconds there. The natural end of a session was seen too: 35 minutes without use, then `expired` and exit 3 on a read.

The real run corrected three things, each commented where it was fixed: winget leaves the binary in its package folder when Windows does not let it create a link, the winget alias answers no to "does this file exist?", and the tool writes the sign-in address with its protocol.

It also showed what 1Password's own prompts do in a window: no star while the password is typed, the Secret Key in clear, and at a first sign-in the password asked twice (once to add the account, once to sign in). A second try, the same day, had the window ask everything itself with stars and hand the answers to the tool on its standard input: **the tool refused them** and asked everything again, so the person typed twice. It reads the Secret Key and the password from its own console prompt only, the same reason it fails in Git Bash without winpty. Hence the design: the window frames that prompt (it says beforehand what will be asked and that the password shows nothing), lets the tool ask once (a first sign-in adds the account and signs in with one call), and clears itself afterwards so that the Secret Key does not stay on screen. Stars for the password are not possible with that tool.

Not seen yet:

1. The **application way** (`--auth app`): no desktop application on the machine of the first run.
2. **macOS and Linux**: the Homebrew cask, and the prompts of the tool in a Terminal window.
3. An account where **members cannot create vaults**: the message of `putItem` names the way out, unread so far.
