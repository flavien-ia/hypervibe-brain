// toml-switch.mjs - One true/false setting of a TOML file, read and written
// without touching the rest of it (2026-12-25). Codex keeps its settings in
// ~/.codex/config.toml, a file the person writes too: their comments, their
// order and their line endings stay as they are. Only what this program
// understands is written; a form it does not know is refused, never guessed.
//
// Known: `[table]` then `key = value`, and `table.key = value` at the top of
// the file. Refused: `table = { ... }` on one line, a key that holds anything
// else than true or false.

/** The lines of a TOML text with, for each, the table it stands in ("" at the top), null inside a text of several lines. */
function lines(text) {
  let table = "";
  let inside = "";
  return text.split("\n").map((raw) => {
    const line = raw.replace(/\r$/, "");
    if (inside) {
      if (line.includes(inside)) inside = "";
      return { line, table: null, head: false };
    }
    const head = /^\s*(\[\[?)\s*([^\]]+?)\s*\]\]?\s*(#.*)?$/.exec(line);
    if (head) {
      table = head[1] === "[[" ? `[[${head[2]}` : head[2].replace(/["'\s]/g, "");
      return { line, table, head: true };
    }
    for (const q of ['"""', "'''"]) if (line.split(q).length % 2 === 0) inside = q;
    return { line, table, head: false };
  });
}
const KEY = (name) => new RegExp(String.raw`^\s*["']?${name}["']?\s*=\s*(.*?)\s*(#.*)?$`);
const DOTTED = (table, name) => new RegExp(String.raw`^\s*["']?${table}["']?\s*\.\s*["']?${name}["']?\s*=\s*(.*?)\s*(#.*)?$`);

/**
 * Where the setting stands. `value` is null when it is not written.
 * @param {string} text @param {string} table @param {string} key
 * @returns {{ ok: true, value: boolean | null, at: number, header: number, dotted: number } | { ok: false, error: string }}
 */
export function readSwitch(text, table, key) {
  let at = -1;
  /** @type {boolean | null} */
  let value = null;
  let header = -1;
  let dotted = -1;
  for (const [i, l] of lines(text).entries()) {
    if (l.table === null) continue;
    if (l.head) {
      if (l.table === table) header = i;
      continue;
    }
    if (l.table === "" && KEY(table).test(l.line)) return { ok: false, error: `"${table}" is written on one line` };
    if (l.table === "" && new RegExp(String.raw`^\s*["']?${table}["']?\s*\.`).test(l.line)) dotted = i;
    const m = l.table === table ? KEY(key).exec(l.line) : l.table === "" ? DOTTED(table, key).exec(l.line) : null;
    if (!m) continue;
    if (!/^(true|false)$/.test(m[1])) return { ok: false, error: `"${table}.${key}" holds something else than true or false` };
    at = i;
    value = m[1] === "true";
  }
  return { ok: true, value, at, header, dotted };
}

/**
 * The text with the setting written, or taken out (`value` null; the table's
 * own line leaves too when `dropTable` says it was added here and nothing is
 * left in it).
 * @param {string} text @param {string} table @param {string} key @param {boolean | null} value
 * @param {{ dropTable?: boolean }} [o]
 * @returns {{ ok: true, text: string, addedTable: boolean } | { ok: false, error: string }}
 */
export function writeSwitch(text, table, key, value, { dropTable = false } = {}) {
  const r = readSwitch(text, table, key);
  if (r.ok === false) return r;
  const nl = text.includes("\r\n") ? "\r\n" : "\n";
  const cr = nl === "\r\n" ? "\r" : "";
  const raw = text.split("\n");
  if (value === null) {
    if (r.at < 0) return { ok: true, text, addedTable: false };
    raw.splice(r.at, 1);
    if (dropTable && r.header >= 0) {
      let end = r.header + 1;
      while (end < raw.length && !raw[end].trim()) end++;
      if (end >= raw.length || /^\s*\[/.test(raw[end])) raw.splice(r.header, 1);
    }
    const next = raw.join("\n");
    return { ok: true, text: dropTable ? next.replace(/(\r?\n){2,}$/, nl) : next, addedTable: false };
  }
  if (r.at >= 0) raw[r.at] = raw[r.at].replace(/=(\s*)(true|false)/, `=$1${value}`);
  else if (r.header >= 0) raw.splice(r.header + 1, 0, `${key} = ${value}${cr}`);
  else if (r.dotted >= 0) raw.splice(r.dotted + 1, 0, `${table}.${key} = ${value}${cr}`);
  else {
    const before = text.trimEnd();
    return { ok: true, text: `${before}${before ? nl + nl : ""}[${table}]${nl}${key} = ${value}${nl}`, addedTable: true };
  }
  return { ok: true, text: raw.join("\n"), addedTable: false };
}
