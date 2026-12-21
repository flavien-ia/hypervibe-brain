// fields.mjs - THE FIELDS OF A NOTE BEYOND THE FORMAT'S OWN, indexed whatever
// their names (2026-12-20).
//
// WHY. A brain's notes carry what its person decided they carry: the day a
// talk was given, a score, a flag, a list of tags. The index kept none of it:
// no tool could show such a field, filter on it or order by it. A question as
// plain as "the talks of March 2025" had no right answer (the timeline went by
// the day each note was WRITTEN), and an assistant made seven calls to find
// four talks out of five. Nothing here knows any field's name: a brain's
// fields are what its notes hold.
//
// HOW. One row of the table `field` per value: the note, the field's name as
// the note writes it, the kind of the value, the value as text and, for a
// number or a flag, as a number. The kind is read from the value itself:
//   date    2025-03-18, 2025-03-18T09:30, or a month 2025-03 (compared as text:
//           they sort as they are written)
//   number  412, -3.5 (a year alone, 2024, is a number)
//   flag    true, false
//   text    anything else
// A list gives one row per value (`many`). The format's own keys (title,
// status, created... in the brain's language) are not fields: the index
// already has them as columns.
//
// What the fields of each type are (their kind, how many notes carry them,
// their range, their values when there are few) is worked out once by the
// build and kept in the index (meta `fields`): the AI is told at the start of
// a conversation, and brain_stats gives it whole.
//
// Pure of the brain's place: every function takes the index it reads.

const DATE = /^\d{4}-\d{2}(?:-\d{2}(?:[T ][\d:.+\-Z]*)?)?$/;
const PART = /^\d{4}(?:-\d{2})?$/; // a year or a month: the start of a date
const NUMBER = /^-?\d+(?:\.\d+)?$/;
const MAX_VALUES = 40; // values kept for one field of one note
const MAX_TEXT = 400;
const FEW = 12; // a text field with this many distinct values or fewer lists them

/** The canonical names the format gives its own keys (lib.mjs, canonical). */
const CANONICAL = ["type", "title", "domains", "status", "visibility", "created", "updated", "source", "nature", "data"];

/** The kind of one value, and how it is kept; null for an empty one. */
export function typed(value) {
  if (value === true || value === false) return { kind: "flag", text: String(value), num: value ? 1 : 0 };
  if (typeof value === "number" && Number.isFinite(value)) return { kind: "number", text: String(value), num: value };
  const s = String(value ?? "").trim().slice(0, MAX_TEXT);
  if (!s) return null;
  if (DATE.test(s)) return { kind: "date", text: s, num: null };
  if (NUMBER.test(s)) return { kind: "number", text: s, num: Number(s) };
  return { kind: "text", text: s, num: null };
}

/**
 * The rows of one note: [{ key, kind, text, num, many }].
 * @param {Record<string, unknown>} fm the front matter as lib.mjs reads it (the brain's own keys and the canonical ones)
 * @param {{ keys: Record<string, string> }} voc the words of the brain's format
 */
export function fieldRows(fm, voc) {
  const own = new Set([...CANONICAL, ...Object.keys(voc?.keys ?? {}), ...Object.values(voc?.keys ?? {})]);
  const rows = [];
  for (const [key, value] of Object.entries(fm ?? {})) {
    if (own.has(key) || value === undefined || value === null) continue;
    const many = Array.isArray(value);
    for (const v of (many ? value : [value]).slice(0, MAX_VALUES)) {
      const t = typed(v);
      if (t) rows.push({ key, ...t, many: many ? 1 : 0 });
    }
  }
  return rows;
}

/**
 * What the fields of each type are, read from the whole table: written by the
 * build into the index (meta `fields`). { <type>: { <field>: { kind, notes, from?, to?, values? } } }
 * The kind of a field is the one most of its values have.
 */
