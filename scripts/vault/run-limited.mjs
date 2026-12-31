// run-limited.mjs - A tool run with a time limit, which leaves nothing running once the limit passes.
//
// spawnSync's `timeout` ends the process it started, and only that one. On Windows a tool called
// by its bare name goes through a shell: at the limit the shell was ended, and the tool it had
// started went on alone, its output closed, with nobody left to end it. Seen on 31/12/2026 in the
// Hypervibe Code harness (a tool left that way took seven cores and 4 GB), and read here the same
// day in the vault's own calls: a vault's tool called by its bare name.
//
// Two answers, the lighter first:
//   1. NO SHELL when the tool is a program. A bare name is looked for on the PATH here
//      (resolveOnPath), and a program found (.exe, .com) is run by its full path, without a
//      shell: the limit then ends the tool itself. No process more than before.
//   2. A WATCHER when a shell cannot be avoided (a .cmd or .bat, as a tool that npm installs,
//      or a name found nowhere): run-limited-watch.mjs starts the command, ends its whole tree
//      at the limit or when this script is gone, and hands back what spawnSync would have said.
//
// The limits themselves are the callers', unchanged: nothing is ended earlier than before.
// Secrets travel as before, on the standard input and in the environment, which the watcher
// inherits; its own arguments carry the command, its arguments, the limit and this process's
// number, never a value, and it writes no journal.
//
// The vault's module stands alone: this is its own copy of the principle of the harness's
// scripts/_spawn.mjs, which it cannot import.

import { spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { delimiter, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";

const WATCH = fileURLToPath(new URL("./run-limited-watch.mjs", import.meta.url));
/** How long the watcher itself is waited for past the command's own limit: only if it no longer
 *  answers. */
const WATCHER_GRACE_MS = 30000;

/** Whether a path is a program Windows runs without a shell. */
const isProgram = (file) => /\.(exe|com)$/i.test(file);

/**
 * The full path of a program of that bare name on the PATH, or null: only a program (.exe, .com),
 * never a script a shell has to run. Windows only: elsewhere a bare name needs no shell.
 * `env`, `os`, `isFile`: recettes only.
 */
export function resolveOnPath(name, { env = process.env, os = process.platform, isFile = defaultIsFile } = {}) {
  if (os !== "win32" || !name || isAbsolute(name) || /[\\/]/.test(name)) return null;
  const path = env.PATH ?? env.Path ?? env.path ?? "";
  const names = /\.[A-Za-z0-9]+$/.test(name) ? [name] : [`${name}.exe`, `${name}.com`];
  for (const dir of path.split(delimiter).map((d) => d.trim().replace(/^"|"$/g, "")).filter(Boolean)) {
    for (const n of names) {
      const full = join(dir, n);
      if (isProgram(full) && isFile(full)) return full;
    }
  }
  return null;
}

function defaultIsFile(file) {
  try {
    return existsSync(file) && statSync(file).isFile();
  } catch {
    return false;
  }
}

/** Whether running that command takes a shell: on Windows, a bare name or a script (.cmd, .bat).
 *  A full path to a program never does. `os`: recettes only. */
export function needsShell(command, { os = process.platform } = {}) {
  if (os !== "win32") return false;
  return !isAbsolute(command) || /\.(cmd|bat)$/i.test(command);
}

/**
 * spawnSync with a time limit that leaves nothing running. The same answer as spawnSync:
 * {status, stdout, stderr, signal, error}; at the limit, `status` is null and `error.code` is
 * "ETIMEDOUT", as before.
 * @param {string} command  a full path, or a bare name
 * @param {string[]} args   never a secret: they are read in the list of the machine's processes
 * @param {{env?: object, input?: string, timeoutMs: number, shell?: boolean, encoding?: string}} options
 *   `shell`: what needsShell says, unless the caller knows better (a recette).
 */
export function runLimited(command, args, { env = process.env, input, timeoutMs, shell = needsShell(command), encoding = "utf8" } = {}) {
  if (!shell) {
    // No shell: the limit ends the tool itself.
    return spawnSync(command, args, { encoding, env, input, shell: false, windowsHide: true, timeout: timeoutMs });
  }
  const order = JSON.stringify({ file: command, args, timeout: timeoutMs, parent: process.pid });
  const r = spawnSync(process.execPath, ["--no-deprecation", WATCH, order], {
    encoding, env, input, shell: false, windowsHide: true,
    stdio: ["pipe", "pipe", "pipe", "pipe"], // 3: what the watcher says of the run
    timeout: timeoutMs + WATCHER_GRACE_MS,
    detached: true, // it outlives this script for the second it takes to end the command's tree
    maxBuffer: 64 * 1024 * 1024,
  });
  let said = {};
  try {
    said = JSON.parse(String(r.output?.[3] ?? "") || "{}");
  } catch {
    // Nothing said: the answer is the exit code.
  }
  const out = { status: r.status, stdout: r.stdout, stderr: r.stderr, signal: r.signal, error: r.error };
  const code = said.timedOut ? "ETIMEDOUT" : said.error;
  if (code) out.error = Object.assign(new Error(said.message ?? `${command} did not answer in ${timeoutMs} ms`), { code });
  if (said.timedOut) out.signal = "SIGTERM";
  else if (said.signal) out.signal = said.signal;
  if (code || said.signal || said.abandoned) out.status = null;
  return out;
}
