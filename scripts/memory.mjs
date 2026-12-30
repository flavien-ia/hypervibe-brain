#!/usr/bin/env node
// memory.mjs - The memory of the person's AI comes into the brain (2026-11-20).
//
// Claude Code keeps a memory of its own: files it writes by itself, one folder
// per working folder (~/.claude/projects/<project>/memory/, with an index,
// MEMORY.md). What it learnt of the person, of their projects, of their
// decisions and of its own mistakes lives there, out of the brain: another AI
// plugged into the brain tomorrow would know none of it. The first big
// session brings it in, like a writing, and from then on the AI writes what it
// learns in the brain.
//
//   node scripts/memory.mjs find                what is there: per project, files and size, with an estimate
//   node scripts/memory.mjs backup              a whole copy, checked file by file, before anything moves
//   node scripts/memory.mjs archive             the files leave for memory-archive-<day>/ beside, a page says
//                                               where the memory lives now, and ledgers list every file
//   node scripts/memory.mjs window              opens a terminal of the person's on `bring`
//   node scripts/memory.mjs bring               the three gestures in one: backup, archive, lock on
//   node scripts/memory.mjs state               found, backed up, the ledgers and what they still hold, the lock
//   node scripts/memory.mjs lock on|off         the AI stops (or starts again) writing in its own memory
//   node scripts/memory.mjs restore [--backup]  everything back where it was (from the archives, or from the backup)
//   (`lock off` and `restore` lift the lock: the person runs them, in a terminal of their own)
//
// NOTHING IS LOST, AND IT IS A PROGRAM THAT SAYS SO.
//   backup   copies every file of every memory folder into this computer's
//            settings (~/.hypervibe-brain/memory-backup/<moment>/), reads each
//            copy again and compares it with its original. `archive` refuses
//            to move a file that no checked backup holds as it is now.
//   archive  moves, never deletes: the files stay beside, read-only in
//            practice, and each one is the source of the note that takes it in.
//   ledgers  one item per file (ledger.mjs): a file leaves the list when a
//            note of the brain names it as its source, never on a word. Lots
//            of twenty-five at most, a very long file alone, so that several
//            readers can work side by side.
//   restore  puts every file back and lifts the lock.
//
// THE LOCK is three things, set or lifted together: Claude Code's own setting
// (autoMemoryEnabled: false in ~/.claude/settings.json, its former value kept
// to be given back), the plugin's hook that refuses a write into a memory
// folder (hook-memory.mjs, inert until then), and a rule in the plugin's block
// of the global CLAUDE.md (rules-block.mjs) that says where to write instead.
//
// CODEX TOO (2026-12-25). Each AI has a memory of its own, and this program
// deals with the one of the AI it runs in (hosts.json, "memory"). Codex keeps
// its files in ~/.codex/memories (memories_v2 for the newer form): the same
// backup, the same archive (~/.codex/memory-archive/<day>/), the same ledgers
// and the same way back. Its lock is the switch of its own settings
// ([features] memories, in config.toml), which stops both what it reads of
// that memory and what it writes in it: no page is left in its folders. The
// form of these folders is read in Codex's public source; the history it keeps
// for itself (.git) and its working file stay where they are. An AI whose
// memory is not known has none here (null): nothing is guessed.
//
// WHEN THE AI MAY NOT TOUCH ITS OWN MEMORY (2026-12-25). Codex tells its AI never to
// edit its memory files itself: in a real start, it copied them and stopped there, and it
// was right to. The files are the person's: they do it, with one yes in a window of their
// own (`window`, which runs `bring`).
//
// NOTHING IS CLOSED WHERE THE HOOKS DO NOT RUN (2026-12-30, hooks-alive.mjs). The
// settings of a managed computer can keep a plugin from running its hooks: `archive`
// and `lock on` then refuse, and the AI keeps its memory as it is.

import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { createInterface } from "node:readline";
import { HOME, PLUGIN_ROOT, ROOT, hasBrain, readJsonFile, setUserConfig, today, userConfig, writeFileAtomic, writeJsonAtomic } from "./lib.mjs";
import { HOOKS_OFF, hooksRun } from "./hooks-alive.mjs";
import { host, hosts, memoryOf } from "./hosts.mjs";
import { brainLang, osLang } from "./i18n.mjs";
import * as jsonc from "./jsonc-switch.mjs";
import { ledgers, listed, open, touched } from "./ledger.mjs";
import { addressOf, ensureRoot } from "./roots.mjs";
import { writeRulesBlock } from "./rules-block.mjs";
import * as toml from "./toml-switch.mjs";
import { NOT_THE_PERSON, WORD_NOT_TYPED, keyboardWord, openTerminal, personAsks } from "./trust.mjs";

/** The mark of the page the plugin leaves in a memory folder: not a memory, a signpost. */
export const POINTER = "<!-- hypervibe-brain:memory -->";
/** The ledgers of a memory all bear this start of name: the start tells them from the writings. */
export const LEDGER = "memory-";
/** The order of size of one file brought in, in tokens (157 files, 2.4 million tokens, 2026-11-20). */
export const PER_FILE = 15_000;
/** This AI's own memory, as hosts.json describes it, or null. */
const OWN = host().memory ?? null;
const STORES = OWN?.kind === "stores";
/** Whether the plugin knows where the AI it runs in keeps its memory. */
export const memoryKnown = () => Boolean(OWN);
/** An AI whose memory cannot be switched off: what it writes by itself passes by no tool, so no guard sees it. */
export const keepsWriting = () => STORES && !OWN.switch;
/** The name these folders have on this computer, in the address of each file. */
const ROOT_NAME = STORES ? `${host().id}-memory` : "ai-memory";
/** Whether an address is that of a file of this AI's own memory. @param {unknown} ref */
export const fromThisMemory = (ref) => Boolean(OWN) && String(ref ?? "").toLowerCase().startsWith(`${ROOT_NAME}:`);
const LOT = 25;
const GIANT = 100_000;
const ARCHIVE = /^memory-archive-\d{4}-\d{2}-\d{2}$/;
const fwd = (p) => String(p).replace(/\\/g, "/");
const PROJECTS = () => join(HOME, ".claude", "projects");
const BACKUPS = () => join(HOME, ".hypervibe-brain", "memory-backup");
const SETTINGS = () => join(HOME, ".claude", "settings.json");
const sha = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");