export function describeFields(db, { only = "" } = {}) {
  // `only`: a condition on the notes (alias `f`), for a description of some of them (the cloud
  // copy is told the fields of the notes whose text it holds, cloud.mjs).
  const cond = only ? ` AND ${only}` : "";
  const out = {};
  const rows = db
    .prepare(`SELECT f.type t, x.key k, x.kind kind, COUNT(DISTINCT x.slug) n, MIN(x.text) lo, MAX(x.text) hi, MIN(x.num) nlo, MAX(x.num) nhi, COUNT(DISTINCT x.text) dv FROM field x JOIN fiche f ON f.slug = x.slug WHERE 1${cond} GROUP BY f.type, x.key, x.kind ORDER BY f.type, x.key, n DESC`)
    .all();
  const values = db.prepare(`SELECT DISTINCT x.text v FROM field x JOIN fiche f ON f.slug = x.slug WHERE f.type = ? AND x.key = ?${cond} ORDER BY x.text LIMIT ?`);
  for (const r of rows) {
    const type = (out[r.t] ??= {});
    if (type[r.k]) {
      // A field written two ways in one type: the kind of most notes is kept, the notes are counted together.
      type[r.k].notes += r.n;
      continue;
    }
    const f = { kind: r.kind, notes: r.n };
    if (r.kind === "date") Object.assign(f, { from: String(r.lo).slice(0, 10), to: String(r.hi).slice(0, 10) });
    else if (r.kind === "number") Object.assign(f, { from: r.nlo, to: r.nhi });
    else if (r.kind === "text" && r.dv <= FEW) f.values = values.all(r.t, r.k, FEW).map((x) => x.v);
    type[r.k] = f;
  }
  return out;
}

let schemaCache = null;
/** The fields of each type, as the index keeps them (kept in memory by a program that stays up, until the index's fields move). */
export function schema(db) {
  let rev = "";
  let text = "";
  try {
    const rows = db.prepare("SELECT k, v FROM meta WHERE k IN ('rev_field', 'fields')").all();
    rev = rows.find((r) => r.k === "rev_field")?.v ?? "";
    if (schemaCache && schemaCache.rev === rev && rev) return schemaCache.value;
    text = rows.find((r) => r.k === "fields")?.v ?? "";
  } catch {
    return {}; // an index of before the fields
  }
  let value = {};
  try {
    value = JSON.parse(text || "{}") ?? {};
  } catch {
    value = {};
  }
  schemaCache = { rev, value };
  return value;
}

/** Every field's name this brain has (of one type when given), with the kind most of its notes give it. */
export const knownFields = (db, type) => knownIn(schema(db), type);
/** The same, from the fields of each type as they were described (the cloud copy holds that description, not the index). */
export function knownIn(s, type) {
  const out = new Map();
  for (const [t, fields] of Object.entries(s)) {
    if (type && t !== type) continue;
    for (const [k, f] of Object.entries(fields)) {
      const had = out.get(k);
      if (!had || f.notes > had.notes) out.set(k, { kind: f.kind, notes: f.notes });
    }
  }
  return out;
}

/** The fields of one note, as a person wrote them: { field: value | [values] }; null when it has none. */
export function fieldsOf(db, slug) {
  let rows = [];
  try {
    rows = db.prepare("SELECT key, kind, text, num, many FROM field WHERE slug = ? ORDER BY rowid").all(slug);
  } catch {
    return null; // an index of before the fields
  }
  return fieldsFromRows(rows);
}
/** The rows of one note's fields (in the order they were written), as the note wrote them; null when there are none. */
export function fieldsFromRows(rows) {
  if (!rows?.length) return null;
  const out = {};
  for (const r of rows) {
    const v = r.kind === "number" ? r.num : r.kind === "flag" ? r.num === 1 : r.text;
    if (r.many) (out[r.key] ??= []).push(v);
    else out[r.key] = v;
  }
  return out;
}

// ------------------------------------------------------------ the filters
//
// where: { "<field>": value }                      the field has this value (a month for a date: the whole month)
//        { "<field>": { gte, gt, lte, lt } }       a range (dates as YYYY-MM-DD, YYYY-MM or YYYY; numbers)
//        { "<field>": { in: [a, b] } }             one of these values
//        { "<field>": { ne: value } }              not this value (a note without the field passes)
//        { "<field>": { prefix: "abc" } }          starts with
//        { "<field>": { exists: false } }          the notes that do not carry it (true: those that do)
// Every condition must hold. A field of a list passes when one of its values does.
// The format's own dates and words are filtered the same way: created, updated, status, visibility, title.
// And one relation between notes: { "links": "a-note" }, the notes that link to that note.

