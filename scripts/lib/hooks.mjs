// hooks.mjs - What the hooks of a harness decide, as pure functions, and
// the plumbing to talk to Claude Code.
//
// The same hooks run on the other assistants a plugin is ported to, fed the
// event Claude Code would feed them. Three things differ there and are read
// here: a file may be changed by a patch naming several files (one event is
// then read as one write per file), the text written may come under another
// argument name, and an assistant may have no way to ask the person (the
// action is then refused once, and passes when it comes back, agreed).
//
// A hook reads one JSON event on its standard input and answers with one
// JSON line. It is fast, has no dependency, and lets the action through when
// it fails itself, saying so: a broken guard must never lock the person out
// of their work. The real barrier is the access (a read-only key); the hook
// is the second line.

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isManifestText, parse } from "./manifest.mjs";
import { findSecrets } from "./scan.mjs";

// ── Plumbing ─────────────────────────────────────────────────────────

/** Reads the hook event from standard input. */
export async function readEvent() {
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  const t = Buffer.concat(chunks).toString("utf8").trim();
  return t ? JSON.parse(t) : {};
}

/** True once the hook has answered: one event gets one answer. */
let answered = false;
/** The event as the host sent it (a patch is read file by file, the ask is about the whole call). */
let received = {};
const print = (o) => {
  answered = true;
  process.stdout.write(`${JSON.stringify(o)}\n`);
};

export const deny = (reason) => print({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason } });
export const remind = (event, text) => print({ hookSpecificOutput: { hookEventName: event, additionalContext: text } });
export const tell = (text) => print({ systemMessage: text });

// ── Asking the person, where the assistant cannot ────────────────────
// Claude Code opens a confirmation on "ask". A plugin ported to another assistant carries
// the mark of its port at its root; one assistant is known to ignore "ask" and run the action
// (Codex: an unsupported decision fails open). There the action is refused once, with the
// reason and what to do; the very same action passes when it comes back within ten minutes.

const PORT_MARK = ".claude-plugin-to-codex.json";
const HOSTS_WITHOUT_ASK = new Set(["codex"]);
const ASK_WINDOW_MS = 10 * 60 * 1000;
const ASK_AGAIN =
  "This assistant cannot open a confirmation, so the action is refused this time. Ask the person, in the conversation, whether they agree. If they do, run the very same action again within ten minutes: it will pass.";

/** The assistant this plugin was ported to ("codex", "opencode"...), or null in Claude Code. */
export function portedTo(root = join(dirname(fileURLToPath(import.meta.url)), "..", "..")) {
  try {
    const t = JSON.parse(readFileSync(join(root, PORT_MARK), "utf8")).target;
    return typeof t === "string" ? t : null;
  } catch {
    return null;
  }
}

/** True the second time the same action is put to the person within the window; notes the first. */
export function askedBefore(key, { file = join(tmpdir(), "harness-asked.json"), now = Date.now() } = {}) {
  let asked = {};
  try {
    asked = JSON.parse(readFileSync(file, "utf8"));
  } catch {}
  for (const k of Object.keys(asked)) if (now - asked[k] > ASK_WINDOW_MS) delete asked[k];
  const seen = key in asked;
  if (seen) delete asked[key];
  else asked[key] = now;
  try {
    writeFileSync(file, JSON.stringify(asked));
  } catch {}
  return seen;
}

/** Asks the person before the action; where the assistant cannot ask, refuses once (see above). */
export function ask(reason, { host = portedTo(), stateFile } = {}) {
  if (!HOSTS_WITHOUT_ASK.has(host)) return print({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: reason } });
  const key = createHash("sha256").update(`${received.session_id ?? ""}\n${received.tool_name ?? ""}\n${JSON.stringify(received.tool_input ?? {})}`).digest("hex");
  if (askedBefore(key, stateFile ? { file: stateFile } : {})) return undefined;
  return deny(`${reason} ${ASK_AGAIN}`);
}

/**
 * Runs a hook body and lets the action through on an internal error,
 * with a message saying the guard did not run. A patch that names several
 * files is read as one write per file, until one of them gets an answer.
 */
