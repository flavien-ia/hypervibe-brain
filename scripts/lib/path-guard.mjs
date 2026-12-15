// path-guard.mjs - When the guard of the forbidden rows starts before a file is read.
//
// A forbidden row on a path (target "chemin") holds for every tool that names the file: Read,
// Grep and Glob, and a connector handed its path. For that, the guard of the forbidden rows
// must start before those tools, which costs one Node process before each of them, for
// everyone who installed the harness. A harness with no such row pays nothing: its hooks.json
// starts the guard before a command and a file write only, as before (decision of 14 December
// 2026, after the cost was weighed: an adopted plugin carries the guard of its forbidden rows
// alone precisely so as not to weigh on each action).
//
// So the wiring follows the manifest: the manifest script lays it when a first row on a path
// comes, and takes it away with the last one; `scaffold.mjs refresh` brings it in step both
// ways, `status` says when it is not, and `check.mjs` refuses a row on a path without it. A
// hooks.json the harness keeps as its own (a line `hooks/hooks.json` in .harnesskeep) is never
// touched: the control says it.
//
// It imports nothing of the plugin.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readJson } from "./fs.mjs";

/** The tools that read a file by its path. */
export const READ_MATCHER = "Read|Grep|Glob";
const GUARD = "hooks/guard-forbidden.mjs";
const COMMAND = 'node "${CLAUDE_PLUGIN_ROOT}/hooks/guard-forbidden.mjs"; exit 0';
const CONNECTORS = "mcp__.*";
const TERMINAL = "mcp__terminal__run_in_terminal";
/** The light group of an adopted plugin once widened to connectors (Bash|PowerShell|Monitor|mcp__terminal__run_in_terminal before). */
const LIGHT_WIDE = `Bash|PowerShell|Monitor|${CONNECTORS}`;

const runsGuard = (g) => Array.isArray(g?.hooks) && g.hooks.some((h) => typeof h?.command === "string" && h.command.includes(GUARD));
const tools = (g) => (typeof g?.matcher === "string" ? g.matcher.split("|") : []);

/** True when a manifest holds a forbidden row on a path that the guard of the forbidden rows applies. */
export const needsPathGuard = (manifest) => (manifest?.forbidden ?? []).some((x) => x.hook === "guard-forbidden" && x.target === "chemin" && x.pattern);

/** What a hooks.json does with the guard of the forbidden rows: { carries, reads, connectors, wired }. */
export function pathGuardState(hooksJson) {
  const groups = Array.isArray(hooksJson?.hooks?.PreToolUse) ? hooksJson.hooks.PreToolUse : [];
  const mine = groups.filter(runsGuard);
  const reads = mine.some((g) => tools(g).includes("Read"));
  const connectors = mine.some((g) => tools(g).includes(CONNECTORS));
  return { carries: mine.length > 0, reads, connectors, wired: reads && connectors };
}

/**
 * The same hooks.json with the guard of the forbidden rows started before a file is read and
 * before a connector (`on`), or not (`!on`): { json, changed }. Only the guard's own groups
 * change; a hooks.json that does not run the guard is left as it is.
 */
export function withPathGuard(hooksJson, on) {
  const json = JSON.parse(JSON.stringify(hooksJson ?? {}));
  const state = pathGuardState(json);
  if (!state.carries) return { json, changed: false };
  const groups = json.hooks.PreToolUse;
  let changed = false;
  if (on) {
    // The guard that starts before a command only (a plugin that carries it alone) starts before a connector too.
    for (const g of groups) {
      if (runsGuard(g) && tools(g).includes(TERMINAL) && !tools(g).includes(CONNECTORS)) {
        g.matcher = tools(g).map((t) => (t === TERMINAL ? CONNECTORS : t)).join("|");
        changed = true;
      }
    }
    if (!state.connectors && !groups.some((g) => runsGuard(g) && tools(g).includes(CONNECTORS))) {
      groups.push({ matcher: CONNECTORS, hooks: [{ type: "command", command: COMMAND, timeout: 10 }] });
      changed = true;
    }
    if (!state.reads) {
      groups.push({ matcher: READ_MATCHER, hooks: [{ type: "command", command: COMMAND, timeout: 10 }] });
      changed = true;
    }
    return { json, changed };
  }
  for (let i = groups.length - 1; i >= 0; i -= 1) {
    const g = groups[i];
    if (!runsGuard(g) || !tools(g).some((t) => t === "Read" || t === "Grep" || t === "Glob")) continue;
    const left = tools(g).filter((t) => t !== "Read" && t !== "Grep" && t !== "Glob");
    if (left.length) {
      // A group that also holds other tools: the guard keeps them, the readers go to the guards that are not this one.
      if (g.hooks.every((h) => h.command?.includes(GUARD))) {
        g.matcher = left.join("|");
        changed = true;
      }
      continue;
    }
    g.hooks = g.hooks.filter((h) => !(typeof h.command === "string" && h.command.includes(GUARD)));
    if (!g.hooks.length) groups.splice(i, 1);
    changed = true;
  }
  // The guard alone in the very group it widened (the light one of an adopted plugin): back to commands only.
  // A group written by hand, under another matcher, keeps what its author gave it.
  for (const g of groups) {
    if (runsGuard(g) && g.hooks.every((h) => h.command?.includes(GUARD)) && g.matcher === LIGHT_WIDE) {
      g.matcher = tools(g).map((t) => (t === CONNECTORS ? TERMINAL : t)).join("|");
      changed = true;
    }
  }
  for (let i = groups.length - 1; i >= 0; i -= 1) {
    const g = groups[i];
    if (runsGuard(g) && g.hooks.length === 1 && g.matcher === CONNECTORS && g.hooks[0].command === COMMAND) {
      groups.splice(i, 1);
      changed = true;
    }
  }
  return { json, changed };
}

/** True when a harness keeps its hooks.json as its own (a line `hooks/hooks.json` in its .harnesskeep). */
export function keepsHooksJson(dir) {
  let text = "";
  try {
    text = readFileSync(join(dir, ".harnesskeep"), "utf8");
  } catch {
    return false;
  }
  return text.split(/\r?\n/).some((l) => l.trim().replace(/^\.\//, "") === "hooks/hooks.json");
}

/**
 * Brings the wiring of a harness in step with its manifest: { state: "ok" | "laid" | "taken" |
 * "kept" | "none", need }. "kept": the harness keeps its hooks.json as its own, and it is not in
 * step (nothing is written). "none": no hooks.json, or one that does not run the guard.
 * `write`: false says what would change without writing.
 */
export function reconcilePathGuard(dir, manifest, { write = true } = {}) {
  const path = join(dir, "hooks", "hooks.json");
  const need = needsPathGuard(manifest);
  if (!existsSync(path)) return { state: "none", need };
  let json;
  try {
    json = readJson(path);
  } catch {
    return { state: "none", need };
  }
  const now = pathGuardState(json);
  if (!now.carries) return { state: "none", need };
  const next = withPathGuard(json, need);
  if (!next.changed) return { state: "ok", need };
  if (keepsHooksJson(dir)) return { state: "kept", need };
  if (write) {
    // Written back with the line endings the file had.
    const text = `${JSON.stringify(next.json, null, 2)}\n`;
    writeFileSync(path, /\r\n/.test(readFileSync(path, "utf8")) ? text.replace(/\n/g, "\r\n") : text);
  }
  return { state: need ? "laid" : "taken", need };
}
