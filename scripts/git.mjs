// git.mjs - The few git gestures the brain makes by itself.
//
// Two rules, both learned the hard way on a brain shared by several Claude
// sessions:
//  - commit ONLY the files this script is about (`git commit --only`): another
//    session may have staged its own work in the same repository;
//  - never `git add -A`, never `git add .`, never a stash, never a pull with
//    autostash (it unstages what other sessions staged).

import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { ROOT, config } from "./lib.mjs";

// `raw`: keep the output as is. `git status --porcelain` starts with a space
// when the first file is modified but not staged: trimmed, its path shifts.
// `literal`: the paths given are names, not patterns (a note's file named with
// a "[" or a "*" made git refuse the whole commit). The output may be long (a
// status of thousands of files): Node's own limit of 1 MB cut it in the middle
// of a path (2026-11-21).
export function git(args, { timeout = 60_000, raw = false, literal = false, env = {} } = {}) {
  const out = execFileSync("git", args, {
    cwd: ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout,
    windowsHide: true,
    maxBuffer: 256 * 1024 * 1024,
    // (Its messages in English: they are read here, to tell a network that is away from a refusal.)
    env: { ...process.env, LANGUAGE: "en", GIT_TERMINAL_PROMPT: "0", ...(literal ? { GIT_LITERAL_PATHSPECS: "1" } : {}), ...env },
  });
  return raw ? out : out.trim();
}

export function tryGit(args, o) {
  try {
    return { ok: true, out: git(args, o) };
  } catch (e) {
    return { ok: false, out: String(e.stdout ?? ""), err: `${String(e.stderr ?? "")} ${e.message}`.trim(), code: e.code };
  }
}

/**
 * Is the brain's folder a git repository: "yes", "no", or "failed" when git
 * itself could not answer (not on the PATH of a scheduled task, a folder git
 * refuses to trust, a damaged repository). A git that fails was taken for "not
 * a repository" (2026-11-21): the save said "nothing to save" and ended well,
 * evening after evening, while nothing was saved.
 * @returns {{ state: "yes" | "no" | "failed", error?: string }}
 */
export function repoState() {
  const r = tryGit(["rev-parse", "--is-inside-work-tree"]);
  if (r.ok) return { state: "yes" };
  // Read from the disk, not from git's words (they follow the computer's
  // language): no .git here nor above, it is simply not a repository.
  let there = false;
  for (let dir = ROOT; ; dir = dirname(dir)) {
    if (existsSync(join(dir, ".git"))) there = true;
    if (there || dirname(dir) === dir) break;
  }
  if (!there) return { state: "no" };
  const line = r.code === "ENOENT" ? "git was not found on this computer's PATH" : (r.err.split("\n").map((l) => l.trim()).find((l) => /^(fatal|error)/i.test(l)) ?? r.err.split("\n")[0] ?? "");
  return { state: "failed", error: line.slice(0, 240) };
}
export const isRepo = () => repoState().state === "yes";
export const hasRemote = () => Boolean(tryGit(["remote"]).out);

/** The paths whose change is staged (filter "D": the removals alone). @param {string} [filter] @returns {Set<string>} */
const stagedPaths = (filter) => {
  const r = tryGit(["diff", "--cached", "--name-only", "--no-renames", "-z", ...(filter ? [`--diff-filter=${filter}`] : [])], { raw: true });
  return new Set(r.ok ? r.out.split("\0").filter(Boolean) : []);
};
const onDisk = (path) => {
  try {
    lstatSync(join(ROOT, path));
    return true;
  } catch {
    return false;
  }
};

/**
 * Commits exactly these paths (added first), with this message.
 *
 * A COMMIT THAT FAILED MUST NOT STOP THE NEXT ONE (2026-12-24). A commit hook
 * refused a save: what it had added stayed staged, three removals among it, and
 * every save after that failed on "pathspec did not match any files", even with
 * the refused notes put right: git does not add a file that is neither on the
 * disk nor in its index. So a removal already staged is not added again, a file
 * that git never kept and that is gone is nothing to commit, and a commit that
 * fails takes out of the index what it had put there (never what was staged
 * before it: that is another session's).
 */