export async function runHook(name, body) {
  try {
    received = await readEvent();
    for (const event of eventsOf(received)) {
      await body(event);
      if (answered) break;
    }
  } catch (e) {
    tell(`Le garde-fou « ${name} » n'a pas pu s'exécuter (${String(e?.message ?? e).slice(0, 160)}) : il laisse passer cette action.`);
  }
  process.exit(0);
}

// ── Reading an event ─────────────────────────────────────────────────

const SHELLS = new Set(["Bash", "PowerShell", "Monitor", "mcp__terminal__run_in_terminal"]);
const WRITERS = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit"]);

/** The command line of a shell tool call, or null. */
export function commandOf(event) {
  const i = event.tool_input ?? {};
  return SHELLS.has(event.tool_name) && typeof i.command === "string" ? i.command : null;
}

/** The file a write tool targets, absolute, or null. */
export function fileOf(event) {
  const i = event.tool_input ?? {};
  const p = i.file_path ?? i.notebook_path ?? i.path ?? null;
  if (typeof p !== "string" || !p) return null;
  return isAbsolute(p) ? p : resolve(event.cwd ?? process.cwd(), p);
}

// The text a write tool brings: Claude Code's argument names, and those of the assistants
// whose arguments reach a hook under their own names (newString, ReplacementContent...).
const NEW_TEXT_KEY = /^(?:content|new_?string|new_?source|new_?text|replacement_?content|code_?content)$/i;

/** The text a write tool is about to put in a file. */
export function writtenTextOf(event) {
  const parts = [];
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v)) {
        if (typeof x === "string") {
          if (NEW_TEXT_KEY.test(k)) parts.push(x);
        } else walk(x);
      }
    }
  };
  walk(event.tool_input ?? {});
  return [...new Set(parts)].join("\n");
}

export const isWriter = (event) => WRITERS.has(event.tool_name);

// ── A patch, read file by file ───────────────────────────────────────
// Some assistants change files with one patch tool instead of Write and Edit:
//   *** Begin Patch / *** Add File: a / +text / *** Update File: b / -old / +new / *** End Patch
// The patch comes as the one string of the tool input, under a name that varies.

const PATCH_START = "*** Begin Patch";
const PATCH_FILE = /^\*\*\* (Add|Update|Delete) File: (.+?)\s*$/;
const PATCH_MOVE = /^\*\*\* Move to: (.+?)\s*$/;

/** The patch text of a tool call, or null. */
export function patchOf(event) {
  if (event.tool_name !== "apply_patch" && !isWriter(event)) return null;
  const i = event.tool_input ?? {};
  if (isWriter(event) && typeof (i.file_path ?? i.notebook_path ?? i.path) === "string") return null;
  for (const v of Object.values(i)) if (typeof v === "string" && v.includes(PATCH_START)) return v;
  return null;
}

/** The files a patch touches: [{ path, added (the text it brings), kind }]. */
export function patchFiles(patch) {
  const files = [];
  let cur = null;
  for (const line of String(patch).split(/\r?\n/)) {
    const f = PATCH_FILE.exec(line);
    if (f) {
      cur = { path: f[2], kind: f[1], lines: [] };
      files.push(cur);
      continue;
    }
    const mv = PATCH_MOVE.exec(line);
    if (mv && cur) {
      cur = { path: mv[1], kind: "Add", lines: cur.lines };
      files.push(cur);
      continue;
    }
    if (cur && line.startsWith("+")) cur.lines.push(line.slice(1));
  }
  return files.map((f) => ({ path: f.path, kind: f.kind, added: f.lines.join("\n") }));
}

/** One event per file a call writes: the event itself, or one write per file of its patch. */
export function eventsOf(event) {
  const patch = patchOf(event);
  if (patch === null) return [event];
  const files = patchFiles(patch);
  if (!files.length) return [event];
  return files.map((f) => ({
    ...event,
    tool_name: f.kind === "Add" ? "Write" : "Edit",
    tool_input: f.kind === "Add" ? { file_path: f.path, content: f.added } : { file_path: f.path, new_string: f.added },
  }));
}

/** Every string value of an object, joined (for MCP tool inputs). */
function stringsOf(v, acc = []) {
  if (typeof v === "string") acc.push(v);
  else if (Array.isArray(v)) v.forEach((x) => stringsOf(x, acc));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => stringsOf(x, acc));
  return acc;
}

