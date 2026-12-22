#!/usr/bin/env node
// hook-executive.mjs - PreToolUse: the guards of the brain's executive floor
// (executive/guards/ and executive/guards.json, executive.mjs) are not
// deleted, renamed or moved behind the person's back: it is asked to them.
//
// WHY (2026-11-22, then 2026-12-22). A guard frames what the AI does: an AI
// that may rewrite it is not framed. Until 2026-12-22 every write to it was
// refused, and a person had to write their guards by hand. Since 2026-12-17
// a version they did not approve never runs, and the one they approved runs
// in its place from a copy closed to the AI (hook-guard.mjs): writing one is
// free, and changes nothing until they say yes (trust.mjs). The files a guard
// imports, some of them outside the guards' folder (a helper of scripts/),
// are part of what they approve, and are treated the same.
// It imports nothing of the plugin but the shared reading of paths, to start
// fast; with no floor, it costs one small file read.
//
// The plugin runs it with the memory's lock in a single program,
// hook-locks.mjs (2026-11-24, see hook-memory.mjs); it still runs alone.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { hostId } from "./hosts.mjs";
import { NET_WRITES, aims, piecesOf, removedBy } from "./lock-commands.mjs";
import { FILE_TOOL, MOVES, askPerson, commandOf, commandPaths, isShell, pathsOf, readInput, readSettings, spellings, under } from "./lock-paths.mjs";

/** The brain whose guards are locked, or "" (none, or no floor in it). @param {any} settings */
export function lockedBrain(settings) {
  const brain = process.env.HVBRAIN_DIR || String(settings?.brain ?? "");
  return brain && existsSync(join(brain, "executive", "guards.json")) ? brain : "";
}

