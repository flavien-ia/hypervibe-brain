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
//   - this plugin switched off in "enabledPlugins".
// Everything else of these files stays open (a permission, a model, a theme,
// a hook added at the person's request). A terminal command that names one of
// these files and is not one plain reading is refused, as for the guards: what
// it would change cannot be told. The programs of a plugin that write these
// files (the brain's own `place`, an installer) are not tool calls: they go on.
//
// THE PLUGIN'S OWN FOLDER. Where the plugin is installed by the platform (a
// folder that is not a working copy of its code: no .git in it), its files are
// closed to the AI too: a lock that the AI may rewrite holds nothing. Where the
// person develops the plugin itself (a .git folder at its root), it stays
// open, or no one could work on it: that computer's limit, said to the person.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { FILE_TOOL, commandOf, commandPaths, isShell, pathsOf, plainRead, spellings, under } from "./lock-paths.mjs";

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
  return null;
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
  const { paths, folders } = commandPaths(command, cwd);
  const named = paths.some(isSettings) || /[\\/]\.claude[\\/]+settings(\.local)?\.json/i.test(command);
  const plugin = paths.some(inPlugin) || folders.some(inPlugin);
  if (!named && !plugin) return null;
  if (plainRead(command, (target) => !isSettings(spellings(target, cwd)) && !inPlugin(spellings(target, cwd)), cwd)) return null;
  return refuse(plugin ? "this command would change the brain's plugin as it is installed here, which holds the locks" : "this command names a settings file of Claude Code, and what it would change in it cannot be told");
}
