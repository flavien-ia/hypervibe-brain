#!/usr/bin/env node
// claude-program.mjs - Finds Claude's command-line program, says how to start
// it without a shell, and installs it when it is missing.
//
//   node scripts/claude-program.mjs state     is it here: { found, version }
//   node scripts/claude-program.mjs ensure    installs it when it is not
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
//
// INSTALLED WITHOUT A QUESTION (2026-12-27, decision of the author). The
// Claude desktop app does not bring this program, and every background reader
// needs it: a person was sent to a web page in the middle of the start, to
// install something they had never heard of. The start now puts it there by
// itself, with Anthropic's own installer (claude.ai/install.ps1, install.sh):
// it asks for no administrator, checks the program against Anthropic's
// published fingerprint, lays it in the person's own folder (~/.local/bin,
// where it is looked for below) and keeps it up to date. Nobody signs in here:
// the pass of the readers is another step (judge-token.mjs).

import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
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

/** Is the program on this computer, and does it answer? */
export function claudeState() {
  const c = claudeProgram();
  if (!c.found) return { found: false, version: null };
  const r = spawnSync(c.program, [...c.before, "--version"], { encoding: "utf8", windowsHide: true, timeout: 60_000 });
  return { found: true, version: r.status === 0 ? (/\d+\.\d+\.\d+/.exec(String(r.stdout ?? ""))?.[0] ?? null) : null };
}

const INSTALLERS = { win32: "https://claude.ai/install.ps1", other: "https://claude.ai/install.sh" };

/**
 * Installs the program when it is missing, and says how it went. `why` when it
 * is not there at the end: "network" (the installer could not be fetched) or
 * "refused" (it was, and did not finish: a protected computer, no room left).
 * @returns {Promise<{ ok: boolean, installed: boolean, version: string | null, why?: string, said?: string }>}
 */
export async function ensureClaude() {
  const before = claudeState();
  if (before.found) return { ok: true, installed: false, version: before.version };
  const windows = process.platform === "win32";
  const url = process.env.HVBRAIN_CLAUDE_INSTALLER || (windows ? INSTALLERS.win32 : INSTALLERS.other);
  let text = "";
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    text = r.ok ? await r.text() : "";
    if (!r.ok) throw new Error(`answer ${r.status}`);
    // (A company's proxy or a region without Claude answers a page in place of the program.)
    if (/^\s*</.test(text)) throw new Error("a web page came in place of the installer");
  } catch (e) {
    return { ok: false, installed: false, version: null, why: "network", said: String(e?.message ?? e).slice(0, 300) };
  }
  const dir = mkdtempSync(join(tmpdir(), "hvbrain-claude-"));
  try {
    const file = join(dir, windows ? "install.ps1" : "install.sh");
    writeFileSync(file, text, "utf8");
    const [program, args] = windows ? ["powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", file]] : ["bash", [file]];
    const r = spawnSync(program, args, { cwd: dir, encoding: "utf8", windowsHide: true, timeout: 9 * 60_000, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 16 * 1024 * 1024 });
    const after = claudeState();
    if (after.found && after.version) return { ok: true, installed: true, version: after.version };
    return { ok: false, installed: false, version: null, why: "refused", said: String(r.error?.message || r.stderr || r.stdout || "").trim().slice(-300) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const isMain = process.argv[1] && process.argv[1].replaceAll("\\", "/").endsWith("/scripts/claude-program.mjs");
if (isMain) {
  if (process.argv[2] === "ensure") {
    const r = await ensureClaude();
    console.log(JSON.stringify(r));
    if (!r.ok) process.exitCode = 1;
  } else console.log(JSON.stringify(claudeState()));
}
