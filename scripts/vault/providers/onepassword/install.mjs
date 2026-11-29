// install.mjs - Make sure the 1Password CLI (`op`) is installed. Idempotent.
//
// Answers with one status token, like every vault module:
//   OK               op already present and runnable, nothing done
//   INSTALLED ...    op was just installed (mention it to the person)
//   ERROR: <reason>  not installed (never fatal for the caller: report, and point at the manual install)
//
// Only package managers that verify what they install are used: winget checks the
// installer against the hash of its manifest, Homebrew checks the download against the
// hash of its cask. Nothing is downloaded by hand. No licence or source agreement is accepted on
// the person's behalf: if the package manager wants one, the installation stops and the
// person installs from the official page.

import { spawnSync } from "node:child_process";
import { homedir, platform } from "node:os";
import { join } from "node:path";
import { cliRuns, forgetCli } from "./cli.mjs";

export const MANUAL_INSTALL = "https://www.1password.dev/cli/get-started";

/** winget is an alias of the user's profile: a shell started by another program does not
 *  always have its folder on the PATH, so it is looked for where Windows puts it. The alias
 *  is a special kind of link, to which "does this file exist?" answers no (seen on the first
 *  real run): the only honest test is to run it. */
function winget() {
  const alias = join(process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "Microsoft", "WindowsApps", "winget.exe");
  const answers = spawnSync(alias, ["--version"], { encoding: "utf8", windowsHide: true, timeout: 30000 }).status === 0;
  return answers ? alias : "winget";
}

function run(command, args) {
  const r = spawnSync(command, args, { encoding: "utf8", windowsHide: true, timeout: 300000, shell: false });
  // A package manager redraws a progress line over and over: keep the last line that says something.
  const lines = `${r.stderr || ""}\n${r.stdout || ""}`.split(/[\r\n]+/).map((l) => l.trim()).filter((l) => /[A-Za-z]{3}/.test(l));
  const detail = r.error ? `could not be started: ${r.error.code ?? r.error.message}` : (lines.pop() ?? "");
  return { ok: r.status === 0, detail };
}

/** @returns {Promise<string>} OK | INSTALLED ... | ERROR: <reason> */
export async function ensureCli() {
  if (cliRuns()) return "OK";
  const os = platform();
  let attempt;
  if (os === "win32") {
    attempt = run(winget(), ["install", "--id", "AgileBits.1Password.CLI", "--exact", "--source", "winget", "--disable-interactivity"]);
  } else if (os === "darwin") {
    const brew = ["brew", "/opt/homebrew/bin/brew", "/usr/local/bin/brew"].find((b) => spawnSync(b, ["--version"], { encoding: "utf8" }).status === 0);
    if (!brew) return `ERROR: Homebrew is not installed. Install the 1Password CLI from ${MANUAL_INSTALL}`;
    attempt = run(brew, ["install", "--cask", "1password-cli"]);
  } else {
    return `ERROR: no verified automatic installation on this system. Install the 1Password CLI from ${MANUAL_INSTALL}`;
  }
  if (!attempt.ok) return `ERROR: the package manager did not install the 1Password CLI (${attempt.detail || "no detail"}). Install it from ${MANUAL_INSTALL}`;
  forgetCli(); // resolve again, against the freshly installed binary
  return cliRuns() ? "INSTALLED (op)" : "INSTALLED (op) (open a new terminal for it to be found)";
}
