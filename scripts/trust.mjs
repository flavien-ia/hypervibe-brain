#!/usr/bin/env node
// trust.mjs - What runs by itself for the brain runs only once the person has
// approved it ON THIS COMPUTER, and is asked again when it changes.
//
// WHY (2026-11-27, security audit). A brain is a folder that travels: a second
// computer, a restored copy, a pull. Some of what it holds is not knowledge,
// it decides what RUNS: a guard wired into the AI's platform, a skill listed
// to the AI, a source's program, a judge's instructions and tools, the
// registry that says which service receives which key, the folders a judge
// may open. Until then only a source's run.mjs was approved; the rest was
// taken on the brain's word, so a change that arrived by a pull was run the
// same evening. Each of these now has a FINGERPRINT (what it would run, send
// or open, read from its files), and its approval is that fingerprint, kept
// in this computer's settings (~/.hypervibe-brain/config.json, "trusted"),
// never in the brain. Whatever is not approved, or changed since, waits:
// it is not run, not asked, not opened, and the status says so.
//
// AN APPROVAL IS THE PERSON'S OWN GESTURE. It is given in a terminal of
// theirs (`guide` asks for each thing, with what it does), never by the AI: a
// command that approves refuses to run without a keyboard in front of it, and
// the plugin's lock refuses the AI such a command (hook-locks.mjs). Two
// things approve by themselves, because the person has just asked for them
// here: bringing a skill or a guard of this computer into the brain
// (executive.mjs adopt-*), and installing a standard source (the plugin's own
// code).
//
// WHAT WAS ALREADY THERE. On a computer that ran this brain before this rule,
// what was running is approved once, as it is, the first time any of this is
// asked, and written in the brain's journal: nothing stops with the update.
// From then on (and from its first day on a computer that receives the
// brain), a change waits for the person.
//
//   node scripts/trust.mjs state                 what waits for an approval on this computer
//   node scripts/trust.mjs state --causes        the same, by cause: what waits for one reason is asked at once (see "the causes")
//   node scripts/trust.mjs chat                  approves, in a conversation, what the person allowed in the
//                                                platform's confirmation (see "approving in the conversation")
//   node scripts/trust.mjs window [--dry]        opens a terminal of the person's on `guide`; on a computer that
//                                                asks for their own gesture, the accord page (see openWindow)
//   node scripts/trust.mjs guide                 (in a terminal) shows each thing that waits, and asks
//   node scripts/trust.mjs approve data <scheme>|--all      (in a terminal) a data entry of brain.json
//   node scripts/trust.mjs approve watch <folder>|--all     (in a terminal) a watched folder
//   (a source: sources.mjs trust <name>; a guard or a skill: executive.mjs trust guard|skill <name>)

import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, extname, isAbsolute, join, relative, resolve } from "node:path";
import { randomInt } from "node:crypto";
import { createInterface } from "node:readline";
import { HOME, PLUGIN_ROOT, ROOT, hasBrain, readJsonFile, setUserConfig, sha256, userConfig } from "./lib.mjs";
import { accordProblem, approvalOf, guardPlan, presenceOf, printFiles, printText, pruneCopies, sealGuard } from "./hook-guard.mjs";
import { hostId } from "./hosts.mjs";
import { logEvent } from "./journal.mjs";

const fwd = (p) => String(p).replaceAll("\\", "/");
const CASELESS = process.platform === "win32" || process.platform === "darwin";
const spelled = (p) => (CASELESS ? fwd(resolve(String(p))).toLowerCase() : fwd(resolve(String(p)))).replace(/\/+$/, "");
/** This brain, as the keys of the approvals name it. */
const BRAIN_KEY = () => fwd(ROOT);
const keyOf = (kind, name) => `${BRAIN_KEY()}::${kind}${name === undefined ? "" : `::${name}`}`;
/** A value written the same way whatever the order of its keys. */
const canonical = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const readText = (file) => {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return null;
  }
};
const readJson = (file) => readJsonFile(file, null).value;

// ------------------------------------------------------------ the person

/**
 * Whether the one who asks is the person, at a keyboard: an approval needs a
 * terminal (the AI's commands have none). A bench is let through: with
 * HVBRAIN_HOME naming another folder than the person's own, its approvals are
 * written in that throwaway folder, never in theirs.
 */
export function personAsks() {
  return Boolean(onBench() || (process.stdin.isTTY && process.stdout.isTTY));
}
/** Whether this is a bench: HVBRAIN_HOME names another folder than the person's own. */
function onBench() {
  // (As the disk knows them: another spelling of the person's own home, a
  // short name, a link to their settings, is still their home.)
  const real = (p) => {
    try {
      return spelled(realpathSync.native(p));
    } catch {
      return spelled(p);
    }
  };
  const places = (home) => [home, join(home, ".hypervibe-brain"), join(home, ".hypervibe-brain", "config.json")].map(real);
  const own = places(homedir());
  return Boolean(process.env.HVBRAIN_HOME) && !places(HOME).some((p) => own.includes(p));
}

// A WORD TYPED AT THE KEYBOARD (2026-12-09). "An approval needs a terminal (the
// AI's commands have none)" stopped being true: the desktop app gives the AI a
// tool that types one line in the person's own terminal, with a keyboard's
// terminal behind it. A command that approves there with no question asked was
// an approval the AI could give, from a file it wrote then started. Every
// gesture given in a terminal now shows a word drawn at that moment and waits
// for it to be typed: a line written beforehand cannot hold it, and that tool
// types one line, never an answer. What this does not stop is said in
// docs/approbations.md: a program written to pass for a keyboard. Only the
// computer's own gesture closes that.
/** A word a person reads and types back: five letters, drawn by the system. */
const drawnWord = () => Array.from({ length: 5 }, (_, i) => (i % 2 ? "aeiou" : "bdfgklmnprstv")[randomInt((i % 2 ? "aeiou" : "bdfgklmnprstv").length)]).join("");
/**
 * Asks one line at the keyboard. The question goes to the error output: the
 * standard output carries the command's answer, which a program that started the
 * command may be reading (an installer that approves what the person just said yes
 * to), and a question written there would be shown to nobody.
 * @param {string} question
 */
const atKeyboard = (question) =>
  new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stderr });
    rl.question(`${question} `, (typed) => {
      rl.close();
      resolve(typed);
    });
  });
/**
 * Whether the person typed the word shown. A bench has nobody at a keyboard,
 * and what it approves lands in its throwaway folder: it is not asked.
 * @param {{ bench?: boolean, word?: string, ask?: (question: string) => Promise<string> }} [o] (the bench of this very question gives its own)
 */
export async function keyboardWord({ bench = onBench(), word = drawnWord(), ask = atKeyboard } = {}) {
  if (bench) return true;
  const typed = await ask(SAY[lang()].typeWord(word));
  return String(typed ?? "").trim().toLowerCase() === word;
}
/** What a gesture answers when the word typed is not the one shown. */
export const WORD_NOT_TYPED = () => ({ ok: false, error: "the word typed at the keyboard is not the one that was shown: nothing was done. Run the command again and type the word it shows." });
/** What an approval answers when it is not the person who asks. */
export const NOT_THE_PERSON = () => ({
  ok: false,
  error: "an approval is the person's own gesture: it is never run for them. Run `trust.mjs state` and follow its `how`, which says how they approve on this computer",
  byHand: handLine(),
});
/** What a terminal's approval answers on a computer that asks for the gesture: typed here, it bears none and would not stand. */
export const GESTURE_ONLY = () => ({ ok: false, error: `this computer asks for the person's own gesture, and an approval typed in a terminal bears none: it would not stand, so nothing was approved. Tell the person, in their words: ${SAY.en.gestureOnly} You may open that page for them: ${accordLine()}` });
/** Why a terminal's approval is not taken here, or null: it is not the person who asks, or this computer asks for the gesture. */
export const noTerminalApproval = () => (!personAsks() ? NOT_THE_PERSON() : presenceHere().required ? GESTURE_ONLY() : null);
/** The command that opens the accord page of the live view for the person (live.mjs accord). */
export const accordLine = () => `node "${fwd(join(PLUGIN_ROOT, "scripts", "live.mjs"))}" accord`;
const handLine = () => `node "${fwd(join(PLUGIN_ROOT, "scripts", "trust.mjs"))}" guide`;
const windowLine = () => `node "${fwd(join(PLUGIN_ROOT, "scripts", "trust.mjs"))}" window`;
/**
 * HOW THE PERSON APPROVES ON THIS COMPUTER, in one place (2026-12-27). The
 * rules of the brain, the lock's refusals and the skills each told it their
 * own way, and none of them knew the computer: where the gesture is asked,
 * they sent the AI to a window that could approve nothing. They now all say
 * the same: `trust.mjs state`, then its `how`. `do` is what the AI does;
 * the lines beside it are the commands it names.
 * @param {boolean} gesture whether this computer asks for the person's own gesture
 */
const howHere = (gesture) => {
  if (gesture) return { do: "run `open`: it opens the page where what waits is shown, and the person gives their own gesture there (their fingerprint, their face or the computer's code). Neither a terminal nor a confirmation in the conversation approves on this computer", open: accordLine() };
  if (hostId() !== "claude") return { do: "run `window`: it opens a terminal of the person's, where they type yes or no to each question. If no window opened (`opened: false`), give them the line of `byHand` to paste in a terminal of their own", window: windowLine(), byHand: handLine() };
  return { do: "run `chat` alone on its line, with nothing chained to it: the platform shows the person what waits, and they click Allow themselves, never you. If it is refused because no confirmation can be shown, run `window` instead: it opens a terminal of theirs, where they type yes or no. If no window opened (`opened: false`), give them the line of `byHand` to paste in a terminal of their own", chat: chatLine(), window: windowLine(), byHand: handLine() };
};

// ------------------------------------------------------------ the approvals

// THE PERSON'S OWN GESTURE (2026-12-06, hook-guard.mjs "the gesture",
// presence.mjs). On a computer that holds a key of presence, an approval
// STANDS only with the gesture's signature over exactly what was approved:
// one written without it (by the terminal, by a gesture that approves what it
// brings in, by a program) is kept, and counts for nothing until the person
// gives the gesture. Checked here each time something asks, never once for all.
/** The keys of presence of this computer, and whether the gesture is asked. */
export const presenceHere = (cfg = userConfig()) => presenceOf(join(HOME, ".hypervibe-brain"), cfg);
/** What is kept for one thing, whether it stands or not, or null. */
export const keptApproval = (kind, name) => approvalOf(userConfig(), keyOf(kind, name));
/** The approval that STANDS for one thing, or null. */
export const approval = (kind, name) => {
  const cfg = userConfig();
  const record = approvalOf(cfg, keyOf(kind, name));
  return record && !accordProblem(cfg, presenceHere(cfg), keyOf(kind, name), record) ? record : null;
};
/**
 * Why a thing waits when it is as it was approved here, and that approval
 * does not stand: it bears no gesture of this computer, which asks for one.
 * ONLY WHAT DID NOT CHANGE IS SAID SO (2026-12-06). A thing that changed
 * since its approval is said changed first, whether that approval stands or
 * not: the person reads what changed in it before saying yes. Said otherwise,
 * it went with "nothing changed in them", into the one question asked right
 * after the gesture is turned on.
 */
export const NEEDS_GESTURE = "approved here without this computer's own gesture, which it now asks for";
/** Why a thing that is as it was approved waits, or null when its approval stands. */
const stands = (kind, name) => (approval(kind, name) ? null : NEEDS_GESTURE);
/**
 * Keeps approvals: `list` is [kind, name, record] each. `how` says where each
 * came from ("person", "adopted", "installed", "migration"), in the settings
 * and in the brain's journal. `signed` is the accord a gesture gave for the
 * whole list (presence.mjs): each approval names it, and it is kept beside.
 * @param {[string, string | undefined, any][]} list @param {string} how @param {{ id: string, accord: any }} [signed]
 */
