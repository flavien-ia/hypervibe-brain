#!/usr/bin/env node
// hook-wiring.mjs - PreToolUse: what keeps the guards running is not changed
// by the AI (2026-12-05).
//
// WHY. The AI never writes a guard (hook-executive.mjs), but it could still
// unplug one: take its line out of Claude Code's settings (the "hooks" of
// ~/.claude/settings.json), switch every hook off ("disableAllHooks", in any
// settings file, a project's own among them), or switch off the brain's
// plugin, which carries the locks ("enabledPlugins"). A guard that the AI may
// unplug guards only against honest mistakes, not against a text written to
// turn the AI against the person. Seen in the code of the lock itself, said to
// the person, who chose to close it (decision of 2026-12-05).
//
// What it refuses, in any settings file of Claude Code (settings.json and
// settings.local.json of ~/.claude, or of a project's .claude folder), when the
// AI writes it itself (Write, Edit, MultiEdit):
//   - a hook that was there and is no longer there (one hook added is fine: it
//     cannot lift another, a refusal of any hook wins);
//   - "disableAllHooks" set;
//   - this plugin switched off in "enabledPlugins";
//   - a variable of the brain (HVBRAIN_...) set in "env" (2026-12-09): those
//     tell the locks where the person's settings and brain are, and a session
//     started with one looked elsewhere (hook-locks.mjs now reads twice; this
//     closes the door itself).
// Everything else of these files stays open (a permission, a model, a theme,
// a hook added at the person's request). A terminal command that names one of
// these files and is not one plain reading is refused, as for the guards: what
// it would change cannot be told. One that names such a file by pieces only
// (its folder in a variable, the file's name further on) is refused when it
// writes, and let through when it only reads (2026-12-09). The programs of a
// plugin that write these files (the brain's own `place`, an installer) are
// not tool calls: they go on.
//
// THE PLUGIN'S OWN FOLDER. Where the plugin is installed by the platform (a
// folder that is not a working copy of its code: no .git in it), its files are
// closed to the AI too: a lock that the AI may rewrite holds nothing. Where the
// person develops the plugin itself (a .git folder at its root), it stays
// open, or no one could work on it: that computer's limit, said to the person.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { FILE_TOOL, commandOf, commandPaths, isShell, pathsOf, plainRead, shellWords, spellings, under } from "./lock-paths.mjs";

const PLUGIN_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
/** A settings file of Claude Code: settings.json or settings.local.json in a .claude folder. */
const SETTINGS_FILE = /\/\.claude\/settings(\.local)?\.json$/i;
const isSettings = (list) => list.some((p) => SETTINGS_FILE.test(p));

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
  if (!then) return hookLines(before).length || before.enabledPlugins ? "it would leave a file the platform cannot read, and every hook it wires with it" : null;
  const now = new Set(hookLines(then));
  const gone = hookLines(before).filter((l) => !now.has(l));
  if (gone.length) return `it would take out ${gone.length} hook(s) that run here`;
  if (then.disableAllHooks === true && before.disableAllHooks !== true) return "it would switch every hook off (disableAllHooks)";
  const own = ownName();
  if (own) {
    const off = Object.entries(then.enabledPlugins ?? {}).filter(([k, v]) => k.split("@")[0] === own && v === false && (before.enabledPlugins ?? {})[k] !== false);
    if (off.length) return "it would switch off the brain's plugin, which carries the locks";
  }
  // A variable of the brain set for every session (taking one away, or leaving it as it was, is fine).
  const was = before.env && typeof before.env === "object" ? before.env : {};
  const set = Object.entries(then.env && typeof then.env === "object" ? then.env : {}).filter(([k, v]) => /^HVBRAIN_/i.test(k) && String(v) !== String(was[k] ?? ""));
  if (set.length) return `it would set ${set.map(([k]) => k).join(", ")} for every session, which tells the brain's locks where to look`;
  return null;
}

/**
 * A settings file named by pieces: the platform's folder somewhere in the
 * command, the file's name somewhere else (`d=$HOME/.claude; sed -i ... $d/settings.json`).
 */
