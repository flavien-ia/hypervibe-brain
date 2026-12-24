// lock-commands.mjs - What a command DOES to a file, for the locks that ask
// (hook-executive.mjs: a guard deleted; hook-wiring.mjs: the person's own
// settings written). lock-paths.mjs says every path a command names; this says
// which of them it deletes, moves or writes (2026-12-22).
//
// WHY. Since these two locks ask instead of refusing, a false question costs
// the person a click, and a miss lets a guard go. Read as a whole, a command
// gave both: `cd <brain>/executive && rm skills/x/old.md` was asked, `cp a
// ~/.claude/settings.json 2>/dev/null` went through. So a command is read ONCE,
// piece by piece, as a shell would: its folder at that point (cd, git -C), its
// variables, its patterns, its redirections apart, its comments left out. Once,
// because reading it again for each piece took more than the hook's own time
// limit on two hundred lines, and a hook that is stopped lets the action
// through.
//
// WHAT IT IS NOT. A shell. A command built to hide what it does is not what
// this reads (decision of 2026-12-09: stay sober on disguises).

import { existsSync } from "node:fs";
import { basename, resolve } from "node:path";
import { GIT_READS, NOT_A_READING, READERS, commandPaths, onTime, shellWords, spellings } from "./lock-paths.mjs";

/**
 * @typedef {{ words: string[], to: string[], at: string, piped: string[] | null, code: string | null, text: string }} Piece
 *   words: the verb and its words, variables and patterns of names worked out; to: the files its output is sent to;
 *   at: the folder it runs in; piped: the words of what is piped into it, or null; code: the code handed to an interpreter, or null
 */

const CD = /^(cd|chdir|pushd|set-location|sl|push-location)$/i;
const LEADERS = /^(sudo|command|exec|nohup|time|builtin|then|do|else|elif|if|while|until|!|&|start)$/i;
const SHELLS = /^(bash|sh|zsh|dash|ksh|fish|pwsh|powershell|cmd)$/i;
const INTERPRETERS = /^(python[\d.]*|py|node|deno|bun|perl|ruby)$/i;
/** The name of a program, without its folder nor its extension. @param {string | undefined} word */
export const verbOf = (word) => basename(String(word ?? "").replaceAll("\\", "/")).replace(/\.(exe|cmd|ps1|bat)$/i, "").toLowerCase();

