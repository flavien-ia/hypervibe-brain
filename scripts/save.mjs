#!/usr/bin/env node
// save.mjs - Commits what is AT REST in the brain, and pushes if agreed.
//
// "At rest": new notes, deleted notes, and modified notes that have not moved
// for 30 minutes. A note edited a minute ago may be half written by a session
// still at work: it waits for the next save.
//
// THE WHOLE BRAIN (2026-12-04): everything the brain's .gitignore lets through
// goes with it, the executive floor included (the person's skills, guards,
// instructions, scripts), which no save took before. Never: what lib.mjs names
// (NEVER_SAVED: secrets files, the index, what never leaves the computer), a
// file too large for a host, and a file whose change seems to add a secret
// (save-secrets.mjs): that one stays out, is said by its line and its kind,
// and the save ends in failure so that the evening's alert tells the person.
//
//   node scripts/save.mjs [--now] [--no-push]    (--now: ignore the 30-minute rest)
//
// On a computer that is not the runner, what the runner computes (vectors,
// directory, reviews, the state of the sources) is never committed here.
// When the synchronisation of two computers is on, it is the one that pushes.

import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { ROOT, SAVE_MAX_BYTES, computerName, config, isDerived, isKeptFromPlatform, isOwned, isRunner, neverSaved, readVault, readWritten, requireBrain, setWritten, textProblem, userConfig, validate } from "./lib.mjs";
import { adoptNewSkills } from "./executive.mjs";
import { refresh as refreshInstructions } from "./instructions.mjs";
import { copyAll } from "./platform-keep.mjs";
import { sayHeld, suspects } from "./save-secrets.mjs";
import { gitleaksFinds, leaksByFile, refusedByGitleaks } from "./gitleaks.mjs";

requireBrain();
import { commitPaths, pushIfAgreed, repoState, tryGit } from "./git.mjs";
import { foldEvents, foldJournal, foldedPaths, logEvent, pendingEvents, readEvents } from "./journal.mjs";
import { writeSourcesZone } from "./sources-zone.mjs";
import { brainLang, t } from "./i18n.mjs";
import { writeComponents } from "./brain-page.mjs";
import { meaningAgreed } from "./embeddings.mjs";

/**
 * The files a refused commit names, each with the line that names it. Written
 * by its path in the brain ("vault/notes/x.md"), under a longer one, or, for a
 * note, by its path in the vault ("notes/x.md"). Git's warnings are left out:
 * they name every file whose line endings it would change.
 * @param {string} err what git and the hooks said
 * @param {string[]} among
 * @returns {Map<string, string>}
 */
function refusedBy(err, among) {
  const lines = String(err).replace(/\\/g, "/").split("\n").map((l) => l.trim()).filter((l) => l && !/^warning: /.test(l));
  const names = (line, name, before) => {
    for (let at = line.indexOf(name); at >= 0; at = line.indexOf(name, at + 1)) {
      if (!before.test(line.slice(0, at)) && !/^(?:[\w-]|\.\w)/.test(line.slice(at + name.length))) return true;
    }
    return false;
  };
  const found = new Map();
  for (const path of among) {
    const p = path.replace(/\\/g, "/");
    const line = lines.find((l) => names(l, p, /[\w.-]$/) || (p.startsWith("vault/") && names(l, p.slice(6), /[\w./-]$/)));
    if (line) found.set(path, `refused by the check before a commit (${line.slice(0, 240)})`);
  }
  return found;
}

const REST_MS = process.argv.includes("--now") ? 0 : 30 * 60_000;
const cfgNow = config();
const runner = isRunner(cfgNow);
// What a source wrote this evening, untouched since: at rest at once (lib.mjs).
const written = readWritten();