const OPS = ["eq", "ne", "gt", "gte", "lt", "lte", "in", "prefix", "exists"];
const isDateLike = (v) => typeof v === "string" && (DATE.test(v.trim()) || PART.test(v.trim()));
/** The last text a date that starts like this can be: "2025-03" covers the whole month. */
const upTo = (v) => `${String(v).trim()}~`;

/** One comparison on a column of text (dates, words): [sql, params]. */
function textTest(col, op, v) {
  const s = String(v).trim();
  if (op === "eq") return isDateLike(s) && s.length < 10 ? [`${col} >= ? AND ${col} <= ?`, [s, upTo(s)]] : [`${col} = ? COLLATE NOCASE`, [s]];
  if (op === "prefix") return [`${col} LIKE ? ESCAPE '\\'`, [`${s.replace(/[\\%_]/g, "\\$&")}%`]];
  if (op === "gte") return [`${col} >= ?`, [s]];
  if (op === "lt") return [`${col} < ?`, [s]];
  // "until March" and "after March" both mean the whole month.
  if (op === "lte") return [`${col} <= ?`, [isDateLike(s) ? upTo(s) : s]];
  if (op === "gt") return [`${col} > ?`, [isDateLike(s) ? upTo(s) : s]];
  return null;
}
const NUM_OP = { eq: "=", gt: ">", gte: ">=", lt: "<", lte: "<=" };

/**
 * The filters, as conditions on the notes (alias `f`).
 * @param {object} db @param {unknown} where
 * @param {{ type?: string, builtin: Record<string, { col: string, back?: (v: string) => string }> }} o
 *   builtin: the format's own keys that can be filtered, by every name they have (created, cree...)
 *   described: the fields of each type, when the caller holds their description and not the index
 *   table: where the fields are read from (the cloud copy reads a part of the table, by the reader's rights)
 * @returns {{ conds: string[], params: unknown[] } | { error: string }}
 */
export function whereSql(db, where, { type, builtin, described, table = "field" }) {
  const conds = [];
  const params = [];
  if (where === undefined || where === null) return { conds, params };
  if (typeof where !== "object" || Array.isArray(where)) return { error: 'where is an object: { "<field>": value } or { "<field>": { "gte": ..., "lt": ... } }' };
  const s = described ?? schema(db);
  const known = knownIn(s);
  const ofType = type ? knownIn(s, type) : known;
  for (const [key, raw] of Object.entries(where)) {
    const own = builtin[key];
    if (!own && !known.has(key)) {
      const names = [...ofType.keys()];
      return { error: `this brain has no field "${key}"${type ? ` (the fields of its ${type} notes: ${names.join(", ") || "none"})` : ` (its fields: ${names.join(", ") || "none"})`}; also filtered: ${[...new Set(Object.keys(builtin))].join(", ")}` };
    }
    const ops = raw !== null && typeof raw === "object" && !Array.isArray(raw) ? raw : Array.isArray(raw) ? { in: raw } : { eq: raw };
    for (const [op, v] of Object.entries(ops)) {
      if (!OPS.includes(op)) return { error: `"${op}" is not a comparison (${OPS.join(", ")})` };
      if (own?.sub) {
        // A relation between notes (links: the notes that link to this one): one of the names given.
        const names = [].concat(v).map(String);
        if (!["eq", "in"].includes(op) || !names.length) return { error: `${key} takes the name of a note (its slug), or several: { "${key}": "a-note" }` };
        conds.push(`f.slug IN (${own.sub} IN (${names.map(() => "?").join(", ")}))`);
        params.push(...names);
        continue;
      }
      if (own) {
        const val = (x) => (own.back ? own.back(String(x)) : String(x));
        if (op === "exists") continue; // every note has the format's own keys
        if (op === "in") {
          const list = [].concat(v).map(val);
          if (!list.length) return { error: `"in" needs values for ${key}` };
          conds.push(`${own.col} IN (${list.map(() => "?").join(", ")})`);
          params.push(...list);
          continue;
        }
        if (op === "ne") {
          conds.push(`${own.col} != ? COLLATE NOCASE`);
          params.push(val(v));
          continue;
        }
        const t = textTest(own.col, op, val(v));
        conds.push(`(${t[0]})`);
        params.push(...t[1]);
        continue;
      }
      // A field of the notes: the notes that have a value passing the test.
      const kind = known.get(key).kind;
      const has = (test, p) => {
        conds.push(`f.slug IN (SELECT slug FROM ${table} WHERE key = ? AND ${test})`);
        params.push(key, ...p);
      };
      const hasNot = (test, p) => {
        conds.push(`f.slug NOT IN (SELECT slug FROM ${table} WHERE key = ?${test ? ` AND ${test}` : ""})`);
        params.push(key, ...p);
      };
      const one = (o, x) => {
        if (typeof x === "boolean" || (kind === "flag" && /^(true|false)$/i.test(String(x)))) return o === "eq" ? ["num = ?", [String(x).toLowerCase() === "true" ? 1 : 0]] : null;
        if (typeof x === "number" || (kind === "number" && NUMBER.test(String(x).trim()))) return NUM_OP[o] ? [`num ${NUM_OP[o]} ?`, [Number(x)]] : null;
        return textTest("text", o, x);
      };
      if (op === "exists") {
        if (v === false || v === "false") hasNot("", []);
        else has("1", []);
      } else if (op === "in") {
        const tests = [].concat(v).map((x) => one("eq", x));
        if (!tests.length || tests.some((t) => !t)) return { error: `"in" needs values for ${key}` };
        has(`(${tests.map((t) => `(${t[0]})`).join(" OR ")})`, tests.flatMap((t) => t[1]));
      } else if (op === "ne") {
        const t = one("eq", v);
        if (!t) return { error: `${key}: "ne" does not compare with ${JSON.stringify(v)}` };
        hasNot(`(${t[0]})`, t[1]);
      } else {
        const t = one(op, v);
        if (!t) return { error: `${key}: "${op}" does not compare with ${JSON.stringify(v)}` };
        has(`(${t[0]})`, t[1]);
      }
    }
  }
  return { conds, params };
}

