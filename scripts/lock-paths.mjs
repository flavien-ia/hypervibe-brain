// lock-paths.mjs - What the plugin's locks share (hook-locks.mjs): how a path
// is read, whatever the way it is written, and how a terminal command is read.
//
// WHY (2026-11-27, security audit). The locks compared texts: a path was a
// guard's when it STARTED with the guards' folder, and a command wrote when it
// held a word of a list. Seventeen ways around were shown: a path with a
// segment that says nothing (executive/./guards, executive/skills/../guards),
// a redirection of another shape (>|, &>, 2>), a `cd` into the folder and then
// a bare name, a writer the list did not know (python, dd, node -e), a folder
// renamed from above, a path put together from a variable, a tool of another
// server, MultiEdit. So:
//   - A PATH IS RESOLVED BEFORE IT IS COMPARED: its segments worked out, then
//     as the disk knows it (a link or a junction followed), without regard to
//     case where the disk has none. Both spellings are checked.
//   - A COMMAND IS READ THE OTHER WAY ROUND. It is no longer "refused when it
//     holds a word that writes": a command that NAMES a locked place is
//     refused unless it is one plain reading (cat, grep, ls, git diff... with
//     nothing chained to it, and no redirection but one that sends what it
//     shows to a file outside every lock). What is not known to be a reading
//     is not let near a lock.
// What still escapes is said in docs/executive.md: a name that no text of the
// command holds (built at run time by a program the command starts), and the
// platform's own settings.
//
// It imports nothing of the plugin but lock-commands.mjs, to start fast. (The two
// files call each other inside their functions only, never while they load.)

import { existsSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { piecesOf } from "./lock-commands.mjs";

export const HOME = process.env.HVBRAIN_HOME || homedir();
/** The plugin's folder on this computer: its settings, and the launcher of the guards. */
export const SETTINGS_DIR = join(HOME, ".hypervibe-brain");
const WINDOWS = process.platform === "win32";
const CASELESS = WINDOWS || process.platform === "darwin";

/** The computer's settings of the brain, or {}. (A byte order mark at their head must not open a lock.) */
export function readSettings() {
  let raw = "";
  try {
    raw = readFileSync(join(SETTINGS_DIR, "config.json"), "utf8");
  } catch {
    return {};
  }
  try {
    const o = JSON.parse(raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw);
    if (o && typeof o === "object" && !Array.isArray(o)) return o;
  } catch {
    // below
  }
  // THERE AND UNREADABLE IS NOT "NO LOCK" (2026-11-27): the memory's lock is
  // taken as on until the file is repaired (it is where the lock is written).
  return { memory: { lock: true }, memoryOf: { codex: { lock: true }, opencode: { lock: true }, antigravity: { lock: true } }, unreadable: true };
}

/** The answer of a PreToolUse hook that refuses. @param {string} reason */
export const deny = (reason) => JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason } });

/** The modes of a session in which a confirmation is shown to nobody. */
export const NO_CONFIRMATION = new Set(["bypassPermissions", "dontAsk"]);
/**
 * ASKED RATHER THAN REFUSED (2026-12-22, the person's decision: the locks were
 * too strict for one person on their own computer). What the person may well
 * want, and must only not happen behind their back, is asked with the
 * platform's own confirmation, which only they answer. Where none can be shown
 * (a session that skips them, another platform), it is refused, and why is
 * said to the AI.
 * @param {any} input @param {{ fr: string, en: string, ai: string }} q what the person reads, and what the AI is told where nobody can be asked
 * @param {{ french: boolean, host: string }} where
 */
export function askPerson(input, q, { french, host }) {
  const mode = String(input?.permission_mode ?? "");
  if (host !== "claude" || NO_CONFIRMATION.has(mode)) return deny(`Refused here: ${q.ai} It is asked to the person where a confirmation can be shown, and this session shows none${mode ? ` (${mode})` : ""}. Tell them what you would change and why: they do it by hand, or go on in a session that asks for confirmations.`);
  return JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: french ? q.fr : q.en } });
}

/** What Claude Code hands the hook, or null when it cannot be read. */
export function readInput() {
  try {
    const o = JSON.parse(readFileSync(0, "utf8") || "null");
    return o && typeof o === "object" ? o : null;
  } catch {
    return null;
  }
}

// A HOOK THAT IS STOPPED LETS THE ACTION THROUGH (2026-12-22). The platform stops
// it after twenty seconds: a command long enough to take more was no longer
// looked at by any lock. The reading watches its own time, and past it answers
// itself: hook-locks.mjs turns the error into a refusal.
const STARTED = Date.now();
const TIME = 8_000;
/** Throws when the reading of this action has taken too long. */
export function onTime() {
  if (Date.now() - STARTED > (Number(process.env.HVBRAIN_LOCK_MS) || TIME) && ON_ITS_OWN) throw new Error("this command is too long to be read in time: cut it into shorter ones, or write the long text with the Write tool");
}
/** (Only where the lock runs as the hook: a program that imports it, a test, lives longer than one action.) */
const ON_ITS_OWN = /hook-[a-z]+\.mjs$/i.test(process.argv[1] ?? "");

// ------------------------------------------------------------------ paths

