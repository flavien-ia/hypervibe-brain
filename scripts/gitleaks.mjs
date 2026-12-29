// gitleaks.mjs - What Gitleaks refuses, by file and by line (2026-12-29).
//
// Many computers run Gitleaks before every commit, of any repository: a hook
// that looks for keys and passwords (Hypervibe Code installs one). It refuses
// the commit as a whole, and only says how many it found: a made-up key in the
// documentation of a skill, or a title in the journal that looks like one,
// and the whole evening save stayed on the computer, with no file named.
//
// So the save asks it again, for a report this time: the files it names stay
// out, the rest is saved (save.mjs). Nothing goes round it: what it refuses
// does not leave until the person says that the line holds no secret, and that
// word is written where Gitleaks itself reads it (.gitleaksignore, one line
// for one finding: another line of the same file is still refused).

import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { HOME, ROOT, writeFileAtomic } from "./lib.mjs";
import { tryGit } from "./git.mjs";

/** @typedef {{ path: string, line: number, kind: string, fingerprint: string }} Leak */

const isFile = (p) => {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
};

/** Whether a refused commit was refused by Gitleaks for something it found. @param {string} err */
export const refusedByGitleaks = (err) => /leaks found: [1-9]|\[gitleaks\].*secret was detected/i.test(String(err));

/** The hook that runs before a commit of the brain, as a text; "" without one. */
function hookText() {
  const r = tryGit(["rev-parse", "--git-path", "hooks/pre-commit"]);
  try {
    return r.ok ? readFileSync(resolve(ROOT, r.out), "utf8") : "";
  } catch {
    return "";
  }
}

/** The program the hook itself runs, else the one of this computer; null when there is none. HVBRAIN_GITLEAKS (the tests) puts another in its place. */
function program(hook) {
  const given = process.env.HVBRAIN_GITLEAKS;
  if (given) return /\.[cm]?js$/i.test(given) ? { file: process.execPath, before: [given] } : { file: given, before: [] };
  const windows = process.platform === "win32";
  const name = windows ? "gitleaks.exe" : "gitleaks";
  // (The hook writes its path as a shell of Windows does: /c/Users/...)
  const named = /^GITLEAKS="([^"$]+)"/m.exec(hook)?.[1].replace(/^\/([a-z])\//i, (all, d) => (windows ? `${d.toUpperCase()}:/` : all));
  const folders = [...(process.env.PATH ?? process.env.Path ?? "").split(delimiter), join(HOME, ".hypervibe", "bin"), join(HOME, ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin"].filter(Boolean);
  const file = [named, ...folders.map((d) => join(d, name))].find((f) => f && isFile(f));
  return file ? { file, before: [] } : null;
}

/**
 * What Gitleaks finds in the change of these files, as its hook reads it.
 * Asked on an index of its own: the one of the brain, where another session
 * may have prepared its work, is not touched.
 * @param {string[]} paths
 * @returns {Leak[] | null} null when it could not be asked (nobody guesses then)
 */
export function gitleaksFinds(paths) {
  const hook = hookText();
  if (!/gitleaks/i.test(hook)) return null;
  const tool = program(hook);
  if (!tool || !paths.length) return null;
  const dir = mkdtempSync(join(tmpdir(), "brain-gitleaks-"));
  try {
    const env = { GIT_INDEX_FILE: join(dir, "index") };
    const list = join(dir, "paths");
    writeFileSync(list, paths.filter((p) => existsSync(join(ROOT, p))).join("\0"), "utf8");
    if (tryGit(["rev-parse", "--verify", "-q", "HEAD"]).ok && !tryGit(["read-tree", "HEAD"], { env }).ok) return null;
    if (!tryGit(["add", `--pathspec-from-file=${list}`, "--pathspec-file-nul"], { env, literal: true, timeout: 180_000 }).ok) return null;
    const report = join(dir, "report.json");
    const own = join(HOME, ".gitleaks.toml");
    const args = ["git", "--staged", "--redact", "--no-banner", "--report-format", "json", "--report-path", report];
    if (hook.includes(".gitleaks.toml") && isFile(own)) args.push(`--config=${own}`);
    spawnSync(tool.file, [...tool.before, ...args], { cwd: ROOT, env: { ...process.env, ...env }, encoding: "utf8", windowsHide: true, timeout: 180_000 });
    const found = JSON.parse(readFileSync(report, "utf8"));
    // (Never its "Match" nor its "Secret", even hidden by --redact: a file, a line, a kind.)
    return (Array.isArray(found) ? found : []).map((f) => ({ path: String(f.File).replace(/\\/g, "/"), line: Number(f.StartLine) || 0, kind: String(f.RuleID), fingerprint: String(f.Fingerprint) }));
  } catch {
    return null;
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

/** The findings, file by file, in the words of the save: Map path -> "generic-api-key, line 3". @param {Leak[]} leaks */
export function leaksByFile(leaks) {
  const out = new Map();
  for (const l of leaks) out.set(l.path, [...new Set([...(out.get(l.path) ?? []), `${l.kind}, line ${l.line}`])]);
  return new Map([...out].map(([p, all]) => [p, `${all.slice(0, 4).join("; ")}${all.length > 4 ? `, and ${all.length - 4} more` : ""}`]));
}

/** The person says these lines hold no secret: written where Gitleaks reads it. @param {Leak[]} leaks */
export function allowLeaks(leaks) {
  const file = join(ROOT, ".gitleaksignore");
  const before = existsSync(file) ? readFileSync(file, "utf8") : "# Lines Gitleaks took for a secret, and the person said hold none (file:rule:line).\n";
  const known = new Set(before.split(/\r?\n/));
  const more = [...new Set(leaks.map((l) => l.fingerprint))].filter((f) => f && !known.has(f));
  if (more.length) writeFileAtomic(file, `${before.replace(/\n*$/, "\n")}${more.join("\n")}\n`);
  return more.length;
}