// ── The harness around a file ────────────────────────────────────────

/** The folder of the nearest harness above a path (a MANIFEST.md kept by the AI), or null. */
export function harnessRootOf(path) {
  if (!path) return null;
  let d = existsSync(path) && !path.endsWith(".md") ? path : dirname(path);
  for (let i = 0; i < 40; i += 1) {
    const m = join(d, "MANIFEST.md");
    if (existsSync(m)) {
      try {
        if (isManifestText(readFileSync(m, "utf8"))) return d;
      } catch {}
    }
    const up = dirname(d);
    if (up === d) return null;
    d = up;
  }
  return null;
}

/** The manifest of the plugin a hook belongs to (MANIFEST.md next to hooks/). */
export function pluginManifest(hookFileUrlDir) {
  const p = join(hookFileUrlDir, "..", "MANIFEST.md");
  if (!existsSync(p)) return null;
  return parse(readFileSync(p, "utf8"));
}

/**
 * The same, for a guard that must tell a manifest that is gone from one that is there and
 * cannot be read: { manifest, unreadable }. Gone: the guard has nothing to apply and lets
 * the action through, as before. There and unreadable: the guard asks the person, instead
 * of letting everything through (a manifest emptied or broken must not open the harness).
 */
export function pluginManifestState(hookFileUrlDir) {
  try {
    return { manifest: pluginManifest(hookFileUrlDir), unreadable: false };
  } catch {
    return { manifest: null, unreadable: true };
  }
}

