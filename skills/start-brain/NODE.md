# Node on this computer

Every script and every guard of the Harness Creator and of a harness runs on Node (version 18 or later). Without it the scripts fail, and the guards do not run at all: a guard that cannot start lets the action through. So Node is installed as soon as it is found missing, **without asking the person**: say in one sentence what is happening, in their language ("Node, a small program this needs to work, is missing on your computer: I am installing it, it takes a minute or two"), then do it. The same file serves the Creator and every harness it builds: it is copied into the harness as it is.

One case differs: when the warning shown at the opening of a conversation sent you here, the person did not launch anything. You told them Node was missing and offered to install it; they have just said yes. Go on from step 2.

## 1. Check

```bash
node --version
```

`v18` or later: nothing to do, go back to the skill. Not found, or older: step 2.

## 2. Install

### Windows

Say first that a Windows window may ask to allow the installation, that it is expected, and to answer yes. Then:

```bash
winget install --id OpenJS.NodeJS.LTS -e --silent --accept-source-agreements --accept-package-agreements
```

- `winget` not found (an older Windows): open `https://nodejs.org/en/download` for the person and guide them through the installer, screen by screen (the default choices are the right ones). This is the only case where the person installs it themselves.
- The command is refused, the window asks for an administrator password the person does not have, or the download does not come through: the computer is protected by the company. Go to "When the computer refuses", below.

**This conversation started before Node was there, so it does not see it yet.** Check with the full path:

```bash
"/c/Program Files/nodejs/node.exe" --version
```

(in PowerShell: `& "$env:ProgramFiles\nodejs\node.exe" --version`). When it answers, Node is installed. If `node --version` alone still does not answer, **stop here**: ask the person to quit Claude completely (the menu, then Quit: closing the window is not enough), to open it again, and to say the same request again. Do not go on by calling Node through its full path: the scripts would run, the guards would not.

### macOS

With Homebrew on the computer:

```bash
command -v brew >/dev/null && brew install node
```

Without it, the official installer, downloaded and checked against the fingerprint nodejs.org publishes, then opened:

```bash
D=https://nodejs.org/dist/latest-v24.x
F=$(curl -fsSL "$D/SHASUMS256.txt" | awk '/\.pkg$/ {print $2}')
cd "${TMPDIR:-/tmp}" && curl -fsSLO "$D/$F" && curl -fsSL "$D/SHASUMS256.txt" | grep " $F\$" | shasum -a 256 -c - && open "$F"
```

Say before it opens that an installer window is coming: the person clicks "Continue" until "Install", and types the password of their Mac in that window when it is asked (never in this conversation). Wait until they say it is done. A fingerprint that does not match: nothing is opened, say so and stop. A download that does not come through, or a password the person does not have: go to "When the computer refuses", below.

### Linux

The package manager of the distribution asks for the person's password: give them the command to run themselves (for example `sudo apt-get install -y nodejs`), and wait.

## When the computer refuses

On a company computer, installing a program is often reserved to the IT team, and a firewall, a proxy or an antivirus may stop a download or an installer. The signs: the command answers that it is blocked by a policy or needs an administrator; the Windows or Mac window asks for an administrator account the person does not have; the download fails, times out or reports a certificate error; the installer is removed or blocked as soon as it arrives.

Then:

1. **Stop trying.** One attempt is enough. Never look for a way around what the company has put in place: no other installer, no copy from elsewhere, no setting changed, no protection switched off.
2. **Say it plainly**, in one or two sentences and in the person's language: Node could not be installed because this computer does not allow it; it is not their mistake, and it is their IT team that can do it.
3. **Give them the message to send**, ready to copy, in their language. For example, in French:

   > Bonjour, pour utiliser un outil interne avec Claude, j'ai besoin de Node.js sur mon poste (version LTS, 18 ou plus récente). Pouvez-vous l'installer ? Source officielle : https://nodejs.org (sous Windows, le paquet winget « OpenJS.NodeJS.LTS »). Si le téléchargement est filtré, il faut autoriser nodejs.org. Merci.

4. **Say what works meanwhile, and what does not**: they can keep talking with Claude; the skills that run a script will not work, and the guards do not run, so nothing that writes in a tool of the company should be done from this computer until Node is there.
5. When they come back and say it is installed: check again (step 3), after a restart of Claude.

## 3. Check again

```bash
node --version
```

`v18` or later: say in one sentence that it is installed, and resume the skill where it stopped. Still nothing after an installation that reported a success: the restart described under Windows applies to any system.