export function approve(list, how, signed) {
  if (!list.length) return;
  const at = new Date().toISOString();
  setUserConfig((c) => {
    const trusted = { ...(c.trusted ?? {}) };
    for (const [kind, name, record] of list) {
      // One key a thing, whatever the spelling it had before.
      for (const k of Object.keys(trusted)) if (k !== keyOf(kind, name) && CASELESS && k.toLowerCase() === keyOf(kind, name).toLowerCase()) delete trusted[k];
      // "renewed": approved again with nothing changed, so nothing was waiting
      // for this approval (a judge's backlog is not agreed by it, judge.mjs).
      const before = trusted[keyOf(kind, name)];
      const renewed = Boolean(before?.hash) && before.hash === record?.hash;
      // EACH FILE'S OWN FINGERPRINT (2026-12-06), beside the one of the whole:
      // what changed since is then known file by file, on a brain without git too
      // (see "the causes"). Read here, once, and not at each check of the whole.
      const prints = Array.isArray(record?.files) ? { prints: filePrints(record.files) } : {};
      trusted[keyOf(kind, name)] = { ...record, ...prints, at, how, ...(renewed ? { renewed: true } : {}), ...(signed ? { accord: signed.id } : {}) };
    }
    if (!signed && !c.accords) return { trusted };
    // The accords: the new one, and those an approval still names (the others are of approvals that were replaced).
    const named = new Set(Object.values(trusted).map((r) => r?.accord).filter(Boolean));
    const accords = Object.fromEntries(Object.entries({ ...(c.accords ?? {}), ...(signed ? { [signed.id]: signed.accord } : {}) }).filter(([id]) => named.has(id)));
    return { trusted, accords };
  });
  // THE APPROVED COPY (2026-12-17, hook-guard.mjs "the approved copies"): a guard's version approved here is kept beside the settings.
  for (const [kind, name] of list) if (kind === "guard") sealApproved(String(name));
  for (const [kind, name] of list) logEvent({ act: "signal", who: how === "person" ? "person" : "trust", what: "approved", kind, ...(name === undefined ? {} : { name: String(name) }), how });
}

/** The fingerprint of each file by itself, by its path in the brain. @param {string[]} files */
export const filePrints = (files) => Object.fromEntries([...files].map(fwd).sort().map((f) => [f, printFiles(ROOT, [f])]));

// ------------------------------------------------------------ what a program runs

const SCRIPT =/\.(mjs|cjs|js|ps1|py|sh|cmd|bat)$/i;
const CODE = /\.(mjs|cjs|js)$/i;
/**
 * THE FILES A PROGRAM OF THE BRAIN RUNS WITH (2026-11-27): itself, and every
 * file of the brain it imports or starts, followed from file to file. Read
 * from its text: an import or a require of a relative path, a path put
 * together with join() or resolve() from pieces written in the file
 * (`join(ROOT, "scripts", "connectors", "x.mjs")`), any text that names a
 * script that exists, from the file's own folder or from the brain's. Only
 * files inside the brain are followed (the plugin's are the plugin's, Node's
 * are Node's). A path built at run time from something that is not written in
 * the file escapes this reading: said in docs/approbations.md.
 * @param {string[]} entries absolute paths
 * @returns {string[]} paths relative to the brain, sorted
 */