const repo = repoState();
if (repo.state === "no") {
  console.log("not a git repository: nothing to save");
  process.exit(0);
}
// A git that cannot answer is not "nothing to save" (2026-11-21): said, and the save fails.
if (repo.state === "failed") {
  console.log(`NOT saved: git could not be run on the brain's folder (${repo.error})`);
  process.exit(1);
}
// A REBASE OR A MERGE LEFT HALF DONE (2026-11-21): nothing is saved over it.
// A file in conflict holds git's markers in its text; adding it tells git the
// conflict is solved, and the commit then carried the markers into the brain,
// and to the other computer. The synchronisation already stood aside in that
// state (sync.mjs): the save does too, and says so.
{
  const gitDir = resolve(ROOT, tryGit(["rev-parse", "--git-dir"]).out || ".git");
  if (["rebase-merge", "rebase-apply", "MERGE_HEAD", "CHERRY_PICK_HEAD"].some((n) => existsSync(join(gitDir, n)))) {
    console.log('NOT saved: a rebase or a merge is left half done in the brain\'s folder. Nothing is lost. Open a conversation and say: "solve the conflict of my brain".');
    process.exit(1);
  }
}
// WHAT THE PLATFORM KEEPS ON THIS COMPUTER IS COPIED FIRST (platform-keep.mjs,
// 2026-12-04): its settings, the scheduled tasks, the list of the plugins,
// which cannot be linked to the brain. Copied here and not by a step of the
// evening's launcher, which is written once when the save is armed: a person
// who armed it long ago gets the copy with the plugin's update, nothing to
// arm again. A copy that changes nothing writes nothing. Settings that seem
// to hold a key are not copied: said, and the save ends in failure so that
// the evening's alert tells the person (the name of the variable, never its
// value). A copy that fails never stops the save of the rest. Only for a
// brain that has an executive floor, and never when the brain says no
// (brain.json, "keepPlatform": false).
// A SKILL MADE IN THE PLATFORM'S FOLDER COMES INTO THE BRAIN (executive.mjs,
// adoptNewSkills, 2026-12-05): moved and linked back as the person's other
// skills are, so that it is saved from now on. Said in one line; a skill that
// could not come in (its name is taken) is said too, and stops nothing.
if (cfgNow.adoptSkills !== false && existsSync(join(ROOT, "executive"))) {
  try {
    const came = adoptNewSkills();
    for (const name of came.adopted) console.log(`a skill made in the AI's own folder now lives in the brain: ${name}`);
    for (const l of came.left.filter((x) => !/still being written/.test(x.why))) console.log(`a skill stays in the AI's own folder (${l.skill}): ${String(l.why).slice(0, 200)}`);
  } catch (e) {
    console.log(`the skills made in the AI's own folder could not be looked at (${String(e?.message ?? e).slice(0, 160)})`);
  }
}
// WHAT BRAIN.md SAYS OF THE COMPONENTS (brain-page.mjs, 2026-12-31): brought up to date, for a
// component switched before the page followed it, or on another computer.
try {
  const c = cfgNow.components ?? {};
  if (writeComponents({ backup: c.backup === true, save: c.save === true, review: c.review === true, meaning: meaningAgreed() }, { cfg: cfgNow }).changed) console.log("BRAIN.md now says which components are in place");
} catch (e) {
  console.log(`BRAIN.md could not be brought up to date (${String(e?.message ?? e).slice(0, 160)})`);
}
// WHERE THE AI'S PLATFORM READS A COPY OF THE PERSON'S INSTRUCTIONS (instructions.mjs,
// 2026-12-05: a platform that follows no import line), the copy is brought up
// to date with the brain. Nothing to do where a line is followed, nor where
// no copy was ever laid.
try {
  if (refreshInstructions().refreshed) console.log("the copy of the person's instructions the AI reads was brought up to date");
} catch (e) {
  console.log(`the copy of the person's instructions could not be brought up to date (${String(e?.message ?? e).slice(0, 160)})`);
}
if (cfgNow.keepPlatform !== false && existsSync(join(ROOT, "executive"))) {
  try {
    const kept = copyAll();
    for (const part of [kept.settings, kept.tasks, kept.plugins, kept.connectors]) {
      if (part.ok !== false) continue;
      console.log(`NOT kept: ${part.error}`);
      process.exitCode = 1;
    }
  } catch (e) {
    console.log(`NOT kept: the copy of the platform's settings, tasks and plugins could not run (${String(e?.message ?? e).slice(0, 200)})`);
    process.exitCode = 1;
  }
}

