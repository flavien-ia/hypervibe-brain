// give-back.mjs - What the person's AI kept in the brain, given back to the AI
// itself when the plugin is uninstalled (2026-12-22). Called by uninstall.mjs;
// it is no command of its own.
//
// WHY. The brain took in what lived in the AI's own folder: its memory, the
// person's skills, their scripts, their instructions, their guards. After an
// uninstall the AI still read them from the brain through links, so the
// brain's folder could never be moved nor put away. Here each part the person
// chooses becomes the AI's own again, as if the brain had never come.
//
// THE BRAIN KEEPS EVERYTHING. What is given is a COPY (the memory excepted: its
// files had only been put aside, and go back to their place). Nothing of the
// brain's folder is changed or removed.
//
// AND BACK AGAIN. What was given is written down with its fingerprint
// (~/.hypervibe-brain/given-back.json). When the plugin comes back, a copy
// nobody touched makes way for the brain's own; one the person changed since is
// theirs: it goes into the brain when only it changed, and is left where it is,
// and said, when both did.

import { createHash } from "node:crypto";
import { copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { blockNames, importLineOf } from "./claude-md.mjs";
import { GUARDS, PLATFORM_HOOKS, PLATFORM_SCRIPTS, PLATFORM_SKILLS, SCRIPTS, SETTINGS, SKILLS, WIRED_IN_SETTINGS, backup, guardCommand, launched, link, linkScripts, place, placementOf, readManifest, unlinkAt, wiredFor } from "./executive.mjs";
import { packagesOf } from "./hook-guard.mjs";
import { host, hostPath } from "./hosts.mjs";
import { brainLang } from "./i18n.mjs";
import { AGENTS_FILE, COMPUTER_FILE, instructionsState, link as linkInstructions, unlink as unlinkInstructions } from "./instructions.mjs";
import { HOME, ROOT, hasBrain, readJsonFile, readVault, writeFileAtomic, writeJsonAtomic } from "./lib.mjs";
import { archivedFiles, fromThisMemory, memoryDir, memoryKnown, pages, restore } from "./memory.mjs";
import { natureOf } from "./pure.mjs";
import { guardPending, keptApproval } from "./trust.mjs";

/** What can be given back, in the order it is done. */
export const PARTS = ["skills", "scripts", "instructions", "guards", "memory"];
const RECORD = join(HOME, ".hypervibe-brain", "given-back.json");
/** Where the AI finds what it learnt while the brain held its memory. */
const LEARNT = join(hostPath("home") ?? join(HOME, ".claude"), "brain-memory");
/** The lines an AI reads at each conversation: enough to know what there is, not the whole of it. */
const INDEX_LINES = 150;
const fwd = (p) => String(p).replaceAll("\\", "/");
const sha = (data) => createHash("sha256").update(data).digest("hex");
const bare = (text) => (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text).replaceAll("\r\n", "\n").trim();
const french = () => {
  try {
    return brainLang(ROOT) === "fr";
  } catch {
    return false;
  }
};
const why = (e) => String(/** @type {any} */ (e)?.message ?? e).split("\n")[0].slice(0, 240);
const record = () => readJsonFile(RECORD, {}).value ?? {};
/** What a system or a language leaves in a folder by itself: no part of what the person made. */
const LITTER = /^(\.DS_Store|Thumbs\.db|desktop\.ini|__pycache__)$/i;
const names = (dir) => {
  try {
    return readdirSync(dir, { withFileTypes: true }).filter((e) => !LITTER.test(e.name));
  } catch {
    return [];
  }
};

/** (A link inside a folder is copied as it is written: made absolute, it would lead back into the brain.) */
const COPY = { recursive: true, verbatimSymlinks: true };
/** The fingerprint of a folder: its files' names and contents (their size only for what packages and git keep). */
export function printOf(dir) {
  const h = createHash("sha256");
  const walk = (at, rel) => {
    for (const e of names(at).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const p = join(at, e.name);
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isSymbolicLink()) h.update(`${r}\0-> ${readlinkSync(p)}\0`);
      else if (e.isDirectory()) walk(p, r);
      else if (e.isFile()) h.update(`${r}\0${/(^|\/)(node_modules|\.git)\//.test(r) ? statSync(p).size : sha(readFileSync(p))}\0`);
    }
  };
  walk(dir, "");
  return h.digest("hex");
}