export function closure(entries) {
  const root = resolve(ROOT);
  const inside = (p) => {
    const rel = relative(root, p);
    return rel && !rel.startsWith("..") && !isAbsolute(rel) && !/(^|[\\/])(node_modules|\.git|vault|index|journal|catalogue|reviews)([\\/]|$)/.test(rel);
  };
  const isFile = (p) => {
    try {
      return statSync(p).isFile();
    } catch {
      return false;
    }
  };
  /** @type {Set<string>} */
  const seen = new Set();
  const queue = entries.map((e) => resolve(e)).filter(isFile);
  while (queue.length && seen.size < 300) {
    const file = /** @type {string} */ (queue.shift());
    if (seen.has(file)) continue;
    seen.add(file);
    if (!CODE.test(file)) continue;
    let text = "";
    try {
      if (statSync(file).size > 2_000_000) continue;
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    const named = new Set();
    const strings = (s) => [...s.matchAll(/(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g)].map((m) => m[2]);
    // Every text of the file: an import, a require, a path named as it is.
    for (const s of strings(text)) if (s && s.length < 400 && !s.includes("${")) named.add(s);
    // A path put together from pieces.
    for (const call of text.matchAll(/\b(?:join|resolve)\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)) {
      const pieces = strings(call[1]);
      for (let i = 0; i < pieces.length; i++) named.add(pieces.slice(i).join("/"));
    }
    for (const n of named) {
      const relativeOne = /^\.{1,2}[\\/]/.test(n);
      if (!relativeOne && !SCRIPT.test(n)) continue;
      const bases = relativeOne ? [dirname(file)] : [dirname(file), root];
      for (const base of bases) {
        const at = resolve(base, n);
        for (const candidate of SCRIPT.test(at) || extname(at) ? [at] : [at, `${at}.mjs`, `${at}.js`, join(at, "index.mjs"), join(at, "index.js")]) {
          if (inside(candidate) && isFile(candidate) && !seen.has(candidate)) queue.push(candidate);
        }
      }
    }
  }
  return [...seen].filter((p) => inside(p)).map((p) => fwd(relative(root, p))).sort();
}

// ------------------------------------------------------------ the executive floor

const GUARDS = () => join(ROOT, "executive", "guards");
/** What a guard's line of executive/guards.json wires: its moments, its tools, its companions. */
const wiringOf = (entry) => sha256(canonical({ hooks: (entry?.hooks ?? []).map((h) => ({ event: h.event, matcher: h.matcher ?? null, timeout: h.timeout ?? null })), with: [...(entry?.with ?? [])].map(String).sort() }));
/**
 * The fingerprint of a guard: its file, the files it uses beside it ("with"),
 * every file of the brain they import or start, and how it is wired.
 * @returns {{ hash: string, files: string[], wiring: string }}
 */
export function guardPrint(file, entry) {
  const own = [file, ...(entry?.with ?? [])].map((f) => join(GUARDS(), String(f)));
  const files = [...new Set([...own.map((p) => fwd(relative(ROOT, p))), ...closure(own)])].sort();
  return { hash: printFiles(ROOT, files), files, wiring: wiringOf(entry) };
}
/** The plugin's folder on this computer, where the copies of the approved guards are kept. */
const SETTINGS_DIR = () => join(HOME, ".hypervibe-brain");
/**
 * Keeps beside the settings the copy of the version of this guard approved
 * here (hook-guard.mjs, "the approved copies"), from the brain as it is, or,
 * with `rescue`, from the brain's git history when the brain no longer holds
 * that version (a guard approved before the copies were kept, and changed
 * since): any version whose files give the approval's fingerprint IS the
 * approved one, wherever it is read from. Returns the copy's folder, or null.
 * @param {string} file @param {{ rescue?: boolean }} [o]
 */
export function sealApproved(file, { rescue = false } = {}) {
  const cfg = userConfig();
  const key = keyOf("guard", file);
  const record = approvalOf(cfg, key);
  if (!record || !Array.isArray(record.files) || !record.files.length) return null;
  const dir = SETTINGS_DIR();
  const accord = typeof record.accord === "string" ? (cfg.accords?.[record.accord] ?? null) : null;
  let at = sealGuard(dir, key, record, accord, ROOT);
  if (!at && rescue) at = sealGuard(dir, key, record, accord, ROOT, fromHistory(record));
  if (at) pruneCopies(dir, key, userConfig());
  return at;
}
/**
 * Reads each file of an approval as it was approved: from the brain when it
 * is still so, else from the last versions git kept of it. Known file by
 * file from the approval's own prints (approve(), "prints"); an approval of
 * one file only is its own print.
 * @param {any} record @returns {(rel: string) => Buffer | string | null}
 */
function fromHistory(record) {
  const files = record.files.map(String);
  return (rel) => {
    const want = record.prints?.[rel] ?? (files.length === 1 ? record.hash : undefined);
    const now = readText(join(ROOT, rel));
    if (!want || (now !== null && printText(rel, now) === want)) return now;
    const log = spawnSync("git", ["-C", ROOT, "log", "-n", "40", "--format=%H", "--", rel], { encoding: "utf8", windowsHide: true, timeout: 15_000 });
    if (log.status !== 0) return null;
    for (const sha of String(log.stdout).split("\n").map((s) => s.trim()).filter((s) => /^[0-9a-f]{7,64}$/.test(s))) {
      const shown = spawnSync("git", ["-C", ROOT, "show", `${sha}:${rel}`], { windowsHide: true, timeout: 15_000, maxBuffer: 4_000_000 });
      if (shown.status === 0 && printText(rel, shown.stdout.toString("utf8")) === want) return shown.stdout;
    }
    return null;
  };
}
/**
 * What runs for one guard on this computer meanwhile, in the words the AI
 * passes on (hook-guard.mjs, guardPlan): { runs, meanwhile }.
 * @param {string} file
 */
export function guardRuns(file) {
  const cfg = userConfig();
  const plan = guardPlan(SETTINGS_DIR(), cfg, fwd(ROOT), String(file));
  const day = (at) => (at ? ` on ${String(at).slice(0, 10)}` : "");
  /** @type {Record<string, string>} */
  const said = {
    "approved:": "it runs as the person approved it",
    "copy:changed": `it changed since its approval: the version the person approved${day(plan.at)} runs meanwhile, from its copy kept beside the settings, and the new one waits for their approval`,
    "copy:missing": `its file is not where the brain should hold it: the version the person approved${day(plan.at)} runs meanwhile, from its copy kept beside the settings`,
    "copy:gesture": `the last version the person approved with this computer's gesture${day(plan.at)} runs meanwhile, from its copy kept beside the settings, and the new one waits for their gesture`,
    "none:never": "it does not run until the person approves it on this computer, and nothing it guards is refused meanwhile",
    "none:gesture": "no version of it was approved with this computer's gesture: it does not run until the person gives it, and nothing it guards is refused meanwhile",
    "refused:altered": "what it guards is refused meanwhile: the copy of the version the person approved, kept beside the settings, was altered, so nothing approved can run (approving it again puts the copy right)",
    "refused:absent": `what it guards is refused meanwhile: no copy of the version the person approved is kept on this computer (it was approved before the copies were kept), so nothing approved can run; approving it again ends this`,
    "refused:keys": "what it guards is refused meanwhile: this computer's keys of presence cannot be checked",
    "refused:packages": `what it guards is refused meanwhile: the version the person approved uses packages (${(plan.packages ?? []).join(", ")}) its copy beside the settings cannot hold, so it cannot run from there; approving the new version ends this`,
  };
  const runs = /** @type {string} */ (plan.runs);
  const runsCase = `${runs}:${runs === "copy" ? plan.cause : runs === "approved" ? "" : plan.why}`;
  return { runs, runsCase, meanwhile: said[runsCase] ?? "" };
}

/** Why a guard is not approved as it stands, or null. */
export function guardPending(file, entry) {
  const kept = keptApproval("guard", file);
  if (!kept) return "never approved on this computer";
  const now = guardPrint(file, entry);
  if (kept.hash !== now.hash || canonical(kept.files) !== canonical(now.files)) return "changed since its approval";
  if (kept.wiring !== now.wiring) return "its wiring (when it runs, on which tools) changed since its approval";
  return stands("guard", file);
}

/** The fingerprint of a folder of the floor: every file of it. */
function folderPrint(dir) {
  const files = [];
  const walk = (d, depth) => {
    let entries = [];
    try {
      entries = readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.name === "node_modules" || e.name === ".git" || files.length >= 2000) continue;
      const p = join(d, e.name);
      if (e.isDirectory()) {
        if (depth < 12) walk(p, depth + 1);
      } else if (e.isFile()) files.push(fwd(relative(ROOT, p)));
    }
  };
  walk(dir, 0);
  return { hash: printFiles(ROOT, files), count: files.length };
}
/** The fingerprint of a skill of the floor: every file of its folder. */
export function skillPrint(name) {
  return { hash: folderPrint(join(ROOT, "executive", "skills", String(name))).hash };
}
/**
 * Why a skill may not be LINKED as it stands, or null. A skill already linked
 * stays so while it changes: a skill is meant to be improved, by the person
 * and by their AI, and the platform reads its folder directly. The approval
 * is asked before the platform is shown a skill it did not have.
 */
export function skillPending(name) {
  const kept = keptApproval("skill", name);
  if (!kept) return "never approved on this computer";
  return kept.hash === skillPrint(name).hash ? stands("skill", name) : "changed since its approval";
}

/**
 * THE PERSON'S OWN SCRIPTS (2026-12-04): the programs their skills and their
 * routines call, kept in executive/scripts and linked from the platform's
 * folder (executive.mjs). One fingerprint for the whole folder, and the rule
 * of the skills: asked once on a computer that receives them, before the link
 * is laid; a folder already linked stays so while it changes, and nothing is
 * ever asked when a script runs.
 */
export const scriptsPrint = () => ({ hash: folderPrint(join(ROOT, "executive", "scripts")).hash });
/** How many files the folder of scripts holds. */
export const scriptsCount = () => folderPrint(join(ROOT, "executive", "scripts")).count;
/** Why the scripts may not be LINKED as they stand, or null. */
export function scriptsPending() {
  const kept = keptApproval("scripts", "scripts");
  if (!kept) return "never approved on this computer";
  return kept.hash === scriptsPrint().hash ? stands("scripts", "scripts") : "changed since its approval";
}

// ------------------------------------------------------------ the sources

const SOURCES = () => join(ROOT, "sources");
const defOf = (name) => readJson(join(SOURCES(), String(name), "source.json"));
/** What of a source.json decides what runs and what it may write: the rest (a pause, a rhythm, a cap) is the plugin's own to change. */
const EXEC_KEYS = ["kind", "live", "allowedTools", "finished", "zones", "updates", "setsTier", "contactCounts", "entries", "judge"];
/** Whether a source is one that runs by itself: a program (script, step), or a judge (a background Claude). */
export const runsAlone = (def) => Boolean(def) && (["script", "step"].includes(def.kind) || (def.kind === "claude" && def.live === true));
/**
 * The fingerprint of a source: what of its source.json decides what runs
 * (its tools above all), its instructions, its program and every file of the
 * brain that program imports or starts.
 * @returns {{ hash: string, files: string[] }}
 */
export function sourcePrint(name) {
  const dir = join(SOURCES(), String(name));
  const def = defOf(name) ?? {};
  // A judge may run programs of the brain itself ("Bash(node {brain}/x.mjs:*)", judge.mjs): they are part of what is approved.
  const programs = (Array.isArray(def.allowedTools) ? def.allowedTools : [])
    .map((t) => /^Bash\(node \{brain\}\/([\w./-]+\.mjs)(?: [\w=.\/-]+)*:\*\)$/.exec(String(t))?.[1])
    .filter((p) => p && !p.split("/").includes(".."))
    .map((p) => join(ROOT, String(p)));
  const files = [...new Set([...["run.mjs", "instructions.md"].map((f) => join(dir, f)).filter((p) => existsSync(p)).map((p) => fwd(relative(ROOT, p))), ...closure([join(dir, "run.mjs"), ...programs])])].sort();
  const exec = Object.fromEntries(EXEC_KEYS.filter((k) => def[k] !== undefined).map((k) => [k, def[k]]));
  return { hash: sha256(`${canonical(exec)}\n${printFiles(ROOT, files)}`), files };
}
/** Whether a source is approved on this computer as it stands. */
export function sourceTrusted(name) {
  settle();
  const kept = approval("source", name);
  return Boolean(kept) && kept.hash === sourcePrint(name).hash;
}
/** Why a source that runs alone is not approved as it stands, or null. */
export function sourcePending(name) {
  settle();
  const kept = keptApproval("source", name);
  if (!kept) return "never approved on this computer";
  return kept.hash === sourcePrint(name).hash ? stands("source", name) : "changed since its approval";
}
export const approveSource = (name, how) => approve([["source", name, sourcePrint(name)]], how);

// ------------------------------------------------------------ the data registry

/**
 * What an entry of brain.json's "data" would reach and with which keys: the
 * services it names (their origin: scheme, host, port), the keys it reads (by
 * their NAMES: a vault item and field, a variable of a .env), the files and
 * folders it opens, and its adapter. A route, a query or a label may change
 * without a new approval: they go to the same service with the same keys.
 */
export function dataFacts(def) {
  const hosts = new Set();
  const secrets = new Set();
  const paths = new Set();
  let explore = false;
  const walk = (v, key) => {
    if (typeof v === "string") {
      if (/^https?:\/\//i.test(v)) {
        try {
          hosts.add(new URL(v).origin);
        } catch {
          hosts.add(v);
        }
      } else if (v.startsWith("$")) secrets.add(`environment: ${v.slice(1)}`);
      return;
    }
    if (!v || typeof v !== "object") {
      if (key === "explore" && v === true) explore = true;
      return;
    }
    if (Array.isArray(v)) return void v.forEach((x) => walk(x, key));
    if (Array.isArray(v.vault)) return void secrets.add(`vault: ${v.vault.map(String).join(" / ")}`);
    if (v.env && typeof v.env === "object") return void secrets.add(`file: ${fwd(String(v.env.file ?? ""))} (${String(v.env.key ?? "")})`);
    for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  walk(def, "");
  if (typeof def?.file === "string") paths.add(fwd(def.file));
  if (def?.root) paths.add(typeof def.root === "string" ? fwd(def.root) : `root: ${String(def.root.sourceRoot ?? "")}`);
  return { adapter: String(def?.adapter ?? ""), hosts: [...hosts].sort(), secrets: [...secrets].sort(), paths: [...paths].sort(), ...(explore ? { explore: true } : {}) };
}
const dataPrint = (def) => ({ hash: sha256(canonical(dataFacts(def))) });
/** The registry as brain.json holds it. */
const registry = () => readJson(join(ROOT, "brain.json"))?.data ?? {};
/** An entry that needs no approval: the catalogue's own answers, kept in the brain. */
const needsApproval = (def) => Boolean(def) && def.adapter !== "catalogue";
/** Why a data entry is not approved as it stands, or null. */
export function dataPending(scheme, def = registry()[scheme]) {
  if (!needsApproval(def)) return null;
  settle();
  const kept = keptApproval("data", scheme);
  if (!kept) return "never approved on this computer";
  return kept.hash === dataPrint(def).hash ? stands("data", scheme) : "it names another service, other keys or another file than when it was approved";
}
/** What a tool answers for a data entry that waits: why, and what to do. */
export const dataRefusal = (scheme, why) => `the data source "${scheme}://" is not read: ${why}. An entry of the brain's registry (brain.json, data) says where keys are sent, so each one is approved by the person on each computer, in a terminal of theirs (/brain:status says what waits)`;

// ------------------------------------------------------------ the watched folders

const watchList = () => {
  const list = readJson(join(ROOT, "brain.json"))?.sources?.watch;
  return Array.isArray(list) ? list.map(String) : [];
};
/** The watched folders approved on this computer, as brain.json writes them. */
export function watchedApproved(list = watchList()) {
  settle();
  const ok = new Set((approval("watch")?.folders ?? []).map(spelled));
  return list.filter((f) => ok.has(spelled(f)));
}
/** The watched folders that wait for an approval. */
export const watchPending = (list = watchList()) => {
  const ok = new Set(watchedApproved(list).map(spelled));
  return list.filter((f) => !ok.has(spelled(f)));
};
/** Approves watched folders (all of brain.json's without a list); those no longer watched leave. */
export function approveWatch(folders, how) {
  settle();
  const now = watchList();
  const keep = new Set([...(approval("watch")?.folders ?? []), ...(folders ?? now)].map(spelled));
  approve([["watch", undefined, { folders: now.filter((f) => keep.has(spelled(f))).map(fwd) }]], how);
}

// ------------------------------------------------------------ what was already there

const sinceOf = (cfg) => {
  const all = cfg.trustSince;
  if (!all || typeof all !== "object") return null;
  const k = Object.keys(all).find((x) => spelled(x) === spelled(ROOT));
  return k ? all[k] : null;
};
/** Says that this brain is under the rule on this computer from now: nothing of it is approved by itself (a brain just created, or just received). */
export const trustFromNow = (dir) => (c) => ({ trustSince: { ...(c.trustSince ?? {}), [fwd(dir)]: new Date().toISOString() } });
let settled = false;
/**
 * WHAT WAS ALREADY RUNNING IS APPROVED ONCE (see the top). Only on a computer
 * that ran this brain before the rule (its settings bear no date for it):
 *   - a program approved under the rule of before (its run.mjs alone), still
 *     as it was approved;
 *   - a judge that has already run here (its system prompt is kept on this
 *     computer, ~/.hypervibe-brain/judge/<name>.system.md);
 *   - the data registry and the watched folders, as they are.
 * Then the date is written, and nothing is approved by itself any more.
 */
export function settle() {
  if (settled || !hasBrain()) return;
  const cfg = userConfig();
  if (sinceOf(cfg)) {
    settled = true;
    return;
  }
  /** @type {[string, string | undefined, object][]} */
  const list = [];
  let names = [];
  try {
    names = readdirSync(SOURCES());
  } catch {
    names = [];
  }
  const legacy = cfg.trustedSources ?? {};
  const legacyOf = (n) => legacy[Object.keys(legacy).find((k) => spelled(k.slice(0, k.lastIndexOf("::"))) === spelled(ROOT) && k.slice(k.lastIndexOf("::") + 2) === n) ?? ""];
  for (const n of names) {
    const def = defOf(n);
    if (!runsAlone(def)) continue;
    if (def.kind === "claude") {
      if (existsSync(join(HOME, ".hypervibe-brain", "judge", `${n}.system.md`))) list.push(["source", n, sourcePrint(n)]);
      continue;
    }
    const run = readText(join(SOURCES(), n, "run.mjs"));
    if (run !== null && legacyOf(n) === sha256(run.replace(/\r\n/g, "\n"))) list.push(["source", n, sourcePrint(n)]);
  }
  for (const [scheme, def] of Object.entries(registry())) if (needsApproval(def)) list.push(["data", scheme, dataPrint(def)]);
  const watched = watchList();
  if (watched.length) list.push(["watch", undefined, { folders: watched.map(fwd) }]);
  try {
    // IN ONE WRITE: the date and the approvals together. Written one after the
    // other, a program that asked between the two (the hub, a conversation)
    // found the rule in force and nothing approved yet, and skipped a run.
    const at = new Date().toISOString();
    let mine = false;
    setUserConfig((c) => {
      // Another program settled it meanwhile: nothing more to write.
      if (sinceOf(c)) return {};
      mine = true;
      const trusted = { ...(c.trusted ?? {}) };
      for (const [kind, name, record] of list) trusted[keyOf(kind, name)] ??= { ...record, at, how: "migration" };
      return { trustSince: { ...(c.trustSince ?? {}), [fwd(ROOT)]: at }, trusted };
    });
    if (mine) {
      for (const [kind, name] of list) logEvent({ act: "signal", who: "trust", what: "approved", kind, ...(name === undefined ? {} : { name: String(name) }), how: "migration" });
      logEvent({ act: "signal", who: "trust", what: "migrated", approved: list.map(([kind, name]) => (name === undefined ? kind : `${kind}:${name}`)) });
    }
    settled = true;
  } catch {
    // The settings cannot be written (unreadable, read-only): nothing is
    // approved, and what asks finds everything waiting, with the reason said.
    settled = true;
  }
}

// ------------------------------------------------------------ what waits

/**
 * Everything that waits for the person's approval on this computer, with what
 * the person needs to decide: what each thing is, what it says it does, why
 * it waits.
 */
export async function pending() {
  if (!hasBrain()) return { ok: true, count: 0, guards: [], skills: [], scripts: [], sources: [], data: [], watch: [] };
  settle();
  const out = { ok: true, count: 0, guards: [], skills: [], scripts: [], sources: [], data: [], watch: [] };
  try {
    const { state } = await import("./executive.mjs");
    const floor = state({ harnesses: false });
    // (What runs for it meanwhile, 2026-12-17: its approved copy, nothing, or a refusal.)
    out.guards = floor.guards.filter((g) => g.pending).map((g) => ({ file: g.file, what: g.what ?? "", hooks: g.hooks.map((h) => ({ event: h.event, matcher: h.matcher ?? "" })), why: g.pending, ...(g.runs ? { runs: g.runs, runsCase: g.runsCase, meanwhile: g.meanwhile } : {}) }));
    out.skills = [...floor.skills, ...floor.shared].filter((s) => s.pending).map((s) => ({ folder: s.folder, name: s.name ?? s.folder, description: s.description ?? "", why: s.pending }));
    if (floor.scripts?.pending) out.scripts = [{ folder: "scripts", files: floor.scripts.files, why: floor.scripts.pending }];
  } catch (e) {
    out.executiveError = String(e?.message ?? e).slice(0, 200);
  }
  let names = [];
  try {
    names = readdirSync(SOURCES());
  } catch {
    names = [];
  }
  for (const n of names.sort()) {
    const def = defOf(n);
    if (!runsAlone(def) || def.enabled === false) continue;
    const why = sourcePending(n);
    if (why) out.sources.push({ name: n, kind: def.kind === "claude" ? "judge" : def.kind, description: typeof def.description === "string" ? def.description : "", ...(Array.isArray(def.allowedTools) ? { allowedTools: def.allowedTools.map(String) } : {}), files: sourcePrint(n).files, why });
  }
  for (const [scheme, def] of Object.entries(registry())) {
    const why = dataPending(scheme, def);
    if (why) out.data.push({ scheme, tool: String(def.tool ?? scheme), ...dataFacts(def), why });
  }
  out.watch = watchPending().map(fwd);
  out.count = out.guards.length + out.skills.length + out.scripts.length + out.sources.length + out.data.length + out.watch.length;
  // THE KEYS OF PRESENCE (presence.mjs): said when the gesture is asked here, and FIRST when the key file is not what the door wrote.
  let gesture = false;
  try {
    const { presenceState } = await import("./presence.mjs");
    const ps = presenceState();
    gesture = ps.required;
    if (ps.registered || ps.changed) out.presence = { registered: ps.registered, required: ps.required, ...(ps.changed ? { changed: ps.changed, say: PRESENCE_SAY[ps.changed.what] ?? PRESENCE_SAY.replaced } : {}) };
  } catch (e) {
    out.presenceError = String(e?.message ?? e).slice(0, 200);
  }
  // (The accord page shows what waits on any computer: where the gesture is not on, it offers to turn it on.)
  if (out.count) out.page = accordLine();
  if (out.count) out.how = howHere(gesture);
  return out;
}

// ------------------------------------------------------------ what changed, in plain words

/**
 * WHAT CHANGED SINCE THE APPROVAL (2026-11-29). "Changed since its approval"
 * said nothing a person could judge: the brain is a git repository, so the
 * files of a thing that changed since the day it was approved are named, with
 * the last change and what its commit says. Not yet committed: said so.
 * @param {string[]} files paths relative to the brain
 * @param {string | undefined} since the date of the approval
 * @returns {{ files: string[], when?: string, subject?: string, uncommitted?: boolean }}
 */
export function changesSince(files, since) {
  if (!files.length || !since) return { files: [] };
  const git = (args) => spawnSync("git", ["-C", ROOT, ...args], { encoding: "utf8", timeout: 8_000, windowsHide: true });
  const changed = new Set();
  const log = git(["log", `--since=${since}`, "--name-only", "--format=", "--", ...files]);
  for (const l of String(log.stdout ?? "").split(/\r?\n/)) if (l.trim()) changed.add(fwd(l.trim()));
  const status = git(["status", "--porcelain", "--", ...files]);
  const dirty = String(status.stdout ?? "").split(/\r?\n/).filter((l) => l.trim()).map((l) => fwd(l.slice(3).trim().replace(/^"|"$/g, "")));
  for (const f of dirty) changed.add(f);
  const last = git(["log", "-1", `--since=${since}`, "--format=%cs%x09%s", "--", ...files]);
  const [when, ...rest] = String(last.stdout ?? "").trim().split("\t");
  return { files: [...changed].filter((f) => files.includes(f)).sort(), ...(when ? { when, subject: rest.join("\t").slice(0, 140) } : {}), ...(dirty.length ? { uncommitted: true } : {}) };
}

/** The tools of a judge, as a person reads them: what it may search, read, write and run. */
function toolsInWords(tools, L) {
  const out = [];
  for (const t of tools ?? []) {
    const s = String(t);
    let m;
    if ((m = /^mcp__plugin_brain_brain__(brain_\w+)$/.exec(s))) out.push(m[1]);
    else if ((m = /^Read\((.*)\)$/.exec(s))) out.push(`${L.reads} ${m[1].replace(/\{root:(\w+)\}/, (_, r) => r[0].toUpperCase() + r.slice(1)).replace(/\/\*\*$/, "")}`);
    else if ((m = /^Bash\(node \{(plugin|brain)\}\/([\w./-]+?)(?: [^:]*)?:\*\)$/.exec(s))) out.push(m[2].split("/").pop());
    else if ((m = /^Bash\(([\w.-]+):\*\)$/.exec(s))) out.push(m[1]);
    else out.push(s);
  }
  return out.join(", ");
}

/**
 * One thing that waits, in the words a person who is not technical reads: what
 * it is, what it says it does, why it asks (with what changed), and, on
 * request, its files and tools. Shared by the conversation's confirmation and
 * by the terminal.
 */
function plain(item, L) {
  // (Its first sentence, without the full stop the line itself ends with.)
  const first = (t) => safe(String(t ?? "").split(/(?<=[.!?])\s/)[0]).trim().replace(/\.+$/, "");
  const said = (t) => (t ? `${L.does} ${first(t)}` : L.saysNothing);
  let what;
  let does;
  let files = [];
  let kept;
  const extra = [];
  if (item.kind === "guard") {
    what = L.aGuard(safe(item.file));
    does = item.what ? said(item.what.split("\n")[0]) : L.saysNothing;
    // What runs meanwhile (2026-12-17): the person knows the new version waits, and what guards them until then.
    const meanwhile = L.guardMeanwhile?.[item.runsCase ?? ""];
    if (meanwhile) does += ` (${meanwhile})`;
    kept = keptApproval("guard", item.file);
    files = filesOfItem(item);
    extra.push(`${L.when} ${item.hooks.map((h) => `${h.event}${h.matcher ? ` (${h.matcher})` : ""}`).join(", ") || "?"}`);
  } else if (item.kind === "skill") {
    what = L.aSkill(safe(item.name));
    does = said(item.description);
    kept = keptApproval("skill", item.folder);
  } else if (item.kind === "scripts") {
    what = L.theScripts(item.files ?? 0);
    does = L.scriptsDo;
    kept = keptApproval("scripts", "scripts");
  } else if (item.kind === "source") {
    what = item.sourceKind === "judge" ? L.aJudge(safe(item.name)) : L.aProgram(safe(item.name));
    does = said(item.description);
    files = item.files ?? [];
    kept = keptApproval("source", item.name);
    if (item.allowedTools) extra.push(`${L.tools} ${toolsInWords(item.allowedTools, L)}`);
  } else if (item.kind === "data") {
    what = L.aData(safe(item.scheme));
    does = item.hosts?.length ? `${L.speaksTo} ${safe(item.hosts.join(", "))}` : L.saysNothing;
    kept = keptApproval("data", item.scheme);
    // What leaves the computer is the point here: always said, never on request only.
    if (item.secrets?.length) does += `. ${L.sends} ${safe(item.secrets.join(", "))}`;
    if (item.paths?.length) extra.push(`${L.opens} ${item.paths.join(", ")}`);
  } else {
    what = L.aFolder(safe(item.folder));
    does = L.folderDoes;
  }
  let why = L.whyNew;
  if (item.why === NEEDS_GESTURE) why = L.whyGesture;
  else if (item.why && item.why !== "never approved on this computer") {
    const c = changedOf(item);
    const day = (d) => L.day(d);
    why = c.files.length
      ? `${L.whyChanged(kept?.at ? day(kept.at.slice(0, 10)) : "")} ${safe(c.files.join(", "))}${c.when ? ` (${L.lastChange(day(c.when), safe(c.subject))})` : ""}${c.uncommitted ? ` ${L.notCommitted}` : ""}.`
      : `${L.whyChanged(kept?.at ? day(kept.at.slice(0, 10)) : "")} ${WHY_FR[item.why] && L === SAY.fr ? WHY_FR[item.why] : item.why}.`;
  }
  return { what, does, why, detail: [...extra, ...(files.length ? [`${L.files} ${files.join(", ")}`] : [])].map(safe) };
}

/** Everything that waits, as one list of things with their kind. */
function itemsOf(p) {
  return [
    ...p.guards.map((g) => ({ kind: "guard", ...g })),
    ...p.skills.map((s) => ({ kind: "skill", ...s })),
    ...(p.scripts ?? []).map((s) => ({ kind: "scripts", ...s })),
    ...p.sources.map((s) => ({ ...s, kind: "source", sourceKind: s.kind })),
    ...p.data.map((d) => ({ kind: "data", ...d })),
    ...p.watch.map((f) => ({ kind: "watch", folder: f, why: (keptApproval("watch")?.folders ?? []).map(spelled).includes(spelled(f)) ? NEEDS_GESTURE : "never approved on this computer" })),
  ];
}

/** What to tell the person when the keys of presence are not what the door registered (in English: the AI passes it on in their words). */
const PRESENCE_SAY = {
  replaced: "Tell the person first, before anything else: the key that proves their presence on this computer is not the one they registered through their brain's page. A program may have replaced it, and what it approved cannot be told from what they approved. They take the keys away from their own keyboard (presence.mjs reset), register their gesture again, and read what waits before saying yes.",
  gone: "Tell the person first, before anything else: a key that proves their presence was registered on this computer and its file is gone. Nothing of their brain runs by itself meanwhile. They take what is left away from their own keyboard (presence.mjs reset), then register their gesture again.",
  unreadable: "Tell the person first, before anything else: the file of the keys that prove their presence on this computer cannot be read. Nothing of their brain runs by itself meanwhile. They take the keys away from their own keyboard (presence.mjs reset), then register their gesture again.",
};

/**
 * THE LOT A GESTURE APPROVES (presence.mjs): the things that wait now (all, or
 * those named "kind:name"), each with the approval that would be kept for it
 * as it stands at this instant. Read twice, at the question and at the
 * answer: what changed in between approves nothing.
 * @param {string[]} [things]
 */
export async function lotOf(things) {
  const p = await pending();
  const manifest = readJson(join(ROOT, "executive", "guards.json")) ?? {};
  const thing = (i) => `${i.kind}:${nameOf(i)}`;
  // (A guard whose line of guards.json is not well formed is never approved: it waits for the person to put the line right.)
  const all = itemsOf(p).filter((i) => i.kind !== "guard" || i.why === guardPending(i.file, manifest[i.file]));
  if (things !== undefined && (!Array.isArray(things) || !things.length || things.some((x) => !all.some((i) => thing(i) === String(x))))) return { ok: false, why: "one of the things named does not wait for an approval on this computer (or nothing was named)" };
  const wanted = things === undefined ? all : all.filter((i) => things.map(String).includes(thing(i)));
  if (!wanted.length) return { ok: false, why: "nothing waits for an approval on this computer" };
  /** @type {[string, string | undefined, any][]} */
  const list = [];
  const folders = wanted.filter((i) => i.kind === "watch").map((i) => i.folder);
  for (const i of wanted) if (i.kind !== "watch") list.push([i.kind, nameOf(i), printOf(i)]);
  if (folders.length) {
    // One approval holds every watched folder: those that stand, and those of this lot.
    const now = watchList();
    const keep = new Set([...(approval("watch")?.folders ?? []), ...folders].map(spelled));
    list.push(["watch", undefined, { folders: now.filter((x) => keep.has(spelled(x))).map(fwd) }]);
  }
  return { ok: true, list, things: wanted.map(thing).sort(), keyOf };
}

/**
 * WHAT WAITS, FOR A PAGE (the live view's accord page): by cause, each thing
 * with what a person needs to decide, as facts and not as sentences (the page
 * words them in the person's language): what it is, what it says it does,
 * the files it runs with, what a judge may use, where a data entry sends
 * keys. Read afresh at each call: a page stays open for hours.
 */
export async function causesForPage() {
  changedMemo.clear();
  const p = await pending();
  const first = (text) => safe(String(text ?? "").split("\n")[0]).trim().slice(0, 300);
  const groups = await causes(p);
  return {
    ok: true,
    count: p.count,
    ...(p.presence ? { presence: p.presence } : {}),
    causes: groups.map(({ items, ...c }) => ({
      ...c,
      ...(c.files ? { files: c.files.map(safe) } : {}),
      ...(c.subject ? { subject: safe(c.subject) } : {}),
      ...(c.lines ? { lines: c.lines.slice(0, 40).map((l) => String(l).replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]+/g, "")) } : {}),
      things: items.map((i) => ({
        thing: `${i.kind}:${nameOf(i)}`,
        kind: i.kind === "source" && i.sourceKind === "judge" ? "judge" : i.kind,
        name: safe(i.kind === "skill" ? (i.name ?? i.folder) : nameOf(i)),
        says: first(i.kind === "guard" ? i.what : i.description),
        fresh: !i.why || i.why === "never approved on this computer",
        ...(i.kind === "guard" ? { moments: (i.hooks ?? []).map((h) => safe(`${h.event}${h.matcher ? ` (${h.matcher})` : ""}`)) } : {}),
        ...(i.kind === "guard" || i.kind === "source" ? { files: filesOfItem(i).map(safe) } : {}),
        ...(i.kind === "scripts" ? { count: i.files ?? 0 } : {}),
        ...(Array.isArray(i.allowedTools) ? { tools: i.allowedTools.map(safe).slice(0, 40) } : {}),
        ...(i.kind === "data" ? { hosts: (i.hosts ?? []).map(safe), secrets: (i.secrets ?? []).map(safe), paths: (i.paths ?? []).map(safe) } : {}),
      })),
    })),
  };
}