// WHERE EACH MEMORY STANDS. A "project" is one memory folder: a working folder
// of Claude Code, or a store of Codex ("codex-memories"). Its name alone says
// where it is, whatever AI this runs in: what one AI's uninstall wrote down is
// read back by any.
// (Every AI's stores, by name: hosts.json says where each one is.)
/** @type {Map<string, { folder: string, archive: string, last: string, own: RegExp[] }>} */
const KEPT = new Map(
  Object.values(hosts()).flatMap((h) => (h.memory?.kind === "stores" ? h.memory.stores.map((/** @type {any} */ s) => /** @type {[string, any]} */ ([s.name, { folder: join(HOME, ...s.folder), archive: join(HOME, ...h.memory.archive), last: s.name.startsWith("codex-") ? s.folder.at(-1) : s.name, own: s.own.map((/** @type {string} */ p) => new RegExp(p)) }])) : [])),
);
const ownArchives = () => join(HOME, ...OWN.archive);
/** The memory folder of a project. @param {string} project */
export const memoryDir = (project) => {
  return KEPT.get(project)?.folder ?? join(PROJECTS(), project, "memory");
};
const archiveDir = (/** @type {string} */ project, /** @type {string} */ day) => {
  const store = KEPT.get(project);
  return store ? join(store.archive, day, store.last) : join(PROJECTS(), project, `memory-archive-${day}`);
};
/** What an AI keeps in these folders for its own work, and is no memory of the person. */
const itsOwn = (/** @type {string} */ project, /** @type {string} */ rel) => KEPT.get(project)?.own.some((p) => p.test(rel)) ?? false;

