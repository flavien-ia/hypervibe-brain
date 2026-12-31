// cli.mjs - Finding and running the Bitwarden CLI (`bw`).
//
// `bw` is resolved by PROBING ABSOLUTE LOCATIONS FIRST, then PATH. This must be
// PATH-independent: the launched terminal window (and Claude's tool shell) often
// do NOT have ~/.hypervibe/bin on PATH, and on Windows a missing `bw` returns a
// non-zero STATUS (not ENOENT, because shell:true), so an ENOENT-based fallback
// never fires. The old approach therefore got EMPTY `bw status` output, parsed
// as {}, and looped on "Not logged in" even when the user WAS logged in (bug
// confirmed 2026-05-31). We pick the first absolute bw that exists, including
// the platform-correct extension (bw.exe on Windows), and only fall back to the
// bare name on PATH.

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir, platform } from "node:os";
import { join } from "node:path";
import { bwAnswers, useBwHome } from "./bw-home.mjs";
import { needsShell as takesShell, resolveOnPath, runLimited } from "../../run-limited.mjs";

export const IS_WIN = platform() === "win32";
const BW_EXE = IS_WIN ? "bw.exe" : "bw";

/** Where the module installs the CLI when it has to. */
export const BIN_DIR = join(homedir(), ".hypervibe", "bin");

let BW = null; // { command, prefix } once resolved

/** Recettes only: point the module at a stand-in CLI (a Node script replaying
 *  recorded answers). Called in-process by the conformance suite, never read
 *  from the environment: nothing outside this process can redirect the vault. */
export function useCliForRecette(command, prefix = []) {
  BW = command ? { command, prefix, standIn: true } : null;
}

/** Forget the resolved binary (right after an installation). */
export function forgetCli() {
  BW = null;
}

/** Whether a recette's stand-in plays the CLI in this process: what a recette plays then never
 *  reaches the machine's own scheduler (session.mjs, scheduleLock). */
export const cliIsStandIn = () => Boolean(BW?.standIn);

function resolveCli() {
  if (BW) return BW;
  const candidates = [
    join(BIN_DIR, BW_EXE),
    join(homedir(), "bin", BW_EXE),
    "/opt/homebrew/bin/bw",
    "/usr/local/bin/bw",
  ];
  for (const cand of candidates) {
    if (existsSync(cand)) {
      BW = { command: cand, prefix: [] };
      return BW;
    }
  }
  // Last resort: the PATH. A program found there is run by its full path, without a shell, so
  // that a time limit ends bw itself (run-limited.mjs); only a script (the `bw.cmd` that npm
  // installs) or a name found nowhere keeps the bare name, and the shell that goes with it.
  BW = { command: resolveOnPath("bw") ?? "bw", prefix: [] };
  return BW;
}

/** shell:true is only needed when invoking the bare name on Windows; an
 *  absolute path runs fine without a shell (and avoids the shell-args
 *  deprecation warning). Never for a recette's stand-in (node and a script). */
const needsShell = (cli) => !cli.standIn && takesShell(cli.command);

/** True when the resolved CLI actually runs: its version asked through the plugin's folder
 *  (bw-home.mjs), never bw's own, which the question alone would write. */
export function cliRuns() {
  const cli = resolveCli();
  return bwAnswers(cli.command, { prefix: cli.prefix, folder: !cli.standIn });
}

/**
 * Non-interactive run, for every read and write a script does.
 * BW_NOINTERACTION guarantees bw never blocks on a prompt (a stale token would
 * otherwise make some commands ask for the master password and hang a non-TTY
 * caller). The timeout is a final safety net: no status or READ call should
 * ever hang the caller. WRITE paths pass a larger budget: each bw invocation
 * can take 7-14 s on a slow machine (measured on a bench VM; an antivirus or a
 * cold Node does the same on real laptops), and killing a create mid-flight
 * surfaces as a generic failure with the key left unstored.
 * @returns {{status: number|null, stdout: string, stderr: string}}
 */
export function runBw(args, sessionToken, input, { timeoutMs = 20000 } = {}) {
  // On Windows every bw uses ONE sign-in folder, outside the AppData that Claude Desktop's
  // package virtualises (bw-home.mjs). Never for a recette's stand-in: taking over the
  // machine's real sign-in is not a recette's business.
  if (!BW?.standIn) useBwHome();
  const env = { ...process.env, BW_NOINTERACTION: "true" };
  if (sessionToken) env.BW_SESSION = sessionToken;
  const cli = resolveCli();
  // Through run-limited.mjs: past its limit, bw is ended with whatever it started. Through a
  // shell (the bare name on Windows), spawnSync alone ended the shell and left bw running.
  const res = runLimited(cli.command, [...cli.prefix, ...args], { env, input, timeoutMs, shell: needsShell(cli) });
  return {
    status: res.status,
    stdout: (res.stdout || "").toString(),
    stderr: (res.stderr || "").toString(),
  };
}

/**
 * Interactive run, inside the window the person types in: no BW_NOINTERACTION,
 * no timeout, and `inherit` keeps stdin live so bw can ask for a 2FA code.
 * `extraEnv` carries a password to bw through the environment, never through
 * the argument list.
 */
export function runBwInteractive(args, { input, session, inherit, extraEnv } = {}) {
  if (!BW?.standIn) useBwHome();
  const env = { ...process.env, ...(extraEnv ?? {}) };
  if (session) env.BW_SESSION = session;
  const cli = resolveCli();
  return spawnSync(cli.command, [...cli.prefix, ...args], {
    encoding: "utf8",
    env,
    input,
    stdio: inherit ? "inherit" : ["pipe", "pipe", "pipe"],
    shell: needsShell(cli),
    windowsHide: true,
  });
}

/** True if a failed bw result says the session is not accepted (locked, or
 *  sign-in needed again). The wording is not stable across bw versions: callers
 *  that can afford it confirm with `unlock --check`. */
export function isAuthFailure(res) {
  const s = ((res.stderr || "") + (res.stdout || "")).toLowerCase();
  return /master password|not logged in|vault is locked|mac failed|invalid|unauthorized|session key/.test(s);
}