// ------------------------------------------------------------ the causes

// WHAT WAITS IS ASKED BY CAUSE (2026-12-06). One shared file of a brain
// changed by two lines; twelve sources ran with it, and the terminal asked
// twelve questions in a row, each naming the same file. What waits for the
// same reason is now ONE question: the cause is said once (the file that
// changed, what changed in it), then what runs with it, and one yes approves
// the lot. The person may still choose among them. The causes:
//   - "changed": the things whose approved files changed are grouped by the
//     files that changed (the same ones: one group);
//   - "new": what was never approved on this computer, by kind (the guards,
//     the skills, the programs, the watched folders): a brain that arrives;
//   - "alone": everything else is asked by itself. A data entry above all:
//     where keys are sent is read entry by entry, never in a lot.
// WHICH FILES CHANGED is read from the fingerprints kept file by file with
// the approval (approve(), "prints"): exact, and it needs no git. An approval
// of before that rule has none: git says which files moved since its date.
// WHAT CHANGED IN A FILE is git's to say, when the brain has it: the lines
// removed and added since the save whose file was the approved one.

/** A text of the brain as a terminal or a confirmation shows it: on one line, with no character that drives a screen. */
const safe = (t) => String(t ?? "").replace(/[\x00-\x1f\x7f-\x9f]+/g, (m) => (/[\n\r\t]/.test(m) ? " " : ""));
/** The files one thing that waits runs with (a guard, a source), as they are now. */
function filesOfItem(item) {
  try {
    if (item.kind === "guard") return guardPrint(item.file, (readJson(join(ROOT, "executive", "guards.json")) ?? {})[item.file]).files;
    if (item.kind === "source") return item.files ?? sourcePrint(item.name).files;
  } catch {
    // unreadable: no file to name
  }
  return [];
}
/** @type {Map<string, { files: string[], when?: string, subject?: string, uncommitted?: boolean }>} */
const changedMemo = new Map();
/** The files of one thing that changed since its approval (read once a run). */
function changedOf(item) {
  const key = `${item.kind}::${nameOf(item)}`;
  const known = changedMemo.get(key);
  if (known) return known;
  const kept = item.kind === "watch" ? null : keptApproval(item.kind, nameOf(item));
  const files = filesOfItem(item);
  let out;
  if (kept?.prints && typeof kept.prints === "object") {
    const now = filePrints(files);
    const changed = [...new Set([...Object.keys(kept.prints), ...Object.keys(now)])].filter((f) => kept.prints[f] !== now[f]).sort();
    const said = changed.length ? changesSince(changed, kept.at) : { files: [] };
    out = { files: changed, ...(said.when ? { when: said.when, subject: said.subject } : {}), ...(said.uncommitted ? { uncommitted: true } : {}) };
  } else out = changesSince(files, kept?.at);
  changedMemo.set(key, out);
  return out;
}