/** Every file under a folder, as paths relative to it ("/" between names). */
function walk(dir, under = "") {
  let entries = [];
  try {
    entries = readdirSync(join(dir, under), { withFileTypes: true });
  } catch {
    return [];
  }
  const out = [];
  for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const rel = under ? `${under}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...walk(dir, rel));
    else if (e.isFile()) out.push(rel);
  }
  return out;
}
// THE PLUGIN'S PAGE, AND NOTHING ADDED TO IT (2026-11-21). A MEMORY.md was
// taken for the page as soon as it held the mark. With the lock off, the AI
// may write under it: those lines were then neither counted nor backed up,
// written over by the next `archive` and deleted by `restore`. The page is
// the plugin's only while it says exactly what the plugin wrote (the brain's
// place and the day aside): with anything more, it is a file of the memory.
// (The day the text of PAGE changes, the text of before must stay known here.)
const squeeze = (s) => String(s).replace(/\s+/g, " ").trim();
const isPointer = (file) => {
  let text = "";
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return false;
  }
  if (!text.includes(POINTER)) return false;
  const said = squeeze(text);
  // The page is: a, the brain's place, b, the day, c.
  const [one, two] = [String.fromCharCode(1), String.fromCharCode(2)];
  return Object.values(PAGE).some((page) => {
    const whole = squeeze(page(one, two));
    const [a, b, c] = [whole.slice(0, whole.indexOf(one)), whole.slice(whole.indexOf(one) + 1, whole.indexOf(two)), whole.slice(whole.indexOf(two) + 1)];
    if (!said.startsWith(a) || !said.endsWith(c) || said.length < a.length + b.length + c.length) return false;
    const middle = said.slice(a.length, said.length - c.length);
    const at = middle.indexOf(b);
    return at >= 0 && !middle.slice(0, at).includes("`") && /^\d{4}-\d{2}-\d{2}$/.test(middle.slice(at + b.length));
  });
};
const projectNames = () => {
  if (!OWN) return [];
  if (STORES) return OWN.stores.map((/** @type {any} */ s) => s.name);
  try {
    return readdirSync(PROJECTS(), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  } catch {
    return [];
  }
};

/**
 * WHAT IS THERE. Every memory folder that holds something of the AI's own: the
 * page the plugin left there is not counted. Reads the names and the sizes,
 * never the text.
 */
export function find() {
  const projects = [];
  for (const project of projectNames()) {
    const dir = memoryDir(project);
    const list = walk(dir)
      .filter((rel) => !itsOwn(project, rel))
      .filter((rel) => !(rel === "MEMORY.md" && isPointer(join(dir, rel))))
      .map((rel) => ({ rel, bytes: statSync(join(dir, rel)).size }));
    if (list.length) projects.push({ project, folder: fwd(dir), files: list.length, bytes: list.reduce((n, f) => n + f.bytes, 0), list });
  }
  const files = projects.reduce((n, p) => n + p.files, 0);
  // (Claude Code can be told to keep its memory elsewhere: autoMemoryDirectory.
  // That folder is not looked at here; it is named, for the person to decide.)
  let elsewhere = null;
  try {
    // (Another AI can be told to live in another folder, by a variable: CODEX_HOME, XDG_DATA_HOME. Said the same way.)
    const moved = (/** @type {[string, string[]]} */ [name, usual]) => {
      const at = String(process.env[name] ?? "").trim();
      return at && fwd(at).replace(/\/+$/, "").toLowerCase() !== fwd(join(HOME, ...usual)).toLowerCase() ? at : null;
    };
    if (STORES) elsewhere = /** @type {[string, string[]][]} */ (Object.entries(OWN.moved ?? {})).map(moved).find(Boolean) ?? null;
    else elsewhere = OWN ? JSON.parse(readFileSync(SETTINGS(), "utf8")).autoMemoryDirectory ?? null : null;
  } catch {
    elsewhere = null;
  }
  return { ok: true, files, bytes: projects.reduce((n, p) => n + p.bytes, 0), perFile: PER_FILE, estimate: files * PER_FILE, projects, ...(hooksRun() === false ? { hooksOff: true } : {}), ...(elsewhere ? { elsewhere: String(elsewhere) } : {}) };
}

/** The backups made on this computer, the latest last. */
function backups() {
  let names = [];
  try {
    names = readdirSync(BACKUPS()).sort();
  } catch {
    return [];
  }
  const out = [];
  for (const n of names) {
    try {
      const m = JSON.parse(readFileSync(join(BACKUPS(), n, "manifest.json"), "utf8"));
      if (Array.isArray(m.files)) out.push({ folder: join(BACKUPS(), n), at: m.at, files: m.files });
    } catch {
      // a backup cut short has no manifest: it does not count
    }
  }
  return out;
}

/** The files of the memory, as it is now, that no checked backup holds. */
function notBackedUp(found = find()) {
  const held = new Set(backups().flatMap((b) => b.files.map((f) => `${f.project}|${f.rel}|${f.sha256}`)));
  const missing = [];
  for (const p of found.projects) for (const f of p.list) if (!held.has(`${p.project}|${f.rel}|${sha(join(memoryDir(p.project), f.rel))}`)) missing.push(`${p.project}/${f.rel}`);
  return missing;
}

/**
 * THE WHOLE COPY, CHECKED. Each file is copied, its copy read again and
 * compared with its original; the list of what was copied is written last, so
 * a backup cut short is not taken for a whole one.
 */
export function backup() {
  const found = find();
  if (!found.files) return { ok: true, files: 0, nothing: true };
  const at = new Date().toISOString();
  // (Two backups in the same second had one folder, the second over the first:
  // seen on 2026-11-28 on Linux, quick enough for it. A folder that is there
  // already gets a number after its name.)
  const stem = join(BACKUPS(), at.replace(/[:.]/g, "-").slice(0, 19));
  let dest = stem;
  for (let n = 2; existsSync(dest); n++) dest = `${stem}-${n}`;
  const files = [];
  for (const p of found.projects) {
    for (const f of p.list) {
      const from = join(memoryDir(p.project), f.rel);
      const to = join(dest, p.project, "memory", f.rel);
      mkdirSync(dirname(to), { recursive: true });
      copyFileSync(from, to);
      const original = sha(from);
      if (sha(to) !== original) return { ok: false, error: `the copy of ${p.project}/${f.rel} differs from its original: the backup is not whole, nothing else was touched`, folder: fwd(dest) };
      files.push({ project: p.project, rel: f.rel, bytes: f.bytes, sha256: original });
    }
  }
  writeFileSync(join(dest, "manifest.json"), `${JSON.stringify({ at, files }, null, 1)}\n`, "utf8");
  return { ok: true, folder: fwd(dest), files: files.length, bytes: found.bytes, projects: found.projects.length, verified: true };
}

const PAGE = {
  en: (brain, day) =>
    [
      POINTER,
      "# Memory",
      "",
      `What is known of the person, of their projects, of their decisions and of the lessons learnt lives in their second brain (\`${brain}\`), no longer in this folder. Another AI plugged into the brain finds it all there.`,
      "",
      "- **Before a task**, look in the brain (`brain_search`): what they think, what they decided, and the lessons that apply.",
      "- **What deserves to be remembered** is written in the brain with `/brain:capture`: a rule or a trap learnt is a lesson, a choice of theirs a decision, what a client or a reader said of their work a feedback.",
      `- **The files that were here** are kept as they were in \`memory-archive-${day}/\`, beside this folder. Each is the source of a note of the brain.`,
      "",
      "Nothing is written in this folder any more.",
      "",
    ].join("\n"),
  fr: (brain, day) =>
    [
      POINTER,
      "# Mémoire",
      "",
      `Ce qui est su de la personne, de ses projets, de ses décisions et des leçons apprises vit dans son second brain (\`${brain}\`), plus dans ce dossier. Une autre IA branchée sur le brain y retrouve tout.`,
      "",
      "- **Avant une tâche**, cherche dans le brain (`brain_search`) : ce qu'elle pense, ce qu'elle a décidé, et les leçons qui s'appliquent.",
      "- **Ce qui mérite d'être retenu** s'écrit dans le brain avec `/brain:capture` : une règle ou un piège appris est une leçon, un choix de la personne une décision, ce qu'un client ou un lecteur a dit de son travail un retour.",
      `- **Les fichiers qui étaient ici** sont gardés tels quels dans \`memory-archive-${day}/\`, à côté de ce dossier. Chacun est la source d'une fiche du brain.`,
      "",
      "Plus rien ne s'écrit dans ce dossier.",
      "",
    ].join("\n"),
};

/** A free place for a file in an archive that may already hold one of that name. */
function freePlace(to) {
  if (!existsSync(to)) return to;
  const ext = extname(to);
  for (let i = 2; ; i++) {
    const other = `${to.slice(0, to.length - ext.length)}-${i}${ext}`;
    if (!existsSync(other)) return other;
  }
}

// A PASS CUT SHORT LEAVES NO FILE OUT OF THE LEDGERS (2026-11-21). The files
// were moved one by one, and the ledgers opened only once all had moved, from
// the list the program held in memory: a move refused for an instant (an
// antivirus looking at the file just hashed) or the computer switched off, and
// the files already moved were in no ledger. Run again, the program saw only
// the files left, and the others never came into the brain, while it said that
// everything had. So what is going to move is WRITTEN DOWN first (the plan,
// in this computer's settings); a file moved is listed in a ledger whatever
// happens to the others; and the next run finishes a plan left behind before
// anything else.
const PLAN = () => join(HOME, ".hypervibe-brain", STORES ? `memory-archive-plan.${host().id}.json` : "memory-archive-plan.json");
/** A pass of `archive` that did not reach its end is waiting to be finished. */
export const archivePending = () => existsSync(PLAN());
const moveFile = (from, to) => {
  for (let tries = 0; ; tries++) {
    try {
      return renameSync(from, to);
    } catch (e) {
      if (tries >= 20 || !["EPERM", "EBUSY", "EACCES"].includes(e.code)) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
};

/**
 * Carries a plan out: moves what is to move, leaves the page, lists in ledgers
 * every file moved that no ledger lists yet. `resumed`: a plan found from a
 * run before, of which only what had already moved is taken (a file still in
 * its folder may have changed since: it goes through the backup check again).
 * @param {{ day: string, files: { project: string, from: string, to: string, bytes: number }[] }} plan
 */
function carryOut(plan, { resumed = false } = {}) {
  const lang = brainLang(ROOT) === "fr" ? "fr" : "en";
  const moved = [];
  let failed = null;
  for (const f of plan.files) {
    if (existsSync(f.to)) {
      moved.push(f);
      continue;
    }
    if (resumed || failed || !existsSync(f.from)) continue;
    try {
      mkdirSync(dirname(f.to), { recursive: true });
      moveFile(f.from, f.to);
      moved.push(f);
    } catch (e) {
      failed = `${f.project}/${fwd(f.from).slice(fwd(memoryDir(f.project)).length + 1)} could not be moved (${e.code ?? e.message})`;
    }
  }
  // The page, where the memory's own index has left (never over a file still there).
  // (None for the other AIs: they would read no page there, and would take it for a memory of their own.)
  for (const project of STORES ? [] : new Set(moved.map((f) => f.project))) {
    const page = join(memoryDir(project), "MEMORY.md");
    try {
      if (!existsSync(page) || isPointer(page)) writeFileAtomic(page, PAGE[lang](fwd(ROOT), plan.day));
    } catch {
      // the folder left meanwhile: no page to leave
    }
  }
  // Every file moved is in a ledger: the ones no ledger lists yet get theirs.
  const low = (p) => fwd(p).toLowerCase();
  const known = new Set(listed(LEDGER).flatMap((i) => [i.path, i.ref]).filter(Boolean).map(low));
  const fresh = moved.filter((f) => !known.has(low(f.to)));
  // Lots: twenty-five files at most, a very long file alone.
  const lots = [];
  let lot = [];
  for (const m of fresh) {
    if (m.bytes >= GIANT) {
      lots.push([m]);
      continue;
    }
    lot.push(m);
    if (lot.length === LOT) {
      lots.push(lot);
      lot = [];
    }
  }
  if (lot.length) lots.push(lot);
  const taken = new Set(ledgers().map((l) => l.name));
  const opened = [];
  let n = 1;
  for (const items of lots) {
    while (taken.has(`${LEDGER}${plan.day}-${n}`)) n++;
    const name = `${LEDGER}${plan.day}-${n}`;
    taken.add(name);
    const r = open(name, { items: items.map((m) => ({ ref: addressOf(m.to) ?? fwd(m.to), path: fwd(m.to) })) });
    if (r.ok === false) {
      failed ??= `the ledger ${name} could not be opened (${r.error})`;
      break;
    }
    opened.push({ name, counted: r.counted ?? items.length });
  }
  if (moved.length) keepOf((m) => ({ ...m, archived: plan.day }));
  // The plan leaves only once everything it named is moved and listed.
  if (!failed) rmSync(PLAN(), { force: true });
  return { moved, listed: fresh.length, opened, failed };
}

/** The refusal of what would close the memory while the hooks do not run, kept for the start (start.mjs) not to come back to it at each step. */
function hooksOff() {
  if (hasBrain()) keepOf((m) => ({ ...m, waitsForHooks: new Date().toISOString() }));
  return { ...HOOKS_OFF };
}

/**
 * THE MEMORY LEAVES ITS FOLDERS. Every file moves to memory-archive-<day>/
 * beside its folder, a page takes its place, and ledgers list every file moved.
 * Refused while one file is held by no checked backup.
 */
export function archive() {
  if (!hasBrain()) return { ok: false, error: "no brain on this computer yet: the memory comes in once the brain exists (/brain:start-brain)" };
  // A run that was cut short is finished first: what it moved gets its ledgers.
  let before = null;
  const left = readJsonFile(PLAN(), null);
  if (left.unreadable) return { ok: false, error: `the plan of a run that was cut short (${fwd(PLAN())}) cannot be read: nothing was moved. Look at the folders memory-archive-* beside the memory folders, then remove that file.` };
  if (left.ok && Array.isArray(left.value?.files)) {
    before = carryOut(left.value, { resumed: true });
    if (before.failed) return { ok: false, error: `${before.failed}: nothing else was moved, run \`memory.mjs archive\` again`, archived: before.moved.length, ledgers: before.opened };
  }
  const resumed = before ? { resumed: true, listedNow: before.listed } : {};
  const found = find();
  if (!found.files) return before ? { ok: true, ...resumed, archived: before.moved.length, projects: new Set(before.moved.map((f) => f.project)).size, day: left.value.day, ledgers: before.opened } : { ok: true, nothing: true, ...state() };
  if (hooksRun() === false) return hooksOff();
  const missing = notBackedUp(found);
  if (missing.length) return { ok: false, error: "the memory as it is now has no whole backup: run `memory.mjs backup` first, nothing was moved", missing: missing.length, first: missing.slice(0, 5), ...resumed };
  const day = today();
  // The files get an address that holds on every computer: "ai-memory://<project>/...".
  // (A name of its own: "claude" is the form of a conversation's address, and a
  // root made from the folder's name would be "claude-2". A computer where a
  // root already holds these folders keeps its own.)
  // (Of another AI, the folder of the archives alone: its home also holds its keys.)
  const root = STORES ? ownArchives() : PROJECTS();
  if (!addressOf(root)) {
    if (STORES) mkdirSync(root, { recursive: true });
    if ((userConfig().sourceRoots ?? {})[ROOT_NAME]) ensureRoot(root);
    else setUserConfig((c) => ({ sourceRoots: { ...(c.sourceRoots ?? {}), [ROOT_NAME]: fwd(root) } }));
  }
  const plan = { day, at: new Date().toISOString(), files: [] };
  for (const p of found.projects) {
    const dir = memoryDir(p.project);
    const target = archiveDir(p.project, day);
    for (const f of p.list) plan.files.push({ project: p.project, from: join(dir, f.rel), to: freePlace(join(target, f.rel)), bytes: f.bytes });
  }
  writeJsonAtomic(PLAN(), plan);
  const done = carryOut(plan);
  const opened = [...(before?.opened ?? []), ...done.opened];
  if (done.failed) return { ok: false, error: `${done.failed}: the files already moved are listed in the ledgers, nothing is lost. Run \`memory.mjs archive\` again to finish.`, archived: done.moved.length, day, ledgers: opened };
  return { ok: true, ...resumed, archived: done.moved.length, projects: found.projects.length, day, ledgers: opened };
}

/** Every file of every backup, the oldest first: a backup cut short counts too, it holds the person's text all the same. */
function backedUpFiles() {
  const out = [];
  for (const rel of walk(BACKUPS())) {
    // <moment>/<project>/memory/<file>
    const [, project, mid, ...rest] = rel.split("/");
    if (mid === "memory" && rest.length) out.push({ project, rel: rest.join("/"), file: join(BACKUPS(), rel) });
  }
  return out;
}

/** What the backups of this computer hold, or null. A file is counted once, whatever the number of backups. */
export function backupCopy() {
  const seen = new Set(backedUpFiles().map((f) => `${f.project}/${f.rel}`));
  return seen.size ? { folder: fwd(BACKUPS()), files: seen.size } : null;
}

/** The archive folders of a memory folder, whatever AI it belongs to. @param {string} project */
function archiveFolders(project) {
  const store = KEPT.get(project);
  try {
    if (store) return readdirSync(store.archive).filter((n) => /^\d{4}-\d{2}-\d{2}$/.test(n)).map((day) => join(store.archive, day, store.last));
    return readdirSync(join(PROJECTS(), project)).filter((n) => ARCHIVE.test(n)).map((n) => join(PROJECTS(), project, n));
  } catch {
    return [];
  }
}

/**
 * THE FILES ONLY THE BACKUP HOLDS (2026-12-28). A backup may go once each file,
 * in its latest version, is found again to the byte: in its memory folder, or
 * in an archive beside it. Anything else is named here, and keeps the backup:
 * a file changed since, moved, deleted, or that of an AI not given back.
 */
export function onlyInBackup() {
  const latest = new Map(backedUpFiles().map((f) => [`${f.project}/${f.rel}`, f]));
  const missing = [];
  for (const [name, { project, rel, file }] of latest) {
    const print = sha(file);
    const found = [memoryDir(project), ...archiveFolders(project)].some((dir) => {
      try {
        return sha(join(dir, rel)) === print;
      } catch {
        return false;
      }
    });
    if (!found) missing.push(name);
  }
  return missing;
}

/** Erases the backups, looked at again just before: never while one of them holds a file found nowhere else. */
export function eraseBackup() {
  const missing = onlyInBackup();
  if (missing.length) return { ok: false, error: `${missing.length} file(s) are in the backup only: it was kept`, missing };
  const copy = backupCopy();
  rmSync(BACKUPS(), { recursive: true, force: true });
  return { ok: true, erased: copy?.files ?? 0 };
}

/** The settings files kept as they were before the lock, beside those the plugin changed. */
export const settingsBefore = () =>
  [SETTINGS(), ...Object.values(hosts()).flatMap((h) => (h.memory?.switch?.files ?? []).map((/** @type {string[]} */ f) => join(HOME, ...f)))].map((f) => `${f}.before-brain-memory`).filter((f) => existsSync(f)).map(fwd);

/** The archives left beside the memory folders, per project. */
function archives() {
  const out = [];
  for (const project of projectNames()) {
    let names = [];
    if (STORES) {
      try {
        names = readdirSync(ownArchives()).filter((n) => /^\d{4}-\d{2}-\d{2}$/.test(n)).sort();
      } catch {
        names = [];
      }
      for (const day of names) {
        const folder = archiveDir(project, day);
        if (existsSync(folder)) out.push({ project, folder, files: walk(folder) });
      }
      continue;
    }
    try {
      names = readdirSync(join(PROJECTS(), project)).filter((n) => ARCHIVE.test(n)).sort();
    } catch {
      names = [];
    }
    for (const n of names) out.push({ project, folder: join(PROJECTS(), project, n), files: walk(join(PROJECTS(), project, n)) });
  }
  return out;
}

/** The files put aside in the archives, each with its project and its folder (give-back.mjs). */
export const archivedFiles = () => archives().flatMap((a) => a.files.map((rel) => ({ project: a.project, folder: a.folder, rel })));
/** The plugin's pages that stand in the memory folders, by project. @returns {Record<string, string>} */
export const pages = () => Object.fromEntries(projectNames().map((p) => [p, join(memoryDir(p), "MEMORY.md")]).filter(([, page]) => isPointer(page)).map(([p, page]) => [p, readFileSync(page, "utf8")]));

/**
 * EVERYTHING BACK WHERE IT WAS. `moved` names what came back from the archives. From the archives (each file returns to its
 * memory folder, the plugin's page leaves), or from the backups when the
 * archives are gone. A file of that name already there is never written over:
 * it is named, and left. The lock is lifted. The notes written meanwhile stay
 * in the brain: they are the person's to keep or to undo.
 */
export function restore({ fromBackup = false } = {}) {
  let back = 0;
  const kept = [];
  /** @type {{ project: string, folder: string, rel: string }[]} */
  const moved = [];
  if (fromBackup) {
    // EVERY BACKUP, NOT THE LAST ONE (2026-11-21). A backup holds what was in
    // the memory folders that day: after a first pass (157 files) and a second
    // one on 3 new files, the last backup held those 3 alone, and "restored: 3"
    // left 157 files in a backup nobody looked at. Each file is taken from the
    // latest backup that holds it.
    // (The backups of every AI of the computer stand together: only this one's files come back.)
    const all = OWN ? backups().map((b) => ({ ...b, files: b.files.filter((/** @type {any} */ f) => (STORES ? projectNames().includes(f.project) : !KEPT.has(f.project))) })).filter((b) => b.files.length) : [];
    if (!all.length) return { ok: false, error: "no backup of the memory on this computer" };
    const latest = new Map();
    for (const b of all) for (const f of b.files) latest.set(`${f.project}|${f.rel}`, { folder: b.folder, f });
    for (const { folder, f } of latest.values()) {
      const to = join(memoryDir(f.project), f.rel);
      if (existsSync(to) && !(f.rel === "MEMORY.md" && isPointer(to))) {
        kept.push(`${f.project}/${f.rel}`);
        continue;
      }
      mkdirSync(dirname(to), { recursive: true });
      copyFileSync(join(folder, f.project, "memory", f.rel), to);
      back++;
    }
  } else {
    // (The latest archive first: of a file put aside twice, the last version comes back, the older one stays beside.)
    for (const a of archives().reverse()) {
      const dir = memoryDir(a.project);
      const page = join(dir, "MEMORY.md");
      if (isPointer(page)) unlinkSync(page);
      for (const rel of a.files) {
        const to = join(dir, rel);
        if (existsSync(to)) {
          kept.push(`${a.project}/${rel}`);
          continue;
        }
        mkdirSync(dirname(to), { recursive: true });
        moveFile(join(a.folder, rel), to);
        moved.push({ project: a.project, folder: a.folder, rel });
        back++;
      }
      try {
        // (Emptied: the folder leaves. Not empty: it holds what was left, named above.)
        for (const sub of walkDirs(a.folder).reverse()) rmdirSync(sub);
        if (STORES) rmdirSync(dirname(a.folder));
      } catch {
        // something was left in it
      }
    }
  }
  // (Everything is back: a plan left by a run cut short has nothing more to finish.)
  rmSync(PLAN(), { force: true });
  // A lock that could not be wholly lifted is said, not answered "ok" (2026-11-21).
  const lifted = lock(false);
  return { ok: lifted.ok !== false, restored: back, moved, ...(kept.length ? { leftInPlace: kept } : {}), lock: lifted.lock ?? memoryOf(userConfig()).lock === true, ...(lifted.ok === false ? { error: lifted.error } : {}) };
}
/** A folder and the folders under it, the deepest last. */
function walkDirs(dir) {
  const out = [dir];
  let entries = [];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) if (e.isDirectory()) out.push(...walkDirs(join(dir, e.name)));
  return out;
}

/** What this computer's settings keep of this AI's memory, changed. @param {(m: any) => any} change */
function keepOf(change) {
  const id = host().id;
  setUserConfig((c) => (id === "claude" ? { memory: change(c.memory ?? {}) } : { memoryOf: { ...(c.memoryOf ?? {}), [id]: change(c.memoryOf?.[id] ?? {}) } }));
}

/**
 * THE LOCK OF AN AI OTHER THAN CLAUDE CODE: the switch of its own settings (as
 * it was before, kept to be given back), the plugin's hook and the rule. An AI
 * whose memory is not known only gets the rule.
 * @param {boolean} on
 */
function lockStores(on) {
  const mem = memoryOf(userConfig());
  /** @type {{ key?: string, value: boolean | null, table: boolean, file?: string } | undefined} */
  let before = mem.before;
  let problem = null;
  // (An AI with no switch of its own, or none known: the guard and the rule alone, and `keepsWriting` in the state.)
  if (STORES && OWN.switch) {
    const { table, key: newKey, oldKey, format } = OWN.switch;
    const { readSwitch, writeSwitch } = format === "toml" ? toml : jsonc;
    // (Of several files it may read, the last one there: it is the one that wins.)
    const places = OWN.switch.files.map((/** @type {string[]} */ f) => join(HOME, ...f));
    const file = (before && before.file ? join(HOME, before.file) : null) ?? places.findLast((/** @type {string} */ f) => existsSync(f)) ?? places.at(-1);
    const text = existsSync(file) ? readFileSync(file, "utf8") : "";
    // (Told to live in another folder, Codex reads its settings there: writing in this one would close nothing.)
    const elsewhere = on ? find().elsewhere : null;
    if (elsewhere) return { ok: false, error: `${host().name} was told to live in another folder (${fwd(elsewhere)}), whose settings this program does not touch, and the lock was not changed: ask the person to turn its memory off there` };
    // (The setting's former name, which Codex still reads, and which wins over the new one when both are written.)
    const old = oldKey ? readSwitch(text, table, oldKey) : null;
    const key = before?.key ?? (old?.ok && old.value !== null ? oldKey : newKey);
    const now = readSwitch(text, table, key);
    if (now.ok === false) {
      if (on) return { ok: false, error: `${fwd(file)} was not touched (${now.error}), and the lock was not changed: ask the person to turn the memory of ${host().name} off in its own settings, then run this again` };
      problem = `${fwd(file)} was not touched (${now.error}), so the memory setting of ${host().name} was not given back: the person turns it on in its settings if they had it`;
    } else {
      const want = on ? false : before ? before.value : now.value;
      if (now.value !== want) {
        const next = writeSwitch(text, table, key, want, { dropTable: before?.table === true });
        if (next.ok === false) return { ok: false, error: next.error };
        // (The file as it was, kept once beside it.)
        if (on && text && !existsSync(`${file}.before-brain-memory`)) writeFileSync(`${file}.before-brain-memory`, text, "utf8");
        mkdirSync(dirname(file), { recursive: true });
        writeFileAtomic(file, next.text);
        if (on && !before) before = { key, value: now.value, table: next.addedTable, ...(places.length > 1 ? { file: fwd(file).slice(fwd(HOME).length + 1) } : {}) };
      } else if (on && !before) before = { key, value: false, table: false, ...(places.length > 1 ? { file: fwd(file).slice(fwd(HOME).length + 1) } : {}) };
    }
  }
  // (A setting that could not be given back is still owed: what it was is kept for the next time.)
  keepOf(({ before: _b, lockedAt: _l, ...m }) => (on ? { ...m, lock: true, lockedAt: mem.lockedAt ?? new Date().toISOString(), ...(before ? { before } : {}) } : { ...m, lock: false, ...(problem && before ? { before } : {}) }));
  const rules = writeRulesBlock();
  return { ok: !problem, lock: on, rules: rules.file ? fwd(rules.file) : null, ...(problem ? { error: problem } : {}) };
}

/**
 * THE LOCK, on or off: Claude Code's own setting, the plugin's hook (it reads
 * this computer's settings), and the rule in the global CLAUDE.md. The setting
 * of Claude Code is given back as it was when the lock is lifted.
 */
export function lock(on) {
  if (on && hooksRun() === false && memoryOf(userConfig()).lock !== true) return hooksOff();
  if (host().id !== "claude") return lockStores(on);
  const file = SETTINGS();
  let raw = null;
  let settings = {};
  try {
    raw = readFileSync(file, "utf8");
  } catch {
    raw = null;
  }
  const mem = userConfig().memory ?? {};
  // (The lock was set, or lifted without Claude Code's setting being given back.)
  const owed = mem.lock === true || mem.autoMemoryOwed === true;
  if (raw !== null) {
    try {
      settings = JSON.parse(raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw);
      if (!settings || typeof settings !== "object" || Array.isArray(settings)) throw new Error("not an object");
    } catch {
      if (on) return { ok: false, error: `${fwd(file)} is not read as JSON: it was not touched, and the lock was not changed` };
      // LIFTING NEVER LEAVES THE GUARD UP (2026-11-21). Claude Code's settings
      // could not be read, nothing was changed, and `restore` still answered
      // "ok": the files were back and every write into them was refused. The
      // plugin's own guard and rule are lifted whatever happens; what is owed
      // to Claude Code's setting is remembered for the next `lock off`.
      setUserConfig((c) => ({ memory: { ...(c.memory ?? {}), lock: false, ...(owed && mem.autoMemoryBefore !== false ? { autoMemoryOwed: true } : {}) } }));
      const rules = writeRulesBlock();
      return { ok: false, lock: false, rules: rules.file ? fwd(rules.file) : null, error: `${fwd(file)} is not read as JSON: it was not touched, so Claude Code's own memory setting (autoMemoryEnabled) was not given back. The plugin's guard and its rule are lifted. Repair that file, then run \`memory.mjs lock off\` again.` };
    }
  }
  const write = () => {
    // (The file as it was, kept once beside it.)
    if (raw !== null && !existsSync(`${file}.before-brain-memory`)) writeFileSync(`${file}.before-brain-memory`, raw, "utf8");
    writeFileAtomic(file, `${JSON.stringify(settings, null, 2)}\n`);
  };
  if (on) {
    const before = Object.hasOwn(settings, "autoMemoryEnabled") ? settings.autoMemoryEnabled : null;
    if (settings.autoMemoryEnabled !== false) {
      settings.autoMemoryEnabled = false;
      write();
    }
    setUserConfig((c) => {
      const { autoMemoryOwed: _owed, waitsForHooks: _waits, ...now } = c.memory ?? {};
      return { memory: { ...now, lock: true, lockedAt: now.lockedAt ?? new Date().toISOString(), ...(owed ? {} : { autoMemoryBefore: before }) } };
    });
  } else {
    if (owed && settings.autoMemoryEnabled === false && mem.autoMemoryBefore !== false) {
      if (mem.autoMemoryBefore === null || mem.autoMemoryBefore === undefined) delete settings.autoMemoryEnabled;
      else settings.autoMemoryEnabled = mem.autoMemoryBefore;
      write();
    }
    setUserConfig((c) => {
      const { lockedAt: _at, autoMemoryBefore: _before, autoMemoryOwed: _owed, ...rest } = c.memory ?? {};
      return { memory: { ...rest, lock: false } };
    });
  }
  const rules = writeRulesBlock();
  return { ok: true, lock: on, autoMemory: settings.autoMemoryEnabled !== false, rules: rules.file ? fwd(rules.file) : null };
}

/**
 * WHAT IS PUT ASIDE AND NOT A NOTE YET (2026-12-25), for the start of a
 * conversation (hook-memory-left.mjs): between the day the files moved and the
 * day the last one is read, they are in no memory. Counted from the ledgers,
 * without opening the notes, and only the files this computer holds (another
 * computer of the person has the ledgers and not the files). `idle`: nobody
 * has written in these ledgers for half an hour, nor said they would.
 */
const CLAIM = () => join(HOME, ".hypervibe-brain", "memory-resume");
export function unread() {
  const files = listed(LEDGER, { open: true }).filter((i) => i.state === "todo" && i.path && existsSync(i.path)).map((i) => fwd(i.path));
  const fresh = keepsWriting() && memoryOf(userConfig()).lock === true ? find().files : 0;
  const claimed = existsSync(CLAIM()) ? statSync(CLAIM()).mtimeMs : 0;
  // (The folder that holds them all, the day's or the project's.)
  const folders = [...new Set(files.map((f) => /^(.*\/memory-archive(?:-\d{4}-\d{2}-\d{2})?)\//.exec(f)?.[1] ?? dirname(f)))].sort();
  return { files: files.length, fresh, folders, estimate: (files.length + fresh) * PER_FILE, idle: Date.now() - Math.max(touched(LEDGER), claimed) > 30 * 60_000 };
}
/** This conversation takes the reading up: the next one to open leaves it to it. */
export function claimReading() {
  mkdirSync(dirname(CLAIM()), { recursive: true });
  writeFileSync(CLAIM(), `${new Date().toISOString()}\n`, "utf8");
}

/** Backup, archive and lock, one after the other: the first that fails stops there, and says so. */
export function bring() {
  const found = find();
  if (!memoryKnown()) return { ok: false, error: `the memory of ${host().name} is not known here` };
  if (hooksRun() === false && memoryOf(userConfig()).lock !== true) return { ...hooksOff(), step: "hooks" };
  if (found.files) {
    const kept = backup();
    if (!kept.ok) return { ...kept, step: "backup" };
    const moved = archive();
    if (!moved.ok) return { ...moved, step: "archive" };
  }
  const locked = lock(true);
  return locked.ok === false ? { ...locked, step: "lock", files: found.files } : { ok: true, files: found.files, lock: true };
}

/** What the person reads in the window of `bring`. */
const SAY = {
  en: {
    title: (/** @type {string} */ ai) => `The memory of ${ai} comes into your brain`,
    intro: (/** @type {string} */ ai, /** @type {number} */ n) => [n ? `${n} file(s) are copied, the copy is checked, then they are set aside on this computer.` : "It has kept nothing yet.", `The memory of ${ai} is then turned off: what it learns goes into your brain.`, "Nothing is deleted, and uninstalling the plugin gives it all back."],
    ask: "Go ahead? (yes / no) ",
    done: (/** @type {string} */ ai) => `Done. Go back to ${ai} and say: it is done.`,
    no: "Nothing was changed.",
    failed: "It stopped there: ",
    close: "Press Enter to close this window.",
  },
  fr: {
    title: (/** @type {string} */ ai) => `La mémoire de ${ai} entre dans ton brain`,
    intro: (/** @type {string} */ ai, /** @type {number} */ n) => [n ? `${n} fichier(s) sont copiés, la copie est vérifiée, puis ils sont mis de côté sur cet ordinateur.` : "Elle n’a encore rien gardé.", `La mémoire de ${ai} est ensuite coupée : ce qu’il apprend va dans ton brain.`, "Rien n’est supprimé, et désinstaller le plugin rend tout."],
    ask: "On y va ? (oui / non) ",
    done: (/** @type {string} */ ai) => `C’est fait. Retourne dans ${ai} et dis-lui : c’est fait.`,
    no: "Rien n’a changé.",
    failed: "Arrêté là : ",
    close: "Appuie sur Entrée pour fermer cette fenêtre.",
  },
};

/** Where the memory stands: what is still in its folders, what the ledgers hold, the backup, the lock. */
export function state() {
  const found = find();
  const mine = hasBrain() ? ledgers().filter((l) => l.name.startsWith(LEDGER)) : [];
  const last = backups().at(-1);
  return {
    ok: true,
    found: { files: found.files, bytes: found.bytes, projects: found.projects.map((p) => ({ project: p.project, files: p.files, bytes: p.bytes })) },
    estimate: found.estimate,
    backedUp: found.files ? notBackedUp(found).length === 0 : null,
    ...(last ? { backup: { folder: fwd(last.folder), at: last.at, files: last.files.length } } : {}),
    ledgers: mine,
    left: mine.filter((l) => !l.closed).reduce((n, l) => n + l.left, 0),
    lock: memoryOf(userConfig()).lock === true,
    ai: String(host().name),
    known: memoryKnown(),
    // The hooks of the plugin do not run here: its memory is not to be closed (hooks-alive.mjs).
    ...(hooksRun() === false ? { hooksOff: true } : {}),
    // It has no switch to turn its memory off: it may write new files by itself, to be brought in as they come.
    ...(keepsWriting() ? { keepsWriting: true } : {}),
    // A run of `archive` that was cut short: `memory.mjs archive` finishes it.
    ...(archivePending() ? { pending: true } : {}),
  };
}

const isMain = process.argv[1] && process.argv[1].replaceAll("\\", "/").endsWith("/scripts/memory.mjs");
if (isMain) {
  const a = process.argv.slice(2);
  const out = (o) => {
    console.log(JSON.stringify(o));
    if (o.ok === false) process.exitCode = 1;
  };
  if (a[0] === "find") {
    const f = find();
    out({ ...f, projects: f.projects.map(({ list: _list, ...p }) => p) });
  } else if (a[0] === "backup") out(backup());
  else if (a[0] === "archive") out(archive());
  else if (a[0] === "state" || a[0] === undefined) out(state());
  else if (a[0] === "window") out({ ok: true, ...openTerminal(join(PLUGIN_ROOT, "scripts", "memory.mjs"), ["bring", "--brain", ROOT]), byHand: `node "${fwd(process.argv[1])}" bring` });
  else if (a[0] === "bring") {
    if (!(process.stdin.isTTY && process.stdout.isTTY)) out(bring());
    else {
      const W = SAY[(hasBrain() ? brainLang(ROOT) : osLang()) === "fr" ? "fr" : "en"];
      const ai = String(host().name);
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      const question = (/** @type {string} */ q) => new Promise((resolve) => rl.question(q, resolve));
      console.log(`\n${W.title(ai)}\n\n${W.intro(ai, find().files).join("\n")}\n`);
      if (/^\s*(oui|o|yes|y)\s*$/i.test(String(await question(W.ask)))) {
        const r = bring();
        console.log(`\n${r.ok ? W.done(ai) : `${W.failed}${/** @type {any} */ (r).error}`}\n`);
        if (!r.ok) process.exitCode = 1;
      } else console.log(`\n${W.no}\n`);
      await question(W.close);
      rl.close();
    }
  }
  // LIFTING THE LOCK IS THE PERSON'S OWN GESTURE (2026-11-27): `lock off` and
  // `restore` (which lifts it) run in a terminal of theirs, never for them
  // (trust.mjs, personAsks; the plugin's lock refuses the AI these commands).
  else if (a[0] === "lock" && a[1] === "on") out(lock(true));
  else if ((a[0] === "lock" && a[1] === "off") || a[0] === "restore") {
    if (!personAsks()) out({ ...NOT_THE_PERSON(), error: "lifting the memory's lock is the person's own gesture: they run this command themselves, in a terminal of their own", byHand: `node "${fwd(process.argv[1])}" ${a.join(" ")}` });
    // (The word typed at the keyboard: trust.mjs, keyboardWord.)
    else if (!(await keyboardWord())) out(WORD_NOT_TYPED());
    else out(a[0] === "restore" ? restore({ fromBackup: a.includes("--backup") }) : lock(false));
  }
  else {
    console.log("usage: memory.mjs find | backup | archive | window | bring | state | lock on|off | restore [--backup] (see the top of scripts/memory.mjs)");
    process.exitCode = 2;
  }
}