/** The text of a command without its quotes: `git p"u"sh` reads `git push`, `DEL""ETE` reads `DELETE`. */
export const unquoted = (command) => String(command).replace(/["']/g, "");

// ── Messages ─────────────────────────────────────────────────────────

const MSG = {
  fr: {
    ceiling: (tool, why) =>
      `Bloqué par le garde-fou du plafond : l'outil « ${tool} » est ouvert en lecture seule dans ce harnais, et cette action écrit (${why}). ` +
      "Écrire sur cet outil se décide exprès : son auteur le rebranche en écriture avec le Harness Creator (skill add-connection). En attendant, faites seulement des lectures.",
    forbiddenDeny: (text) => `Bloqué : c'est un interdit de ce harnais (« ${text} »). Si cette règle ne convient plus, l'auteur du harnais la change avec le Harness Creator.`,
    forbiddenAsk: (text) =>
      `Ce harnais demande votre accord écrit avant cette action (« ${text} »). Confirmez seulement si vous l'avez décidé ; sinon refusez et dites-le à Claude.`,
    secret: (kind) =>
      `Bloqué : ce texte contient ce qui ressemble à un secret (${kind}). Aucun mot de passe, clé ou jeton ne s'écrit dans un fichier : il se range dans le coffre, et le harnais y renvoie par le nom de son item.`,
    manifest:
      "Bloqué : MANIFEST.md ne se modifie pas directement. Il est tenu par un script : node scripts/manifest.mjs (commandes set, add-tool, add-forbidden, remove-tool, remove-forbidden), ou la skill qui tient le manifest. Le script vérifie le changement et réécrit le fichier dans sa forme canonique.",
    skillChanged:
      "Une skill du harnais vient de changer. Si elle touche maintenant un outil qui n'est pas encore au manifest, branchez-le (skill add-connection, ou le script du manifest, commande add-tool), puis lancez le contrôle du harnais.",
    whileBuilding: "(Garde-fou du harnais, appliqué par le Harness Creator pendant sa construction.)",
    lowering: {
      forbidden: (name) => `Cette commande retire un interdit de ce harnais (« ${name} »).`,
      tool: (name) => `Cette commande retire l'outil « ${name} », ouvert en lecture seule : plus rien ne le garderait.`,
      right: (name) => `Cette commande ouvre l'outil « ${name} » en écriture, alors qu'il est en lecture seule.`,
      response: (name) => `Cette commande change un refus en simple demande d'accord (« ${name} »).`,
      init: (name) => `Cette commande réécrit de zéro le manifest de ce harnais (« ${name} ») : ses outils et ses interdits seraient perdus.`,
      ask: "C'est une protection qui s'abaisse : confirmez seulement si vous l'avez décidé ; sinon refusez et dites-le à Claude.",
    },
    unreadable:
      "Le manifest de ce harnais ne se lit plus : ses garde-fous ne peuvent pas juger cette action. Confirmez seulement si vous l'avez décidé ; sinon refusez, et faites réparer MANIFEST.md (son auteur le rétablit avec le Harness Creator, ou depuis son histoire git).",
  },
  en: {
    ceiling: (tool, why) =>
      `Blocked by the ceiling guard: the tool "${tool}" is open read-only in this harness, and this action writes (${why}). ` +
      "Writing on this tool is decided on purpose: its author connects it again for writing with the Harness Creator (add-connection skill). Until then, only read.",
    forbiddenDeny: (text) => `Blocked: this is forbidden in this harness ("${text}"). If the rule no longer fits, the author of the harness changes it with the Harness Creator.`,
    forbiddenAsk: (text) => `This harness asks for your written approval before this action ("${text}"). Confirm only if you decided it; otherwise refuse and tell Claude.`,
    secret: (kind) =>
      `Blocked: this text holds what looks like a secret (${kind}). No password, key or token is written in a file: it goes in the vault, and the harness refers to it by the name of its item.`,
    manifest:
      "Blocked: MANIFEST.md is never edited directly. A script keeps it: node scripts/manifest.mjs (set, add-tool, add-forbidden, remove-tool, remove-forbidden), or the skill that keeps the manifest. The script checks the change and rewrites the file in its canonical form.",
    skillChanged:
      "A skill of the harness just changed. If it now touches a tool that is not in the manifest yet, connect it (add-connection skill, or the manifest script, add-tool command), then run the harness check.",
    whileBuilding: "(A guard of the harness, applied by the Harness Creator while it is being built.)",
    lowering: {
      forbidden: (name) => `This command removes a forbidden rule of this harness ("${name}").`,
      tool: (name) => `This command removes the tool "${name}", open read-only: nothing would guard it any more.`,
      right: (name) => `This command opens the tool "${name}" for writing, while it is read-only.`,
      response: (name) => `This command turns a refusal into a mere request for approval ("${name}").`,
      init: (name) => `This command starts the manifest of this harness again from nothing ("${name}"): its tools and its forbidden rules would be lost.`,
      ask: "A protection is being lowered: confirm only if you decided it; otherwise refuse and tell Claude.",
    },
    unreadable:
      "The manifest of this harness can no longer be read: its guards cannot judge this action. Confirm only if you decided it; otherwise refuse, and have MANIFEST.md repaired (its author restores it with the Harness Creator, or from its git history).",
  },
};
export const messages = (lang) => MSG[lang] ?? MSG.fr;
/** What is said when a manifest cannot be read: its language is not known, so both. */
export const UNREADABLE = `${MSG.fr.unreadable} / ${MSG.en.unreadable}`;

// ── The ceiling guard ────────────────────────────────────────────────

const SQL_WRITE =
  /\b(?:INSERT\s+INTO|UPDATE\s+[\w."`\[\]]+\s+SET|DELETE\s+FROM|DROP\s+(?:TABLE|SCHEMA|DATABASE|INDEX|VIEW|COLUMN)|ALTER\s+(?:TABLE|SCHEMA|DATABASE|INDEX|VIEW)|TRUNCATE(?:\s+TABLE)?\s+[\w."`]|MERGE\s+INTO|CREATE\s+(?:TABLE|SCHEMA|DATABASE|INDEX|VIEW)|GRANT\s+\w|REVOKE\s+\w)/i;

const HTTP_WRITE = [
  [/(?:^|\s)(?:-X|--request)[\s=]*["']?(POST|PUT|PATCH|DELETE)\b/i, (m) => `requête ${m[1].toUpperCase()}`],
  [/(?:^|\s)(?:-d|--data(?:-raw|-binary|-urlencode)?|--json|-F|--form|-T|--upload-file)(?:[\s=]|$)/, () => "envoi de données"],
  [/--post-(?:data|file)\b|--method[\s=]+["']?(?:POST|PUT|PATCH|DELETE)\b/i, () => "envoi de données"],
  [/-Method\s+["']?(Post|Put|Patch|Delete)\b/i, (m) => `requête ${m[1].toUpperCase()}`],
  [/\bhttps?\s+(POST|PUT|PATCH|DELETE)\b/, (m) => `requête ${m[1]}`],
  [/method\s*[:=]\s*["'`](POST|PUT|PATCH|DELETE)["'`]/i, (m) => `requête ${m[1].toUpperCase()}`],
  [/\b(?:requests|axios|httpx|session)\.(post|put|patch|delete)\s*\(/i, (m) => `requête ${m[1].toUpperCase()}`],
];
const CLI_WRITE = /^(?:create|update|delete|remove|rm|insert|upsert|write|put|post|patch|upload|import|set|drop|truncate|send|publish|push|edit|modify|add|apply|deploy)$/i;
const MCP_WRITE = /(?:^|[_-])(?:create|update|delete|remove|insert|upsert|write|put|post|patch|upload|import|set|drop|truncate|send|publish|edit|modify|add|apply|execute_write|mutate|mutation)(?:$|[_-])/i;

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hostRe = (h) => new RegExp(escapeRe(h).replace(/\\\*/g, "[a-z0-9.-]*"), "i");

/** Why a text writes (SQL or HTTP), or null. */
export function writeReason(text) {
  const s = SQL_WRITE.exec(text);
  if (s) return `écriture SQL « ${s[0].split(/\s+/).slice(0, 2).join(" ").toUpperCase()} »`;
  for (const [re, label] of HTTP_WRITE) {
    const m = re.exec(text);
    if (m) return label(m);
  }
  return null;
}

/**
 * The ceiling verdict for one tool call: null to let it through, or
 * { tool, why } when it writes on a tool the manifest opens read-only.
 */
export function ceilingVerdict(manifest, event) {
  if (!manifest) return null;
  const readOnly = manifest.tools.filter((t) => t.right === "lecture");
  if (!readOnly.length) return null;
  const name = String(event.tool_name ?? "");
  const command = commandOf(event);
  if (command !== null) {
    // Read twice: as typed, and without its quotes (a word cut by quotes is the same word to the shell).
    const bare = unquoted(command);
    const either = (re) => re.test(command) || re.test(bare);
    for (const t of readOnly) {
      const byHost = t.hosts.some((h) => either(hostRe(h)));
      const byCommand = t.commands.filter((c) => !c.startsWith("mcp__")).find((c) => either(new RegExp(`(?:^|[\\s;&|("'/\\\\])${escapeRe(c)}(?:$|[\\s;&|)"'.])`, "i")));
      if (!byHost && !byCommand) continue;
      const why = writeReason(command) ?? writeReason(bare);
      if (why) return { tool: t.id, why };
      if (byCommand) {
        const after = new RegExp(`${escapeRe(byCommand)}((?:\\s+[^\\s|;&]+){0,3})`, "i").exec(bare);
        const tokens = (after?.[1] ?? "").trim().split(/\s+/).filter(Boolean);
        const verb = tokens.find((x) => CLI_WRITE.test(x.replace(/^["']|["']$/g, "")));
        if (verb) return { tool: t.id, why: `sous-commande « ${verb} »` };
      }
    }
    return null;
  }
  if (name.startsWith("mcp__")) {
    const short = name.split("__").pop();
    const input = stringsOf(event.tool_input ?? {}).join("\n");
    for (const t of readOnly) {
      const byPrefix = t.commands.some((c) => name.toLowerCase().startsWith(c.toLowerCase()));
      const byHost = t.hosts.some((h) => hostRe(h).test(input));
      if (!byPrefix && !byHost) continue;
      if (byPrefix && MCP_WRITE.test(short)) return { tool: t.id, why: `outil « ${short} »` };
      const why = writeReason(input);
      if (why) return { tool: t.id, why };
    }
  }
  return null;
}

// ── The forbidden guard ──────────────────────────────────────────────

/**
 * The forbidden verdict: null, or { response: "bloquer" | "demander", text }.
 * Only the rows whose hook is guard-forbidden are applied here.
 */
export function forbiddenVerdict(manifest, event) {
  if (!manifest) return null;
  const command = commandOf(event);
  const file = fileOf(event);
  let ask = null;
  for (const x of manifest.forbidden) {
    if (x.hook !== "guard-forbidden" || !x.pattern) continue;
    let re;
    try {
      re = new RegExp(x.pattern, "i");
    } catch {
      continue;
    }
    // A command is read twice: as typed, and without its quotes (`git p"u"sh` is `git push` to the shell).
    const inCommand = command !== null && (re.test(command) || re.test(unquoted(command)));
    const hit = x.target === "chemin" ? (file !== null && re.test(file.split("\\").join("/"))) || inCommand : inCommand;
    if (!hit) continue;
    if (x.response === "bloquer") return { response: "bloquer", text: x.text };
    ask ??= { response: "demander", text: x.text };
  }
  return ask;
}

// ── The secrets guard ────────────────────────────────────────────────

const SHELL_WRITE = /(?:>>?|\btee\b|Set-Content|Add-Content|Out-File|writeFileSync|\.write\()/;

/**
 * The secrets verdict: null, or { kind }. `scope` is "everywhere" (a born
 * harness: any file, except a .env file outside a harness) or "harness"
 * (the Harness Creator: only files inside a harness folder).
 */
export function secretsVerdict(event, { scope = "everywhere" } = {}) {
  if (isWriter(event)) {
    const file = fileOf(event);
    const inHarness = harnessRootOf(file) !== null;
    if (scope === "harness" && !inHarness) return null;
    if (scope === "everywhere" && !inHarness && file && basename(file).startsWith(".env")) return null;
    const found = findSecrets(writtenTextOf(event));
    return found.length ? { kind: found[0].kind } : null;
  }
  const command = commandOf(event);
  if (command === null || !SHELL_WRITE.test(command)) return null;
  if (scope === "harness" && harnessRootOf(event.cwd ?? process.cwd()) === null) return null;
  const found = findSecrets(command);
  return found.length ? { kind: found[0].kind } : null;
}

// ── The manifest guard ───────────────────────────────────────────────

// A shell segment that names MANIFEST.md writes it when it redirects into it, or uses a
// command that changes, empties, moves, restores or deletes files. A redirect elsewhere
// (2>/dev/null) and plain reading (cat, type, Get-Content, grep, git add, git diff) pass.
// The name is read whatever the case of its letters: Windows and macOS open "manifest.md"
// as the same file.
const SHELL_TOUCH =
  /(?:\bapply_patch\b|\btee\b|\bsed\s+-i|\bperl\s+-[a-z]*i|Set-Content|Add-Content|Clear-Content|Out-File|\bcp\b|\bmv\b|\bdd\b|Copy-Item|Move-Item|Rename-Item|\brm\b|\bdel\b|\bunlink\b|Remove-Item|\btruncate\b|\bgit\s+(?:checkout|restore|rm|mv|apply)\b|(?:write|append)FileSync|(?:unlink|rm|rename|copyFile|truncate)Sync|(?:Write|Append)All(?:Text|Lines|Bytes)|\.write\()/i;
const NAMES_MANIFEST = /manifest\.md/i;
const REDIRECT_INTO_MANIFEST = />>?\s*["']?[^\s;&|"']*manifest\.md/i;
// The one segment that may name MANIFEST.md next to such a word: a call of the script that
// keeps it (its sentence of a forbidden row may say "rm"). The segment must BE that call:
// the word "manifest.mjs" elsewhere in it (a comment, an argument) excuses nothing, and a
// redirect into MANIFEST.md is refused even there.
const KEEPER_CALL = /^\s*(?:[A-Za-z_][A-Za-z0-9_]*=\S*\s+)*node(?:\.exe)?\s+["']?[^\s"';&|]*scripts[\\/]manifest\.mjs["']?(?:\s|$)/;

/** True when a tool call writes MANIFEST.md of a harness directly. */
export function manifestWriteVerdict(event) {
  if (isWriter(event)) {
    const file = fileOf(event);
    if (!file || basename(file).toLowerCase() !== "manifest.md") return false;
    let current = null;
    try {
      current = existsSync(file) ? readFileSync(file, "utf8") : null;
    } catch {}
    // Under another case, it is the manifest only where the file system says so (the file
    // read under that name is the manifest) or when what is written is one.
    if (basename(file) !== "MANIFEST.md") return isManifestText(current) || isManifestText(writtenTextOf(event));
    return isManifestText(current) || isManifestText(writtenTextOf(event)) || harnessRootOf(dirname(file)) !== null;
  }
  const command = commandOf(event);
  if (command === null || !NAMES_MANIFEST.test(command)) return false;
  return command
    .split(/&&|\|\||[;\n|]/)
    .filter((seg) => NAMES_MANIFEST.test(seg))
    .some((seg) => REDIRECT_INTO_MANIFEST.test(seg) || (!KEEPER_CALL.test(seg) && SHELL_TOUCH.test(seg)));
}

// ── What lowers a protection, through the script that keeps the manifest ──
// The script is the right way to change a manifest, and it asks nothing: removing a
// forbidden row, removing a read-only tool, opening it for writing, turning a refusal into a
// question or starting the manifest again are decisions of the person. While a harness is
// built, such a call asks for their approval first.

const KEEPER_COMMAND = /(?:^|[\s"'\\/])manifest\.mjs["']?\s+(init|remove-tool|remove-forbidden|add-tool|add-forbidden)\b([^;&|\n]*)/gi;

/** The words of a command line, quotes removed. */
function wordsOf(text) {
  return [...String(text).matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((m) => m[1] ?? m[2] ?? m[3]);
}

/** The value of an option among words (`--right ecriture` or `--right=ecriture`), or null. */
function optionOf(words, name) {
  for (let i = 0; i < words.length; i += 1) {
    if (words[i] === `--${name}`) return words[i + 1] ?? null;
    if (words[i].startsWith(`--${name}=`)) return words[i].slice(name.length + 3);
  }
  return null;
}

/**
 * What a call of the manifest script would lower in a harness, or null:
 * { kind: "forbidden" | "tool" | "right" | "response" | "init", name }.
 * `cwd`: the folder of the session, when the call names no --dir.
 */
export function loweringVerdict(event) {
  const command = commandOf(event);
  if (command === null || !/manifest\.mjs/i.test(command)) return null;
  const cwd = event.cwd ?? process.cwd();
  for (const m of command.matchAll(KEEPER_COMMAND)) {
    const sub = m[1].toLowerCase();
    const words = wordsOf(m[2]);
    const dir = optionOf(words, "dir");
    const root = harnessRootOf(dir ? (isAbsolute(dir) ? dir : resolve(cwd, dir)) : cwd) ?? foldersNamedBy(command, cwd).map(harnessRootOf).find(Boolean) ?? null;
    if (!root) continue;
    let manifest;
    try {
      manifest = parse(readFileSync(join(root, "MANIFEST.md"), "utf8"));
    } catch {
      continue;
    }
    const first = words.find((w) => !w.startsWith("--")) ?? "";
    const found = (kind, name) => ({ kind, name, language: manifest.identity.language, root });
    if (sub === "remove-forbidden") return found("forbidden", first);
    if (sub === "init" && words.includes("--force")) return found("init", manifest.identity.name);
    const tool = manifest.tools.find((t) => t.id === first);
    if (sub === "remove-tool" && tool?.right === "lecture") return found("tool", first);
    if (sub === "add-tool" && tool?.right === "lecture" && optionOf(words, "right") === "ecriture") return found("right", first);
    const row = manifest.forbidden.find((x) => x.text === first);
    if (sub === "add-forbidden" && row?.response === "bloquer" && optionOf(words, "response") === "demander") return found("response", first);
  }
  return null;
}

/** True when two paths name the same folder (Windows does not tell the case of letters apart). */
export function sameFolder(a, b) {
  const norm = (p) => (process.platform === "win32" ? resolve(p).toLowerCase() : resolve(p));
  return Boolean(a && b) && norm(a) === norm(b);
}

// ── The harness guards, while the harness is being built ─────────────

/**
 * The manifest of the harness a tool call works in (the file it writes, or
 * the folder of the session), with its folder; null outside a harness.
 * Used by the Harness Creator: the guards of a harness only load once it is
 * installed, so the Creator applies them while the harness is being built.
 */
export function harnessAround(event) {
  const root = harnessRootOf(fileOf(event)) ?? harnessRootOf(event.cwd ?? process.cwd());
  if (!root) return null;
  try {
    return { root, manifest: parse(readFileSync(join(root, "MANIFEST.md"), "utf8")) };
  } catch {
    return null;
  }
}

const SKIP_DIRS = new Set(["node_modules", ".git", "dist", ".next", "AppData"]);

/** Harness folders at most `depth` levels below a folder (the session opened above its harness). */
export function harnessesBelow(dir, depth = 2) {
  const found = [];
  const walk = (d, left) => {
    let entries = [];
    try {
      entries = readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (!e.isDirectory() || SKIP_DIRS.has(e.name) || e.name.startsWith(".")) continue;
      const sub = join(d, e.name);
      const m = join(sub, "MANIFEST.md");
      if (existsSync(m)) {
        try {
          if (isManifestText(readFileSync(m, "utf8"))) {
            found.push(sub);
            continue;
          }
        } catch {}
      }
      if (left > 1) walk(sub, left - 1);
    }
  };
  if (dir && existsSync(dir)) walk(dir, depth);
  return found;
}

/** The folders a shell command moves into or points at (cd, pushd, Set-Location, git -C, --dir, --git-dir, --work-tree). */
export function foldersNamedBy(command, cwd) {
  const out = [];
  const re = /(?:\bcd|\bpushd|\bSet-Location|(?:^|\s)-C|--dir|--git-dir|--work-tree)(?:\s+|=)(?:"([^"]+)"|'([^']+)'|([^\s;&|]+))/gi;
  for (const m of command.matchAll(re)) {
    const p = m[1] ?? m[2] ?? m[3];
    if (p) out.push(isAbsolute(p) ? p : resolve(cwd, p));
  }
  return out;
}

/**
 * The harnesses whose guards apply to a tool call while they are being built.
 * `anchored`: the harness the call works in (the file it writes, the folder of
 * the session, a folder the command moves into); all their guards apply.
 * `below`: harnesses under the folder of the session (a session opened above
 * its harness); only their ceiling applies, since it names its own tools.
 */
export function harnessesFor(event) {
  const cwd = event.cwd ?? process.cwd();
  // A manifest of this Creator that cannot be read (broken, emptied of its tables) is named in
  // `unreadable`; the manifest of another Creator is not this guard's business and is left out.
  const unreadable = [];
  const read = (root) => {
    try {
      return { root, manifest: parse(readFileSync(join(root, "MANIFEST.md"), "utf8")) };
    } catch (e) {
      if (!e?.foreign) unreadable.push(root);
      return null;
    }
  };
  const roots = new Set();
  const add = (r) => r && roots.add(r);
  add(harnessRootOf(fileOf(event)));
  add(harnessRootOf(cwd));
  const command = commandOf(event);
  if (command !== null) for (const d of foldersNamedBy(command, cwd)) add(harnessRootOf(d));
  const anchored = [...roots].map(read).filter(Boolean);
  const anchoredUnreadable = [...unreadable];
  const below = roots.size ? [] : harnessesBelow(cwd).map(read).filter(Boolean);
  return { anchored, below, unreadable: anchoredUnreadable };
}

/** True when a write touched a skill of a harness (for the reminder). */
export function skillChanged(event) {
  if (!isWriter(event)) return false;
  const file = fileOf(event);
  if (!file) return false;
  const norm = file.split("\\").join("/");
  if (!/\/skills\/[^/]+\//.test(norm)) return false;
  // Only a harness of this Creator: a harness whose manifest it cannot read is another Creator's.
  const root = harnessRootOf(file);
  if (root === null) return false;
  try {
    parse(readFileSync(join(root, "MANIFEST.md"), "utf8"));
    return true;
  } catch {
    return false;
  }
}

/** The language of the harness around a path, or of a manifest. */
export function languageOf(manifest, path) {
  if (manifest?.identity?.language) return manifest.identity.language;
  const root = harnessRootOf(path);
  if (!root) return "fr";
  try {
    return parse(readFileSync(join(root, "MANIFEST.md"), "utf8")).identity.language;
  } catch {
    return "fr";
  }
}
