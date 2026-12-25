// jsonc-switch.mjs - One true/false setting of a JSON file that may hold
// comments, read and written without touching the rest of it (2026-12-25).
// OpenCode keeps its settings in ~/.config/opencode/opencode.json(c), a file
// the person writes too: their comments, their order and their line endings
// stay as they are. The same two gestures as toml-switch.mjs, for a setting
// one level down: { "<table>": { "<key>": true } }.
//
// What is added goes FIRST in its object, so that taking it out again leaves
// the file as it was, to the byte. A form it does not know (a key written
// twice, a table that is not an object, something else than true or false) is
// refused, never guessed.

const SPACE = /[\s\ufeff]/;

/** Past the spaces and the comments, from `i`. @param {string} t @param {number} i */
function past(t, i) {
  for (;;) {
    while (i < t.length && SPACE.test(t[i])) i++;
    if (t.startsWith("//", i)) {
      const end = t.indexOf("\n", i);
      i = end < 0 ? t.length : end + 1;
    } else if (t.startsWith("/*", i)) {
      const end = t.indexOf("*/", i + 2);
      if (end < 0) throw new Error("a comment is not closed");
      i = end + 2;
    } else return i;
  }
}
/** The end of the text that starts at `i`, and what it says. @param {string} t @param {number} i */
function textAt(t, i) {
  let j = i + 1;
  while (j < t.length && t[j] !== '"') j += t[j] === "\\" ? 2 : 1;
  if (t[j] !== '"') throw new Error("a text is not closed");
  return { end: j + 1, value: String(JSON.parse(t.slice(i, j + 1))) };
}
/**
 * One value, with the members of an object and where each stands.
 * @param {string} t @param {number} i
 * @returns {{ start: number, end: number, members?: { key: string, start: number, value: any, comma: number }[] }}
 */
function valueAt(t, i) {
  const start = i;
  if (t[i] === '"') return { start, end: textAt(t, i).end };
  if (t[i] === "{" || t[i] === "[") {
    const object = t[i] === "{";
    const close = object ? "}" : "]";
    /** @type {{ key: string, start: number, value: any, comma: number }[]} */
    const members = [];
    i = past(t, i + 1);
    while (t[i] !== close) {
      if (i >= t.length) throw new Error("something is not closed");
      const from = i;
      let key = "";
      if (object) {
        if (t[i] !== '"') throw new Error("a name is expected");
        const k = textAt(t, i);
        key = k.value;
        i = past(t, k.end);
        if (t[i] !== ":") throw new Error("a colon is expected");
        i = past(t, i + 1);
      }
      const value = valueAt(t, i);
      i = past(t, value.end);
      const comma = t[i] === "," ? i : -1;
      if (comma >= 0) i = past(t, i + 1);
      else if (t[i] !== close) throw new Error("a comma is expected");
      members.push({ key, start: from, value, comma });
    }
    return { start, end: i + 1, ...(object ? { members } : {}) };
  }
  const word = /^[^\s,\]}/]+/.exec(t.slice(i, i + 400));
  if (!word) throw new Error("a value is expected");
  return { start, end: i + word[0].length };
}
/** The whole file. @param {string} t */
function whole(t) {
  const root = valueAt(t, past(t, 0));
  if (!root.members) throw new Error("it does not hold one object");
  if (past(t, root.end) < t.length) throw new Error("something follows its object");
  return root;
}
const named = (/** @type {any} */ object, /** @type {string} */ key) => {
  const all = object.members.filter((/** @type {any} */ m) => m.key === key);
  if (all.length > 1) throw new Error(`"${key}" is written twice`);
  return all[0] ?? null;
};

/** @param {string} text @param {string} table @param {string} key */
function look(text, table, key) {
  const root = whole(text);
  const t = named(root, table);
  if (t && !t.value.members) throw new Error(`"${table}" is not an object`);
  const k = t ? named(t.value, key) : null;
  const said = k ? text.slice(k.value.start, k.value.end) : null;
  if (said !== null && said !== "true" && said !== "false") throw new Error(`"${table}.${key}" holds something else than true or false`);
  return { root, t, k, value: said === null ? null : said === "true" };
}