const fwd = (p) => String(p).replaceAll("\\", "/");
/** A path as a shell of this computer may write it, made one Node resolves: ~, $HOME, a drive written the POSIX way. */
function plain(p) {
  let s = String(p).trim().replace(/^file:\/\//i, "");
  s = s.replace(/^~(?=[\\/]|$)/, HOME).replace(/^(\$HOME|\$\{HOME\}|\$env:USERPROFILE|\$\{env:USERPROFILE\}|%USERPROFILE%|\$env:HOME)(?=[\\/]|$)/i, HOME);
  if (WINDOWS) {
    // /c/Users/x (Git Bash), /mnt/c/Users/x (WSL), /cygdrive/c/Users/x.
    s = s.replace(/^\/(?:mnt\/|cygdrive\/)?([a-zA-Z])(?=\/|$)/, (_, d) => `${d}:`);
    s = s.replace(/^\\\\\?\\/, "");
  }
  return s;
}
/**
 * A path as it is written, worked out: its segments resolved from `cwd`, and
 * on Windows what the system itself drops from a name (a trailing dot or
 * space, a stream after a colon). Lower case where the disk has no case.
 * @param {string} p @param {string} [cwd]
 */
export function spelled(p, cwd) {
  let s = fwd(resolve(cwd || process.cwd(), plain(p)));
  if (WINDOWS) s = s.split("/").map((seg, i) => (i === 0 ? seg : seg.replace(/:.*$/, "").replace(/[. ]+$/, "") || seg)).join("/");
  s = s.replace(/\/+$/, "");
  return CASELESS ? s.toLowerCase() : s;
}
/**
 * The same path as the disk knows it: what exists of it read through its
 * links and junctions, what does not exist yet added as it is written.
 * @param {string} p @param {string} [cwd]
 */
export function onDisk(p, cwd) {
  const asked = resolve(cwd || process.cwd(), plain(p));
  const known = disk.get(asked);
  if (known !== undefined) return known;
  onTime();
  const found = readDisk(asked, p, cwd);
  if (disk.size < 5_000) disk.set(asked, found);
  return found;
}
/** @type {Map<string, string>} what the disk answered during this reading */
const disk = new Map();
/** @param {string} asked @param {string} p @param {string} [cwd] */
function readDisk(asked, p, cwd) {
  let at = asked;
  const rest = [];
  for (let i = 0; i < 64; i++) {
    try {
      return spelled(join(realpathSync.native(at), ...rest));
    } catch {
      const up = dirname(at);
      if (up === at) break;
      rest.unshift(basename(at));
      at = up;
    }
  }
  return spelled(p, cwd);
}
/**
 * A path written with backslashes, on a system whose own separator is the
 * slash, read with slashes; null when there is nothing to read another way.
 * PowerShell takes both separators on every system (`Rename-Item \tmp\brain\executive`
 * renames /tmp/brain/executive on Linux and on a Mac), and Node there reads a
 * backslash as a letter of the name (2026-11-27, the bench on Linux).
 * @param {string} p
 */
const slashed = (p) => (!WINDOWS && String(p).includes("\\") ? String(p).replaceAll("\\", "/") : null);
/**
 * The spellings of a path: as written and as the disk knows it, and both
 * again with its backslashes read as separators where they are not (see
 * `slashed`).
 * @returns {string[]}
 */
export const spellings = (p, cwd) => {
  const out = new Set([spelled(p, cwd), onDisk(p, cwd)]);
  const other = slashed(p);
  if (other !== null) for (const s of [spelled(other, cwd), onDisk(other, cwd)]) out.add(s);
  return [...out];
};
/** Whether `p` is `dir` or lies under it (both spelled the same way). */
export const under = (dir, p) => p === dir || p.startsWith(`${dir}/`);

// ------------------------------------------------------------------ tools

/** The tools that write a file, by their own name. */
export const FILE_TOOL = /^(Write|Edit|MultiEdit|NotebookEdit)$/;
/** What renames, moves or removes a folder, in the shells and in the code handed to an interpreter. */
export const MOVES = /\b(mv|move|ren|rename|rm|rmdir|rd|del|erase|robocopy|xcopy|move-item|rename-item|remove-item|renamesync|rmsync|rmdirsync|unlinksync|unlink|rmtree)\b|os\.rename|shutil\.move|fs\.rename|fs\.rm/i;
/** The command a tool is about to run, when it is one that runs commands (a shell, or a tool of another server that takes one). */
export function commandOf(input) {
  const tool = String(input?.tool_name ?? "");
  if (!isShell(tool) && FILE_TOOL.test(tool)) return undefined;
  const args = input?.tool_input ?? {};
  const command = ["command", "cmd", "script"].map((k) => args?.[k]).find((v) => typeof v === "string" && v);
  return command === undefined ? undefined : withoutTexts(command);
}
/** What reads the text it is handed as a program. */
const RUNS_TEXT = /\b(bash|sh|zsh|dash|ksh|fish|cmd|pwsh|powershell|python[\d.]*|py|node|deno|bun|perl|ruby|php|osascript|psql|sqlite3|eval|source|xargs|ssh|iex|invoke-expression)\b/i;
/**
 * A command without the texts it only writes down (2026-12-22): the lines of a
 * heredoc handed to `cat`, `tee` or `git commit` are a text, not a command. A
 * document that explained a guard or a settings file was read as a command that
 * touched them, and a long one took more time than the hook has. A text a shell
 * works out itself (`$(...)` in it, its end word unquoted), or handed to
 * anything that runs it, is kept.
 * @param {string} command
 */
export function withoutTexts(command) {
  const c = String(command);
  if (!c.includes("<<")) return c;
  if (lean?.of === c) return lean.is;
  const lines = c.split("\n");
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    out.push(line);
    const ends = [...line.matchAll(/(?<!<)<<(?!<)-?[ \t]*(["']?)([\w.-]+)\1/g)];
    if (!ends.length) continue;
    const text = /^\s*(\S+\s+&&\s+)?(cat|tee|git|gh)\b/i.test(line) && !RUNS_TEXT.test(line);
    for (const m of ends) {
      const from = i + 1;
      while (i + 1 < lines.length && lines[i + 1].trim() !== m[2]) i++;
      const body = lines.slice(from, i + 1);
      if (!text || (!m[1] && /`|\$\(/.test(body.join("\n")))) out.push(...body);
      if (i + 1 < lines.length) out.push(lines[++i]);
    }
  }
  lean = { of: c, is: out.join("\n") };
  return lean.is;
}
/** @type {{ of: string, is: string } | null} */
let lean = null;
/**
 * The tools that run a command: the shells, the terminal of the desktop app,
 * and Monitor, which runs one in the background (2026-12-09: it was read as a
 * tool that touches no file, and a command that wrote the platform's settings
 * went through when it was started that way).
 */
export function isShell(tool) {
  return /^(Bash|PowerShell|Monitor)$/.test(tool) || /run_in_terminal$/.test(tool);
}

/**
 * The paths a tool that is not a shell is about to touch: `file_path`, `path`
 * or `notebook_path` of any tool, and for a tool of another server (MCP) every
 * text of its input that could be a path (a destination, a source, a list of
 * files), at any depth: what such a tool calls its arguments is not known here.
 * (2026-12-14, security audit: a path padded past 400 characters with `./`, or
 * ended by a line break, or put deeper than six levels, was not looked at. An
 * address of the web is no file of this computer: not looked at, which keeps a
 * page opened by a browser tool from being read as a path under the folder the
 * conversation stands in.)
 * @param {{ tool_name?: string, tool_input?: any }} input
 * @returns {string[]}
 */
export function pathsOf(input) {
  const tool = String(input?.tool_name ?? "");
  const args = input?.tool_input ?? {};
  const out = [];
  for (const k of ["file_path", "path", "notebook_path"]) if (typeof args?.[k] === "string" && args[k]) out.push(args[k]);
  if (/^mcp__/.test(tool)) {
    const walk = (v) => {
      if (typeof v === "string") {
        const s = v.trim();
        if (s && s.length <= 4096 && !/[\r\n]/.test(s) && !/^(https?|wss?):\/\//i.test(s) && /[\\/~]|^\.{1,2}$|\.\w{1,6}$/.test(s)) out.push(s);
      } else if (v && typeof v === "object") for (const x of Array.isArray(v) ? v : Object.values(v)) walk(x);
    };
    walk(args);
  }
  return [...new Set(out)];
}

// WHICH TOOL OF ANOTHER SERVER ONLY READS (2026-12-14, security audit). The
// plugin used to call its lock only for the tools of another server whose name
// says they write or run (write, create, move, exec...). A tool that sends a
// local file elsewhere carries none of those words (publish_files,
// upload_asset, file_upload): handed the path of a key of the live view, it
// went through unchecked, and the key would have left the computer. So the
// lock is now called for every tool of another server, and reads it the other
// way round, as it reads a command: what is not known to only read meets every
// lock. Known to only read: a tool whose name holds a word that reads (get,
// read, list, search...) and none that writes, with no command to run among
// its arguments, and the brain's own tools (brain_search, brain_get...). Those
// meet the lock of the keys alone, as Read and Grep do. A tool whose name says
// it writes or runs meets every lock, as before.
/** The words of a tool's name that say it writes or runs: the ones the plugin's hook was called for until 2026-12-14.
 *  An editor is not an edit (2026-12-15): open_in_editor puts a file in front of the person, it writes nothing. */
const MCP_WRITES = /(write|edit(?!or)|create|move|rename|delete|remove|append|save|copy|patch|replace|insert|exec|shell|command|process)/i;
/** A word of a tool's own name that says it only reads or shows. */
const MCP_READS = /^(get|read|list|search|find|fetch|view|show|reveal|open|query|describe|inspect|stat|stats|status|lookup|preview|info|metadata)$/i;
/** The brain's own tools, on Claude Code (mcp__plugin_brain_brain__) and where its server is named brain. */
const BRAIN_TOOL = /^mcp__(plugin_brain_)?brain__brain_[a-z]+$/;
/**
 * Whether a tool only reads, and so meets the lock of the keys alone: Read,
 * Grep, Glob, and a tool of another server known to only read (see above).
 * @param {{ tool_name?: string, tool_input?: any }} input
 */
export function readsOnly(input) {
  const tool = String(input?.tool_name ?? "");
  if (READ_TOOL.test(tool)) return true;
  const m = /^mcp__.+?__(.+)$/.exec(tool);
  if (!m || MCP_WRITES.test(tool) || commandOf(input)) return false;
  if (BRAIN_TOOL.test(tool)) return true;
  // Its own name in words: get_file_content, readPage, open-in-editor.
  return m[1].split(/[_\-.]+|(?<=[a-z])(?=[A-Z])/).some((w) => MCP_READS.test(w));
}

// ------------------------------------------------------------------ commands

/** The words of a piece of command, their quotes taken off. */
function wordsOf(piece) {
  const out = [];
  for (const m of String(piece).matchAll(/"((?:\\.|[^"\\])*)"|'([^']*)'|([^\s"']+)/g)) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}
/**
 * The words of a piece of command as bash reads them (2026-11-28): quoted
 * parts glued to what touches them, a backslash outside quotes taken off
 * before the letter it escapes. `gu''ards`, `"gu"ards` and `gu\ards` are
 * bash's `guards`. Read beside the words above, never instead: in PowerShell a
 * backslash is a separator, and a path read both ways is refused if either is.
 * @param {string} piece
 */
export function shellWords(piece) {
  const out = [];
  const s = String(piece);
  let word = "";
  let started = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "'") {
      const close = s.indexOf("'", i + 1);
      const end = close === -1 ? s.length : close;
      word += s.slice(i + 1, end);
      started = true;
      i = end;
    } else if (ch === '"') {
      let j = i + 1;
      for (; j < s.length && s[j] !== '"'; j++) {
        if (s[j] === "\\" && /["\\$`]/.test(s[j + 1] ?? "")) j++;
        word += s[j];
      }
      started = true;
      i = j;
    } else if (ch === "\\") {
      if (i + 1 < s.length) word += s[++i];
      started = true;
    } else if (/\s/.test(ch)) {
      if (started) out.push(word);
      word = "";
      started = false;
    } else {
      word += ch;
      started = true;
    }
  }
  if (started) out.push(word);
  return out;
}
const CD = /^(cd|chdir|pushd|set-location|sl|push-location)$/i;

/**
 * Everything in a command that could be a path, resolved: each word (and what
 * follows a `=`, a redirection or a comma in it), read from the folder the
 * command is in at that point (a `cd` moves it for what follows), and every
 * piece of text that holds a separator, wherever it stands (inside the code
 * handed to node or python, for instance).
 * @param {string} command @param {string} [cwd]
 * @returns {{ paths: string[][], folders: string[][], ran: string[][], rest: string[][] }} the spellings of each candidate, and of each folder the command stands in; and the same candidates cut in two: the scripts `node` runs, and everything else
 */
export function commandPaths(command, cwd) {
  // Read once for all the locks of one start (each asks for the same command).
  const key = `${cwd ?? ""}\n${command}`;
  if (readCommand?.key === key) return readCommand.value;
  const paths = [];
  const folders = [];
  /** @type {string[][]} the script of each `node <script>` the command runs */
  const ran = [];
  /** @type {string[][]} every other candidate: what the command names without running it */
  const rest = [];
  let at = cwd || process.cwd();
  // FAST (2026-11-27): the disk is asked only for a word that is written as a
  // path. A bare word (most of a command: its name, its options, a file of the
  // folder it stands in) is read from the folder the command stands in, as
  // written and as the disk knows that folder, without one more question.
  /** @type {Map<string, string>} */
  const real = new Map();
  const realOf = (dir) => {
    if (!real.has(dir)) real.set(dir, onDisk(dir));
    return /** @type {string} */ (real.get(dir));
  };
  const read = (p, from) => {
    if (/[\\/~]|^\.{1,2}$|^[A-Za-z]:/.test(p) || /^(\$|%)/.test(p)) return spellings(p, from);
    const name = spelled(join(from, p)).slice(spelled(from).length);
    return [...new Set([spelled(p, from), `${realOf(from)}${name}`])];
  };
  for (const piece of String(command).split(/&&|\|\||[;\n|&]|\$\(|[`(){}]/)) {
    onTime();
    // (Bash's reading of the words beside, when it differs: a quote glued to a
    // word, a backslash that escapes. Only ever more candidates, so more refusals.)
    const words = wordsOf(piece);
    if (!words.length) continue;
    if (/['"\\]/.test(piece)) for (const w of shellWords(piece)) if (w && !words.includes(w)) words.push(w);
    if (CD.test(words[0])) {
      const to = words.slice(1).find((w) => !/^[-/][A-Za-z]+$/.test(w) || /[\\/]/.test(w.slice(1)));
      if (to) {
        const from = at;
        at = resolve(from, plain(to));
        // (Written with backslashes where they are no separator: the folder that exists is the one meant.)
        const other = slashed(to);
        if (other !== null && !existsSync(at) && existsSync(resolve(from, plain(other)))) at = resolve(from, plain(other));
        folders.push(spellings(at));
      }
    }
    /** Every candidate one word holds: itself, what follows a `=`, a comma or a redirection in it, and a path further in. */
    const candidates = (word) => {
      const found = [];
      for (const part of word.split(/[=,<>]|^\d?>+\|?|^&>+/)) {
        const p = part.replace(/^[0-9]*[<>]+[|&]?/, "").trim();
        if (!p || p.length > 600 || /^-{1,2}[\w-]+$/.test(p)) continue;
        found.push(read(p, at));
        // A piece of text that holds a path further in (code in quotes: open('/x/y','w')).
        for (const m of p.matchAll(/[A-Za-z0-9_.~$%{}:@+-]*[\\/][^\s"'`;|&<>()*?,]+/g)) if (m[0] !== p) found.push(spellings(m[0], at));
      }
      return found;
    };
    for (const word of words) paths.push(...candidates(word));
    // WHAT A PIECE RUNS, APART FROM WHAT IT NAMES (2026-12-11). `node <script> ...` runs a
    // program: the script is what runs, everything after it is what it is handed. A lock that
    // closes a folder to writing (the plugin as it is installed) tells the two apart: a program
    // of that folder that runs changes nothing of it, a path of that folder handed to any
    // program might. Each reading of the piece (the words as written, and bash's own when a
    // quote or a backslash makes them differ) is cut the same way; only a script written as one
    // plain word, right after `node`, counts as run.
    const readings = [wordsOf(piece)];
    if (/['"\\]/.test(piece)) readings.push(shellWords(piece));
    for (const r of readings) {
      const runs = r.length > 1 && /^node(\.exe)?$/i.test(r[0]) && !/^-/.test(r[1]) && !/[=,<>|&;`$(){}*?]/.test(r[1]);
      if (runs) ran.push(read(r[1], at));
      for (const word of runs ? r.slice(2) : r) rest.push(...candidates(word));
    }
  }
  readCommand = { key, value: { paths, folders, ran, rest } };
  return readCommand.value;
}
/** @type {{ key: string, value: { paths: string[][], folders: string[][], ran: string[][], rest: string[][] } } | null} */
let readCommand = null;

// THE READINGS A LOCK LETS NEAR IT: one command that only shows something,
// alone or piped into other commands that only show something.
// (No pager: `less` and `more` can write a file of their own.)
export const READERS = /^(cat|type|gc|get-content|head|tail|wc|grep|egrep|fgrep|rg|findstr|select-string|sls|ls|ll|dir|gci|get-childitem|gi|get-item|stat|file|sha256sum|sha1sum|md5sum|get-filehash|test-path|realpath|readlink|basename|dirname|tree|diff|cmp|select-object|measure-object|format-list|format-table|out-string|jq|sort|sort-object|cut|tr|nl|find|du|uniq)$/i;
export const GIT_READS = /^git(\s+(-C\s+("[^"]*"|'[^']*'|\S+)|--no-pager|-c\s+core\.quotepath=\w+))*\s+(diff|log|show|status|blame|ls-files|ls-tree|cat-file|rev-parse|grep)(\s|$)/i;
// AN OPTION THAT MAKES A READER WRITE OR RUN SOMETHING takes it out of the
// readings: git's --output (a file), --ext-diff and -O/--open-files-in-pager
// (a program), ripgrep's --pre (a program), tree's -o and file's -C (a file).
export const NOT_A_READING = { git: /^(--output($|=)|--ext-diff$|--open-files-in-pager($|=)|-O)/, rg: /^--(pre|pre-glob|hostname-bin)($|=)/, tree: /^-o/, file: /^(-C|--compile)/, sort: /^(-[a-zA-Z]*[oT]|--output|--temporary|--compress)/, find: /^-(delete|exec|execdir|ok|okdir|fprint0?|fprintf|fls)$/ };
// WHAT `sed -n` MAY BE ASKED (2026-12-31): to show lines, by number or by a pattern, nothing else.
// Only p (show), = (number) and q (stop): a script that writes (w) or runs (e, s///e) never fits.
const SED_AT = String.raw`(?:\d+|\$|/(?:[^/\\\n]|\\.)*/I?)`;
const SED_SHOWS = new RegExp(String.raw`^(?:\s*(?:${SED_AT}(?:\s*,\s*(?:[+~]?\d+|${SED_AT}))?)?\s*[p=q]\s*(?:;|$))+$`);
// The plugin's own commands that only read (the state of the floor, of the
// memory, of the approvals, of the brain): THIS plugin's files, by their real
// place (a file of the same name anywhere else is any program).
const PLUGIN_SCRIPTS = dirname(fileURLToPath(import.meta.url));
const PLUGIN_READS = { "keys.mjs": /^state$/, "executive.mjs": /^(state|candidates)$/, "trust.mjs": /^(state|window)$/, "memory.mjs": /^(find|state)$/, "status.mjs": /^(--json)?$/, "sources.mjs": /^list$/ };
/** Whether the words of one stage are a reading command of this plugin: `node <this plugin>/scripts/<script> <a reading>`. */
function pluginRead(words, cwd) {
  if (words[0] !== "node" || !words[1]) return false;
  const script = words[1].replace(/^"|"$/g, "");
  const reads = PLUGIN_READS[basename(script.replaceAll("\\", "/"))];
  if (!reads || !reads.test(words[2] ?? "")) return false;
  const here = spellings(join(PLUGIN_SCRIPTS, basename(script.replaceAll("\\", "/"))));
  return spellings(script, cwd).some((p) => here.includes(p));
}
/**
 * A command cut into what a shell would see: words (their quotes taken off,
 * `quoted` when they had some, `live` when the shell would put a variable in
 * them: `$name` anywhere but between single quotes) and operators (a pipe, a
 * chaining, a redirection with its number). Only what stands outside quotes is
 * an operator.
 * @param {string} command
 * @returns {{ word?: string, quoted?: boolean, live?: boolean, op?: string }[]}
 */
function lex(command) {
  const out = [];
  let word = "";
  let quoted = false;
  let live = false;
  let started = false;
  const end = () => {
    if (started) out.push({ word, quoted, live });
    word = "";
    quoted = false;
    live = false;
    started = false;
  };
  const c = String(command);
  for (let i = 0; i < c.length; i++) {
    const ch = c[i];
    if (ch === "\\" && /["']/.test(c[i + 1] ?? "")) {
      // (An escaped quote is a character of the word: it opens nothing.)
      word += c[++i];
      started = true;
    } else if (ch === '"' || ch === "'") {
      const close = (() => {
        for (let j = i + 1; j < c.length; j++) {
          if (c[j] === "\\" && ch === '"') j++;
          else if (c[j] === ch) return j;
        }
        return c.length;
      })();
      word += c.slice(i + 1, close);
      if (ch === '"' && /\$[\w{(]/.test(c.slice(i + 1, close))) live = true;
      quoted = true;
      started = true;
      i = close;
    } else if (/\s/.test(ch)) end();
    else if ("|&;<>".includes(ch)) {
      // A number right before a redirection is its stream ("2>"), not a word.
      let fd = "";
      if ((ch === ">" || ch === "<") && started && !quoted && /^\d$/.test(word)) {
        fd = word;
        word = "";
        started = false;
      }
      end();
      let op = ch;
      while (i + 1 < c.length && "|&<>".includes(c[i + 1]) && op.length < 3) op += c[++i];
      out.push({ op: fd + op });
    } else {
      word += ch;
      if (ch === "$" && /[\w{(]/.test(c[i + 1] ?? "")) live = true;
      started = true;
    }
  }
  end();
  return out;
}

/** A command without its comments: an apostrophe in one opened a quote that hid the lines after it. @param {string} c */
function withoutComments(c) {
  if (!c.includes("#")) return c;
  let out = "";
  let quote = "";
  for (let i = 0; i < c.length; i++) {
    const ch = c[i];
    if (quote) {
      if (ch === "\\" && quote === '"') out += c[i++];
      else if (ch === quote) quote = "";
    } else if (ch === "\\" && /["']/.test(c[i + 1] ?? "")) out += c[i++]; // (an escaped quote opens nothing)
    else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "#" && (i === 0 || /[\s;&|(]/.test(c[i - 1]))) {
      while (i < c.length && c[i] !== "\n") i++;
      if (i >= c.length) break;
    }
    out += c[i] ?? "";
  }
  return out;
}

/**
 * A command cut where a shell chains (&&, ||, ;, a new line), what is between
 * quotes left whole: each piece as it was written.
 * @param {string} command @returns {string[]}
 */
export function segments(command) {
  const out = [];
  const c = withoutComments(String(command));
  let from = 0;
  let quote = "";
  for (let i = 0; i < c.length; i++) {
    const ch = c[i];
    if (quote) {
      if (ch === "\\" && quote === '"') i++;
      else if (ch === quote) quote = "";
      continue;
    }
    if (ch === "\\" && /["']/.test(c[i + 1] ?? "")) i++;
    else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "\n" || ch === ";" || ((ch === "&" || ch === "|") && c[i + 1] === ch)) {
      out.push(c.slice(from, i));
      if (ch === "&" || ch === "|") i++;
      from = i + 1;
    }
  }
  out.push(c.slice(from));
  return out.map((x) => x.trim()).filter(Boolean);
}
/** Says something, or goes somewhere: harmless between two readings. */
const HARMLESS = /^(echo|printf|true|false|pwd|cd|date|test|\[|write-output|write-host)$/i;
/** A commit writes nothing among the files: the words of its message are a text. */
const GIT_NOTES = /^git(\s+-C\s+("[^"]*"|'[^']*'|\S+))?\s+(add|commit|tag)(\s|$)/i;

/**
 * Whether a command only reads: one plain reading (below), or several chained
 * (2026-12-22: `cat a || echo none`, `cat a && ls` were refused near a lock,
 * though each of them only shows something). Once the command has moved to
 * another folder, a redirection to a file cannot be told: not a reading.
 * @param {string} command @param {(target: string) => boolean} [safeTarget] @param {string} [cwd]
 */
export function plainRead(command, safeTarget = () => false, cwd = undefined) {
  // (`find ... -exec grep x {} \;`: its escaped end is the same as `+`, and no chaining. Only
  // there, and only where the shell's own end follows: PowerShell gives the backslash no such power.)
  const c = withoutComments(String(command)).trim().replace(/(\{\}["']?[ \t]+)\\;(?=[ \t]*($|[|)\n;&]))/g, "$1+");
  if (oneRead(c, safeTarget, cwd)) return true;
  if (/`|\$\(|[<>]\(|<</.test(c)) return false;
  const pieces = segments(c);
  if (pieces.length < 2) return false;
  let moved = false;
  for (const piece of pieces) {
    if (!oneRead(piece, moved ? () => false : safeTarget, cwd, HARMLESS)) return false;
    if (CD.test(piece.split(/\s/)[0])) moved = true;
  }
  return true;
}

/**
 * Whether a command is one plain reading: no chaining, no substitution, every
 * stage of its pipe a command that only shows, and no redirection but one
 * that sends what it shows to nowhere, to the other stream, or to a file
 * `safeTarget` accepts (a place that is no lock's: the caller says).
 * @param {string} command
 * @param {(target: string) => boolean} [safeTarget]
 * @param {string} [cwd] the folder the command stands in
 * @param {RegExp | null} [also] the commands counted as harmless beside the readers
 */
function oneRead(command, safeTarget = () => false, cwd = undefined, also = null) {
  const c = String(command).trim();
  if (!c || /[\r\n`]|\$\(|[<>]\(/.test(c)) return false;
  /** @type {string[][]} the words of each stage of the pipe */
  const stages = [[]];
  const tokens = lex(c);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.op === undefined) {
      // (`sed -n "$X" file`: what a variable makes of its script cannot be told.)
      if (t.live && stages.at(-1)?.length === 2 && /^sed$/i.test(stages.at(-1)?.[0] ?? "")) return false;
      stages.at(-1)?.push(t.quoted && /\s/.test(t.word ?? "") ? `"${t.word}"` : String(t.word));
      continue;
    }
    if (t.op === "|") {
      stages.push([]);
      continue;
    }
    // WHAT A READING TAKES FROM A FILE (`wc -c < file`, 2026-12-31) is read, as if it were named.
    if (/^0?<$/.test(t.op)) {
      if (tokens[i + 1]?.word === undefined) return false;
      i++;
      continue;
    }
    // A redirection of what the command shows: its target is the next word ("2>&1" is its own).
    const out = /^(\d?)(>>?|>\||&>>?)(&?)$/.exec(t.op);
    if (!out) return false; // a chaining (&&, ||, ;, &), a text given on the spot (<<)
    if (out[3]) {
      const stream = tokens[i + 1];
      if (stream?.op !== undefined || !/^[12]$/.test(stream?.word ?? "")) return false;
      i++;
      continue;
    }
    const target = tokens[i + 1];
    if (!target || target.op !== undefined) return false;
    i++;
    const where = String(target.word);
    if (/^(\/dev\/null|\$null|nul)$/i.test(where)) continue;
    // A target a variable or a pattern makes cannot be told: refused. (A tilde
    // is one only at the head of the word, where a shell reads a home folder:
    // further in it is a letter of a name, and Windows writes its short names
    // with one, C:/Users/RUNNER~1/... 2026-11-27, the bench on a computer whose
    // temporary folder is named that way: a plain reading sent to a file
    // there was refused.)
    if (/[$%*?`{}]|^~/.test(where) || !safeTarget(where)) return false;
  }
  const stageReads = (/** @type {string[]} */ words, inFind = false) => {
    if (!words.length) return false;
    const first = words[0].replace(/^"|"$/g, "").toLowerCase();
    const never = NOT_A_READING[first];
    // (`find`: what its -exec runs is judged below.)
    if (never && words.slice(1).some((w) => never.test(w) && !(first === "find" && /^-exec(dir)?$/.test(w)))) return false;
    if (first === "git") return GIT_READS.test(words.join(" ")) || GIT_NOTES.test(words.join(" "));
    // (`find ... -exec grep x {} +`: each command it runs must be a reader itself, and not another find.)
    if (first === "find") {
      if (inFind) return false;
      for (let i = 1; i < words.length; i++) {
        if (!/^-exec(dir)?$/.test(words[i])) continue;
        const end = words.indexOf("+", i);
        if (end < 0 || !stageReads(words.slice(i + 1, end), true)) return false;
        i = end;
      }
      return true;
    }
    // (`uniq a b` writes its second file.)
    if (first === "uniq") return words.slice(1).filter((w) => !/^-/.test(w)).length < 2;
    // Two programs that may write, in the one form that only shows: `sed -n '1,20p' file`, `python -m json.tool file`.
    if (first === "sed") {
      const script = String(words[2] ?? "").replace(/^"([^]*)"$/, "$1");
      return /^-(n|nE|En|nr|rn)$/.test(words[1] ?? "") && SED_SHOWS.test(script) && !words.slice(3).some((w) => /^-/.test(w));
    }
    if (/^python3?$/.test(first)) return words[1] === "-m" && words[2] === "json.tool" && words.slice(3).filter((w) => !/^-/.test(w)).length < 2;
    if (first === "node") return pluginRead(words, cwd);
    return READERS.test(first) || Boolean(also?.test(first));
  };
  return stages.every((words) => stageReads(words));
}

// THE GESTURES THAT ARE THE PERSON'S OWN (2026-11-27): lifting a lock, and
// approving what runs on this computer. Asked by the AI, they would undo what
// a lock or an approval is for; the person makes them, and `trust.mjs state`
// says how on this computer (`how`: the conversation, a window, the accord page).
// (Any number of --brain options: trust.mjs takes them out wherever they stand.)
const BRAIN_OPTION = String.raw`(\s+--brain\s+("[^"]*"|'[^']*'|\S+))*`;
const GESTURES = [
  [new RegExp(String.raw`\bmemory\.mjs["']?${BRAIN_OPTION}\s+(lock\s+off|restore)\b`, "i"), "lifting the lock of the memory (memory.mjs lock off, restore)"],
  [new RegExp(String.raw`\bexecutive\.mjs["']?${BRAIN_OPTION}\s+trust\b`, "i"), "approving a guard or a skill (executive.mjs trust)"],
  [new RegExp(String.raw`\bsources\.mjs["']?${BRAIN_OPTION}\s+trust\b`, "i"), "approving a source (sources.mjs trust)"],
  [new RegExp(String.raw`\btrust\.mjs["']?${BRAIN_OPTION}\s+(approve|guide|chat)\b`, "i"), "approving what runs on this computer (trust.mjs approve, guide, chat)"],
  [new RegExp(String.raw`\buninstall\.mjs["']?${BRAIN_OPTION}\s+go\b`, "i"), "uninstalling the brain's plugin (uninstall.mjs go; `uninstall.mjs window` opens a terminal of theirs)"],
];
/**
 * APPROVING IN THE CONVERSATION (2026-11-29, trust.mjs): `node <this plugin>/scripts/trust.mjs chat`,
 * alone (no chaining, no redirection), by the AI's own shell. Not by the
 * person's terminal tool: a command typed there has a keyboard in front of it.
 * The lock answers it with the platform's confirmation (hook-locks.mjs).
 * @param {{ tool_name?: string, tool_input?: any, cwd?: string }} input
 */
export function chatApproval(input) {
  if (!/^(Bash|PowerShell)$/.test(String(input?.tool_name ?? ""))) return false;
  const command = commandOf(input);
  if (!command) return false;
  const tokens = lex(command.trim().replace(/^&\s+/, ""));
  if (tokens.some((x) => x.op !== undefined)) return false;
  const words = tokens.map((x) => x.word);
  const brain = words[3] === "--brain" ? 2 : 0;
  if (words.length !== 3 + brain || !/^node(\.exe)?$/i.test(words[0]) || words[2] !== "chat") return false;
  const cwd = typeof input?.cwd === "string" && input.cwd ? input.cwd : undefined;
  const here = spellings(join(PLUGIN_SCRIPTS, "trust.mjs"));
  return spellings(words[1], cwd).some((p) => here.includes(p));
}

/**
 * The refusal for a command that makes one of the person's own gestures, or null.
 * @param {{ tool_name?: string, tool_input?: any }} input
 * @returns {string | null}
 */
export function gestureRefusal(input) {
  const command = commandOf(input);
  if (!command) return null;
  // THE WORDS AS A SHELL READS THEM (2026-12-14, security audit): `"lock" off`,
  // `lock "off"`, `lock of\f`, `trust.mjs "approve"` are the gesture once bash
  // has taken the quotes and the backslash off; `o`ff` is once PowerShell has
  // taken its backtick off. The text as written, and each of those readings (a
  // word that holds a space quoted again, for the --brain option).
  const readings = [command, command.replace(/`(.)/g, "$1")].flatMap((c) => [c, shellWords(c).map((w) => (/\s/.test(w) ? `"${w}"` : w)).join(" ")]);
  // AND WITH ITS VARIABLES WORKED OUT (2026-12-23): `T=<the plugin>/scripts/memory.mjs; node "$T" lock off`
  // names no gesture as it is written. Only the lock of the plugin's own folder stopped it, by refusing
  // every command that kept a path of the plugin in a variable, a note captured that way included.
  if (/[$%]/.test(command) && /\.mjs/i.test(command)) readings.push(...piecesOf(command, typeof input?.cwd === "string" && input.cwd ? input.cwd : undefined).map((p) => p.words.map((w) => (/\s/.test(w) ? `"${w}"` : w)).join(" ")));
  const hit = GESTURES.find(([re]) => readings.some((r) => re.test(r)));
  if (!hit) return null;
  return (
    `Refused: ${hit[1]} is the person's own gesture, never the AI's: it is what a lock or an approval is there for. ` +
    "To approve what waits, run `node <the plugin>/scripts/trust.mjs state` and follow its `how`, which says how the person approves on this computer. For the memory's lock, give them the line to paste. Do not look for another way."
  );
}

// THE KEYS BESIDE THE SETTINGS (2026-11-28): the key of the live view
// (live-token.json), the background readers' access (judge-token.json), the
// person's mailbox (mailbox.json, 2026-12-27) and an
// online agent's key to the cloud copy (token-<name>.txt). The plugin's own
// programs read them; the AI never does, not even to look: whoever holds the
// view's key acts on the view as the person does (validates a note, pauses a
// source, switches a plugin). A vault would not keep them better: the view
// and the readers need them with nobody there to open it, and an AI reads an
// open vault as it reads a file.
const KEY_FILE = /^(live-token\.json|judge-token\.json|mailbox\.json|token-[\w.-]+\.txt)$/i;
const KEY_NAME = /(live-token\.json|judge-token\.json)/i;
// (2026-12-22: a `token-<name>.txt` is a key in the plugin's folder only. Its name alone refused
// a person's `token-list.txt`, or `design-token-colors.txt`, in any project of theirs.)
// (The same for a "mailbox.json", a name any project may give a file.)
const AGENT_KEY = /(^|[\\/\s"'={,])(token-[\w.-]+\.txt|mailbox\.json)/i;
const OWN_FOLDER = /\.hyp/i;
/** The tools that only read, which the lock of the keys alone looks at. */
export const READ_TOOL = /^(Read|Grep|Glob)$/;
/**
 * The refusal for a tool or a command that would read one of the keys kept
 * beside the plugin's settings (or the whole folder they are in), or null.
 * @param {{ tool_name?: string, tool_input?: any, cwd?: string }} input
 * @returns {string | null}
 */
export function keyRefusal(input) {
  const tool = String(input?.tool_name ?? "");
  const cwd = typeof input?.cwd === "string" && input.cwd ? input.cwd : undefined;
  const folder = spellings(SETTINGS_DIR);
  const isKey = (p) => folder.some((f) => p.startsWith(`${f}/`) && KEY_FILE.test(p.slice(f.length + 1)));
  const inFolder = (p) => folder.some((f) => under(f, p));
  let aimed = false;
  if (!isShell(tool)) {
    const paths = pathsOf(input).map((p) => spellings(p, cwd));
    aimed = paths.some((list) => list.some(isKey));
    // A search through the folder reads what is in its files (Grep), a list of it only their names (Glob).
    if (!aimed && tool === "Grep") aimed = paths.some((list) => list.some(inFolder)) || (!paths.length && folder.some((f) => under(f, spelled(cwd ?? process.cwd()))));
    // A tool of another server handed the folder itself, or a pattern in it, may take every file it holds (2026-12-14).
    if (!aimed && /^mcp__/.test(tool)) aimed = paths.some((list) => list.some((p) => folder.includes(p) || (inFolder(p) && /[*?]/.test(p))));
  }
  const command = commandOf(input);
  if (!aimed && command) {
    const texts = [command, shellWords(command).join(" ")];
    if (texts.some((t) => KEY_NAME.test(t) || (AGENT_KEY.test(t) && OWN_FOLDER.test(t)))) aimed = true;
    else {
      const { paths, folders } = commandPaths(command, cwd);
      const there = paths.some((list) => list.some(isKey));
      // The whole folder: a pattern in a path of it (`.../*`), or a reader told
      // to go down, given the folder itself. (A pattern elsewhere in the command,
      // a regular expression handed to grep, is no reading of the folder.)
      const pattern = paths.some((list) => list.some((p) => inFolder(p) && /[*?]/.test(p)));
      const down = /(^|\s)(-[a-z]*r[a-z]*|-R|--recursive|-recurse)(\s|$)/i.test(command) && (paths.some((list) => list.some((p) => folder.includes(p))) || folders.some((list) => list.some((p) => folder.includes(p))));
      aimed = there || pattern || down;
    }
  }
  if (!aimed) return null;
  return (
    "Refused: this would read one of the keys the brain plugin keeps beside its settings (the live view's key, the background readers' access, the mailbox's key, an online agent's key), or the whole folder they are in. " +
    "The plugin's own programs read them; the AI never does, not even to look or to check one: with the view's key, anything acts on the view as the person does. " +
    "What you need from them, a plugin command gives (judge-token.mjs state, mailbox.mjs state, /brain:live, cloud.mjs). Do not look for another way."
  );
}

/**
 * The refusal for a write into the plugin's own settings on this computer
 * (~/.hypervibe-brain/config.json: the brain's place, the locks, the
 * approvals) or into the launcher of the guards beside them, or null. Reading
 * them stays free.
 * @param {{ tool_name?: string, tool_input?: any, cwd?: string }} input
 * @returns {string | null}
 */
export function settingsRefusal(input) {
  const tool = String(input?.tool_name ?? "");
  const cwd = typeof input?.cwd === "string" && input.cwd ? input.cwd : undefined;
  const locked = ["config.json", "guard.mjs", "approval-ticket.json", "presence.json"].flatMap((f) => spellings(join(SETTINGS_DIR, f)));
  const folder = spellings(SETTINGS_DIR);
  // THE COPIES OF THE APPROVED GUARDS (2026-12-17, hook-guard.mjs "the approved copies"): the
  // version the person approved, run while a new one waits. The folder and all it holds.
  // And what a copy would find around it when it runs: a package (node_modules) or a package.json
  // beside the settings, never approved by anyone (2026-12-17, the review of the copies).
  const copies = ["approved-guards", "node_modules", "package.json"].flatMap((f) => spellings(join(SETTINGS_DIR, f)));
  const inCopies = (list) => list.some((p) => copies.some((c) => under(c, p)));
  const aims = (list) => list.some((p) => locked.includes(p)) || inCopies(list);
  // The folder itself, named by a command that is not a plain reading (find ... -delete, tar -C,
  // unzip -d): it holds all of the above, and what such a command does inside it is not read.
  const isFolder = (list) => list.some((p) => folder.includes(p));
  const command = commandOf(input);
  let aimed = pathsOf(isShell(tool) ? {} : input).some((p) => aims(spellings(p, cwd)));
  if (!aimed && command) {
    const { paths, folders } = commandPaths(command, cwd);
    const named = paths.some(aims) || folders.some(inCopies) || paths.some(isFolder) || folders.some(isFolder) || (/\.hypervibe-brain/i.test(command) && /(config\.json|guard\.mjs|approval-ticket\.json|presence\.json|approved-guards|seal\.json|node_modules|package\.json)/i.test(command)) || (folders.some((f) => f.some((p) => folder.includes(p))) && /(config\.json|guard\.mjs|approval-ticket\.json|presence\.json|approved-guards)/i.test(command));
    aimed = named && !plainRead(command, (target) => !aims(spellings(target, cwd)), cwd);
    // The folder itself renamed, moved or removed: the locks and the approvals would go with it.
    if (!aimed) aimed = MOVES.test(command) && paths.some((list) => list.some((p) => folder.includes(p)));
  }
  if (!aimed) return null;
  return (
    "Refused: this is the plugin's own settings file on this computer (~/.hypervibe-brain/config.json: where the brain is, its locks, what the person approved to run), the launcher of the guards beside it, or the copies of the guards the person approved (~/.hypervibe-brain/approved-guards, what runs while a new version waits). The AI reads them, and never writes, moves or removes them: a write there could lift a lock, approve a program or change what guards the person. " +
    "The plugin's commands change it themselves; what only the person may change (a lock, an approval) they change in a terminal of their own. Do not look for another way to write this file."
  );
}
