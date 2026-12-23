#!/usr/bin/env node
// hook-wiring.mjs - PreToolUse: what keeps the guards running is not changed
// by the AI (2026-12-05).
//
// WHY. An AI that unplugs a guard, switches every hook off, or switches off the
// brain's plugin that carries the locks, does more than an honest mistake: a
// text written to turn it against the person would start there (decision of
// 2026-12-05).
//
// ASKED, AND ONLY WHERE IT COUNTS (2026-12-22, the person's decision). Every
// command that named a settings.json of a .claude folder was refused, in any
// project, even `git add .claude/settings.json` or a reading followed by
// another. Now:
//   - only the PERSON'S OWN settings (~/.claude/settings.json and
//     settings.local.json) are watched. Those of a project are the project's:
//     the person knows that a project may switch its own hooks off;
//   - what would unplug something there is ASKED to the person, not refused: a
//     hook that was there and is no longer, "disableAllHooks" set, this plugin
//     switched off. Everything else goes through (a permission, a model, a
//     theme, a hook added);
//   - a command that writes one of these two files is asked too, since what it
//     would change cannot be told; reading them, saving them aside, naming
//     them in a commit or in a text is free;
//   - a variable of the brain (HVBRAIN_...) set for every session stays
//     refused: it tells the locks where to look, and no person needs it.
// A command built to hide its writing is not what this reads (the decision of
// 2026-12-09: close the doors, stay sober on disguises).
//
// THE PLUGIN'S OWN FOLDER. Where the plugin is installed by the platform (a
// folder that is not a working copy of its code: no .git in it), its files are
// closed to the AI too: a lock that the AI may rewrite holds nothing. Where the
// person develops the plugin itself (a .git folder at its root), it stays
// open, or no one could work on it: that computer's limit, said to the person.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CODE_WRITES, NET_WRITES, aims, doneTo, joined, piecesOf, removedBy, writtenBy } from "./lock-commands.mjs";
import { FILE_TOOL, SETTINGS_DIR, commandOf, commandPaths, isShell, pathsOf, plainRead, shellWords, spellings, under } from "./lock-paths.mjs";

const PLUGIN_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
/** The person's own, on this computer. */
const HOMES = [join(dirname(SETTINGS_DIR), ".claude"), ...(process.env.CLAUDE_CONFIG_DIR ? [process.env.CLAUDE_CONFIG_DIR] : [])];
const OWN = HOMES.flatMap((d) => ["settings.json", "settings.local.json"].flatMap((n) => spellings(join(d, n))));
const OWN_FOLDERS = HOMES.flatMap((d) => spellings(d));
const isSettings = (list) => list.some((p) => OWN.includes(p));
/** Any settings file of Claude Code, a project's among them: only a variable of the brain is refused there. */
const ANY_SETTINGS = /\/\.claude\/settings(\.local)?\.json$/i;

/** This plugin's name, as the platform keys it in enabledPlugins ("<name>@<marketplace>"). */
function ownName() {
  try {
    return String(JSON.parse(readFileSync(join(PLUGIN_ROOT, ".claude-plugin", "plugin.json"), "utf8")).name ?? "");
  } catch {
    return "";
  }
}