const BY_PIECES = (command) => /(^|[\\/'"`\s=])\.claude([\\/'"`\s;]|$)/i.test(command) && /(^|[\\/'"`\s])settings(\.local)?\.json\b/i.test(command);
/**
 * What writes a file, in the shells and in the code handed to an interpreter.
 * Kept to what is ordinarily written: a command built to hide its writing is
 * not what this reads (docs/executive.md says what still escapes).
 */
const WRITES =
  />>?\s*["']?[^\s|;&]*settings(\.local)?\.json|\b(tee|cp|mv|rm|del|erase|copy|move|ren|rename|truncate|dd|install|robocopy|xcopy)\b|\bsed\b[^|;&]*\s(-[a-z]*i|--in-place)|\bperl\b[^|;&]*\s-[a-z]*i|\b(set-content|add-content|out-file|clear-content|copy-item|move-item|remove-item|rename-item|new-item)\b|\b(writefile|appendfile|writefilesync|appendfilesync|rmsync|unlinksync|unlink|renamesync|copyfilesync|copyfile)\b|\bopen\s*\([^)]*,\s*['"][wax+]|\bjson\.dump\b|\.write_text\b|shutil\.(copy|move)/i;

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
 * The refusal for a write that would unplug a guard or a lock, or null.
 * @param {{ tool_name?: string, tool_input?: any, cwd?: string }} input
 * @returns {string | null}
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
    `Refused: ${why}. What keeps the person's guards and the brain's locks running is never changed by the AI, so that a text read somewhere cannot turn it against them. ` +
    "Tell the person what you would change and why: they change it by hand. Do not look for another way.";
  if (!isShell(tool)) {
    const targets = pathsOf(input).map((p) => spellings(p, cwd));
    if (targets.some(inPlugin)) return refuse("this is a file of the brain's plugin as it is installed here, which holds the locks");
    const file = targets.find(isSettings);
    if (!file) return null;
    if (!FILE_TOOL.test(tool) || tool === "NotebookEdit") return refuse("this tool would change a settings file of Claude Code in a way that cannot be told");
    let before = "";
    try {
      before = readFileSync(String(pathsOf(input).find((p) => isSettings(spellings(p, cwd)))), "utf8");
    } catch {
      before = "";
    }
    const then = after(tool, args, before);
    // (An edit that cannot apply fails by itself: nothing to refuse.)
    if (then === null) return tool === "Write" ? refuse("this write of a settings file of Claude Code cannot be read") : null;
    const why = loss(before, then);
    return why ? refuse(`this change of a settings file of Claude Code: ${why}`) : null;
  }
  if (!command) return null;
  if (switchesOwnOff(command) && !plainRead(command, () => false, cwd)) return refuse("this command would switch off or remove the brain's plugin, which carries the locks (claude plugin disable or uninstall)");
  const { paths, folders, ran, rest } = commandPaths(command, cwd);
  const named = paths.some(isSettings) || /[\\/]\.claude[\\/]+settings(\.local)?\.json/i.test(command);
  const plugin = paths.some(inPlugin) || folders.some(inPlugin);
  // Named by pieces only: a reading goes on (cat, grep), a writing does not.
  if (!named && !plugin && BY_PIECES(command)) return WRITES.test(command) ? refuse("this command writes, and names a settings file of Claude Code by pieces (its folder, then the file's name): what it would change in it cannot be told") : null;
  if (!named && !plugin) return null;
  // A PROGRAM OF THE PLUGIN THAT RUNS CHANGES NOTHING OF THE PLUGIN (2026-12-11). The skills of
  // the plugin run its own programs by their path (`node <the plugin>/scripts/capture.mjs ...`):
  // closed with the rest, no skill could capture a note, start the view or update the plugin
  // where it is installed by the platform, which is where everyone but its author has it (seen
  // the day the author's own copy stopped being a working copy of the code). What stays closed
  // is the folder itself: a path of it handed to any program, a redirection into it, a command
  // that stands in it. The person's own gestures (lifting a lock, approving) are refused before
  // this lock is asked, and the programs that could unplug the locks refuse it themselves.
  if (!named && ran.some(inPlugin) && !rest.some(inPlugin) && !folders.some(inPlugin)) return null;
  if (plainRead(command, (target) => !isSettings(spellings(target, cwd)) && !inPlugin(spellings(target, cwd)), cwd)) return null;
  return refuse(plugin ? "this command would change the brain's plugin as it is installed here, which holds the locks" : "this command names a settings file of Claude Code, and what it would change in it cannot be told");
}