/**
 * The lines removed and added in files since their approval, as git knows
 * them. For each file, the save to compare with is the latest one whose file
 * is the approved one (its fingerprint); without a fingerprint, or when the
 * approved file was never saved as it was, the last save before the approval.
 * @param {string[]} files paths relative to the brain
 * @param {{ prints?: Record<string, string>, since?: string }} approved
 * @returns {{ added: number, removed: number, lines: string[] } | null} null: git does not say
 */
export function linesChanged(files, approved) {
  if (!files.length) return null;
  const git = (args) => spawnSync("git", ["-C", ROOT, ...args], { encoding: "utf8", timeout: 8_000, windowsHide: true, maxBuffer: 8_000_000 });
  const commit = (text) => (/^[0-9a-f]{7,64}$/.test(String(text ?? "").trim()) ? String(text).trim() : null);
  let byDate;
  const before = () => (byDate ??= approved?.since ? commit(git(["rev-list", "-1", `--before=${approved.since}`, "HEAD"]).stdout) : null);
  let added = 0;
  let removed = 0;
  const lines = [];
  for (const file of files) {
    let base = null;
    const print = approved?.prints?.[file];
    if (print) {
      for (const c of String(git(["log", "-n", "30", "--format=%H", "--", file]).stdout ?? "").split(/\r?\n/).map(commit).filter(Boolean)) {
        const then = git(["show", `${c}:./${file}`]);
        if (then.status === 0 && sha256(`${file}\n${sha256(String(then.stdout).replace(/\r\n/g, "\n"))}\n`) === print) {
          base = c;
          break;
        }
      }
    }
    base ??= before();
    if (!base) continue;
    const d = git(["diff", "--no-color", "--no-ext-diff", "-U0", base, "--", file]);
    if (d.status !== 0) continue;
    for (const l of String(d.stdout ?? "").split(/\r?\n/)) {
      if (!/^[+-]/.test(l) || /^(\+\+\+|---)( |$)/.test(l)) continue;
      if (l[0] === "+") added++;
      else removed++;
      if (lines.length < 40) lines.push(`${l[0]} ${safe(l.slice(1)).trim().slice(0, 160)}`);
    }
  }
  return added + removed ? { added, removed, lines } : null;
}

/**
 * Everything that waits, by cause (see above), in the order things are asked.
 * @param {Awaited<ReturnType<typeof pending>>} [p]
 * @returns {Promise<{ why: "changed" | "new" | "alone" | "gesture", kind?: string, files?: string[], when?: string, subject?: string, uncommitted?: boolean, added?: number, removed?: number, lines?: string[], items: any[] }[]>}
 */
export async function causes(p) {
  const all = itemsOf(p ?? (await pending()));
  /** @type {Map<string, any>} */
  const groups = new Map();
  let alone = 0;
  for (const item of all) {
    const fresh = !item.why || item.why === "never approved on this computer";
    let key = `alone:${alone++}`;
    let group = { why: "alone", items: [] };
    if (item.why === NEEDS_GESTURE) {
      // Approved here before the computer asked for the gesture, and unchanged since: one question for all of it.
      key = "gesture";
      group = { why: "gesture", items: [] };
    } else if (item.kind !== "data" && item.kind !== "scripts") {
      if (fresh) {
        key = `new:${item.kind}`;
        group = { why: "new", kind: item.kind, items: [] };
      } else {
        const c = changedOf(item);
        if (c.files.length) {
          key = `changed:${c.files.join("|")}`;
          group = { why: "changed", files: c.files, ...(c.when ? { when: c.when, subject: c.subject } : {}), ...(c.uncommitted ? { uncommitted: true } : {}), items: [] };
        }
      }
    }
    if (!groups.has(key)) groups.set(key, group);
    groups.get(key).items.push(item);
  }
  for (const g of groups.values()) {
    if (g.why !== "changed") continue;
    // (Compared with the approval of the first thing of the group: the same files changed for all.)
    const kept = keptApproval(g.items[0].kind, nameOf(g.items[0]));
    const said = linesChanged(g.files, { prints: kept?.prints, since: kept?.at });
    if (said) Object.assign(g, said);
  }
  return [...groups.values()];
}

/**
 * One cause that holds several things, in the words a person reads: its
 * title, what follows it (what changed, then each thing with what it says it
 * does), and what `details` adds. Shared by the terminal and the conversation.
 */
