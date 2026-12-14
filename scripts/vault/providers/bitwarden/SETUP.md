# Setting up Bitwarden as the vault

Read by the vault setup skill when `vault.mjs status --json` says the provider is `bitwarden`. The skill that sent you here has already installed the tool (`vault.mjs install`) and checked that the vault is not open yet. It defines `$VAULT` (the vault facade) and `$LAUNCH` (the window launcher); use them as they are. Speak to the person in their language, in plain words, and come back to the skill's conclusion once Step D says `unlocked`.

Bitwarden is a hosted, end-to-end encrypted vault. The harness uses its European cloud by default (`vault.bitwarden.eu`); a US account (`vault.bitwarden.com`) or a self-hosted server works the same way, the server being chosen at sign-in.

## Two indicators, do not confuse them

- **`node "$VAULT" status`** (the harness session) is **the ONLY source of truth for knowing whether the vault is OPEN** (`unlocked` / `locked` / `expired`). This is what matters for reading and writing keys.
- **`node "$VAULT" account`** is used **only** to know whether an **account is connected** on the machine (`"signedIn": true` or `false`). It unlocks nothing, so it says nothing about whether the vault is open: **NEVER use it to decide whether the vault is open**, otherwise you would trigger an unnecessary unlock. Never ask the `bw` tool itself (`bw status`): on Windows it can read another sign-in folder than the harness's, and would call a connected machine `unauthenticated`.

## Step A - Is an account connected on this machine?

Look at the account state:

```bash
node "$VAULT" account 2>/dev/null   # {"signedIn": true|false, "account": ...}
```

- `"signedIn": false`: no account connected on this machine (this does NOT say whether an account exists elsewhere). Go to **Step B**. It is also the answer when the `bw` tool cannot run here: the windows (`launch.mjs login/unlock/add`) **reinstall the tool automatically** if it is missing, and the sign-in window says so when an account is in fact already connected. If the tool stays missing, run `node "$VAULT" install` again.
- `"signedIn": true`: an account is **already connected** (`account` names it), only the unlock is missing. Go to **Step D**. **Do NOT sign in again.**

## Step B - Does the person already have an account? (ask BEFORE opening anything)

`"signedIn": false` only means "not connected on this machine", not "no account". **Do NOT open the signup page by default.** First, ask the question via the **AskUserQuestion** tool:

> **Question**: "Do you already have a Bitwarden account (the vault)?"
> - **Yes, in Europe**: account created on `vault.bitwarden.eu` (the most common case). We go straight to the connection (Step C, EU server).
> - **Yes, in the United States**: account created on `vault.bitwarden.com`. Connection Step C, US server.
> - **No, I don't have one yet**: we create the account (below), then connect.
> - **I'm not sure**: treat as "No" (we create an EU account; if the connection later fails because an account already existed, we will adjust).

Remember the chosen **region**: it sets the `--server` for the sign-in.

- Europe or new account: `https://vault.bitwarden.eu`
- United States: `https://vault.bitwarden.com`

### Creating the account (only if the person does not have one)

> **We are going to create a vault for your access keys.** It is free and takes 2 minutes.
>
> 1. I will open the signup page for you. Create your account with your email.
> 2. Choose a strong **master password**. Very important: it is the only key to the vault. If you forget it, no one (not even Bitwarden) can recover it, and all the content would be lost. **Write it down somewhere offline** (a piece of paper in a drawer).
> 3. Enable **two-factor authentication** (Settings, Security, Two-step Login, via an app like Google Authenticator): recommended, this vault holds sensitive access keys.