/**
 * What the setting says. `value` is null when it is not written.
 * @param {string} text @param {string} table @param {string} key
 * @returns {{ ok: true, value: boolean | null } | { ok: false, error: string }}
 */
export function readSwitch(text, table, key) {
  if (!text.trim()) return { ok: true, value: null };
  try {
    return { ok: true, value: look(text, table, key).value };
  } catch (e) {
    return { ok: false, error: /** @type {Error} */ (e).message };
  }
}

/** A member put first in an object. @param {string} text @param {any} object @param {string} member @param {string} nl @param {string} outer the indentation of the object's own line */
function putFirst(text, object, member, nl, outer) {
  const at = object.start + 1;
  const first = object.members[0];
  if (!first) return `${text.slice(0, at)}${nl}${outer}  ${member}${nl}${outer}${text.slice(at)}`;
  // (The spacing of the first member, whatever comment stands before it.)
  const lead = /^\s*/.exec(text.slice(at, first.start))?.[0] ?? "";
  return `${text.slice(0, at)}${lead}${member},${text.slice(at)}`;
}
/** A member taken out, with what putFirst had written around it. @param {string} text @param {any} object @param {any} m @param {string} outer @param {string} nl */
function takeOut(text, object, m, outer, nl) {
  const i = object.members.indexOf(m);
  if (m.comma >= 0) {
    // (Its own spacing leaves, its comma too: what follows keeps its own.)
    let from = m.start;
    while (from > object.start + 1 && /\s/.test(text[from - 1])) from--;
    return text.slice(0, from) + text.slice(m.comma + 1);
  }
  if (i > 0) return text.slice(0, object.members[i - 1].comma) + text.slice(m.value.end);
  const added = `${nl}${outer}  `;
  const from = text.slice(object.start + 1, m.start) === added ? object.start + 1 : m.start;
  const after = `${nl}${outer}`;
  const to = from !== m.start && text.startsWith(after, m.value.end) ? m.value.end + after.length : m.value.end;
  return text.slice(0, from) + text.slice(to);
}

/**
 * The text with the setting written, or taken out (`value` null; the table
 * leaves too when `dropTable` says it was added here and nothing else is in it).
 * @param {string} text @param {string} table @param {string} key @param {boolean | null} value
 * @param {{ dropTable?: boolean }} [o]
 * @returns {{ ok: true, text: string, addedTable: boolean } | { ok: false, error: string }}
 */
export function writeSwitch(text, table, key, value, { dropTable = false } = {}) {
  const nl = text.includes("\r\n") ? "\r\n" : "\n";
  if (!text.trim()) return value === null ? { ok: true, text, addedTable: false } : { ok: true, text: `{\n  "${table}": {\n    "${key}": ${value}\n  }\n}\n`, addedTable: true };
  try {
    const { root, t, k } = look(text, table, key);
    const indentOf = (/** @type {number} */ at) => /^[ \t]*/.exec(text.slice(text.lastIndexOf("\n", at - 1) + 1, at))?.[0] ?? "";
    if (value === null) {
      if (!k) return { ok: true, text, addedTable: false };
      if (dropTable && t.value.members.length === 1) return { ok: true, text: takeOut(text, root, t, "", nl), addedTable: false };
      return { ok: true, text: takeOut(text, t.value, k, indentOf(t.start), nl), addedTable: false };
    }
    if (k) return { ok: true, text: text.slice(0, k.value.start) + value + text.slice(k.value.end), addedTable: false };
    if (t) return { ok: true, text: putFirst(text, t.value, `"${key}": ${value}`, nl, indentOf(t.start)), addedTable: false };
    const own = root.members?.[0] ? indentOf(root.members[0].start) : "  ";
    const flat = root.members?.[0] && !text.slice(root.start, root.members[0].start).includes("\n");
    const member = flat ? `"${table}": { "${key}": ${value} }` : `"${table}": {${nl}${own}${own}"${key}": ${value}${nl}${own}}`;
    return { ok: true, text: putFirst(text, root, member, nl, ""), addedTable: true };
  } catch (e) {
    return { ok: false, error: /** @type {Error} */ (e).message };
  }
}