function groupWords(group, L) {
  const each = group.items.map((it) => plain(it, L));
  const list = each.map((w, i) => `${i + 1}. ${w.what}. ${w.does}.`);
  const detail = [];
  const body = [];
  let title;
  if (group.why === "changed") {
    title = `${L.groupChanged(group.files.map(safe))}${group.when ? ` (${L.lastChange(L.day(group.when), safe(group.subject))})` : ""}${group.uncommitted ? ` ${L.notCommitted}` : ""}.`;
    if (group.lines?.length) {
      body.push(L.whatChanged(group.removed, group.added), ...group.lines.slice(0, 8).map((l) => `  ${l}`));
      if (group.added + group.removed > 8) body.push(`  ${L.moreLines(group.added + group.removed - 8)}`);
      if (group.lines.length > 8) detail.push(L.whatChanged(group.removed, group.added), ...group.lines.map((l) => `  ${l}`));
    }
    body.push(L.groupRuns(group.items.length));
  } else if (group.why === "gesture") {
    title = L.groupGesture(group.items.length);
  } else {
    title = L.groupNew[group.kind](group.items.length);
    if (group.kind === "skill") body.push(L.skillNote);
  }
  body.push(...list);
  each.forEach((w, i) => detail.push(`${i + 1}. ${w.what}`, ...(w.detail.length ? w.detail.map((l) => `   ${l}`) : ["   -"])));
  return { title, body, detail, each };
}

// ------------------------------------------------------------ approving in the conversation

/**
 * APPROVING IN THE CONVERSATION (2026-11-29, the author's decision). The terminal
 * window kept the approval out of the AI's reach, but a person who is not
 * technical read it badly (Enter left everything waiting). The approval is now
 * asked by default in the conversation itself, in the platform's own
 * confirmation, which the AI cannot answer:
 *   1. the AI runs `trust.mjs chat`, and nothing else on that line;
 *   2. the plugin's lock (hook-locks.mjs) sees it, lists what waits, writes a
 *      ticket beside the settings (what was shown, with each fingerprint, for
 *      ten minutes) and answers "ask": the platform shows the person what
 *      waits and what changed, and asks them;
 *   3. only if they allow it does the command run: it takes the ticket, and
 *      approves what it shows, as long as nothing changed since it was shown.
 * Without the lock (another tool than Claude Code, the plugin's hooks not
 * loaded) there is no ticket and the command refuses; when the session skips
 * confirmations (bypassPermissions, dontAsk) the lock refuses it: in both
 * cases the window is opened instead. On a computer that asks for the person's
 * own gesture, neither would do: the accord page is named, whatever the session
 * and the platform (said first since 2026-12-27: a session that skips
 * confirmations was sent to a window that could approve nothing).
 * The ticket is written by the lock only:
 * the lock refuses the AI any write to it (lock-paths.mjs, settingsRefusal).
 */
export const TICKET = () => join(HOME, ".hypervibe-brain", "approval-ticket.json");
const TICKET_MINUTES = 10;
const chatLine = () => `node "${fwd(join(PLUGIN_ROOT, "scripts", "trust.mjs"))}" chat`;
const NOTHING_WAITS = "Nothing waits for the person's approval on this computer: there is nothing to approve.";
/** The modes of a session in which a confirmation is not shown to anybody. */
const NO_CONFIRMATION = new Set(["bypassPermissions", "dontAsk"]);

/** The fingerprint of one thing that waits, as the ticket keeps it and the approval writes it. */
function printOf(item) {
  if (item.kind === "guard") {
    const manifest = readJson(join(ROOT, "executive", "guards.json")) ?? {};
    return guardPrint(item.file, manifest[item.file]);
  }
  if (item.kind === "skill") return skillPrint(item.folder);
  if (item.kind === "scripts") return scriptsPrint();
  if (item.kind === "source") return sourcePrint(item.name);
  if (item.kind === "data") return dataPrint(registry()[item.scheme]);
  return { folder: fwd(item.folder) };
}
const nameOf = (item) => (item.kind === "guard" ? item.file : item.kind === "skill" ? item.folder : item.kind === "scripts" ? "scripts" : item.kind === "source" ? item.name : item.kind === "data" ? item.scheme : fwd(item.folder));

/**
 * The lock's answer to `trust.mjs chat` (hook-locks.mjs): the confirmation
 * the platform shows, or a refusal that says what to do instead.
 * @param {{ permission_mode?: string }} input what Claude Code handed the hook
 * @returns {Promise<string>} the hook's answer, as JSON
 */
export async function chatAsk(input) {
  const L = SAY[lang()];
  const answer = (decision, reason) => JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: decision, permissionDecisionReason: reason } });
  if (!hasBrain()) return answer("deny", "No brain is set up on this computer: nothing waits for an approval.");
  // THE GESTURE FIRST: where it is asked, the platform's confirmation is only a click, and a terminal approves nothing either.
  if (presenceHere().required) {
    if (!(await pending()).count) return answer("deny", NOTHING_WAITS);
    return answer("deny", `This computer asks for the person's own gesture, which a confirmation in the conversation cannot give. Open the page where they give it: ${accordLine()}. Tell them, in their words: ${L.gestureOnly} Do not run this command again.`);
  }
  // ONLY WHERE THE PERSON ALONE ANSWERS (2026-12-25). Codex runs the command as if nothing had been asked, OpenCode
  // and Mistral Vibe let it through when it comes back: there the AI would approve by itself. No ticket is written.
  if (hostId() !== "claude") {
    return answer("deny", `This assistant cannot show the person a confirmation that only they answer, so nothing is approved from the conversation here. Open the window instead, where they answer in a terminal of their own: node "${fwd(join(PLUGIN_ROOT, "scripts", "trust.mjs"))}" window. Tell them to type "oui" (or "yes") to each question they agree to. Do not run this command again.`);
  }
  const mode = String(input?.permission_mode ?? "");
  if (NO_CONFIRMATION.has(mode)) {
    return answer("deny", `This session skips the confirmations (${mode}), so the person cannot be asked here. Open the window instead, where they answer in a terminal of their own: node "${fwd(join(PLUGIN_ROOT, "scripts", "trust.mjs"))}" window. Tell them to type "oui" (or "yes") to each question they agree to: what waits for the same reason is asked at once.`);
  }
  const p = await pending();
  if (!p.count) return answer("deny", NOTHING_WAITS);
  const items = itemsOf(p);
  // BY CAUSE (2026-12-06, see "the causes"): a cause is said once, with what
  // changed, then what runs with it. Eight causes at most are shown at once,
  // and the ticket holds every thing of the causes shown: Allow approves them.
  const groups = (await causes(p)).slice(0, 8);
  const shown = groups.flatMap((g) => g.items);
  const lines = groups.flatMap((g, i) => {
    if (g.items.length === 1) {
      const w = plain(g.items[0], L);
      return [`${i + 1}. ${w.what}. ${w.does}. ${w.why}`];
    }
    const w = groupWords(g, L);
    return [`${i + 1}. ${w.title}`, ...w.body.map((l) => `   ${l}`)];
  });
  const more = items.length - shown.length;
  const ticket = { brain: fwd(ROOT), at: new Date().toISOString(), until: new Date(Date.now() + TICKET_MINUTES * 60_000).toISOString(), items: shown.map((it) => ({ kind: it.kind, name: nameOf(it), print: printOf(it) })) };
  try {
    const { writeFileAtomic } = await import("./lib.mjs");
    writeFileAtomic(TICKET(), `${JSON.stringify(ticket, null, 2)}\n`);
  } catch (e) {
    return answer("deny", `The approval could not be prepared (${String(e?.message ?? e).slice(0, 120)}). Open the window instead: node "${fwd(join(PLUGIN_ROOT, "scripts", "trust.mjs"))}" window.`);
  }
  return answer("ask", [L.chatTitle(items.length), "", ...lines, ...(more > 0 ? ["", L.chatMore(more)] : []), "", L.chatHow].join("\n"));
}

/**
 * `trust.mjs chat`, once the person allowed it in the confirmation: approves
 * what the ticket shows, each thing only if it is still as it was shown.
 */
async function chatApprove() {
  if (hasBrain() && presenceHere().required) return { ok: false, error: `this computer asks for the person's own gesture, which a confirmation in the conversation cannot give. Open the page where they give it (the line in "open"), and tell them, in their words: ${SAY[lang()].gestureOnly}`, open: accordLine() };
  const file = TICKET();
  const t = readJsonFile(file, null).value;
  // Taken at once, whatever follows: a ticket serves once.
  try {
    const { rmSync } = await import("node:fs");
    rmSync(file, { force: true });
  } catch {
    // below
  }
  const refused = {
    ok: false,
    error: "no confirmation was shown to the person for this approval (the brain plugin's hook did not run, or the session skips confirmations). Open the window instead, where they answer in a terminal of their own",
    window: `node "${fwd(join(PLUGIN_ROOT, "scripts", "trust.mjs"))}" window`,
  };
  if (!t || typeof t !== "object" || !Array.isArray(t.items)) return refused;
  if (spelled(t.brain ?? "") !== spelled(ROOT) || !(Date.parse(t.until) > Date.now())) return refused;
  settle();
  const executive = t.items.some((i) => i.kind === "guard" || i.kind === "skill" || i.kind === "scripts") ? await import("./executive.mjs") : null;
  const approved = [];
  const skipped = [];
  for (const i of t.items) {
    const now = printOf({ kind: i.kind, file: i.name, folder: i.name, name: i.name, scheme: i.name });
    if (canonical(now) !== canonical(i.print)) {
      skipped.push(`${i.kind} ${i.name}: changed since it was shown`);
      continue;
    }
    if (i.kind === "guard" || i.kind === "skill" || i.kind === "scripts") {
      const r = executive.trust(i.kind, i.name);
      if (r.ok === false) {
        skipped.push(`${i.kind} ${i.name}: ${r.error}`);
        continue;
      }
    } else if (i.kind === "watch") approveWatch([i.name], "person");
    else approve([[i.kind, i.name, now]], "person");
    approved.push(`${i.kind} ${i.name}`);
  }
  logEvent({ act: "signal", who: "person", what: "approved-in-conversation", approved, skipped });
  const left = (await pending()).count;
  return { ok: true, approved, ...(skipped.length ? { skipped } : {}), left };
}

// ------------------------------------------------------------ the person's terminal