// The work journal of this computer joins the brain (journal/<computer>-<month>.jsonl),
// for the weekly review to see the work of every computer.
if (cfgNow.sources?.journal) foldJournal();
// The list of the connected sources in SOURCES.md, read from sources/ (sources-zone.mjs).
try {
  writeSourcesZone();
} catch {
  // the list waits for the next save
}

// (No renames: git tells a removal and a new file that look alike, both staged, as
// one, and the removal was left out of every save, 2026-12-24.)
const listed = tryGit(["status", "--porcelain", "-z", "--no-renames", "--untracked-files=all"], { raw: true });
// A list that git could not give whole is not a list to save from.
if (!listed.ok) {
  console.log(`NOT saved: git could not list what changed (${listed.err.split("\n").find((l) => l.trim() && !/^warning: /.test(l))?.slice(0, 240) ?? "no reason given"})`);
  process.exit(1);
}
const status = listed.out.split("\0").filter(Boolean);
const paths = [];
const waiting = [];
const conflicted = [];
const fresh = new Set(); // what git does not know yet: read whole by the scan of secrets
const tooLarge = [];
for (let i = 0; i < status.length; i++) {
  const entry = status[i];
  const code = entry.slice(0, 2);
  const path = entry.slice(3);
  if (neverSaved(path)) continue;
  if (!runner && isDerived(path, cfgNow)) continue;
  // A file being written beside its place by another program of the brain
  // (lib.mjs writeFileAtomic) is gone in an instant: naming it would refuse the whole save.
  if (/\.\d+\.tmp$/.test(path)) continue;
  // Not merged (a stash given back by hand that met a change): it holds git's
  // markers, it is never saved as it is (see above).
  if (code.includes("U") || code === "AA" || code === "DD") {
    conflicted.push(path);
    continue;
  }
  if (!code.includes("D")) {
    let size = 0;
    try {
      size = statSync(join(ROOT, path)).size;
    } catch {
      size = 0; // gone meanwhile
    }
    if (size > SAVE_MAX_BYTES) {
      tooLarge.push(path);
      continue;
    }
  }
  if (code.includes("?") || code.includes("A")) fresh.add(path.replace(/\\/g, "/"));
  // AT ONCE: what is removed, a new note, and what the brain's own programs
  // write (the sources' state, the vectors, the journals, the settings: the
  // list the save took before it took everything). AT REST FIRST, thirty
  // minutes without moving: a note being edited, and everything a hand writes
  // elsewhere in the brain, new or modified (a skill, a script, a file another
  // session is still working on: the bench of two computers showed the save
  // taking such a draft the minute it was written).
  const inVault = path.startsWith("vault/");
  const programs = !inVault && (isOwned(path, cfgNow) || isKeptFromPlatform(path));
  if (code.includes("D") || programs || (inVault && (code.includes("?") || code.includes("A")))) {
    paths.push(path);
    continue;
  }
  let age = Infinity;
  let mtime = null;
  try {
    mtime = statSync(join(ROOT, path)).mtimeMs;
    age = Date.now() - mtime;
  } catch {
    // gone meanwhile
  }
  (age >= REST_MS || (written[path] !== undefined && written[path] === mtime) ? paths : waiting).push(path);
}

