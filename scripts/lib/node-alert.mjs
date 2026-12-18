// node-alert.mjs - The line that said Node is missing, now taken away from the harnesses; and the
// ending that keeps a guard from refusing everything when Node is missing.
//
// Until 2026-12-16 every harness carried, at the opening of each conversation, a plain shell line
// that stayed silent when Node answered and otherwise told Claude to offer to install it. A plugin
// installed is active in every conversation: that line ran at the start of every session, on every
// computer, for nothing almost always. Decision of Flavien of 2026-12-16 (brain: « Le Harness
// Creator ne pose plus le hook de début de session qui vérifie Node »): the harnesses no longer
// carry it. Node is checked, and installed, by the start skill of each harness (start-<id>, its
// NODE.md); without Node the scripts of the skills fail where it shows. The Creator took the line
// out of its own hooks.json the same day, for the same reason: its start skill installs Node.
//
// What stays here: how to recognise that line in a harness born before, so that the control says it
// and scaffold.mjs refresh takes it away, the harness's other hooks kept as they are.

/** How the line is recognised in a hooks.json, whatever its version. */
export const NODE_ALERT_MARK = /skills\/start(?:-[a-z0-9-]+)?\/NODE\.md/;

// No double quote, no backquote, and no dollar but the plugin folder's: it sits inside a shell string.
// Kept to recognise the line in a harness born before, and for the benches.
export const nodeAlertMessage = (start) =>
  "Node is missing on this computer, or older than version 18, or this conversation does not see it. " +
  "The guards of this plugin cannot run: nothing checks the actions of this conversation, and its scripts fail. " +
  "In your first answer, say so to the person in one sentence, in their language and in plain words, " +
  "and offer to install Node now. Once they say yes, follow ${CLAUDE_PLUGIN_ROOT}/skills/" +
  start +
  "/NODE.md: " +
  "it also says what to do when this computer refuses the installation (the person asks their IT team, with a message ready to send).";

/** The shell line, as it was written: silent with Node 18 or later, the message otherwise. */
export const nodeAlertCommand = (start) => `node -e 'process.exit(parseInt(process.versions.node)<18?1:0)' 2>/dev/null || echo "${nodeAlertMessage(start)}"`;

const isAlert = (h) => typeof h?.command === "string" && NODE_ALERT_MARK.test(h.command) && h.command.includes("|| echo");

/** True when this hooks.json still carries the line, whatever its version and its folder. */
export function hasNodeAlert(hooksJson) {
  const groups = hooksJson?.hooks?.SessionStart;
  return Array.isArray(groups) && groups.some((g) => Array.isArray(g?.hooks) && g.hooks.some(isAlert));
}

/**
 * The same hooks.json without the line: every other hook is kept as it is, a group left empty
 * goes, and so does SessionStart when nothing is left in it. Returns { json, changed }.
 */
export function withoutNodeAlert(hooksJson) {
  if (!hasNodeAlert(hooksJson)) return { json: hooksJson, changed: false };
  const json = JSON.parse(JSON.stringify(hooksJson));
  const kept = [];
  for (const g of json.hooks.SessionStart) {
    if (!Array.isArray(g?.hooks)) {
      kept.push(g);
      continue;
    }
    const rest = g.hooks.filter((h) => !isAlert(h));
    if (rest.length) kept.push({ ...g, hooks: rest });
  }
  if (kept.length) json.hooks.SessionStart = kept;
  else delete json.hooks.SessionStart;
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

//
// The ending is the Creator's to lay on its own guards only, the four of the template, which decide
// through what they print. A guard a plugin wrote itself may decide through its exit code (it blocks
// by failing): "; exit 0" would silence it. Such a guard is left as it is, and said; its author lays
// the ending when it does not decide that way (scaffold.mjs refresh --guard-fallback).

/** What ends the command of a guard. */
export const GUARD_FALLBACK = "; exit 0";

/** The guards of the template, the Creator's own: the ones it gives their ending without asking. */
export const CREATOR_GUARDS = ["guard-ceiling", "guard-forbidden", "guard-secrets", "keep-manifest"];

// A command that is nothing but `node <one script>.mjs`: the guards, as the template writes them.
const BARE_NODE = /^node\s+(?:"[^"]+\.mjs"|\S+\.mjs)\s*$/;

/** True when this command runs one of the Creator's guards (`hooks/<guard>.mjs`). */
export const isCreatorGuard = (command) => CREATOR_GUARDS.some((g) => new RegExp(`(?:^|["/\\s])hooks/${g}\\.mjs"?\\s*$`).test(String(command).trim()));

/** Whether a bare command is counted: `all`, the Creator's guards alone, or the plugin's own alone. */
const counted = (command, only) => only === "all" || (only === "creator" ? isCreatorGuard(command) : !isCreatorGuard(command));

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

/**
 * The guard commands of this hooks.json that would refuse every action without Node.
 * `only`: "all" (the default), "creator" (the guards of the template), "own" (the plugin's own).
 */
export function guardsWithoutFallback(hooksJson, { only = "all" } = {}) {
  const out = [];
  eachCommandHook(hooksJson, (h) => {
    if (BARE_NODE.test(h.command) && counted(h.command, only)) out.push(h.command);
  });
  return out;
}

/** The same hooks.json, each bare guard command (of `only`, as above) ended with "; exit 0". Returns { json, changed }. */
export function withGuardFallback(hooksJson, { only = "all" } = {}) {
  if (!guardsWithoutFallback(hooksJson, { only }).length) return { json: hooksJson, changed: false };
  const json = JSON.parse(JSON.stringify(hooksJson));
  eachCommandHook(json, (h) => {
    if (BARE_NODE.test(h.command) && counted(h.command, only)) h.command = `${h.command.trimEnd()}${GUARD_FALLBACK}`;
  });
  return { json, changed: true };
}
