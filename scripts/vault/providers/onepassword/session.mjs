// session.mjs - The session token of the 1Password CLI ("session" way of being signed in).
//
// `op signin` prints the name of an environment variable (OP_SESSION_<account>) and the
// token to put in it. The window that signs in writes both to ~/.hypervibe/op-session, and
// every non-interactive call puts them back in the environment of the CLI. The file lives
// outside the plugin folder so it survives plugin updates. 1Password ends a session after
// 30 minutes without use: the file cannot know that, so the only authoritative signal
// stays the CLI itself (`op whoami`, in index.mjs).

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

let SESSION_FILE = join(homedir(), ".hypervibe", "op-session");

/** Recettes only: keep the session in a temporary folder. In-process. */
export function useSessionFileForRecette(file) {
  SESSION_FILE = file ?? join(homedir(), ".hypervibe", "op-session");
}

/** { name, token } or null when there is no usable file. */
export function readSessionFile() {
  if (!existsSync(SESSION_FILE)) return null;
  try {
    const { name, token } = JSON.parse(readFileSync(SESSION_FILE, "utf8"));
    if (typeof name === "string" && /^OP_SESSION_[A-Za-z0-9_]+$/.test(name) && typeof token === "string" && token) return { name, token };
  } catch {
    // An unreadable file is no session.
  }
  return null;
}

export function writeSessionFile(name, token) {
  if (!existsSync(dirname(SESSION_FILE))) mkdirSync(dirname(SESSION_FILE), { recursive: true });
  writeFileSync(SESSION_FILE, JSON.stringify({ name, token, at: Math.floor(Date.now() / 1000) }), { encoding: "utf8", mode: 0o600 });
}

export function forgetSessionFile() {
  rmSync(SESSION_FILE, { force: true });
}

/** What `op signin` prints, whatever the shell it believes it is in:
 *    export OP_SESSION_abc="token"        (sh, bash, zsh)
 *    $Env:OP_SESSION_abc = "token"        (PowerShell)
 *    set -x OP_SESSION_abc "token"        (fish)
 *    set OP_SESSION_abc=token             (a shell that does not quote)
 *  Returns { name, token } or null. */
export function parseSignin(stdout) {
  const m = /(OP_SESSION_[A-Za-z0-9_]+)\s*=?\s*(?:"([^"]+)"|'([^']+)'|([^\s"';]+))/.exec(stdout || "");
  return m ? { name: m[1], token: m[2] ?? m[3] ?? m[4] } : null;
}