/** The format's own keys a filter may name, by every name they have (created, and cree in a French brain). */
export function ownKeys(voc) {
  const back = (map) => (v) => Object.entries(map ?? {}).find(([, w]) => String(w).toLowerCase() === String(v).toLowerCase())?.[0] ?? v;
  const b = { created: { col: "f.created" }, updated: { col: "f.updated" }, status: { col: "f.status", back: back(voc?.status) }, visibility: { col: "f.visibility", back: back(voc?.visibility) }, title: { col: "f.title" } };
  for (const k of Object.keys(b)) if (voc?.keys?.[k]) b[voc.keys[k]] ??= b[k];
  // The notes that link to a note: { links: "<slug>" }.
  b.links = { sub: "SELECT src FROM link WHERE dst" };
  return b;
}

// EVERY NOTE THAT PASSES, IN ORDER: THE QUESTIONS TO ASK (2026-12-20). The list is asked of the
// index on the computer (engine.mjs, list) and of the cloud copy's database (worker.js): the two
// must answer alike, so the questions are written once, here, and each one asks them its own way.
//   by: the field the notes are ordered by, and that `since` and `until`
//       narrow: "created" (the day the note was written) by default,
//       "updated", or any field of the notes (the day an event took place).
//       Asked by a field, only the notes that carry it are given.
// Asked between two dates by the day notes were written, it also says which
// other dates of the notes fall in that range (`also`): the question "what
// happened in March" is rarely about the day a note was written.
/**
 * @param {{ where?: unknown, by?: string, order?: string, since?: string, until?: string }} asked
 * @param {object} o
 *   described: the fields of each type; type: the type asked, if any; builtin: ownKeys(voc)
 *   notes: where the notes are read from, named `f` ("fiche f"); fields: where their fields are
 *   conds, params: the caller's own conditions on `f` (a type, a domain, what is kept out)
 *   cols: what is brought back of each note
 * @returns {{ error: string } | { by: string, total: { sql: string, params: unknown[] }, page: { sql: string, params: unknown[] }, also: { field: string, sql: string, params: unknown[] }[] }}
 *   `page` takes two more parameters: how many notes, and from which one.
 */