/** The command cut into words and operators, the text of each heredoc apart. @param {string} c */
function tokens(c) {
  /** @type {{ word?: string, op?: string, body?: string }[]} */
  const out = [];
  let word = "";
  let started = false;
  /** @type {{ end: string, token: any }[]} */
  let waiting = [];
  const end = () => {
    if (started) out.push({ word });
    word = "";
    started = false;
  };
  for (let i = 0; i < c.length; i++) {
    const ch = c[i];
    if (ch === "'" || ch === '"') {
      let j = i + 1;
      for (; j < c.length && c[j] !== ch; j++) {
        if (ch === '"' && c[j] === "\\" && /["\\$`]/.test(c[j + 1] ?? "")) j++;
        word += c[j];
      }
      started = true;
      i = j;
    } else if (ch === "\\" && /["']/.test(c[i + 1] ?? "")) {
      word += c[++i];
      started = true;
    } else if (ch === "\\" && /\r?\n/.test(c.slice(i + 1, i + 3)) && /^\r?\n/.test(c.slice(i + 1))) i += c[i + 1] === "\r" ? 2 : 1;
    else if (ch === "#" && !started) {
      while (i + 1 < c.length && c[i + 1] !== "\n") i++;
    } else if (ch === "\n") {
      end();
      out.push({ op: ";" });
      for (const w of waiting) {
        // The text of a heredoc: the lines up to its end word.
        const lines = [];
        while (i < c.length) {
          const stop = c.indexOf("\n", i + 1);
          const line = c.slice(i + 1, stop < 0 ? c.length : stop);
          i = stop < 0 ? c.length : stop;
          if (line.trim() === w.end) break;
          lines.push(line);
        }
        w.token.body = lines.join("\n");
      }
      waiting = [];
    } else if (/\s/.test(ch)) end();
    else if (ch === "$" && c[i + 1] === "{") {
      const close = c.indexOf("}", i);
      const to = close < 0 ? c.length : close;
      word += c.slice(i, to + 1);
      started = true;
      i = to;
    } else if (ch === "<" && c[i + 1] === "<" && c[i + 2] !== "<") {
      const m = /^<<-?[ \t]*(["']?)([\w.-]+)\1/.exec(c.slice(i, i + 200));
      end();
      if (!m) {
        out.push({ op: "<" });
        i++;
        continue;
      }
      const token = { op: "<<", body: "" };
      out.push(token);
      waiting.push({ end: m[2], token });
      i += m[0].length - 1;
    } else if (ch === ">" || ch === "<" || (ch === "&" && c[i + 1] === ">")) {
      if (/^\d$/.test(word)) {
        word = "";
        started = false;
      }
      end();
      let op = ch;
      while (i + 1 < c.length && "<>|&".includes(c[i + 1]) && op.length < 3) op += c[++i];
      out.push({ op });
    } else if (ch === "|" || ch === "&" || ch === ";") {
      end();
      const twice = c[i + 1] === ch;
      out.push({ op: ch === "|" && !twice ? "|" : ";" });
      if (twice || (ch === "|" && c[i + 1] === "&")) i++;
    } else if (ch === "(" || ch === ")") {
      // `$(...)` is read apart (inner); the call of a method (`[IO.File]::Delete(`) cuts its words.
      end();
      out.push({ op: ch });
    } else if ((ch === "{" && !started && !/^\{[^\s{}]*,[^\s{}]*\}/.test(c.slice(i, i + 600))) || (ch === "}" && !word.includes("{"))) {
      end();
      out.push({ op: ";" });
    } else {
      word += ch;
      started = true;
    }
  }
  end();
  return out;
}

/** `{a,b}` in a word, written out. @param {string} word @returns {string[]} */
function braces(word) {
  let list = [word];
  for (let turn = 0; turn < 4 && list.some((w) => /\{[^{}]*,[^{}]*\}/.test(w)); turn++) {
    list = list.flatMap((w) => {
      const m = /^(.*?)\{([^{}]*,[^{}]*)\}(.*)$/s.exec(w);
      return m ? m[2].split(",").map((x) => `${m[1]}${x}${m[3]}`) : [w];
    }).slice(0, 200);
  }
  return list;
}

/**
 * A command, read piece by piece.
 * @param {string} command @param {string} [cwd] @param {number} [depth] @param {Map<string, string[]>} [vars]
 * @returns {Piece[]}
 */
export function piecesOf(command, cwd, depth = 0, vars = new Map()) {
  /** @type {Piece[]} */
  const out = [];
  if (depth > 3) return out;
  let at = cwd || process.cwd();
  const text = String(command);
  // What stands in `$(...)` or between backticks runs too.
  if (/\$\(|`/.test(text)) for (const m of text.matchAll(/\$\(([^()]*)\)|`([^`\n]*)`/g)) out.push(...piecesOf(m[1] ?? m[2] ?? "", at, depth + 1, vars));
  /** @param {string} word @returns {string[]} */
  const grown = (word) => {
    let list = [word];
    if (word.includes("$") || word.includes("%")) {
      for (const [name, values] of vars) {
        const re = new RegExp(`\\$\\{${name}\\}|\\$${name}(?![\\w])|%${name}%`, "gi");
        if (list.some((w) => re.test(w))) list = list.flatMap((w) => values.map((v) => w.replace(re, () => v))).slice(0, 200);
      }
    }
    return list.flatMap(braces);
  };
  /** @type {string[]} */
  let raw = [];
  /** @type {string[]} */
  let to = [];
  /** @type {string | null} */
  let body = null;
  /** @type {string[] | null} */
  let piped = null;
  const close = (/** @type {boolean} */ pipe) => {
    onTime();
    let words = raw;
    raw = [];
    const sent = to.flatMap(grown);
    to = [];
    const handed = body;
    body = null;
    // The variables it sets: NAME=value, $name = value, for x in a b, foreach ($x in ...).
    while (words.length) {
      const first = words[0];
      const set = /^\$?([A-Za-z_]\w*)=(.*)$/s.exec(first);
      if (set) {
        vars.set(set[1], grown(set[2]));
        words = words.slice(1);
      } else if (/^\$[A-Za-z_]\w*$/.test(first) && words[1] === "=") {
        const rest = words.slice(2).flatMap(grown);
        vars.set(first.slice(1), /^join-path$/i.test(rest[0] ?? "") ? [rest.slice(1).filter((w) => !/^-/.test(w)).join("/")] : rest.length ? rest : [""]);
        words = [];
      } else if (/^(for|foreach|select)$/i.test(first) && /^in$/i.test(words[2] ?? "")) {
        vars.set(words[1].replace(/^\$/, ""), words.slice(3).flatMap(grown));
        words = [];
      } else if (/^\$[A-Za-z_]\w*$/.test(first) && /^in$/i.test(words[1] ?? "")) {
        vars.set(first.slice(1), words.slice(2).flatMap(grown));
        words = [];
      } else if (/^(export|declare|local|set)$/i.test(first) && /^\w+=/.test(words[1] ?? "")) words = words.slice(1);
      else if (LEADERS.test(first)) words = words.slice(1);
      else if (/^env$/i.test(first)) words = words.slice(1);
      else break;
    }
    words = words.flatMap(grown);
    const before = piped;
    piped = pipe ? [...(piped ?? []), ...words] : null;
    if (!words.length && !sent.length) return;
    const verb = verbOf(words[0]);
    if (CD.test(verb)) {
      const dest = words.slice(1).find((w) => !/^-/.test(w) && !/^\/d$/i.test(w));
      // (A folder that cannot be told, `cd "$(...)"`: the pieces after it are read from where the command was.)
      if (dest && !/[$`]/.test(dest)) at = spelledFolder(dest, at);
      else if (!dest && verb === "cd") at = spelledFolder("~", at);
      return;
    }
    let here = at;
    if (verb === "git") for (let i = 1; i < words.length - 1 && /^-/.test(words[i]); i++) if (words[i] === "-C") here = spelledFolder(words[i + 1], here);
    let code = null;
    if (INTERPRETERS.test(verb)) {
      const i = words.findIndex((w, n) => n > 0 && /^(-c|-e|-p|-pe|-ne|--eval|--print)$/.test(w));
      code = i > 0 ? words.slice(i + 1).join(" ") : handed !== null ? handed : null;
    } else if (SHELLS.test(verb)) {
      const i = words.findIndex((w, n) => n > 0 && /^(-[a-z]*c|-command|\/c|\/k)$/i.test(w));
      const inner = i > 0 ? words.slice(i + 1).join(" ") : handed;
      if (inner) out.push(...piecesOf(inner, here, depth + 1, vars));
    } else if (/^(eval|invoke-expression|iex)$/.test(verb)) out.push(...piecesOf(words.slice(1).join(" "), here, depth + 1, vars));
    out.push({ words, to: sent, at: here, piped: before, code, text: words.join(" ") });
  };
  /** @type {string | null} */
  let redirect = null;
  for (const t of tokens(text)) {
    if (t.word !== undefined) {
      if (redirect !== null) {
        if (redirect.includes(">") && !(redirect.endsWith("&") && /^(\d|-)$/.test(t.word))) to.push(t.word);
        redirect = null;
      } else raw.push(t.word);
      continue;
    }
    redirect = null;
    if (t.op === "<<") body = t.body ?? "";
    else if (/[<>]/.test(String(t.op))) redirect = String(t.op);
    else if (t.op === "(" || t.op === ")") close(false);
    else close(t.op === "|");
  }
  close(false);
  return out;
}

/** @param {string} p @param {string} from */
const spelledFolder = (p, from) => {
  const list = spellings(p, from);
  return list.at(-1) ?? resolve(from, p);
};

// ------------------------------------------------------------------ what a word aims at
/** @param {string} seg a segment of a path, with its patterns @param {string} name */
const matches = (seg, name) => new RegExp(`^${seg.replace(/[.+^${}()|\\]/g, "\\$&").replace(/\*+/g, ".*").replace(/\?/g, ".")}$`, "i").test(name);

/**
 * How a word of a command stands to a file or a folder: "same", "above" (a
 * folder that holds it), "under", or null. A pattern (`*.mjs`) is read segment
 * by segment.
 * @param {string} word @param {string} at @param {string[]} target its spellings
 * @returns {"same" | "above" | "under" | null}
 */
export function aims(word, at, target) {
  const clean = word.replace(/^["']+|["',]+$/g, "");
  if (!clean || clean.length > 4096) return null;
  const readings = clean.includes("\\") ? [clean, ...shellWords(clean)] : [clean];
  for (const w of readings) {
    onTime();
    const glob = /[*?[]/.test(w);
    const cut = glob ? w.replaceAll("\\", "/").slice(0, w.search(/[*?[]/)).lastIndexOf("/") : 0;
    const list = glob
      ? spellings(cut >= 0 ? w.slice(0, cut + 1) || "." : ".", at).map((p) => `${p}/${w.replaceAll("\\", "/").slice(cut + 1)}`)
      : spellings(w, at);
    for (const p of list) {
      for (const t of target) {
        if (!glob) {
          if (p === t) return "same";
          if (p === "" || t.startsWith(`${p}/`)) return "above";
          if (p.startsWith(`${t}/`)) return "under";
          continue;
        }
        const a = p.split("/");
        const b = t.split("/");
        let i = 0;
        while (i < a.length && i < b.length && a[i] !== "**" && matches(a[i], b[i])) i++;
        if (a[i] === "**") return "above";
        if (i === a.length) return a.length === b.length ? "same" : "above";
        if (i === b.length) return "under";
      }
    }
  }
  return null;
}

// ------------------------------------------------------------------ what a piece does
const DELETES = /^(rm|rmdir|rd|del|erase|unlink|shred|remove-item|ri|trash|trash-put)$/;
const RENAMES = /^(mv|move|ren|rename|move-item|mi|rename-item|rni)$/;
const COPIES = /^(cp|copy|copy-item|cpi|install|rsync|scp|ln|xcopy|robocopy)$/;
const WRITES = /^(tee|truncate|sponge|set-content|sc|add-content|ac|out-file|clear-content|clc|new-item|ni)$/;
/** The options of PowerShell and of the copiers whose next word is their value, never a file that is written. */
const VALUED = /^-(erroraction|ea|warningaction|filter|include|exclude|encoding|itemtype|type|value|m|mode|o|owner|g|group|s|suffix)$/i;
const isOption = (w) => /^-/.test(w) || /^\/[a-z]{1,4}$/i.test(w);
const commas = (list) => list.flatMap((w) => (w.includes(",") ? [w, ...w.split(",")] : [w])).filter(Boolean);

/**
 * The files a piece deletes or moves away: their words, and the place a move
 * sends them to, apart.
 * @param {Piece} piece @returns {{ gone: string[], dest: string | null, named: string | null }} named: the pattern `find` keeps to
 */
export function removedBy(piece) {
  const none = { gone: [], dest: null, named: null };
  let words = piece.words;
  let verb = verbOf(words[0]);
  let from = piece.piped ?? [];
  if (verb === "xargs") {
    const i = words.findIndex((w, n) => n > 0 && (DELETES.test(verbOf(w)) || RENAMES.test(verbOf(w))));
    if (i < 0) return none;
    words = words.slice(i);
    verb = verbOf(words[0]);
  } else if (!/^(remove-item|ri|move-item|mi|rename-item|rni|rm|del)$/.test(verb)) from = [];
  if (verb === "find") {
    if (!words.some((w, i) => w === "-delete" || (/^-(exec|execdir|ok|okdir)$/.test(w) && (DELETES.test(verbOf(words[i + 1])) || RENAMES.test(verbOf(words[i + 1])))))) return none;
    const first = words.findIndex((w, i) => i > 0 && /^[-(!]/.test(w));
    const name = words.findIndex((w) => /^-i?name$/.test(w));
    return { gone: first === 1 ? ["."] : words.slice(1, first), dest: null, named: name > 0 ? words[name + 1] ?? null : null };
  }
  if (verb === "git") {
    let i = 1;
    while (i < words.length && /^-/.test(words[i])) i += /^-[Cc]$/.test(words[i]) ? 2 : 1;
    const sub = words[i];
    const rest = words.slice(i + 1);
    if (!/^(rm|mv|clean|checkout|restore)$/.test(sub ?? "") || rest.some((w) => /^(-n|--dry-run|--cached|--staged|-b|-B)$/.test(w))) return none;
    const files = rest.filter((w) => !/^-/.test(w));
    if (sub === "mv") return { gone: files.slice(0, -1), dest: files.at(-1) ?? null, named: null };
    return { gone: sub === "clean" && !files.length ? ["."] : files, dest: null, named: null };
  }
  if (verb === "robocopy") return words.some((w) => /^\/(move|mov|mir|purge)$/i.test(w)) ? { gone: words.slice(1, 3), dest: null, named: null } : none;
  if (!DELETES.test(verb) && !RENAMES.test(verb)) return none;
  const files = commas(words.slice(1).filter((w, i, all) => !isOption(w) && !VALUED.test(all[i - 1] ?? "")));
  if (RENAMES.test(verb) && files.length > 1 && !from.length) return { gone: files.slice(0, -1), dest: files.at(-1) ?? null, named: null };
  return { gone: [...files, ...commas(from.slice(1).filter((w) => !isOption(w)))], dest: null, named: null };
}

/**
 * The files a piece writes: by a redirection, a copy, an editor in place, a
 * download, a writer of PowerShell. `into`: a folder a file of that name is
 * put in.
 * @param {Piece} piece @returns {{ files: string[], into: { folder: string, names: string[] } | null }}
 */
export function writtenBy(piece) {
  const words = piece.words;
  const verb = verbOf(words[0]);
  const files = [...piece.to];
  /** @type {{ folder: string, names: string[] } | null} */
  let into = null;
  const after = (/** @type {RegExp} */ re) => words.flatMap((w, i) => (re.test(w) ? [words[i + 1] ?? ""] : []));
  if (COPIES.test(verb) || RENAMES.test(verb)) {
    const named = after(/^(-destination|-t|--target-directory)$/i)[0] ?? words.map((w) => /^--target-directory=(.*)$/.exec(w)?.[1]).find(Boolean);
    const plain = words.slice(1).filter((w, i, all) => !isOption(w) && !VALUED.test(all[i - 1] ?? "") && w !== named);
    const dest = named ?? (/^(xcopy|robocopy)$/.test(verb) ? plain[1] : plain.pop());
    if (dest) {
      files.push(dest);
      into = { folder: dest, names: plain.map((w) => basename(w.replaceAll("\\", "/"))) };
    }
  } else if (WRITES.test(verb)) files.push(...commas(words.slice(1).filter((w) => !/^-/.test(w))));
  else if (/^(g?sed|perl|ruby|yq|dasel)$/.test(verb) && words.some((w) => /^(-[a-zA-Z]*i.*|--in-place.*|--inplace)$/.test(w))) files.push(...words.slice(1).filter((w) => !/^-/.test(w)));
  else if (verb === "dd") files.push(...words.map((w) => /^of=(.*)$/.exec(w)?.[1] ?? "").filter(Boolean));
  else if (/^(curl|wget|invoke-webrequest|iwr|invoke-restmethod|irm)$/.test(verb)) {
    files.push(...after(verb === "wget" ? /^(-O|--output-document)$/ : /^(-[a-zA-Z]*o|--output|-outfile)$/i));
    for (const w of words) {
      const m = /^(?:--output=|--output-document=|-[oO](?=[~/.$A-Za-z]))(.+)$/.exec(w);
      if (m) files.push(m[1]);
    }
  }
  return { files: files.filter(Boolean), into };
}

/** What writes a file in the code handed to an interpreter, or by a call of .NET. */
export const CODE_WRITES = /\b(writefile|appendfile|writefilesync|appendfilesync|rmsync|unlinksync|unlink|renamesync|rename|copyfilesync|copyfile|createwritestream)\b|\bopen\s*\([^)]*,\s*['"][wax+]|\bjson\.dump\b|\.write_(text|bytes)\b|shutil\.(copy|move)|os\.(remove|replace)|deno\.write/i;
export const NET_WRITES = /::\s*(writeall|appendall|delete|move|copy|replace|create|openwrite)|streamwriter/i;
/** @param {Piece} piece the folder and the name a `Join-Path` puts together, or null */
export const joined = (piece) => (/^join-path$/i.test(piece.words[0] ?? "") ? piece.words.slice(1).filter((w) => !/^-/.test(w)).join("/") : null);

// ------------------------------------------------------------------ a folder closed to writing
/** The commands that show, test or wait, beside the readers. */
const SAYS = /^(echo|printf|test|\[|\[\[|true|false|:|sleep|date|exit|write-host|write-output|convertfrom-json|convertto-json|where-object|foreach-object|group-object|resolve-path|split-path|join-path|fc|which|where|command)$/;
/** Code that hands the work to another program: what that one does is not read here. */
const CODE_RUNS = /child_process|execsync|spawn|subprocess|os\.system|popen|\bsystem\s*\(|\bexec\s*\(/i;
const CODE_ENV = /process\.env|os\.environ|getenv|\bENV\[/;
/** A word that is a variable nobody can read here (`$f` of a `while read f`, `$_`, xargs' `{}`), the usual folders apart. */
const UNREADABLE = /^(\{\}|\$_|`|\$(\(|[\\/]|$)|[$%](?!\{?(env:)?(HOME|TMP|TEMP|TMPDIR|USERPROFILE|PWD|CLAUDE_\w+)\b)\{?\w)/i;

/**
 * What a command does to a folder closed to writing, of which it names a path
 * (2026-12-23). The lock of the plugin's own files refused every command that
 * named one, but for a plain reading and a program written in full right after
 * `node`: `C=<the plugin>/scripts/capture.mjs; node "$C" ...`, the way most
 * commands are written, was refused, and the note was not captured. Read piece
 * by piece now: "writes" when a piece writes, moves or deletes something of the
 * folder, or stands in it for anything but a reading; "unknown" when a program
 * nobody knows here is handed a path of it; null when it reads, runs one of the
 * folder's own programs, or only names it in a text.
 * @param {string} command @param {string | undefined} cwd @param {string[]} root its spellings
 * @returns {"writes" | "unknown" | null}
 */
export function doneTo(command, cwd, root) {
  if (NET_WRITES.test(command)) return "writes";
  /** @param {string} word @param {string} at */
  const stands = (word, at) => word.split(/[=,]/).map((w) => w.replace(/^@/, "")).filter(Boolean).map((w) => aims(w, at, root));
  const inIt = (word, at) => stands(word, at).some((x) => x === "same" || x === "under");
  const names = (text, at) => commandPaths(text, at).paths.some((list) => list.some((p) => root.some((r) => p === r || p.startsWith(`${r}/`))));
  /** The variables the command sets: a heredoc that writes one of them is worked out by the shell, not here. */
  const set = [...command.matchAll(/\b([A-Za-z_]\w*)=/g)].map((m) => m[1]);
  let unknown = false;
  // A folder worked out from a path of it (`cd "$(dirname <a file of it>)"`): what is written after stands nobody knows where.
  const lost = /(^|[;&|(\n])\s*(cd|pushd|set-location|sl)\s+["']?(\$\(|`)(?!\s*node\s)/i.test(command);
  for (const piece of piecesOf(command, cwd)) {
    onTime();
    const { at, piped, code } = piece;
    let words = piece.words;
    let verb = verbOf(words[0]);
    const here = spellings(at).some((p) => root.some((r) => p === r || p.startsWith(`${r}/`)));
    const { files, into } = writtenBy(piece);
    const { gone } = removedBy(piece);
    if (files.some((w) => inIt(w, at)) || gone.some((w) => stands(w, at).some(Boolean))) return "writes";
    if (into && into.names.some((n) => stands(`${into.folder}/${n}`, at).some(Boolean))) return "writes";
    if ([...files, ...gone].some((w) => UNREADABLE.test(w) || (lost && !/^([\\/~$]|[a-z]:)/i.test(w)))) unknown = true;
    if (!words.length) continue;
    if (code !== null) {
      const named = here || names(code, at) || words.slice(1).some((w) => inIt(w, at)) || (CODE_ENV.test(code) && set.some((v) => new RegExp(`\\b${v}\\b`).test(code))) || set.some((v) => new RegExp(`\\$\\{?${v}\\b`).test(code));
      if (named && CODE_WRITES.test(code)) return "writes";
      if (named && CODE_RUNS.test(code)) unknown = true;
      continue;
    }
    // A text piped into what runs it.
    if (SHELLS.test(verb) || INTERPRETERS.test(verb)) {
      if (SHELLS.test(verb) && words.some((w) => /^(-[a-z]*c|-command|\/c|\/k)$/i.test(w))) continue; // (its own command is a piece apart)
      const script = words.findIndex((w, i) => i > 0 && !/^-/.test(w));
      if (script < 0) {
        if (piped && names(piped.join(" "), at)) unknown = true;
        continue;
      }
      if (verb === "node" && inIt(words[script], at) && (!here || existsSync(resolve(at, words[script])))) {
        // One of the folder's own programs, running: it changes nothing of it, unless it is handed a file of it.
        // (2026-12-24: run from the folder itself, `cd <the plugin> && node scripts/start.mjs state`,
        // it was refused, "state" being read as a file of the folder. A bare word is one only when it is there.)
        const file = (w) => inIt(w, at) && (!here || w.split(/[=,]/).some((p) => /[\\/.~$%*?]/.test(p) || (p && existsSync(resolve(at, p)))));
        if (words.slice(script + 1).some(file)) return "writes";
        continue;
      }
    }
    if (/^(eval|invoke-expression|iex)$/.test(verb)) continue; // (a piece apart too)
    if (/^(for|foreach|done|fi|esac)$/.test(verb)) continue; // (the head and the end of a loop: what it does is in the pieces between)
    let handed = words.slice(1);
    const byName = verb === "xargs";
    if (byName) {
      const i = words.findIndex((w, n) => n > 0 && !/^-/.test(w) && !/^\d+$/.test(w) && !w.includes("{}"));
      words = i > 0 ? words.slice(i) : ["echo"];
      verb = verbOf(words[0]);
      handed = [...words.slice(1), ...(piped ?? [])];
    }
    if (!here && !handed.some((w) => inIt(w, at))) continue;
    if (onlyShows(verb, words)) continue;
    // (Standing in the folder, a copy to a place that is not in it, or what is shown kept in a file elsewhere, only reads it.)
    if (here && !byName && files.length && /^(tee|cp|copy|copy-item)$/.test(verb)) continue;
    if (here) return "writes";
    // (A copy OUT of the folder reads it. A link to it does not: what is written through the link lands in it.)
    if (COPIES.test(verb) && verb !== "ln" && !byName && !words.some((w) => /^(\/(move|mov|mir|purge)|--remove-source-files)$/i.test(w))) continue;
    unknown = true;
  }
  return unknown ? "unknown" : null;
}

/** Whether a piece, by its verb and its options, only shows something. @param {string} verb @param {string[]} words */
function onlyShows(verb, words) {
  const rest = words.slice(1);
  const never = /** @type {Record<string, RegExp>} */ (NOT_A_READING)[verb];
  if (never && rest.some((w) => never.test(w))) return false;
  if (verb === "git") return GIT_READS.test(words.map((w) => (/\s/.test(w) ? `"${w}"` : w)).join(" "));
  if (verb === "uniq") return rest.filter((w) => !/^-/.test(w)).length < 2;
  if (/^python3?$/.test(verb)) return rest[0] === "-m" && rest[1] === "json.tool" && rest.slice(2).filter((w) => !/^-/.test(w)).length < 2;
  // (Not in place; and a script of sed or awk may write a file, or run something.)
  if (verb === "sed") return !rest.some((w) => /^(-[a-zA-Z]*i|--in-place)/.test(w)) && !rest.some((w) => /(^|[\s;{}/\d$])[wWe](\s|$)/.test(w)) && !rest.some((w) => /^(-f|--file)/.test(w));
  if (/^[gm]?awk$/.test(verb)) return !rest.some((w) => />|\||system\s*\(/.test(w)) && !rest.some((w) => /^-[fi]/.test(w));
  return READERS.test(verb) || SAYS.test(verb);
}