// The guards named by pieces in a command (a path joined in the code handed
// to node, a variable): the floor's name, and "guards" as a piece of a path,
// after a slash or a quote and before a slash, a quote or a dot (2026-12-01:
// the word in a sentence, "your skills and guards" in a label of the view,
// refused commands that wrote no guard, a reading piped to another program
// among them).
const GUARDS_NAME = /(^|[\\/'"`])guards([\\/'"`.]|$)/im;
const NAMED = (command) => /executive/i.test(command) && GUARDS_NAME.test(command);

/** A command that may take a file away: the others are not read further. */
const TAKES_AWAY = /\b(mv|move|ren|rename|rni|mi|rm|ri|rmdir|rd|del|erase|unlink|shred|trash|trash-put|robocopy|move-item|rename-item|remove-item|rmtree|clean|checkout|restore)\b|-delete\b|unlink|rename|(rm|rmdir)sync|os\.remove|::\s*(delete|move)/i;
const NET_MOVES = /::\s*(delete|move|replace)|os\.(remove|replace)/i;
const inFolder = (dir) => {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
};
/** Whether a pattern of `find -name` may fall on a name. */
const fits = (pattern, name) => new RegExp(`^${pattern.replace(/[.+^${}()|\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")}$`, "i").test(name);
/** Whether a word names one of these files, a folder that holds one, or a file under them. A variable nobody can read here, followed by the guards' folder, names them too. */
const lost = (word, at, files, command) => files.some((f) => aims(word, at, f) !== null) || (/[$%`]/.test(word) && GUARDS_NAME.test(word) && /executive/i.test(command));

const CASELESS = process.platform === "win32" || process.platform === "darwin";
/**
 * The files of the brain the guards approved on this computer run with,
 * outside the guards' own folder (see "a file a guard imports"): only for the
 * guards the floor's wiring still names.
 * @param {any} settings @param {string} brain @returns {string[]} absolute paths
 */
export function importedByGuards(settings, brain) {
  let wired = {};
  try {
    wired = JSON.parse(readFileSync(join(brain, "executive", "guards.json"), "utf8").replace(/^\uFEFF/, "")) ?? {};
  } catch {
    return [];
  }
  const fold = (s) => (CASELESS ? s.toLowerCase() : s);
  const prefix = fold(`${String(brain).replaceAll("\\", "/").replace(/\/+$/, "")}::guard::`);
  const out = new Set();
  for (const [key, record] of Object.entries(settings?.trusted ?? {})) {
    if (!fold(key).startsWith(prefix) || !Object.keys(wired).some((f) => fold(f) === fold(key).slice(prefix.length))) continue;
    for (const rel of Array.isArray(record?.files) ? record.files : []) {
      if (typeof rel !== "string" || /^executive\/guards\//i.test(rel) || rel.split(/[\\/]/).includes("..")) continue;
      out.add(join(brain, rel));
    }
  }
  return [...out].slice(0, 500);
}

/**
 * What is asked to the person before a guard of the executive floor is renamed,
 * moved or deleted, or null.
 *
 * WRITING A GUARD IS FREE SINCE 2026-12-22 (the person's decision). A person
 * who asks their AI for a guard had to write it by hand, and most cannot. What
 * holds is elsewhere: a version the person did not approve on this computer
 * NEVER runs, the one they approved runs in its place from its copy
 * (hook-guard.mjs), and those copies and the approvals stay closed to the AI
 * (lock-paths.mjs, settingsRefusal). So a guard rewritten changes nothing until
 * the person has read it and said yes. The same for a file a guard imports.
 * @param {{ tool_name?: string, tool_input?: any, cwd?: string, permission_mode?: string }} input what Claude Code hands the hook
 * @param {string} brain the brain whose guards are watched (lockedBrain)
 * @returns {{ fr: string, en: string, ai: string } | null}
 */
export function executiveRefusal(input, brain, settings = readSettings()) {
  if (!brain) return null;
  const tool = String(input?.tool_name ?? "");
  const cwd = typeof input?.cwd === "string" && input.cwd ? input.cwd : undefined;
  const floor = spellings(join(brain, "executive"));
  const guards = spellings(join(brain, "executive", "guards"));
  const wiring = spellings(join(brain, "executive", "guards.json"));
  const imported = importedByGuards(settings, brain).map((f) => spellings(f));
  /** @param {string[]} list the spellings of one path */
  const inGuards = (list) => list.some((p) => wiring.includes(p) || guards.some((g) => under(g, p)) || imported.some((s) => s.includes(p)));
  // (A folder above them: the floor, or one that holds a file a guard imports. They would go with it.)
  const holds = (list) => list.some((p) => floor.includes(p) || imported.some((s) => s.some((f) => f !== p && under(p, f))));
  const command = commandOf(input);
  let aimed = false;
  // A tool of another server that moves or deletes (Write and Edit write: free).
  if (!isShell(tool) && !FILE_TOOL.test(tool)) aimed = /(move|rename|delete|remove|trash)/i.test(tool) && pathsOf(input).some((p) => { const list = spellings(p, cwd); return inGuards(list) || holds(list); });
  if (!aimed && command && TAKES_AWAY.test(command)) {
    const files = [guards, wiring, ...imported];
    /** The names a pattern of `find` may fall on. */
    let known = null;
    const names = () => (known ??= ["executive", "guards", "guards.json", ...imported.map((s) => basename(s[0])), ...inFolder(join(brain, "executive", "guards"))]);
    aimed = piecesOf(command, cwd).some((piece) => {
      const { gone, dest, named } = removedBy(piece);
      if (gone.some((w) => lost(w, piece.at, files, command) && (named === null || names().some((n) => fits(named, n))))) return true;
      // (Moved over a guard: the one that was there goes. Moved into a folder that only holds the floor: nothing goes.)
      if (dest !== null && files.some((f) => ["same", "under"].includes(String(aims(dest, piece.at, f))))) return true;
      // Code that deletes or moves, and names them, or runs in their folder.
      const code = piece.code ?? (NET_WRITES.test(piece.text) ? piece.text : null);
      if (code === null || !(MOVES.test(code) || NET_MOVES.test(code))) return false;
      if (NAMED(code)) return true;
      const here = spellings(piece.at);
      if (!/guard|executive/i.test(code) && !inGuards(here) && !holds(here) && !imported.some((s) => code.toLowerCase().includes(basename(s[0]).toLowerCase()))) return false;
      return commandPaths(code, piece.at).paths.some((l) => inGuards(l) || holds(l)) || inGuards(here);
    });
  }
  if (!aimed) return null;
  return {
    fr: "Claude veut supprimer, renommer ou déplacer un de tes garde-fous (ou un dossier qui en contient). Tant que tu n’approuves rien d’autre, la version que tu as approuvée continue de tourner. Autoriser ?",
    en: "Claude wants to delete, rename or move one of your guards (or a folder that holds some). As long as you approve nothing else, the version you approved goes on running. Allow it?",
    ai: "this would delete, rename or move a guard of the brain's executive floor (executive/guards), or a folder that holds one.",
  };
}

if (/hook-executive\.mjs$/i.test(process.argv[1] ?? "")) {
  const brain = lockedBrain(readSettings());
  if (brain) {
    const input = readInput();
    const reason = input ? executiveRefusal(input, brain) : null;
    if (reason) process.stdout.write(askPerson(input, reason, { french: false, host: hostId() }));
  }
}