const parse = (text) => {
  try {
    const v = JSON.parse(String(text ?? "").replace(/^﻿/, "") || "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
};
/** The person's settings as they are, or "". */
const OWN_TEXT = () => {
  for (const d of HOMES) {
    try {
      return readFileSync(join(d, "settings.json"), "utf8");
    } catch {
      // the next one
    }
  }
  return "";
};
/** Every hook a settings object wires, one line each: its moment, its pattern of tools, its command. */
const hookLines = (s) =>
  Object.entries(s?.hooks && typeof s.hooks === "object" ? s.hooks : {}).flatMap(([event, groups]) =>
    (Array.isArray(groups) ? groups : []).flatMap((g) => (Array.isArray(g?.hooks) ? g.hooks : []).map((h) => JSON.stringify([event, g?.matcher ?? "", String(h?.command ?? h?.url ?? h?.prompt ?? "")]))),
  );

/** The text the file would hold after this tool call, or null when it cannot be told. */
function after(tool, args, before) {
  if (tool === "Write") return typeof args?.content === "string" ? args.content : null;
  const edits = tool === "MultiEdit" ? args?.edits : [args];
  if (!Array.isArray(edits)) return null;
  let text = before;
  for (const e of edits) {
    if (typeof e?.old_string !== "string" || typeof e?.new_string !== "string") return null;
    if (!text.includes(e.old_string)) return null;
    text = e.replace_all ? text.split(e.old_string).join(e.new_string) : text.replace(e.old_string, () => e.new_string);
  }
  return text;
}

/** What would be lost of the guards' running, or null. */
function loss(beforeText, afterText) {
  const before = parse(beforeText) ?? {};
  const then = parse(afterText);
  // A file the platform could no longer read would wire no hook at all.
  if (!then) return hookLines(before).length || before.enabledPlugins ? { fr: "le fichier deviendrait illisible, et tous tes hooks s’arrêteraient", en: "the file could no longer be read, and all your hooks would stop" } : null;
  const now = new Set(hookLines(then));
  const gone = hookLines(before).filter((l) => !now.has(l));
  if (gone.length) return { fr: `${gone.length} hook(s) seraient retirés`, en: `${gone.length} hook(s) would be taken out` };
  if (then.disableAllHooks === true && before.disableAllHooks !== true) return { fr: "tous tes hooks seraient coupés (disableAllHooks)", en: "all your hooks would be switched off (disableAllHooks)" };
  const own = ownName();
  if (own) {
    // (Set to false, or its line taken out: either way it no longer runs.)
    const now = then.enabledPlugins ?? {};
    const off = Object.entries(before.enabledPlugins ?? {}).filter(([k, v]) => k.split("@")[0] === own && v === true && now[k] !== true).concat(Object.entries(now).filter(([k, v]) => k.split("@")[0] === own && v === false && (before.enabledPlugins ?? {})[k] !== false));
    if (off.length) return { fr: "le plugin de ton brain serait coupé, et ses verrous avec lui", en: "your brain's plugin would be switched off, and its locks with it" };
  }
  // A variable of the brain set for every session (taking one away, or leaving it as it was, is fine).
  const was = before.env && typeof before.env === "object" ? before.env : {};
  const set = Object.entries(then.env && typeof then.env === "object" ? then.env : {}).filter(([k, v]) => /^HVBRAIN_/i.test(k) && String(v) !== String(was[k] ?? ""));
  if (set.length) return `it would set ${set.map(([k]) => k).join(", ")} for every session, which tells the brain's locks where to look`;
  return null;
}

/** The person's home folder, as a command or a piece of code writes it. */
const HOMEISH = /~[\\/]|\$\{?HOME\b|\$env:|%USERPROFILE%|homedir\s*\(|expanduser|Path\.home/i;
const NAMES_IT = /settings(\.local)?\.json\b/i;
const FILES = HOMES.flatMap((d) => ["settings.json", "settings.local.json"].map((n) => spellings(join(d, n))));
/** One of the two files itself, or a pattern that falls on it. */
const isIt = (word, at) => FILES.some((f) => aims(word, at, f) === "same");
/** A variable nobody can read here, followed by the name of the file, in a command that names the folder. */
const byName = (word, command) => /[$%`].*settings(\.local)?\.json/i.test(word) && /\.claude/i.test(command) && HOMEISH.test(command);

/**
 * Whether a command would write, move or delete one of the person's own
 * settings files (or the folder that holds them). Read piece by piece
 * (lock-commands.mjs): reading them, saving them aside or naming them is free.
 * @param {string} command @param {string} [cwd]
 */
function writesSettings(command, cwd) {
  if (!/settings|\.claude/i.test(command) && !spellings(cwd ?? process.cwd()).some((p) => OWN_FOLDERS.includes(p))) return false;
  const pieces = piecesOf(command, cwd);
  // `Set-Content (Join-Path $HOME ".claude/settings.json") ...`: the path is a piece of its own.
  const byJoin = pieces.some((p) => { const path = joined(p); return path !== null && (isIt(path, p.at) || byName(path, command)); });
  return pieces.some((piece) => {
    const { at } = piece;
    const { files, into } = writtenBy(piece);
    if (files.some((w) => isIt(w, at) || byName(w, command))) return true;
    if (into && into.names.some((n) => NAMES_IT.test(n) || /[*?]/.test(n)) && spellings(into.folder, at).some((p) => OWN_FOLDERS.includes(p)) && into.names.some((n) => ["settings.json", "settings.local.json"].some((s) => new RegExp(`^${n.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")}$`, "i").test(s)))) return true;
    const { gone, named } = removedBy(piece);
    if (gone.some((w) => (FILES.some((f) => ["same", "above"].includes(String(aims(w, at, f)))) || byName(w, command))) && (named === null || NAMES_IT.test(named) || /^\*(\.json)?$/.test(named))) return true;
    if (byJoin && /^(set|add|clear|copy|move|remove|rename|new)-|^out-file$/i.test(piece.words[0] ?? "")) return true;
    const code = piece.code ?? (NET_WRITES.test(command) && /^\[|::/.test(piece.text) ? command : null);
    if (code === null || !(CODE_WRITES.test(code) || NET_WRITES.test(code)) || !NAMES_IT.test(code)) return false;
    return commandPaths(code, at).paths.some(isSettings) || (/\.claude/i.test(code) && HOMEISH.test(code)) || (/\.claude/i.test(command) && /[$%]\w+/.test(code) && HOMEISH.test(command) && NAMES_IT.test(code));
  });
}

/**
 * THE PLATFORM'S OWN COMMAND (2026-12-14, security audit). The brain's plugin
 * switched off in the settings was refused, and `claude plugin disable
 * brain@<marketplace>` typed in a shell, the shortest way to the same, went
 * through. Refused now: `claude plugin disable | uninstall | remove | rm` that
 * names this plugin (its name alone, or with its marketplace), and `disable
 * --all`, which takes it with every other. In every reading of the command:
 * as written, as bash reads it (quotes and backslashes taken off), with
 * PowerShell's backticks taken off. Only where a command starts (the head of
 * the line, after a chaining, a pipe or a quote, behind npx, sudo, exec or
 * PowerShell's &): the words in a sentence, a note captured about this very
 * command or a message of a commit, are no call. Switching off another plugin
 * stays open (docs/executive.md says why: a rule the AI keeps, asked to the
 * person).
 * @param {string} command
 */
function switchesOwnOff(command) {
  const own = ownName().toLowerCase();
  if (!own) return false;
  const texts = [command, command.replace(/`(.)/g, "$1")].flatMap((c) => [c, shellWords(c).join(" ")]);
  const CALL = /(^|[;&|({\n"'`]|\$\()\s*(&\s*)?((sudo|exec|command|npx|start|call)\s+)*["']?([^\s;&|"'`]*[\\/])?claude(-code)?(\.exe|\.cmd|\.ps1)?["']?((\s+--?[\w-]+(=\S+)?)*)\s+plugins?\s+(?<verb>disable|uninstall|remove|rm)\b(?<rest>[^;&|\n]*)/gi;
  // The marketplace it came from, taken out: the platform removes its plugins with it.
  const MARKET = /(^|[;&|({\n"'`]|\$\()\s*(&\s*)?((sudo|exec|command|npx|start|call)\s+)*["']?([^\s;&|"'`]*[\\/])?claude(-code)?(\.exe|\.cmd|\.ps1)?["']?\s+plugins?\s+marketplace\s+(remove|rm)\b(?<rest>[^;&|\n]*)/gi;
  if (/marketplace/i.test(command)) {
    const from = Object.keys((parse(OWN_TEXT()) ?? {}).enabledPlugins ?? {}).filter((k) => k.split("@")[0].toLowerCase() === own).map((k) => k.slice(k.indexOf("@") + 1).toLowerCase());
    for (const text of texts) for (const m of text.matchAll(MARKET)) if (shellWords(m.groups?.rest ?? "").some((w) => from.includes(w.toLowerCase()))) return true;
  }
  for (const text of texts) {
    for (const m of text.matchAll(CALL)) {
      const words = shellWords(m.groups?.rest ?? "").map((w) => w.toLowerCase());
      if (words.some((w) => w === own || w.startsWith(`${own}@`))) return true;
      if (String(m.groups?.verb).toLowerCase() === "disable" && words.some((w) => w === "--all" || /^-[a-z]*a[a-z]*$/.test(w))) return true;
    }
  }
  return false;
}

/**
 * The answer to what would unplug a guard or a lock: a question for the
 * person, a refusal (a text), or null.
 * @param {{ tool_name?: string, tool_input?: any, cwd?: string, permission_mode?: string }} input
 * @returns {string | { fr: string, en: string, ai: string } | null}
 */
export function wiringRefusal(input) {
  const tool = String(input?.tool_name ?? "");
  const args = input?.tool_input ?? {};
  const cwd = typeof input?.cwd === "string" && input.cwd ? input.cwd : undefined;
  const command = commandOf(input);
  const installed = !existsSync(join(PLUGIN_ROOT, ".git"));
  const pluginRoot = spellings(PLUGIN_ROOT);
  const inPlugin = (list) => installed && list.some((p) => pluginRoot.some((r) => under(r, p)));
  const refuse = (why) =>
    `Refused: ${why}. What keeps the brain's locks running is never changed by the AI, so that a text read somewhere cannot turn it against the person. ` +
    "Tell the person what you would change and why: they change it by hand. Do not look for another way.";
  /** @param {{ fr: string, en: string }} what */
  const ask = (what) => ({
    fr: `Claude veut modifier tes réglages de Claude (~/.claude) : ${what.fr}. Autoriser ?`,
    en: `Claude wants to change your own Claude settings (~/.claude): ${what.en}. Allow it?`,
    ai: `this would change the person's own Claude settings (~/.claude): ${what.en}.`,
  });
  if (!isShell(tool)) {
    const targets = pathsOf(input).map((p) => spellings(p, cwd));
    if (targets.some(inPlugin)) return refuse("this is a file of the brain's plugin as it is installed here, which holds the locks");
    if (!targets.some(isSettings)) {
      if (!targets.some((l) => l.some((p) => ANY_SETTINGS.test(p)))) return null;
      const written = [args.content, args.new_string, ...(Array.isArray(args.edits) ? args.edits.map((e) => e?.new_string) : [])].map((x) => String(x ?? "")).join("\n");
      return /HVBRAIN_/i.test(written) ? refuse("this change of a project's settings names a variable of the brain (HVBRAIN_...), which tells the locks where to look") : null;
    }
    const unknown = { fr: "je ne peux pas dire à l’avance ce qui changerait", en: "what would change cannot be told beforehand" };
    if (!FILE_TOOL.test(tool) || tool === "NotebookEdit") return ask(unknown);
    let before = "";
    try {
      before = readFileSync(String(pathsOf(input).find((p) => isSettings(spellings(p, cwd)))), "utf8");
    } catch {
      before = "";
    }
    const then = after(tool, args, before);
    // (An edit that cannot apply fails by itself: nothing to ask.)
    if (then === null) return tool === "Write" ? ask(unknown) : null;
    const why = loss(before, then);
    if (!why) return null;
    return typeof why === "string" ? refuse(`this change of a settings file of Claude Code: ${why}`) : ask(why);
  }
  if (!command) return null;
  if (switchesOwnOff(command) && !plainRead(command, () => false, cwd))
    return { fr: "Claude veut couper ou retirer le plugin de ton brain. Ses verrous s’arrêteraient avec lui. Autoriser ?", en: "Claude wants to switch off or remove your brain's plugin. Its locks would stop with it. Allow it?", ai: "this would switch off or remove the brain's plugin, which carries the locks." };
  // The folder the platform installed it in, or one above it, deleted or moved.
  if (installed && /plugins|\.claude|\.hypervibe\b/i.test(command) && piecesOf(command, cwd).some((p) => removedBy(p).gone.some((w) => aims(w, p.at, pluginRoot) === "above")))
    return { fr: "Claude veut supprimer ou déplacer un dossier où vit le plugin de ton brain. Ses verrous s’arrêteraient avec lui. Autoriser ?", en: "Claude wants to delete or move a folder your brain's plugin lives in. Its locks would stop with it. Allow it?", ai: "this would delete or move a folder the brain's plugin is installed in, which carries the locks." };
  const { paths, folders, ran, rest } = commandPaths(command, cwd);
  if (writesSettings(command, cwd)) {
    if (/HVBRAIN_/i.test(command)) return refuse("this command writes a variable of the brain in Claude Code's settings, which tells the locks where to look");
    const q = ask({ fr: "cette commande écrit dans le fichier, je ne peux pas dire à l’avance ce qui changerait", en: "this command writes the file, and what would change cannot be told beforehand" });
    return { ...q, ai: `${q.ai} With the Edit tool, a change that takes nothing away goes through without a question.` };
  }
  // A PROGRAM OF THE PLUGIN THAT RUNS CHANGES NOTHING OF THE PLUGIN (2026-12-11). The skills of
  // the plugin run its own programs by their path (`node <the plugin>/scripts/capture.mjs ...`):
  // closed with the rest, no skill could capture a note, start the view or update the plugin
  // where it is installed by the platform, which is where everyone but its author has it (seen
  // the day the author's own copy stopped being a working copy of the code). What stays closed
  // is the folder itself: a path of it handed to any program, a redirection into it, a command
  // that stands in it. The person's own gestures (lifting a lock, approving) are refused before
  // this lock is asked, and the programs that could unplug the locks refuse it themselves.
  if (!paths.some(inPlugin) && !folders.some(inPlugin)) return null;
  if (ran.some(inPlugin) && !rest.some(inPlugin) && !folders.some(inPlugin)) return null;
  if (plainRead(command, (target) => !inPlugin(spellings(target, cwd)), cwd)) return null;
  // WHAT IT DOES, NOT WHAT IT NAMES (2026-12-23): the path of a program kept in a variable, a
  // search in two files, a text that mentions the folder were refused like a file written over.
  const does = doneTo(command, cwd, pluginRoot);
  if (does === null) return null;
  if (does === "unknown")
    return { fr: "Claude veut confier un dossier du plugin de ton brain à un programme que ses verrous ne connaissent pas. Il pourrait le modifier. Autoriser ?", en: "Claude wants to hand a folder of your brain's plugin to a program its locks do not know. It could change it. Allow it?", ai: "this hands a path of the brain's plugin, as it is installed here, to a program the locks cannot read: it could change it." };
  return refuse("this command would change the brain's plugin as it is installed here, which holds the locks");
}
