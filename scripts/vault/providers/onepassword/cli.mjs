// cli.mjs - Finding and running the 1Password CLI (`op`), and knowing how this machine uses it.
//
// Two ways to be signed in, chosen in the stack manifest (`"auth"`):
//
//   "session" (default)  `op signin` hands back a session token, kept in
//                        ~/.hypervibe/op-session and passed to every later call through the
//                        OP_SESSION_<account> environment variable. 1Password ends such a
//                        session after 30 minutes without use. Deterministic, and the same
//                        shape as the default vault's daily session.
//   "app"                the desktop application authorises the CLI (biometrics included):
//                        no token on disk at all. Whether that authorisation survives from
//                        one tool call of an agent to the next depends on the platform: try
//                        it on a real account before relying on it.
//
// A secret never goes through an argument list (other processes of the machine can read
// it): values travel on stdin, the session token in the environment.

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { homedir, platform } from "node:os";
import { join } from "node:path";
import { resolveProvider } from "../../../stack/resolve.mjs";
import { readSessionFile } from "./session.mjs";
import { needsShell as takesShell, resolveOnPath, runLimited } from "../../run-limited.mjs";

export const IS_WIN = platform() === "win32";
const OP_EXE = IS_WIN ? "op.exe" : "op";

let OP = null; // { command, prefix } once resolved
let CONFIG = null;

/** Recettes only: a stand-in CLI and a fixed configuration, set in-process. Nothing
 *  outside this process can redirect the vault. */
export function useCliForRecette(command, prefix = []) {
  OP = command ? { command, prefix } : null;
}
export function useConfigForRecette(config) {
  CONFIG = config;
}
export function forgetCli() {
  OP = null;
}

/** One spelling for a sign-in address. The person may type "https://My.1Password.eu/", the
 *  manifest keeps "my.1password.eu", and the CLI itself answers "https://my.1password.eu"
 *  (seen on the first real run): all three are the same account. */
export function sameAddress(value) {
  return String(value ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");
}

/** What the manifest says about this vault: the account (its sign-in address, which also
 *  carries the region), the space personal keys are filed in, the way to be signed in. */
export function config() {
  if (CONFIG) return CONFIG;
  let options = {};
  try {
    const chosen = resolveProvider("vault");
    if (chosen.provider === "onepassword") options = chosen.options ?? {};
  } catch {
    options = {};
  }
  return {
    account: typeof options.account === "string" && sameAddress(options.account) ? sameAddress(options.account) : null,
    space: typeof options.space === "string" && options.space ? options.space : "Hypervibe",
    auth: options.auth === "app" ? "app" : "session",
  };
}

/** Where winget really puts a portable package. It only adds a link in its "Links" folder
 *  when Windows lets it create one (developer mode, or an elevated shell); otherwise the
 *  binary stays in the package's own folder, which is added to the PATH of FUTURE shells
 *  only. Seen on the first real run: the process that has just installed the tool cannot
 *  find it by name. */
function wingetPackageCandidates(localAppData) {
  const packages = join(localAppData, "Microsoft", "WinGet", "Packages");
  try {
    return readdirSync(packages).filter((name) => name.startsWith("AgileBits.1Password.CLI_")).map((name) => join(packages, name, OP_EXE));
  } catch {
    return [];
  }
}

function resolveCli() {
  if (OP) return OP;
  const localAppData = process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local");
  const candidates = IS_WIN
    ? [
        join(localAppData, "Microsoft", "WinGet", "Links", OP_EXE),
        ...wingetPackageCandidates(localAppData),
        join(process.env.ProgramFiles ?? "C:/Program Files", "1Password CLI", OP_EXE),
      ]
    : ["/opt/homebrew/bin/op", "/usr/local/bin/op", "/usr/bin/op"];
  for (const cand of candidates) {
    if (existsSync(cand)) {
      OP = { command: cand, prefix: [] };
      return OP;
    }
  }
  // Last resort: the PATH. A program found there is run by its full path, without a shell, so
  // that a time limit ends op itself (run-limited.mjs).
  OP = { command: resolveOnPath("op") ?? "op", prefix: [] };
  return OP;
}

const needsShell = (cli) => !cli.standIn && takesShell(cli.command);

/** Variables that would silently send the CLI somewhere else than the person's own
 *  account: another identity (a service account, a Connect server), or items the person
 *  has archived. The personal side always answers for the person who signed in. */
const FOREIGN = ["OP_SERVICE_ACCOUNT_TOKEN", "OP_CONNECT_HOST", "OP_CONNECT_TOKEN", "OP_INCLUDE_ARCHIVE"];

/** The environment of every call: the account, the way to be signed in, the session. */
function environment(extra) {
  const { account, auth } = config();
  const env = { ...process.env, ...(extra ?? {}) };
  for (const name of FOREIGN) delete env[name];
  if (account) env.OP_ACCOUNT = account;
  if (auth === "session") {
    // Without this, a machine whose desktop application integrates the CLI never hands
    // back a token: `op signin` would authorise through the application instead.
    env.OP_BIOMETRIC_UNLOCK_ENABLED = "false";
    const session = readSessionFile();
    if (session) env[session.name] = session.token;
  }
  return env;
}

export function cliRuns() {
  const cli = resolveCli();
  const r = spawnSync(cli.command, [...cli.prefix, "--version"], { encoding: "utf8", shell: needsShell(cli), windowsHide: true });
  return r.status === 0;
}

/** Non-interactive run. `--format json` is added by the callers that parse.
 *  @returns {{status: number|null, stdout: string, stderr: string}} */
export function runOp(args, { input, timeoutMs = 20000 } = {}) {
  const cli = resolveCli();
  // Through run-limited.mjs: past its limit, op is ended with whatever it started.
  const res = runLimited(cli.command, [...cli.prefix, ...args], { env: environment(), input, timeoutMs, shell: needsShell(cli) });
  return {
    status: res.status,
    stdout: (res.stdout || "").toString(),
    stderr: (res.stderr || "").toString(),
  };
}

/** Interactive run, inside the window the person types in. With `capture`, the person
 *  still answers the CLI's own prompts (it asks on the console), and what the CLI prints
 *  on stdout comes back to the caller: that is how a session token is received without
 *  ever being shown. */
export function runOpInteractive(args, { capture = false } = {}) {
  const cli = resolveCli();
  return spawnSync(cli.command, [...cli.prefix, ...args], {
    encoding: "utf8",
    env: environment(),
    stdio: capture ? ["inherit", "pipe", "inherit"] : "inherit",
    shell: needsShell(cli),
    windowsHide: true,
  });
}

/** True if a failed result says the CLI is not (or no longer) signed in. */
export function isAuthFailure(res) {
  const s = ((res.stderr || "") + (res.stdout || "")).toLowerCase();
  return /not (currently )?signed in|sign in|signin|session expired|session token|authorization|unauthorized|authenticat/.test(s);
}
