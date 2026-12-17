#!/usr/bin/env node
// hook-executive.mjs - PreToolUse: the guards of the brain's executive floor
// (executive/guards/ and executive/guards.json, executive.mjs) are never
// written by the AI. The person changes them by hand.
//
// WHY (2026-11-22). A guard frames what the AI does: an AI that may rewrite
// it is not framed. The skills of the floor stay open to the AI (that is how
// they get better); the guards do not. Refused, not asked: a confirmation the
// AI words itself is the very thing a guard is there to avoid.
//
// What it covers (2026-11-27, lock-paths.mjs): every tool that names the file
// it writes, the path worked out before it is compared (a segment that says
// nothing, a link, another case no longer get through); a terminal command
// that names the guards' folder or their wiring and is not one plain reading
// (cat, grep, ls, git diff... with nothing chained and no redirection); and a
// command that renames, moves or removes the floor's own folder, which would
// take the guards with it. What it does not: the platform's settings that
// wire a guard (~/.claude/settings.json), which other tools must be able to
// change; a name no text of the command holds (built by a program the command
// starts). Said in docs/executive.md.
// A FILE A GUARD IMPORTS (2026-12-17). A guard approved here runs with every
// file of the brain it imports or starts (its approval lists them, trust.mjs
// closure), some of them outside the guards' folder (a helper of scripts/).
// Left open, such a file could be swapped by a loop the AI starts, between the
// launcher's check of the fingerprint and the guard's run: the AI's own way
// around a guard. Each of them is locked like a guard, for as long as a guard
// of the floor's wiring is approved with it on this computer; a folder above
// one is not renamed, moved or removed.
// It imports nothing of the plugin but the shared reading of paths, to start
// fast; with no floor, it costs one small file read.
//
// The plugin runs it with the memory's lock in a single program,
// hook-locks.mjs (2026-11-24, see hook-memory.mjs); it still runs alone.

import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { MOVES, commandOf, commandPaths, deny, isShell, pathsOf, plainRead, readInput, readSettings, spellings, under } from "./lock-paths.mjs";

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
const NAMED = (command) => /executive/i.test(command) && /(^|[\\/'"`])guards([\\/'"`.]|$)/im.test(command);
// A path written from the brain's folder, whatever the folder the tool stands in.
const RELATIVE = /(^|\/)executive\/(\.\/)*guards(\/|\.json$)/i;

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
 * The refusal for a write into the guards of the executive floor, or null.
 * @param {{ tool_name?: string, tool_input?: any, cwd?: string }} input what Claude Code hands the hook
 * @param {string} brain the brain whose guards are locked (lockedBrain)
 * @returns {string | null}
 */
export function executiveRefusal(input, brain, settings = readSettings()) {
  if (!brain) return null;
  const tool = String(input?.tool_name ?? "");
  const args = input?.tool_input ?? {};
  const cwd = typeof input?.cwd === "string" && input.cwd ? input.cwd : undefined;
  const floor = spellings(join(brain, "executive"));
  const guards = spellings(join(brain, "executive", "guards"));
  const wiring = spellings(join(brain, "executive", "guards.json"));
  /** @param {string[]} list the spellings of one path */
  const imported = importedByGuards(settings, brain).map((f) => spellings(f));
  const isImported = (list) => list.some((p) => imported.some((s) => s.includes(p)));
  // (A folder above a file a guard imports: renamed, moved or removed, the file would go with it.)
  const holdsImported = (list) => list.some((p) => imported.some((s) => s.some((f) => f !== p && under(p, f))));
  const inGuards = (list) => list.some((p) => wiring.includes(p) || guards.some((g) => under(g, p))) || isImported(list);
  const isFloor = (list) => list.some((p) => floor.includes(p));
  const command = commandOf(input);
  // (The path written from the brain's folder counts for the file a tool names, not for any text a tool of another server carries.)
  const named = ["file_path", "path", "notebook_path"].map((k) => args?.[k]).filter((p) => typeof p === "string" && p);
  let aimed = pathsOf(isShell(tool) ? {} : input).some((p) => inGuards(spellings(p, cwd))) || (!isShell(tool) && named.some((p) => !isAbsolute(p) && RELATIVE.test(p.replaceAll("\\", "/"))));
  let moved = false;
  if (!aimed && command) {
    const { paths, folders } = commandPaths(command, cwd);
    // (A reading may send what it shows to a file outside the floor.)
    aimed = (paths.some(inGuards) || folders.some(inGuards) || NAMED(command)) && !plainRead(command, (target) => !spellings(target, cwd).some((p) => floor.some((d) => under(d, p)) || isImported([p])), cwd);
    // The floor's own folder renamed, moved or removed: the guards would go with it. So would a file a guard imports with a folder above it.
    moved = !aimed && MOVES.test(command) && (paths.some(isFloor) || paths.some(holdsImported));
  }
  if (moved) {
    return (
      "Refused: this would rename, move or remove the brain's executive floor (its executive folder), or a folder that holds a file a guard runs with, and the guards with it. A guard frames what the AI does, so the AI never moves one, alone or with its folder. " +
      "Tell the person what you would change and why: they do it by hand. Do not look for another way."
    );
  }
  if (!aimed) return null;
  return (
    "Refused: this is a guard of the brain's executive floor (executive/guards), or a file of the brain a guard the person approved runs with. A guard frames what the AI does, so the AI never writes, moves or deletes one, nor what it runs with. " +
    "Tell the person what you would change and why: they change it by hand. Do not look for another way to write this file."
  );
}

// Run alone (not imported by hook-locks.mjs).
if (/hook-executive\.mjs$/i.test(process.argv[1] ?? "")) {
  const brain = lockedBrain(readSettings());
  if (brain) {
    const input = readInput();
    const reason = input ? executiveRefusal(input, brain) : null;
    if (reason) process.stdout.write(deny(reason));
  }
}