// ------------------------------------------------------------------ a block of the platform's instructions
const OPEN = (name) => `<!-- hypervibe-brain:${name} -->`;
const CLOSE = (name) => `<!-- /hypervibe-brain:${name} -->`;
const hostFile = () => hostPath("instructions") ?? join(HOME, ".claude", "CLAUDE.md");
const readHost = () => (existsSync(hostFile()) ? readFileSync(hostFile(), "utf8") : "");
/** What a block holds, or null. @param {string} name */
function blockOf(name) {
  const text = readHost();
  const i = text.indexOf(OPEN(name));
  const j = i < 0 ? -1 : text.indexOf(CLOSE(name), i);
  return j < 0 ? null : bare(text.slice(i + OPEN(name).length, j));
}
/** The file with a block taken out, or laid at the top. @param {string} name @param {string | null} body */
function setBlock(name, body) {
  const before = readHost();
  const nl = before.includes("\r\n") ? "\r\n" : "\n";
  const bom = before.charCodeAt(0) === 0xfeff ? before[0] : "";
  let rest = before.slice(bom.length);
  const i = rest.indexOf(OPEN(name));
  const j = i < 0 ? -1 : rest.indexOf(CLOSE(name), i);
  if (j >= 0) rest = [rest.slice(0, i).trimEnd(), rest.slice(j + CLOSE(name).length).replace(/^(\r?\n)+/, "")].filter(Boolean).join(nl + nl);
  const block = body === null ? "" : [OPEN(name), ...body.split("\n"), CLOSE(name)].join(nl);
  mkdirSync(dirname(hostFile()), { recursive: true });
  writeFileAtomic(hostFile(), bom + (block ? `${block}${nl}${rest ? `${nl}${rest}` : ""}` : rest));
}

// ------------------------------------------------------------------ what there is to give
const linkedSkills = () => names(SKILLS).filter((d) => d.isDirectory() && placementOf(join(PLATFORM_SKILLS, d.name), join(SKILLS, d.name)) === "linked").map((d) => d.name);
const readSettings = () => {
  const r = readJsonFile(SETTINGS, {});
  if (r.unreadable) throw new Error(`${fwd(SETTINGS)} cannot be read: put it right first`);
  return r.value ?? {};
};
/** The guards of the floor the platform's settings run. */
function wiredGuards(settings) {
  const found = new Set();
  const floor = `${fwd(GUARDS).toLowerCase()}/`;
  for (const groups of Object.values(settings.hooks ?? {})) for (const g of Array.isArray(groups) ? groups : []) for (const h of g?.hooks ?? []) for (const p of launched(h?.command) ?? []) if (fwd(p).toLowerCase().startsWith(floor)) found.add(basename(fwd(p)));
  return [...found];
}
/** The notes the AI wrote of what it learnt, that did not come from its own memory. */
function learntNotes() {
  return readVault().fiches.filter((f) => natureOf(f.fm.nature) && f.fm.status !== "archived" && ![f.fm.source].flat().some(fromThisMemory));
}

/** What could be given back, counted. Reads only, and never fails. */
export function giveable() {
  const none = { memory: { files: 0, learnt: 0 }, skills: 0, scripts: false, instructions: false, guards: 0 };
  if (!hasBrain()) return none;
  const safe = (fn, otherwise) => {
    try {
      return fn();
    } catch {
      return otherwise;
    }
  };
  return {
    // (Of an AI whose memory is not known, nothing was taken: what it learnt is given all the same.)
    memory: { files: safe(() => archivedFiles().length, 0), learnt: safe(() => learntNotes().length, 0) },
    skills: safe(() => linkedSkills().length, 0),
    scripts: safe(() => placementOf(PLATFORM_SCRIPTS, SCRIPTS) === "linked", false),
    instructions: safe(() => instructionsState().linked === true, false),
    guards: WIRED_IN_SETTINGS ? safe(() => wiredGuards(readSettings()).length, 0) : 0,
  };
}

