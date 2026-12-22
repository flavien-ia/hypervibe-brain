// claude-program.mjs - Finds Claude's command-line program, and says how to
// start it without a shell.
//
// WHY (2026-12-22). The background readers started "claude" by its bare name,
// and two ordinary installations were never found:
//   - macOS and Linux: Anthropic's own installer puts it in ~/.local/bin, a
//     folder the person's shell knows and the system's scheduler does not. A
//     check made in the conversation answered "it works", and every reading in
//     the background failed;
//   - Windows, installed by npm or pnpm: what they lay on the PATH is a
//     claude.cmd, which Node does not start without a shell. The shell is not
//     wanted here (the rules handed to Claude would be read by it), so the
//     program the .cmd names is started directly.
//
// Looked for on the PATH first, then in the folders the usual installations
// use. HVBRAIN_CLAUDE (the test bench) puts another program in its place.

import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, extname, join } from "node:path";

const isFile = (p) => {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
};
const SCRIPT = /\.[cm]?js$/i;

/** The folders the usual installations put `claude` in, the PATH aside. @param {string} home @param {string} os @param {Record<string, string | undefined>} env */
export function usualFolders(home, os, env = process.env) {
  const own = [join(home, ".local", "bin"), join(home, ".claude", "local"), dirname(process.execPath)];
  if (os === "win32") return [...own, join(env.APPDATA || join(home, "AppData", "Roaming"), "npm"), join(env.LOCALAPPDATA || join(home, "AppData", "Local"), "pnpm")];
  return [...own, "/opt/homebrew/bin", "/usr/local/bin", join(home, ".npm-global", "bin"), join(home, ".volta", "bin"), join(home, ".bun", "bin"), join(home, "Library", "pnpm"), join(home, ".local", "share", "pnpm")];
}

/**
 * What a .cmd laid by npm or pnpm starts: the last file it names beside itself
 * (a script, or a program), Node's own aside. Null when it cannot be told.
 * @param {string} cmd
 */
export function behindCmd(cmd) {
  let text = "";
  try {
    text = readFileSync(cmd, "utf8");
  } catch {
    return null;
  }
  const named = [...text.matchAll(/%~?dp0%?[\\/]([^"%\r\n]+?\.(?:[cm]?js|exe))(?=["\s]|$)/gi)].map((m) => m[1]).filter((p) => !/(^|[\\/])node\.exe$/i.test(p));
  for (const rel of named.reverse()) {
    const file = join(dirname(cmd), ...rel.split(/[\\/]+/));
    if (isFile(file)) return file;
  }
  return null;
}

/**
 * The program to start and what goes before its own arguments. When nothing is
 * found, the bare name: starting it fails with ENOENT, which the callers read
 * as "Claude is not on this computer".
 * @param {{ home?: string, os?: string, env?: Record<string, string | undefined> }} [o] the tests' own
 * @returns {{ program: string, before: string[], found: boolean }}
 */
export function claudeProgram({ home = process.env.HVBRAIN_HOME || homedir(), os = process.platform, env = process.env } = {}) {
  /** @param {string} file */
  const start = (file) => (SCRIPT.test(file) ? { program: process.execPath, before: [file], found: true } : { program: file, before: [], found: true });
  if (env.HVBRAIN_CLAUDE) return start(env.HVBRAIN_CLAUDE);
  const path = env.PATH ?? env.Path ?? "";
  const folders = [...new Set([...path.split(delimiter).map((d) => d.replace(/^"|"$/g, "")).filter(Boolean), ...usualFolders(home, os, env)])];
  for (const dir of folders) {
    for (const name of os === "win32" ? ["claude.exe", "claude.cmd"] : ["claude"]) {
      const file = join(dir, name);
      if (!existsSync(file) || !isFile(file)) continue;
      if (extname(file).toLowerCase() !== ".cmd") return { program: file, before: [], found: true };
      const behind = behindCmd(file);
      if (behind) return start(behind);
    }
  }
  return { program: "claude", before: [], found: false };
}