Open the signup page (EU region, data hosted in Europe):

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/open-url.mjs" "https://vault.bitwarden.eu/#/register" 2>/dev/null
```

Wait for the person to confirm they have created their account (and enabled 2FA). Account region = EU.

## Step C - Connection (dedicated window)

> A window will open to connect you to your vault: a text window, often black. **That is expected, and nothing in it can break**: a typo is undone by starting again. If you do not see it, it opened behind this one: look for it in the taskbar at the bottom of the screen (Windows) or in the Dock (Mac). Enter your email then your master password (you will see asterisks appear). **This information stays in the window, I never see it.**
>
> If **two-factor authentication** is enabled, a **code** will be requested right after: depending on your configuration it arrives in your **authenticator app** (Google Authenticator, etc.) or **by email** (the email is sent at the moment of connection, check your inbox). Copy the code into the window.

Launch the connection with the server of the region remembered at Step B (EU by default; US only if the person said they have a US account):

```bash
# Europe / new account:
node "$LAUNCH" login --lang <LANG> --server https://vault.bitwarden.eu
# (US account: replace with --server https://vault.bitwarden.com)
```

The command **blocks until the window is closed and returns the real exit code** (0 = success, 8 = no internet, any other non-zero = failure: wrong password or wrong 2FA code). **Exit 8**: the vault's server did not answer, nothing was refused; say in one sentence that internet is needed to sign in to the vault, wait for the person to say they are connected again, then launch the same window once more. Never speak of wrong credentials for an exit 8. **NEVER assume success just because the window closed.** Always re-check with `node "$VAULT" account`:

- `"signedIn": true`: connection succeeded, go to Step D.
- still `"signedIn": false`: the connection failed. Explain it and offer to retry (wrong credentials or wrong 2FA code; or wrong region: if they thought they were on EU but it did not work, retry with the US server). The window already asked **3 times** before closing, so a failure here means three wrong attempts: ask the person before opening another one, never relaunch it on reflex. **Do not move on to Step D until `node "$VAULT" account` confirms the connection.**

## Step D - First unlock (dedicated window)

> Last step: we open the vault. A window will open - type your **master password**. The vault stays open for 12h, then it locks itself for real: after that, a window asks for it again at the first need.

```bash
node "$LAUNCH" unlock --lang <LANG>
```

Blocks until closed. **Exit 8 = no internet**: the server did not answer and the password was not asked; say in one sentence that internet is needed to open the vault, wait for the person to be connected again, then run the same command once more, never in a loop and never speaking of a wrong password. The window **self-repairs and re-checks the state before unlocking**: if the `bw` tool is missing, it reinstalls it automatically; if it shows "No account connected" (`"signedIn": false`), **do NOT loop back on the unlock**, return to **Step B** first. Then confirm the result:

```bash
node "$VAULT" status
```

- `unlocked`: success, go back to the skill's conclusion.
- `locked` / `expired`: the unlock did not complete. The window already asked for the password **3 times**, so offer Step D again **once** only, and only after asking. If it fails again with "not connected", it is a sign-in problem (Step B), not an unlock one: do not insist on the unlock.

## Notes for this provider

- The session lives in `~/.hypervibe/bw-session` (outside the plugin folder, it survives updates; readable by its owner alone outside Windows) and lasts 12 hours. Then the vault is really locked (`bw lock`, the file removed): by a lock scheduled at the unlock in the system's own scheduler, by the first read after the end, and at the start of a session of Claude Code (`session.mjs`). After that lock, a read answers `locked`.
- On Windows the sign-in itself lives in `~/.hypervibe/bitwarden-cli`, the same for every program: Claude Desktop from the Microsoft Store keeps its AppData to itself, and `bw` signed in there was invisible to a program started outside Claude. The sign-in already made is copied there once, the first time the harness runs `bw` (`bw-home.mjs`).
- If the automatic installation of the tool fails, the official manual install is https://bitwarden.com/help/cli/. **NEVER improvise a download of `bw` / `bw.exe` yourself** (ad-hoc PowerShell `Invoke-WebRequest`, direct `curl`, etc.): running an unscripted external binary triggers an authorization prompt and is not reliable.
- A self-hosted server (Vaultwarden included) is the same procedure with `--server <its URL>` at Step C.

## Before you start {#prepare}

What the person needs before the first use, said once, before anything is created (the harness's start skill reads it for the stack's list).

- **Account**: a Bitwarden account, on its European server by default (`vault.bitwarden.eu`), with a master password the person writes down offline: nobody can recover it.
- **Payment**: none.
- **Cost** (checked 2026-11-19, https://bitwarden.com/pricing/): the Free personal plan ("Always free": unlimited passwords and devices) is enough for everything the harness does. A paid plan (Premium, 19.80 USD a year) is the person's own choice, never asked for.
- **Time**: about two minutes to create the account and sign in; the vault then stays open twelve hours after each unlock.