// No commit hook guards this repository (a global hooks setting, such as the
// one of a secrets scanner, would make it inert anyway): the judge runs here.
// A broken note stays out of git, the others go in.
const { fiches, errors: parseErrors } = readVault();
// A source in a form the brain does not follow (sourceSchemes) keeps the note out of git too.
const judged = validate(fiches, config());
const bad = new Map([...parseErrors, ...judged.errors, ...judged.warnings.filter((w) => w.source)].map((e) => [e.rel, e.msg]));
const refused = paths.filter((p) => bad.has(p));
for (const p of refused) paths.splice(paths.indexOf(p), 1);
for (const p of refused) console.log(`NOT saved, invalid: ${p}: ${bad.get(p)}`);
if (refused.length) process.exitCode = 1;
for (const p of tooLarge) console.log(`NOT saved, too large for a save (more than ${Math.round(SAVE_MAX_BYTES / 1048576)} MB): ${p}. Keep it out of the brain, or name it in the brain's .gitignore.`);
if (tooLarge.length) process.exitCode = 1;
// NO SECRET LEAVES WITH A SAVE (save-secrets.mjs): a file whose change seems
// to add one stays out of the commit, the others go in. Its line and its kind
// are said, never its value.
{
  let held = [];
  try {
    held = suspects(paths, fresh, cfgNow);
  } catch (e) {
    console.log(`NOT saved: the check for secrets could not run (${String(e?.message ?? e).slice(0, 200)}). Nothing was committed.`);
    process.exit(1);
  }
  for (const h of held) {
    const at = paths.findIndex((p) => p.replace(/\\/g, "/") === h.path);
    if (at >= 0) paths.splice(at, 1);
    console.log(`NOT saved, seems to hold a secret (${sayHeld(h)}): ${h.path}. Move the value to a vault and keep its name only; a line wrongly held back is allowed by the person (save-secrets.mjs allow).`);
    logEvent({ act: "signal", who: "save", what: "secret-held", file: h.path, found: h.found.map(({ line, kind }) => ({ line, kind })) });
  }
  if (held.length) process.exitCode = 1;
}
for (const p of conflicted) console.log(`NOT saved, in conflict: ${p}: it was changed in two places and holds both versions. Nothing is lost. Open a conversation and say: "solve the conflict of my brain".`);
if (conflicted.length) process.exitCode = 1;

// THE BRAIN'S JOURNAL (journal.mjs). A note about to be saved that no tool
// announced (no write event in the past week) was edited by hand, by the
// person or a session: the journal says so, so that every change of the brain
// is in it. Then this computer's events join the brain, in this same commit
// (when there is one to make: see below).
{
  const since = new Date(Date.now() - 7 * 86400_000).toISOString();
  const announced = new Set(readEvents({ since, act: "write" }).map((e) => e.note));
  for (const p of paths) {
    if (!p.startsWith("vault/") || !p.endsWith(".md")) continue;
    const slug = p.split("/").pop().slice(0, -3);
    if (announced.has(slug)) continue;
    const gone = !existsSync(join(ROOT, p));
    logEvent({ act: "write", who: "hand", note: slug, what: gone ? "deleted" : tryGit(["ls-files", "--error-unmatch", p]).ok ? "edited" : "created", file: p });
  }
  logEvent({ act: "run", who: "save", notes: paths.filter((p) => p.startsWith("vault/")).length, files: paths.length, waiting: waiting.length });
  // 2026-11-16. A save's own line never makes a commit by itself. Folded at
  // every pass, it made each synchronisation commit and push a line saying
  // that nothing had happened: one commit per pass on each computer, and one
  // more at each pass of a computer stopped on a conflict. With nothing to
  // save and no other event, the line stays in the live file (still read from
  // there, never pruned before it is folded) and joins the brain with the
  // next commit. Any other event (a read, a source's run) still leaves at once.
  const ownLine = (e) => e.act === "run" && e.who === "save";
  if ((paths.length || pendingEvents().some((e) => !ownLine(e))) && foldEvents()) {
    // The months it wrote in, and the file of before the months when it was just cut.
    // (A file removed that git never knew is nothing to commit: naming it would refuse the whole save.)
    for (const mine of foldedPaths()) if (!paths.includes(mine) && (existsSync(join(ROOT, mine)) || tryGit(["ls-files", "--error-unmatch", mine]).ok)) paths.push(mine);
  }
}