// ------------------------------------------------------------------ giving
/** A link of the platform replaced by a copy of what it leads to, whole before the link goes. @param {string} at @param {string} from */
function copyInPlace(at, from) {
  const tmp = join(dirname(at), `.hypervibe-given-${basename(at)}-${process.pid}`);
  rmSync(tmp, { recursive: true, force: true });
  try {
    cpSync(from, tmp, COPY);
    const print = printOf(from);
    if (printOf(tmp) !== print) throw new Error("the copy is not the same as what the brain holds (a file changed meanwhile, or a link in it could not be copied as it is): nothing replaced");
    unlinkAt(at);
    try {
      renameSync(tmp, at);
    } catch {
      // (An antivirus holding the folder just written.) Copied instead; if that fails too, the link comes back.
      try {
        cpSync(tmp, at, COPY);
      } catch (e) {
        rmSync(at, { recursive: true, force: true });
        symlinkSync(resolve(from), at, "junction");
        throw e;
      }
    }
    return print;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const GIVE = {
  skills(rec, left) {
    rec.skills ??= {};
    let n = 0;
    for (const name of linkedSkills()) {
      try {
        rec.skills[name] = copyInPlace(join(PLATFORM_SKILLS, name), join(SKILLS, name));
        n++;
      } catch (e) {
        left.push({ what: `skill ${name}`, why: why(e) });
      }
    }
    const off = names(SKILLS).filter((d) => d.isDirectory() && !existsSync(join(PLATFORM_SKILLS, d.name))).map((d) => d.name);
    if (off.length) left.push({ what: `skill ${off.join(", ")}`, why: "switched off, or never put in place here: it stays in the brain only" });
    return n;
  },
  scripts(rec) {
    if (placementOf(PLATFORM_SCRIPTS, SCRIPTS) !== "linked") return 0;
    rec.scripts = copyInPlace(PLATFORM_SCRIPTS, SCRIPTS);
    return 1;
  },
  instructions(rec) {
    if (!instructionsState().linked) return 0;
    const note = french()
      ? "<!-- Tes consignes, rendues par Hypervibe Brain à sa désinstallation. Elles s’écrivent ici désormais. -->"
      : "<!-- Your instructions, given back by Hypervibe Brain when it was uninstalled. They are written here from now on. -->";
    const texts = [AGENTS_FILE(), COMPUTER_FILE()].filter((f) => existsSync(f)).map((f) => bare(readFileSync(f, "utf8"))).filter(Boolean);
    const body = [note, ...texts].join("\n\n");
    unlinkInstructions(); // (keeps a copy of the file first)
    setBlock("given-back", body);
    rec.instructions = sha(bare(body));
    return 1;
  },
  guards(rec, left) {
    if (!WIRED_IN_SETTINGS) return 0;
    const settings = readSettings();
    const manifest = readManifest();
    rec.guards ??= {};
    /** @type {Set<string>} */
    const given = new Set();
    for (const file of wiredGuards(settings)) {
      const waits = guardPending(file, manifest[file]);
      const files = (keptApproval("guard", file)?.files ?? []).map(String);
      const inside = files.map((f) => /^executive\/guards\/([\w.-]+)$/.exec(f)?.[1]);
      if (waits || !files.length) left.push({ what: `guard ${file}`, why: "a new version waits for the person's approval: the approved one goes on running from the brain's settings, as today" });
      else if (packagesOf(GUARDS, inside.map(String)).length) left.push({ what: `guard ${file}`, why: `it uses a package (${packagesOf(GUARDS, inside.map(String)).join(", ")}), found in the brain only: it goes on running from there, as today` });
      else if (inside.some((f) => !f)) left.push({ what: `guard ${file}`, why: "it uses other files of the brain: it goes on running from the brain, as today" });
      else if (inside.some((f) => existsSync(join(PLATFORM_HOOKS, String(f))) && sha(readFileSync(join(PLATFORM_HOOKS, String(f)))) !== sha(readFileSync(join(GUARDS, String(f)))))) left.push({ what: `guard ${file}`, why: `another file of that name is already in ${fwd(PLATFORM_HOOKS)}: it goes on running from the brain, as today` });
      else {
        mkdirSync(PLATFORM_HOOKS, { recursive: true });
        /** @type {Record<string, string>} */
        const kept = {};
        const made = rec.guards[file]?.made ?? [];
        for (const f of inside.map(String)) {
          if (!existsSync(join(PLATFORM_HOOKS, f))) made.push(f);
          copyFileSync(join(GUARDS, f), join(PLATFORM_HOOKS, f));
          kept[f] = sha(readFileSync(join(PLATFORM_HOOKS, f)));
        }
        rec.guards[file] = { files: kept, made: [...new Set(made)] };
        given.add(file);
      }
    }
    if (!given.size) return 0;
    for (const [event, groups] of Object.entries(settings.hooks ?? {})) {
      for (const group of Array.isArray(groups) ? groups : []) {
        if (!Array.isArray(group?.hooks)) continue;
        group.hooks = group.hooks.flatMap((h) => {
          const run = launched(h?.command);
          const mine = (run ?? []).filter((p) => given.has(basename(fwd(p))) && fwd(p).toLowerCase().startsWith(`${fwd(GUARDS).toLowerCase()}/`));
          if (!run || !mine.length) return [h];
          const others = run.filter((p) => !mine.includes(p));
          const own = mine.map((p) => {
            const file = basename(fwd(p));
            const line = (manifest[file]?.hooks ?? []).find((x) => x.event === event && wiredFor(event, group, x.matcher));
            const { timeout, ...rest } = h;
            const limit = line ? line.timeout : timeout;
            return { ...rest, command: ownCommand(file), ...(limit ? { timeout: limit } : {}) };
          });
          return [...own, ...(others.length ? [{ ...h, command: `${String(h.command).trim().split(/\s+"/).slice(0, 2).join(' "')} ${others.map((p) => `"${fwd(p)}"`).join(" ")}` }] : [])];
        });
      }
    }
    backup("settings.json", SETTINGS);
    writeFileAtomic(SETTINGS, `${JSON.stringify(settings, null, 2)}\n`);
    return given.size;
  },
  memory(rec, left) {
    const files = archivedFiles().map((f) => ({ ...f, hash: sha(readFileSync(join(f.folder, f.rel))) }));
    const before = pages();
    const earlier = rec.memory?.files ?? [];
    if (files.length) rec.memory = { files: [...earlier, ...files], pages: { ...(rec.memory?.pages ?? {}), ...before } };
    // (Written before anything moves: a run cut short can still be taken back.)
    writeJsonAtomic(RECORD, rec);
    /** @type {any} */
    const r = memoryKnown() && (files.length || Object.keys(before).length) ? restore({ fromBackup: !files.length }) : { ok: true, restored: 0 };
    // What came back, and only that: a version that stayed in its archive is not to be put back there.
    if (files.length) rec.memory.files = [...earlier, ...files.filter((f) => (r.moved ?? []).some((m) => m.folder === f.folder && m.rel === f.rel))];
    if (r.leftInPlace?.length) left.push({ what: `memory: ${r.leftInPlace.length} file(s)`, why: "a more recent file of that name is there: the older version stays in its archive, beside" });
    if (r.ok === false) left.push({ what: "memory", why: String(r.error) });
    return r.restored + learn(rec);
  },
};
/** The command that runs a guard from the AI's own folder, as before the brain. */
const ownCommand = (file) => `node "${fwd(join(PLATFORM_HOOKS, file))}"`;

/** (A note called "Memory" or "All" would take the place of the list, on a disk that has no case.) */
const fileOf = (f) => (/^(memory|all)$/i.test(f.slug) ? `${f.slug}-note.md` : `${f.slug}.md`);
/** What the AI learnt while the brain held its memory: one file a note, and a page it reads at each conversation. */
function learn(rec) {
  const fr = french();
  const notes = learntNotes().sort((a, b) => String(b.fm.updated ?? "").localeCompare(String(a.fm.updated ?? "")));
  if (!notes.length) return 0;
  mkdirSync(LEARNT, { recursive: true });
  const words = fr ? { lesson: "Leçons", decision: "Décisions", feedback: "Retours" } : { lesson: "Lessons", decision: "Decisions", feedback: "Feedback" };
  /** @type {Record<string, string>} */
  const kept = {};
  const write = (name, text) => {
    writeFileSync(join(LEARNT, name), text, "utf8");
    kept[name] = sha(text);
  };
  for (const f of notes) write(fileOf(f), `# ${f.fm.title}\n\n${words[natureOf(f.fm.nature)]}, ${f.fm.updated ?? ""}\n\n${f.body}\n`);
  const list = (some) => Object.keys(words).flatMap((n) => {
    const mine = some.filter((f) => natureOf(f.fm.nature) === n);
    return mine.length ? [`## ${words[n]}`, "", ...mine.map((f) => `- [${String(f.fm.title).replace(/[[\]]/g, "")}](${fileOf(f)})`), ""] : [];
  });
  const short = notes.slice(0, INDEX_LINES);
  const more = notes.length > short.length;
  write("MEMORY.md", [
    fr ? "# Ce que tu as appris de cette personne" : "# What you learnt of this person", "",
    fr ? `Ces notes viennent de son brain. Avant une tâche, ouvre dans \`${fwd(LEARNT)}\` celles qui la concernent.${more ? ` Les ${short.length} plus récentes sont ici, toutes sont dans \`ALL.md\`.` : ""}` : `These notes come from their brain. Before a task, open the ones that matter in \`${fwd(LEARNT)}\`.${more ? ` The ${short.length} latest are here, all of them are in \`ALL.md\`.` : ""}`, "",
    ...list(short),
  ].join("\n"));
  if (more) write("ALL.md", [fr ? "# Toutes les notes" : "# Every note", "", ...list(notes)].join("\n"));
  const page = fwd(join(LEARNT, "MEMORY.md"));
  // (Where no line is followed, a bare path would say nothing to the AI: it is told what it is.)
  setBlock("given-memory", host().instructions?.imports === true ? importLineOf(join(LEARNT, "MEMORY.md")) : fr ? `Ce que tu as appris de cette personne est listé dans \`${page}\`. Avant une tâche, lis cette page et ouvre les notes qui la concernent.` : `What you learnt of this person is listed in \`${page}\`. Before a task, read that page and open the notes that matter.`);
  rec.learnt = { ...(rec.learnt ?? {}), ...kept };
  return notes.length;
}

/**
 * Gives back the parts asked for. Each is tried whatever became of the others.
 * @param {string[]} parts among PARTS
 */
export function giveBack(parts) {
  if (!hasBrain()) return { given: {}, left: parts.length ? [{ what: "everything", why: "the brain's folder is not where it was: nothing could be read from it" }] : [] };
  const rec = record();
  rec.at = new Date().toISOString();
  /** @type {Record<string, number>} */
  const given = {};
  /** @type {{ what: string, why: string }[]} */
  const left = [];
  for (const part of PARTS.filter((p) => parts.includes(p))) {
    try {
      const n = GIVE[part](rec, left);
      if (n) given[part] = n;
    } catch (e) {
      left.push({ what: part, why: why(e) });
    }
    writeJsonAtomic(RECORD, rec);
  }
  // A skill that names the brain's folder goes on needing it: said, never rewritten.
  const needs = Object.keys(rec.skills ?? {}).filter((name) => {
    try {
      return fwd(readFileSync(join(PLATFORM_SKILLS, name, "SKILL.md"), "utf8")).toLowerCase().includes(fwd(ROOT).toLowerCase());
    } catch {
      return false;
    }
  });
  return { given, left, ...(given.skills && needs.length ? { stillNameTheBrain: needs } : {}) };
}

// ------------------------------------------------------------------ and back
/** One folder given, taken back into the brain's care. @returns {string | null} why it is left, or null */
function takeFolder(at, inBrain, print, lay) {
  if (!existsSync(at)) {
    if (existsSync(inBrain)) lay();
    return null;
  }
  if (lstatSync(at).isSymbolicLink()) return null;
  if (!existsSync(inBrain)) return "the brain no longer holds it";
  const here = printOf(at);
  const there = printOf(inBrain);
  // (The folder must be free to go before anything is done: a file held open would leave half of it.)
  const aside = join(dirname(at), `.hypervibe-back-${basename(at)}-${process.pid}`);
  if (here !== print && here !== there) {
    if (there !== print) return "it changed here and in the brain since: both are kept, choose one";
    // Changed here only: that version goes into the brain, the former one kept aside.
    backup(basename(inBrain), inBrain);
    const next = join(dirname(inBrain), `.hypervibe-taken-${basename(inBrain)}-${process.pid}`);
    cpSync(at, next, COPY);
    rmSync(inBrain, { recursive: true, force: true });
    renameSync(next, inBrain);
  }
  // (Kept aside before it goes, whatever it is: a copy costs nothing, a loss does.)
  backup(`given-${basename(at)}`, at);
  renameSync(at, aside);
  try {
    lay();
  } catch (e) {
    renameSync(aside, at);
    throw e;
  }
  rmSync(aside, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  return null;
}
/** Whether something undone is still to do (the plugin came back while the brain was away, or a file was held open). */
export const stillGiven = () => Boolean(record().at);

/** Undoes what was given, once the plugin is back. */
export function takeBack() {
  const rec = record();
  if (!rec.at) return { changed: false };
  // (The brain's folder is away, a disk not plugged in: nothing is undone, and it is tried again next time.)
  if (!hasBrain()) return { changed: false, left: [{ what: "what had been given back", why: "the brain's folder is not where it was: it is taken back once the brain is there again" }] };
  /** @type {string[]} */
  const back = [];
  /** @type {{ what: string, why: string }[]} */
  const left = [];
  /** What failed, kept for the next time (what was left on purpose is not). @type {any} */
  const again = {};
  const step = (what, fn, failed) => {
    try {
      const reason = fn();
      if (reason) left.push({ what, why: reason });
      else back.push(what);
    } catch (e) {
      left.push({ what, why: `${why(e)} (tried again at the next start)` });
      failed();
    }
  };
  for (const [name, print] of Object.entries(rec.skills ?? {})) step(`skill ${name}`, () => takeFolder(join(PLATFORM_SKILLS, name), join(SKILLS, name), print, () => link(name)), () => { again.skills = { ...(again.skills ?? {}), [name]: print }; });
  if (rec.scripts) step("scripts", () => takeFolder(PLATFORM_SCRIPTS, SCRIPTS, rec.scripts, () => linkScripts()), () => { again.scripts = rec.scripts; });
  if (rec.instructions) step("instructions", () => {
    const body = blockOf("given-back");
    if (body === null || sha(body) !== rec.instructions) return `they changed in ${fwd(hostFile())} since: what is new there goes into the brain first (/brain:executive), then the line that reads them from the brain is laid again`;
    setBlock("given-back", null);
    const r = linkInstructions();
    return r.ok === false ? String(r.error) : null;
  }, () => { again.instructions = rec.instructions; });
  if (Object.keys(rec.guards ?? {}).length) step("guards", () => takeGuards(rec.guards, left), () => { again.guards = rec.guards; });
  if (rec.memory?.files?.length) step("memory", () => {
    let n = 0;
    for (const f of rec.memory.files) {
      const now = join(memoryDir(f.project), f.rel);
      const then = join(f.folder, f.rel);
      if (existsSync(then) || !existsSync(now) || sha(readFileSync(now)) !== f.hash) continue;
      mkdirSync(dirname(then), { recursive: true });
      renameSync(now, then);
      n++;
    }
    for (const [project, text] of Object.entries(rec.memory.pages ?? {})) {
      const page = join(memoryDir(project), "MEMORY.md");
      if (!existsSync(page)) {
        mkdirSync(dirname(page), { recursive: true });
        writeFileSync(page, String(text), "utf8");
      }
    }
    return n < rec.memory.files.length ? `${rec.memory.files.length - n} file(s) changed since: the AI's memory holds something new for the brain (/brain:start-brain)` : null;
  }, () => { again.memory = rec.memory; });
  if (rec.learnt) step("what the AI had learnt", () => {
    let changed = 0;
    for (const [name, hash] of Object.entries(rec.learnt)) {
      const at = join(LEARNT, name);
      if (!existsSync(at)) continue;
      if (sha(readFileSync(at)) === hash) rmSync(at);
      else changed++;
    }
    if (blockNames(readHost()).includes("hypervibe-brain:given-memory")) setBlock("given-memory", null);
    if (!names(LEARNT).length) rmSync(LEARNT, { recursive: true, force: true });
    return changed || names(LEARNT).length ? `${fwd(LEARNT)} holds notes that were changed or added since: they are left there` : null;
  }, () => { again.learnt = rec.learnt; });
  // (What was given is a thing of the past; the paper that said so is kept beside, for the one who asks. What failed stays to do.)
  renameSync(RECORD, join(dirname(RECORD), "given-back.done.json"));
  if (Object.keys(again).length) writeJsonAtomic(RECORD, { at: rec.at, ...again });
  return { changed: back.length > 0, back, ...(left.length ? { left } : {}) };
}

/** The guards run from the brain again: only those nobody touched, and that the person approved here. */
function takeGuards(given, left) {
  const settings = readSettings();
  const manifest = readManifest();
  let changed = false;
  /** @type {string[]} */
  const free = [];
  for (const [file, { files, made }] of Object.entries(given)) {
    const touched = Object.entries(files).some(([f, hash]) => !existsSync(join(PLATFORM_HOOKS, f)) || sha(readFileSync(join(PLATFORM_HOOKS, f))) !== hash);
    const lines = Object.values(settings.hooks ?? {}).flatMap((groups) => (Array.isArray(groups) ? groups : []).flatMap((g) => g?.hooks ?? [])).filter((h) => h?.command === ownCommand(file));
    const reason = touched ? `it changed in ${fwd(PLATFORM_HOOKS)} since: it goes on running from there`
      : !manifest[file] || guardPending(file, manifest[file]) ? "the brain's version waits for the person's approval: this one goes on running meanwhile"
      : !lines.length ? `the line of Claude's settings that runs it was changed since: it is left as it is, with its files in ${fwd(PLATFORM_HOOKS)}`
      : null;
    if (reason) {
      left.push({ what: `guard ${file}`, why: reason });
      continue;
    }
    for (const h of lines) h.command = guardCommand(file);
    changed = true;
    free.push(...made);
  }
  if (changed) {
    backup("settings.json", SETTINGS);
    writeFileAtomic(SETTINGS, `${JSON.stringify(settings, null, 2)}\n`);
    place(); // (gathers them on one command again, and keeps their launcher up to date)
  }
  // The files laid by the uninstall leave, unless something of theirs still names one: a line of the settings, another hook.
  let kept = "";
  try {
    kept = readFileSync(SETTINGS, "utf8");
  } catch {
    return null;
  }
  const others = names(PLATFORM_HOOKS).filter((e) => e.isFile() && !free.includes(e.name)).map((e) => {
    try {
      return readFileSync(join(PLATFORM_HOOKS, e.name), "utf8");
    } catch {
      return "";
    }
  });
  const inUse = (f) => `/${basename(PLATFORM_HOOKS)}/${f}`;
  for (const f of new Set(free)) if (existsSync(join(PLATFORM_HOOKS, f)) && !kept.replaceAll("\\\\", "/").includes(inUse(f)) && !others.some((t) => t.includes(f))) {
    backup(`given-${f}`, join(PLATFORM_HOOKS, f));
    rmSync(join(PLATFORM_HOOKS, f), { force: true });
  }
  return null;
}