export function listSql({ where, by, order, since, until }, { described, type, builtin, notes, fields = "field", conds = [], params = [], cols }) {
  const w = whereSql(null, where, { type, builtin, described, table: fields });
  if (w.error) return { error: w.error };
  const allParams = [...params, ...w.params];
  const cond = [...conds, ...w.conds].map((x) => ` AND ${x}`).join("");
  // What the notes are ordered by: one of the format's own dates, or a field.
  const byName = String(by ?? "created");
  const ownDate = builtin[byName] && /created|updated/.test(builtin[byName].col ?? "") ? builtin[byName].col : null;
  const known = knownIn(described);
  if (!ownDate && !known.has(byName)) {
    const names = [...knownIn(described, type).keys()];
    return { error: `this brain has no field "${byName}" to order by${type ? ` (the fields of its ${type} notes: ${names.join(", ") || "none"})` : ` (its fields: ${names.join(", ") || "none"})`}; also: created, updated` };
  }
  const numeric = !ownDate && known.get(byName).kind === "number";
  const lo = since ? String(since) : null;
  const hi = until ? `${until}~` : null; // "2026-09" is before every day of September, "2026-09~" after them
  const range = [lo, hi].filter((x) => x !== null);
  let from = notes;
  const fromParams = [];
  let at = ownDate;
  if (!ownDate) {
    // The notes that carry the field, each at its first value; the range is taken on the field's own index.
    const within = numeric ? "" : `${lo ? " AND text >= ?" : ""}${hi ? " AND text <= ?" : ""}`;
    from = `(SELECT slug, MIN(${numeric ? "num" : "text"}) at FROM ${fields} WHERE key = ?${within} GROUP BY slug) w JOIN ${notes} ON f.slug = w.slug`;
    fromParams.push(byName, ...(numeric ? [] : range));
    at = "w.at";
  }
  const dateCond = ownDate ? `${lo ? ` AND ${at} >= ?` : ""}${hi ? ` AND ${at} <= ?` : ""}` : "";
  const all = [...fromParams, ...allParams, ...(ownDate ? range : [])];
  const dir = String(order ?? "desc").toLowerCase() === "asc" ? "ASC" : "DESC";
  const also = [];
  // Asked between two dates by the day notes were written: the other dates of the notes that fall there.
  if (ownDate && by === undefined && range.length) {
    for (const [key, f] of knownIn(described, type)) {
      if (f.kind !== "date") continue;
      also.push({ field: key, sql: `SELECT COUNT(DISTINCT x.slug) n FROM ${fields} x JOIN ${notes} ON f.slug = x.slug WHERE x.key = ?${lo ? " AND x.text >= ?" : ""}${hi ? " AND x.text <= ?" : ""}${cond}`, params: [key, ...range, ...allParams] });
    }
  }
  return {
    by: byName,
    total: { sql: `SELECT COUNT(*) n FROM ${from} WHERE 1${cond}${dateCond}`, params: all },
    page: { sql: `SELECT ${cols}${ownDate ? "" : ", w.at at"} FROM ${from} WHERE 1${cond}${dateCond} ORDER BY ${at} ${dir}, f.slug LIMIT ? OFFSET ?`, params: all },
    also,
  };
}

/** In a few words, for the brain's table of contents: "experiment: ran_on (date), score (number), passed (flag), protocol". Dates first. */
export function fieldsLine(db, { max = 700 } = {}) {
  const s = schema(db);
  const rank = { date: 0, number: 1, flag: 2, text: 3 };
  const parts = [];
  for (const [type, fields] of Object.entries(s)) {
    const names = Object.entries(fields)
      .sort((a, b) => rank[a[1].kind] - rank[b[1].kind] || b[1].notes - a[1].notes)
      .slice(0, 8)
      .map(([k, f]) => (f.kind === "text" ? k : `${k} (${f.kind})`));
    if (names.length) parts.push(`${type}: ${names.join(", ")}`);
  }
  let line = parts.join(" ; ");
  if (line.length > max) line = `${line.slice(0, line.lastIndexOf(" ; ", max))}...`;
  return line;
}