if (!paths.length) console.log(`nothing to save${waiting.length ? ` (${waiting.length} note(s) still being edited, they wait)` : ""}`);
else {
  const commit = (list) => {
    const notes = list.filter((p) => p.startsWith("vault/")).length;
    return commitPaths(list, t(brainLang(ROOT)).commitSave(notes, list.length - notes));
  };
  let c = commit(paths);
  if (!c.ok) {
    // ONE FILE REFUSED DOES NOT HOLD THE OTHERS BACK. What is refused is set
    // aside, named with its reason, and the rest is saved. Two ways to know it:
    //  - what this brain never writes, found in a note (brain.json, neverWrite;
    //    2026-11-21): a brain that says so often has a commit hook of its own
    //    that checks it, and one such character made it refuse every save;
    //  - what the refusal itself names (2026-12-24): a brain's own hook refused
    //    three notes for their source, named them, and a hundred other files
    //    stayed out of git with them. A hook may stop at the first file it
    //    refuses: the next try names the next one, so it goes round;
    //  - what Gitleaks finds (gitleaks.mjs, 2026-12-29): its refusal only gives
    //    a number, so it is asked for the files and the lines.
    // A refusal that names nothing (no secrets scanner, no room on the disk)
    // stays the refusal of the whole save: nobody guesses which file it means.
    const never = (p) => {
      if (!p.startsWith("vault/") || !p.endsWith(".md")) return null;
      try {
        return textProblem(readFileSync(join(ROOT, p), "utf8"), cfgNow);
      } catch {
        return null; // a note removed has nothing in it
      }
    };
    const aside = new Map();
    const leaking = new Map();
    let list = paths;
    let last = c;
    for (let round = 0; round < 20 && !last.ok; round++) {
      const leaks = refusedByGitleaks(last.err) ? leaksByFile(gitleaksFinds(list) ?? []) : new Map();
      const held = list.filter((p) => leaks.has(p.replace(/\\/g, "/")));
      if (held.length) {
        for (const p of held) leaking.set(p, leaks.get(p.replace(/\\/g, "/")));
        list = list.filter((p) => !leaking.has(p));
        last = list.length ? commit(list) : { ok: true, committed: 0 };
        continue;
      }
      const named = refusedBy(last.err, list);
      const found = list.map((p) => [p, never(p) ?? named.get(p)]).filter(([, why]) => why);
      if (!found.length || found.length === list.length) break;
      for (const [p, why] of found) aside.set(p, why);
      list = list.filter((p) => !aside.has(p));
      last = commit(list);
    }
    if (last.ok) {
      for (const [p, why] of aside) console.log(`NOT saved, ${why}: ${p}`);
      // (First what to do: the evening's alert keeps the beginning.)
      if (leaking.size) console.log(`Gitleaks sees a secret in ${leaking.size} file(s): not saved, the rest is. A real key: move it to a vault. Not a key (an example, a title): tell your AI "this is not a secret, let the save take it".`);
      for (const [p, what] of leaking) {
        console.log(`NOT saved (${what}): ${p}`);
        logEvent({ act: "signal", who: "save", what: "secret-held", file: p, by: "gitleaks", found: what });
      }
      for (const p of [...aside.keys(), ...leaking.keys()]) paths.splice(paths.indexOf(p), 1);
      process.exitCode = 1;
      c = last;
    }
  }
  if (!c.ok) {
    // Git's own warnings come first (line endings, one per file) and hid the
    // reason of the refusal (seen 2026-11-18: a commit hook that refused a
    // note, and three lines about line endings in the log).
    const why = c.err.split("\n").filter((l) => l.trim() && !/^warning: /.test(l));
    if (refusedByGitleaks(c.err)) console.log("NOT saved: Gitleaks, which looks for keys before each commit on this computer, sees a secret in what changed, and could not be asked in which file. Nothing left, nothing is lost. Tell your AI: \"find what Gitleaks refuses in my brain\".");
    else console.log(`NOT saved: ${(why.length ? why : c.err.split("\n")).slice(0, 3).join(" | ").slice(0, 400)}`);
    process.exitCode = 1;
  } else {
    // What was committed no longer needs remembering.
    if (Object.keys(written).length) setWritten(Object.fromEntries(Object.entries(written).filter(([rel]) => !paths.includes(rel))));
    const p = process.argv.includes("--no-push") || userConfig().sync === true ? { pushed: false, reason: "the synchronisation sends it" } : pushIfAgreed();
    console.log(`saved: ${paths.length} file(s)${waiting.length ? `, ${waiting.length} still being edited` : ""}; ${p.pushed ? "pushed" : p.failed ? `NOT sent to the online copy: ${p.reason}` : p.reason}`);
    // A COPY THAT NO LONGER LEAVES IS SAID (2026-12-22). The refusal was one
    // line of a log, the save ended well, and the person believed in an online
    // copy that had stopped weeks before. The notes are saved on this computer:
    // it is the online copy that needs them, so the evening says it (its alert
    // reads this exit code). A network away for an evening is not a problem.
    if (p.failed && p.failed !== "offline") process.exitCode = 1;
  }
}