const SAY = {
  en: {
    title: "Hypervibe Brain: what waits for your approval on this computer",
    none: "Nothing waits for your approval. You can close this window.",
    intro: [
      "Some programs of your brain are new on this computer, or have changed. For your safety, they do not run until you say yes.",
      "For each one, type yes to approve it or no to leave it stopped, then press Enter. Type details to see its files and tools first.",
      "When several wait for the same reason, they are asked together: yes approves them all, choose lets you decide one by one.",
    ],
    ask: "  Approve it? (yes / no / details) ",
    again: "  Type yes, no or details.",
    askGroup: "  Approve them all? (yes / no / choose / details) ",
    againGroup: "  Type yes, no, choose or details.",
    askOne: (i, what) => `  ${i}. ${what}: approve it? (yes / no) `,
    againOne: "  Type yes or no.",
    groupChanged: (files) => (files.length === 1 ? `The file ${files[0]} has changed since your approval` : `${files.length} files have changed since your approval (${files.join(", ")})`),
    whatChanged: (removed, added) => `What changed (${removed} line${removed === 1 ? "" : "s"} removed, ${added} added):`,
    moreLines: (n) => `... and ${n} more line${n === 1 ? "" : "s"}`,
    groupRuns: (n) => `${n} things of your brain run with it, and wait for your approval to run again:`,
    groupGesture: (n) => `${n} things were approved on this computer before it asked for your own gesture. Nothing changed in them; they wait for it once:`,
    whyGesture: "Why it asks: it was approved here before this computer asked for your own gesture.",
    gestureOnly: "This computer asks for your own gesture (your fingerprint, your face or its code) before anything of your brain runs by itself. It is given on the page of your brain's live view, where what waits is shown: in a conversation, say \"open my brain's view\". Nothing was approved here.",
    groupNew: {
      guard: (n) => `${n} guards are new on this computer:`,
      skill: (n) => `${n} of your skills wait to be shown to your AI on this computer:`,
      source: (n) => `${n} programs of your brain are new on this computer:`,
      watch: (n) => `${n} watched folders are new on this computer:`,
    },
    skillNote: "A skill runs nothing by itself: your AI follows it when you call it.",
    yes: /^\s*(y|yes|o|oui)\s*$/i,
    no: /^\s*(n|no|non)\s*$/i,
    choose: /^\s*(c|choose|choisir)\s*$/i,
    details: /^\s*(d|details?|détails?|detail)\s*$/i,
    done: (n, left) => (left ? `${n} approved. ${left} left stopped: they will not run until you approve them.` : `${n} approved. Everything runs again.`),
    reopen: (line) => `To come back to it later: in a Claude conversation, say "approve what waits in my brain". Or paste this in a terminal: ${line}`,
    close: "Press Enter to close this window.",
    noTty: "This command asks its questions in a terminal window.",
    typeWord: (word) => `To confirm that it is you, at your keyboard, type this word then Enter: ${word}`,
    // plain words, shared with the conversation's confirmation
    reads: "reads",
    does: "What it does:",
    saysNothing: "It does not say what it does",
    aGuard: (f) => `The guard "${f}"`,
    guardMeanwhile: {
      "copy:changed": "meanwhile, the version you approved runs",
      "copy:missing": "meanwhile, the version you approved runs, from the copy kept on this computer",
      "copy:gesture": "meanwhile, the last version you approved with your gesture runs",
      "none:never": "meanwhile it does not run, and blocks nothing",
      "none:gesture": "meanwhile it does not run, and blocks nothing",
      "refused:altered": "meanwhile, what it guards is refused: the copy of the version you approved was altered",
      "refused:absent": "meanwhile, what it guards is refused: no copy of the version you approved is kept on this computer",
      "refused:packages": "meanwhile, what it guards is refused: the version you approved needs packages its copy cannot hold",
    },
    aSkill: (n) => `The skill "${n}"`,
    theScripts: (n) => `Your own scripts (${n} file${n === 1 ? "" : "s"}), the programs your skills and your routines call`,
    scriptsDo: "What it does: they are put back where your skills look for them. Asked once on this computer; nothing is asked again when a script runs or changes here",
    aJudge: (n) => `"${n}", a background reader (a Claude that reads what arrives and writes in your brain)`,
    aProgram: (n) => `"${n}", a program of your brain`,
    aData: (s) => `The data source "${s}"`,
    aFolder: (f) => `The watched folder ${f}`,
    folderDoes: "What it does: its documents are read by the background reader of the documents",
    when: "When it runs:",
    tools: "What it may use:",
    speaksTo: "It speaks to",
    sends: "It sends them the keys",
    opens: "It opens",
    files: "Its files:",
    whyNew: "Why it asks: it is new on this computer.",
    whyChanged: (d) => `Why it asks: it changed since your approval${d ? ` of ${d}` : ""}:`,
    lastChange: (d, s) => `last change on ${d}${s ? `, "${s}"` : ""}`,
    notCommitted: "(a change not saved yet)",
    day: (iso) => {
      const d = new Date(`${iso}T12:00:00Z`);
      return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-GB", { day: "numeric", month: "long" });
    },
    chatTitle: (n) => `${n === 1 ? "One thing of your brain waits" : `${n} things of your brain wait`} for your approval on this computer. Until you approve, ${n === 1 ? "it does" : "they do"} not run.`,
    chatMore: (n) => `And ${n} more, which will be asked next time.`,
    chatHow: "Allow to approve what is listed here. Deny to leave it stopped.",
  },
  fr: {
    title: "Hypervibe Brain : ce qui attend votre accord sur cet ordinateur",
    none: "Rien n'attend votre accord. Vous pouvez fermer cette fenêtre.",
    intro: [
      "Des programmes de votre brain sont nouveaux sur cet ordinateur, ou ont changé. Par sécurité, ils ne tournent pas tant que vous n'avez pas dit oui.",
      "Pour chacun, tapez oui pour l'approuver ou non pour le laisser à l'arrêt, puis Entrée. Tapez détails pour voir d'abord ses fichiers et ses outils.",
      "Quand plusieurs attendent pour la même raison, ils sont demandés ensemble : oui les approuve tous, choisir vous laisse décider un par un.",
    ],
    ask: "  L'approuver ? (oui / non / détails) ",
    again: "  Tapez oui, non ou détails.",
    askGroup: "  Tout approuver ? (oui / non / choisir / détails) ",
    againGroup: "  Tapez oui, non, choisir ou détails.",
    askOne: (i, what) => `  ${i}. ${what} : l'approuver ? (oui / non) `,
    againOne: "  Tapez oui ou non.",
    groupChanged: (files) => (files.length === 1 ? `Le fichier ${files[0]} a changé depuis votre accord` : `${files.length} fichiers ont changé depuis votre accord (${files.join(", ")})`),
    whatChanged: (removed, added) => `Ce qui a changé (${removed} ligne${removed > 1 ? "s" : ""} retirée${removed > 1 ? "s" : ""}, ${added} ajoutée${added > 1 ? "s" : ""}) :`,
    moreLines: (n) => `... et ${n} autre${n > 1 ? "s" : ""} ligne${n > 1 ? "s" : ""}`,
    groupRuns: (n) => `${n} éléments de votre brain s'en servent, et attendent votre accord pour tourner de nouveau :`,
    groupGesture: (n) => `${n} éléments ont été autorisés sur cet ordinateur avant qu'il ne demande votre geste. Rien n'y a changé ; ils l'attendent une fois :`,
    whyGesture: "Pourquoi il demande : il a été autorisé ici avant que cet ordinateur ne demande votre geste.",
    gestureOnly: "Cet ordinateur demande votre geste (votre empreinte digitale, votre visage ou son code) avant que quoi que ce soit de votre brain tourne tout seul. Il se donne sur la page de la vue de votre brain, où ce qui attend est montré : dans une conversation, dites « ouvre la vue de mon brain ». Rien n'a été autorisé ici.",
    groupNew: {
      guard: (n) => `${n} garde-fous sont nouveaux sur cet ordinateur :`,
      skill: (n) => `${n} de vos skills attendent d'être montrées à votre IA sur cet ordinateur :`,
      source: (n) => `${n} programmes de votre brain sont nouveaux sur cet ordinateur :`,
      watch: (n) => `${n} dossiers suivis sont nouveaux sur cet ordinateur :`,
    },
    skillNote: "Une skill ne lance rien toute seule : votre IA la suit quand vous l'appelez.",
    yes: /^\s*(o|oui|y|yes)\s*$/i,
    no: /^\s*(n|non|no)\s*$/i,
    choose: /^\s*(c|choisir|choose)\s*$/i,
    details: /^\s*(d|d[ée]tails?|details?)\s*$/i,
    done: (n, left) => (left ? `${n} approuvé(s). ${left} reste(nt) à l'arrêt : ${left === 1 ? "il ne tournera pas" : "ils ne tourneront pas"} tant que vous ne l'aurez pas approuvé.` : `${n} approuvé(s). Tout tourne de nouveau.`),
    reopen: (line) => `Pour y revenir plus tard : dans une conversation Claude, dites « approuve ce qui attend dans mon brain ». Ou collez ceci dans un terminal : ${line}`,
    close: "Appuyez sur Entrée pour fermer cette fenêtre.",
    noTty: "Cette commande pose ses questions dans une fenêtre de terminal.",
    typeWord: (word) => `Pour confirmer que c’est bien vous, à votre clavier, tapez ce mot puis Entrée : ${word}`,
    reads: "lire",
    does: "Ce qu'il fait :",
    saysNothing: "Il ne dit pas ce qu'il fait",
    aGuard: (f) => `Le garde-fou « ${f} »`,
    guardMeanwhile: {
      "copy:changed": "en attendant, la version que vous avez autorisée tourne",
      "copy:missing": "en attendant, la version que vous avez autorisée tourne, depuis la copie gardée sur cet ordinateur",
      "copy:gesture": "en attendant, la dernière version autorisée par votre geste tourne",
      "none:never": "en attendant, il ne tourne pas et ne bloque rien",
      "none:gesture": "en attendant, il ne tourne pas et ne bloque rien",
      "refused:altered": "en attendant, ce qu'il garde est refusé : la copie de la version autorisée a été modifiée",
      "refused:absent": "en attendant, ce qu'il garde est refusé : aucune copie de la version autorisée n'est gardée sur cet ordinateur",
      "refused:packages": "en attendant, ce qu'il garde est refusé : la version autorisée a besoin de paquets que sa copie ne peut pas tenir",
    },
    aSkill: (n) => `La skill « ${n} »`,
    theScripts: (n) => `Vos scripts (${n} fichier${n === 1 ? "" : "s"}), les programmes que vos skills et vos routines appellent`,
    scriptsDo: "Ce qu'il fait : ils sont remis là où vos skills les cherchent. Demandé une fois sur cet ordinateur ; rien n'est redemandé quand un script tourne ou change ici",
    aJudge: (n) => `« ${n} », un lecteur de fond (un Claude qui lit ce qui arrive et écrit dans votre brain)`,
    aProgram: (n) => `« ${n} », un programme de votre brain`,
    aData: (s) => `La source de données « ${s} »`,
    aFolder: (f) => `Le dossier suivi ${f}`,
    folderDoes: "Ce qu'il fait : ses documents sont lus par le lecteur de fond des documents",
    when: "Quand il tourne :",
    tools: "Ce qu'il peut utiliser :",
    speaksTo: "Il parle à",
    sends: "Il leur envoie les clés",
    opens: "Il ouvre",
    files: "Ses fichiers :",
    whyNew: "Pourquoi il demande : il est nouveau sur cet ordinateur.",
    whyChanged: (d) => `Pourquoi il demande : il a changé depuis votre accord${d ? ` du ${d}` : ""} :`,
    lastChange: (d, s) => `dernier changement le ${d}${s ? `, « ${s} »` : ""}`,
    notCommitted: "(un changement pas encore sauvegardé)",
    day: (iso) => {
      const d = new Date(`${iso}T12:00:00Z`);
      return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
    },
    chatTitle: (n) => `${n === 1 ? "Un élément de votre brain attend" : `${n} éléments de votre brain attendent`} votre accord sur cet ordinateur. Tant que vous n'avez pas dit oui, ${n === 1 ? "il ne tourne" : "ils ne tournent"} pas.`,
    chatMore: (n) => `Et ${n} autre(s), qui vous ${n === 1 ? "sera demandé" : "seront demandés"} la prochaine fois.`,
    chatHow: "Autoriser approuve ce qui est listé ici. Refuser le laisse à l'arrêt.",
  },
};
const WHY_FR = {
  "never approved on this computer": "jamais approuvé sur cet ordinateur",
  "changed since its approval": "modifié depuis son approbation",
  "its wiring (when it runs, on which tools) changed since its approval": "son branchement (quand il tourne, sur quels outils) a changé depuis son approbation",
  "it names another service, other keys or another file than when it was approved": "il nomme un autre service, d'autres clés ou un autre fichier que lors de son approbation",
};
const lang = () => {
  const l = readJson(join(ROOT, "brain.json"))?.lang;
  return l === "fr" ? "fr" : "en";
};

