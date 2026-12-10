// node-alert.mjs - The one guard that cannot be written in Node: the one that says
// Node is missing.
//
// Every guard of the Creator and of a harness is a Node script. Without Node (or with
// a Node older than 18) the guards cannot start, and a guard that cannot start lets the
// action through: tried on 2026-12-04, a forbidden command ran, and Claude was told
// nothing. So one hook, at the opening of a conversation, is a plain shell line: it stays
// silent when Node answers, and otherwise prints a message Claude reads before its first
// answer. The same line in the Creator, in the template and in every harness, but for the folder
// of the start skill, which carries the name of the plugin (`start-<id>`, in the Creator as in a
// harness; `start` in a harness born before 2026-12-10): every function here takes that folder.
// This file is the only place the line is written, check.mjs looks for it and scaffold.mjs brings
// it to the harnesses born before it.

/** How the line is recognised in a hooks.json, whatever its version. */
export const NODE_ALERT_MARK = /skills\/start(?:-[a-z0-9-]+)?\/NODE\.md/;

// No double quote, no backquote, and no dollar but the plugin folder's: it sits inside a shell string.
export const nodeAlertMessage = (start) =>
  "Node is missing on this computer, or older than version 18, or this conversation does not see it. " +
  "The guards of this plugin cannot run: nothing checks the actions of this conversation, and its scripts fail. " +
  "In your first answer, say so to the person in one sentence, in their language and in plain words, " +
  "and offer to install Node now. Once they say yes, follow ${CLAUDE_PLUGIN_ROOT}/skills/" +
  start +
  "/NODE.md: " +
  "it also says what to do when this computer refuses the installation (the person asks their IT team, with a message ready to send).";

/** The shell line: silent with Node 18 or later, the message otherwise. */
export const nodeAlertCommand = (start) => `node -e 'process.exit(parseInt(process.versions.node)<18?1:0)' 2>/dev/null || echo "${nodeAlertMessage(start)}"`;

const isAlert = (h) => typeof h?.command === "string" && NODE_ALERT_MARK.test(h.command) && h.command.includes("|| echo");

/** True when this hooks.json carries the line, word for word, for this folder of the start skill. */
export function hasNodeAlert(hooksJson, start) {
  const groups = hooksJson?.hooks?.SessionStart;
  return Array.isArray(groups) && groups.some((g) => Array.isArray(g?.hooks) && g.hooks.some((h) => h?.type === "command" && h.command === nodeAlertCommand(start)));
}

/**
 * The same hooks.json with the line at the opening of a conversation: an older version
 * of the line is replaced, every other hook is kept as it is. Returns { json, changed }.
 */
export function withNodeAlert(hooksJson, start) {
  if (hasNodeAlert(hooksJson, start)) return { json: hooksJson, changed: false };
  const json = JSON.parse(JSON.stringify(hooksJson ?? {}));
  if (!json.hooks || typeof json.hooks !== "object" || Array.isArray(json.hooks)) json.hooks = {};
  const kept = [];
  for (const g of Array.isArray(json.hooks.SessionStart) ? json.hooks.SessionStart : []) {
    if (!Array.isArray(g?.hooks)) {
      kept.push(g);
      continue;
    }
    const rest = g.hooks.filter((h) => !isAlert(h));
    if (rest.length) kept.push({ ...g, hooks: rest });
  }
  const entry = { hooks: [{ type: "command", command: nodeAlertCommand(start), timeout: 10 }] };
  // SessionStart first, as in the template: it is the first thing that runs.
  json.hooks = { SessionStart: [entry, ...kept], ...Object.fromEntries(Object.entries(json.hooks).filter(([k]) => k !== "SessionStart")) };
  return { json, changed: true };
}

// ── A guard that cannot start ────────────────────────────────────────────
//
// With Git Bash, a guard whose `node` is not found fails and the action goes on. Without
// Git Bash, Claude Code runs the hooks in PowerShell, where a hook that fails REFUSES the
// action: on a Windows computer with neither Git nor Node, every command is then refused,
// the one that installs Node included (lived by the Hypervibe harness, fixed in its 3.4.37).
// So the command of every guard ends with "; exit 0", which both shells read the same way:
// the guard still decides through what it prints, and when Node is missing it lets through.

/** What ends the command of a guard. */
export const GUARD_FALLBACK = "; exit 0";

// A command that is nothing but `node <one script>.mjs`: the guards, as the template writes them.
const BARE_NODE = /^node\s+(?:"[^"]+\.mjs"|\S+\.mjs)\s*$/;

const eachCommandHook = (hooksJson, fn) => {
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") {
      if (v.type === "command" && typeof v.command === "string") fn(v);
      Object.values(v).forEach(walk);
    }
  };
  walk(hooksJson?.hooks);
};

/** The guard commands of this hooks.json that would refuse every action without Node. */
export function guardsWithoutFallback(hooksJson) {
  const out = [];
  eachCommandHook(hooksJson, (h) => {
    if (BARE_NODE.test(h.command)) out.push(h.command);
  });
  return out;
}

/** The same hooks.json, each bare guard command ended with "; exit 0". Returns { json, changed }. */
export function withGuardFallback(hooksJson) {
  if (!guardsWithoutFallback(hooksJson).length) return { json: hooksJson, changed: false };
  const json = JSON.parse(JSON.stringify(hooksJson));
  eachCommandHook(json, (h) => {
    if (BARE_NODE.test(h.command)) h.command = `${h.command.trimEnd()}${GUARD_FALLBACK}`;
  });
  return { json, changed: true };
}