export function commitPaths(paths, message) {
  if (!paths.length) return { ok: true, committed: 0 };
  const list = join(tmpdir(), `brain-${process.pid}-${Date.now()}.txt`);
  const named = [`--pathspec-from-file=${list}`, "--pathspec-file-nul"];
  const write = (some) => writeFileSync(list, some.join("\0"), "utf8");
  const slashed = (p) => p.replace(/\\/g, "/");
  const gone = new Set(paths.filter((p) => !onDisk(p)));
  const before = stagedPaths();
  const back = (err) => {
    const mine = paths.filter((p) => !before.has(slashed(p)));
    if (mine.length) {
      write(mine);
      tryGit(["reset", "-q", ...named], { literal: true });
    }
    // (Git's warnings on line endings, one per file, come before the reason and hid it.)
    const why = err.split("\n").filter((l) => !/^warning: /.test(l)).join("\n").trim();
    return { ok: false, err: why || err };
  };
  try {
    const removed = gone.size ? stagedPaths("D") : new Set();
    const toAdd = paths.filter((p) => !gone.has(p) || !removed.has(slashed(p)));
    if (toAdd.length) {
      write(toAdd);
      const add = tryGit(["add", ...named], { literal: true });
      if (!add.ok) return back(add.err);
    }
    const removals = gone.size ? stagedPaths("D") : new Set();
    const toCommit = paths.filter((p) => !gone.has(p) || removals.has(slashed(p)));
    if (!toCommit.length) return { ok: true, committed: 0 };
    write(toCommit);
    const c = tryGit(["commit", "-q", "-m", message, "--only", ...named], { timeout: 180_000, literal: true });
    return c.ok ? { ok: true, committed: toCommit.length } : back(c.err);
  } finally {
    try {
      unlinkSync(list);
    } catch {
      // temporary file
    }
  }
}

const REFUSED = /returned error: 40[134]|authentication failed|could not read (?:username|password)|permission (?:to .* )?denied|repository .*not found|repository not found|invalid username or/i;
const OFFLINE = /could not resolve host|unable to access|failed to connect|timed out|network is unreachable|could not read from remote|early EOF|hung up/i;
/**
 * What an online copy that did not answer means (2026-12-22): "refused" when
 * the account or the address is not accepted (it will not cure itself: the
 * person must sign in again), "offline" when the network is away (the next
 * time will do), "other" else. A refusal was taken for an absent network: git
 * says "unable to access" for both.
 * @param {string} err what git said
 * @returns {"refused" | "offline" | "other"}
 */
export const remoteProblem = (err) => (REFUSED.test(String(err)) ? "refused" : OFFLINE.test(String(err)) ? "offline" : "other");

/**
 * Pushes when the person agreed to it (autoPush in brain.json) and a
 * remote exists. A failure is reported, never fatal: the commit is safe
 * locally and the next push carries it.
 */
export function pushIfAgreed() {
  let agreed = false;
  try {
    agreed = config().autoPush === true;
  } catch {
    // no config: no push
  }
  if (!agreed || !hasRemote()) return { pushed: false, reason: agreed ? "no remote" : "automatic push not enabled" };
  const p = tryGit(["push", "--quiet"], { timeout: 120_000 });
  if (p.ok) return { pushed: true };
  // (The line that says why, not git's hints nor its first remark.)
  const lines = p.err.split("\n").map((l) => l.trim()).filter((l) => l && !/^(hint|warning):/.test(l));
  return { pushed: false, failed: remoteProblem(p.err), reason: (lines.find((l) => /^(fatal|error|remote):/i.test(l)) ?? lines[0] ?? "").slice(0, 200) };
}