/** Shows what waits and asks the person, cause by cause (see "the causes"). In a terminal only. */
async function guide() {
  const W = SAY[lang()];
  const p = await pending();
  console.log(`\n${W.title}\n`);
  if (!p.count) {
    console.log(W.none);
    return { ok: true, approved: 0, left: 0 };
  }
  // ON A COMPUTER THAT ASKS FOR THE GESTURE, the terminal approves nothing: an
  // answer typed here bears no gesture, and would not stand (see the top).
  if (presenceHere().required) {
    console.log(`${W.gestureOnly}\n`);
    return { ok: true, approved: 0, left: p.count };
  }
  console.log(`${W.intro.join("\n")}\n`);
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  // THE ANSWERS, LINE BY LINE (2026-12-06). At a keyboard a line typed before
  // its question is dropped: nothing is approved by an answer given ahead.
  // Without one (a bench, on a throwaway home) the lines arrive at once and
  // are kept in their order. WHEN THE ANSWERS END (a window closed, a bench
  // out of lines), the asking stops there: what was not answered stays waiting.
  const typed = Boolean(process.stdin.isTTY);
  /** @type {string[]} */
  const ahead = [];
  /** @type {((a: string | null) => void) | null} */
  let waiter = null;
  let ended = false;
  rl.on("line", (l) => {
    if (waiter) waiter(l);
    else if (!typed) ahead.push(l);
  });
  rl.on("close", () => {
    ended = true;
    waiter?.(null);
  });
  /** @param {string} q @returns {Promise<string | null>} the line answered, or null once the answers ended */
  const ask = (q) =>
    new Promise((done) => {
      if (ahead.length) {
        console.log(q);
        return void done(/** @type {string} */ (ahead.shift()));
      }
      if (ended) return void done(null);
      waiter = (a) => {
        waiter = null;
        done(a);
      };
      rl.setPrompt(q);
      rl.prompt();
    });
  // ENTER ALONE IS NO ANSWER (2026-11-29): it left everything waiting for a
  // person who took it for a yes. Only the answers the question names are taken.
  /** @returns {Promise<boolean | "choose" | null>} null: the answers ended */
  const answer = async (q, { detail, choose, again = W.again } = {}) => {
    for (;;) {
      const a = await ask(q);
      if (a === null) return null;
      if (W.yes.test(a)) return true;
      if (W.no.test(a)) return false;
      if (choose && W.choose.test(a)) return "choose";
      if (detail && W.details.test(a)) {
        console.log(detail.length ? detail.map((l) => `  ${l}`).join("\n") : "  -");
        continue;
      }
      console.log(again);
    }
  };
  const executive = p.guards.length || p.skills.length || p.scripts.length ? await import("./executive.mjs") : null;
  /** Approves one thing; says why when it could not be. */
  const yes = (item) => {
    let r = null;
    if (item.kind === "guard") r = executive.trust("guard", item.file);
    else if (item.kind === "skill") r = executive.trust("skill", item.folder);
    else if (item.kind === "scripts") r = executive.trust("scripts", "scripts");
    else if (item.kind === "source") approveSource(item.name, "person");
    else if (item.kind === "data") approve([["data", item.scheme, dataPrint(registry()[item.scheme])]], "person");
    else approveWatch([item.folder], "person");
    if (r?.ok === false) console.log(`  ${safe(r.error)}`);
    return r?.ok !== false;
  };
  // BY CAUSE (see "the causes"): what waits for the same reason is one question.
  const groups = await causes(p);
  let approved = 0;
  let stopped = false;
  for (const [g, group] of groups.entries()) {
    if (stopped) break;
    const head = `${g + 1}/${groups.length}  `;
    if (group.items.length === 1) {
      const w = plain(group.items[0], W);
      console.log(`${head}${w.what}\n  ${w.does}.\n  ${w.why}`);
      const a = await answer(W.ask, { detail: w.detail });
      if (a === null) stopped = true;
      else if (a && yes(group.items[0])) approved++;
      console.log("");
      continue;
    }
    const w = groupWords(group, W);
    console.log(`${head}${w.title}\n${w.body.map((l) => `  ${l}`).join("\n")}`);
    const a = await answer(W.askGroup, { detail: w.detail, choose: true, again: W.againGroup });
    if (a === null) stopped = true;
    else if (a === true) {
      for (const item of group.items) if (yes(item)) approved++;
    } else if (a === "choose") {
      for (const [i, item] of group.items.entries()) {
        const one = await answer(W.askOne(i + 1, w.each[i].what), { again: W.againOne });
        if (one === null) {
          stopped = true;
          break;
        }
        if (one && yes(item)) approved++;
      }
    }
    console.log("");
  }
  const left = p.count - approved;
  console.log(W.done(approved, left));
  if (left) console.log(W.reopen(handLine()));
  if (!stopped) await ask(W.close);
  rl.close();
  return { ok: true, approved, left };
}

/**
 * Opens what the person approves in, and comes back at once: a terminal window
 * of theirs on `guide`; on a computer that asks for their own gesture, the
 * accord page. Says whether it opened; the line to use otherwise is given.
 * A WINDOW THAT ASKS NOTHING IS NOT OPENED (2026-12-27). Where the gesture is
 * asked, or when nothing waited, `guide` said one sentence and ended: the
 * window closed at once, and the answer said `opened: true`.
 */
async function openWindow(dry) {
  const waiting = (await pending()).count;
  if (!waiting) return { ok: true, opened: false, waiting, say: NOTHING_WAITS };
  if (!presenceHere().required) return { ok: true, opened: dry ? false : openTerminal(join(PLUGIN_ROOT, "scripts", "trust.mjs"), ["guide", "--brain", ROOT]).opened, byHand: handLine(), waiting };
  // (The bench, a run without a screen: never a window, as openTerminal.)
  const look = dry || Boolean(process.env.HVBRAIN_NO_WINDOW || process.env.HVBRAIN_HOME);
  const r = spawnSync(process.execPath, [join(PLUGIN_ROOT, "scripts", "live.mjs"), "accord", ...(look ? ["--dry-run"] : []), "--brain", ROOT], { encoding: "utf8", windowsHide: true, timeout: 90_000 });
  /** @type {any} */
  let page = null;
  try {
    page = JSON.parse(String(r.stdout ?? "").trim());
  } catch {
    page = null;
  }
  if (!page?.ok) return { ok: false, opened: false, waiting, error: `this computer asks for the person's own gesture, given on the accord page of the live view, and that page could not be opened (${String(page?.error ?? r.error?.message ?? r.stderr ?? "no answer").trim().slice(0, 200)})`, open: accordLine() };
  return { ok: true, opened: look ? false : "accord", page: page.url, waiting, say: "this computer asks for the person's own gesture: they give it on the accord page, in their browser. No terminal was opened: it would approve nothing here", open: accordLine() };
}

/**
 * Opens a terminal window of the person's on one program of the plugin.
 * @param {string} script @param {string[]} args
 * @returns {{ opened: boolean }}
 */
export function openTerminal(script, args) {
  const base = { opened: false };
  // The bench, a run without a screen: never a window.
  if (process.env.HVBRAIN_NO_WINDOW || process.env.HVBRAIN_HOME) return base;
  const WINDOWS = process.platform === "win32";
  try {
    if (WINDOWS) {
      const q = (s) => `'"${String(s).replace(/"/g, '\\"').replace(/'/g, "''")}"'`;
      const r = spawnSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", `Start-Process -FilePath ${q(process.execPath)} -ArgumentList @(${[script, ...args].map(q).join(",")})`], { windowsHide: true, timeout: 30_000 });
      return { ...base, opened: r.status === 0 };
    }
    const sh = (s) => `'${String(s).replace(/'/g, "'\\''")}'`;
    const line = [process.execPath, script, ...args].map(sh).join(" ");
    if (process.platform === "darwin") {
      const r = spawnSync("osascript", ["-e", `tell application "Terminal"\n  activate\n  do script ${JSON.stringify(line)}\nend tell`], { encoding: "utf8", timeout: 30_000 });
      return { ...base, opened: r.status === 0 };
    }
    for (const [bin, a] of [["x-terminal-emulator", ["-e", "bash", "-lc", line]], ["gnome-terminal", ["--", "bash", "-lc", line]], ["konsole", ["-e", "bash", "-lc", line]], ["xterm", ["-e", "bash", "-lc", line]]]) {
      if (spawnSync("bash", ["-lc", `command -v ${bin}`], { stdio: "ignore", timeout: 15_000 }).status !== 0) continue;
      spawn(bin, a, { stdio: "ignore", detached: true }).unref();
      return { ...base, opened: true };
    }
  } catch {
    // no window: the line remains
  }
  return base;
}

const isMain = process.argv[1] && process.argv[1].replaceAll("\\", "/").endsWith("/scripts/trust.mjs");
/** The command line. (Not awaited at the top of the module: executive.mjs imports this file, and `state` asks executive.mjs for the floor; a module that waits for one that waits for it never ends.) */
async function main() {
  const a = process.argv.slice(2).filter((x, i, all) => x !== "--brain" && all[i - 1] !== "--brain");
  const out = (o) => {
    console.log(JSON.stringify(o, null, 2));
    if (o.ok === false) process.exitCode = 1;
  };
  if (a[0] === "state" && a.includes("--causes")) {
    // What waits, by cause: what a page or a status shows instead of one line a thing.
    const p = await pending();
    const thing = (i) => `${i.kind}:${nameOf(i)}`;
    out({ ok: true, count: p.count, causes: (await causes(p)).map(({ items, ...c }) => ({ ...c, things: items.map(thing) })) });
  } else if (a[0] === "state") out(await pending());
  else if (a[0] === "chat") out(hasBrain() ? await chatApprove() : { ok: false, error: "no brain set up on this computer yet" });
  else if (a[0] === "window") out(await openWindow(a.includes("--dry")));
  else if (a[0] === "guide") {
    // (A bench answers it without a keyboard, on its throwaway home: personAsks.)
    if (personAsks()) await guide();
    else {
      console.error(SAY[lang()].noTty);
      process.exitCode = 1;
    }
  } else if (a[0] === "approve" && (a[1] === "data" || a[1] === "watch") && a[2]) {
    if (noTerminalApproval()) out(noTerminalApproval());
    else if (!hasBrain()) out({ ok: false, error: "no brain set up on this computer yet" });
    // (The word typed at the keyboard: see keyboardWord.)
    else if (!(await keyboardWord())) out(WORD_NOT_TYPED());
    else if (a[1] === "data") {
      const all = registry();
      const schemes = a[2] === "--all" ? Object.keys(all).filter((s) => needsApproval(all[s])) : [a[2]];
      if (schemes.some((s) => !needsApproval(all[s]))) out({ ok: false, error: `no data entry "${a[2]}" in this brain's registry (brain.json, data)` });
      else {
        settle();
        approve(schemes.map((s) => ["data", s, dataPrint(all[s])]), "person");
        out({ ok: true, approved: schemes });
      }
    } else {
      const watched = watchList();
      const folders = a[2] === "--all" ? watched : watched.filter((f) => spelled(f) === spelled(a[2]));
      if (!folders.length) out({ ok: false, error: a[2] === "--all" ? "no folder is watched" : `${fwd(a[2])} is not a watched folder of this brain` });
      else {
        approveWatch(folders, "person");
        out({ ok: true, approved: folders.map(fwd) });
      }
    }
  } else {
    console.log("usage: trust.mjs state | chat | window [--dry] | guide | approve data <scheme>|--all | approve watch <folder>|--all (see the top of scripts/trust.mjs)");
    process.exitCode = 2;
  }
}
if (isMain) setImmediate(() => main().catch((e) => { console.log(JSON.stringify({ ok: false, error: String(e?.message ?? e) })); process.exitCode = 1; }));
