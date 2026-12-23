// readers/platforms.mjs - The person's conversations with the AI platforms
// other than Claude Code, listed and read as conversation.mjs lists and reads
// Claude Code's (2026-12-05).
//
// WHY. The conversations judge read Claude Code's conversations and nothing
// else: what the person decided or learned in a conversation with Codex,
// OpenCode or Antigravity never reached the brain. The brain is meant to
// follow the person whatever AI they use, and on one computer they may use
// several: so every platform whose conversations are kept on this computer is
// listed, whichever platform this plugin runs in.
//
// WHERE EACH KEEPS THEM (seen on a real computer, 2026-12-05):
//   - Codex (0.160): one JSON line file a session, ~/.codex/sessions/<y>/<m>/<d>/rollout-*.jsonl
//     (CODEX_HOME moves it). The person's messages and the AI's answers are
//     the items it records as completed ("UserMessage", "AgentMessage"),
//     without the instructions it adds itself; an older file has only its
//     "response_item" messages, read then without those instructions. Its FIRST
//     "session_meta" says whose file it is: a sub-agent's file carries its
//     parent's after its own (2026-12-23). A long session goes on in a second
//     file, which bears the same id: both are one conversation.
//   - OpenCode (1.18): one SQLite base, ~/.local/share/opencode/opencode.db
//     (XDG_DATA_HOME moves it): its sessions, their messages, the text parts
//     of each message.
//   - Antigravity (1.5.9): the base of its conversation summaries,
//     ~/.gemini/antigravity-cli/conversation_summaries.db, which keeps for each
//     conversation the person's text and the AI's, with the step each part
//     belongs to. It keeps no time for each exchange: a conversation taken up
//     again is read whole.
// Read only: a base is opened read-only, and nothing of it is copied.
//
// A CODEX FILE IS READ ONCE (2026-12-23). They hold the outputs of its tools:
// eight gigabytes for twenty-seven files on a real computer, read whole at
// every pass, until the watch was stopped by its time limit. What is kept of a
// file, beside the plugin's other caches, is WHERE each message lies in it,
// never a word of what was said: a file that did not move is not opened, one
// that grew is read from where it stood, and reading a conversation opens its
// messages alone.
//
// WHAT IS NOT A CONVERSATION OF THE PERSON: a run with nobody in front of it
// (Codex's `exec`), a sub-agent's (a parent conversation, a nesting), and
// above all the brain's own judges, which run in these platforms too: their
// room (~/.hypervibe-brain/judge/room) or their agent (brain-judge...).

import { createHash } from "node:crypto";
import { existsSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { bytesAt, eachLine, keepFiles, keptFiles, parsed } from "./files.mjs";
import { NAMES, SCHEMES } from "./names.mjs";

const HOME = () => process.env.HVBRAIN_HOME || homedir();
export { NAMES, SCHEMES };
/** Whether a reference names a conversation of a platform this module reads. */
export const isOtherRef = (ref) => new RegExp(`^(${SCHEMES.join("|")})://session/`).test(String(ref ?? ""));
/** The scheme and the id of such a reference. */
export const parseRef = (ref) => {
  const m = new RegExp(`^(${SCHEMES.join("|")})://session/([^#]+)`).exec(String(ref ?? ""));
  return m ? { scheme: m[1], id: m[2] } : null;
};

const fwd = (p) => String(p ?? "").replaceAll("\\", "/");
/** A folder of the brain's judges: what runs there is a judge, never the person. */
const judgeRoom = (cwd) => /\/\.hypervibe-brain\/judge\/room\/?$/i.test(fwd(cwd));
const iso = (ms) => (Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : "");

/** A base opened read-only, or null when there is none on this computer. One that is there and cannot be opened throws. */
async function openBase(file) {
  if (!existsSync(file)) return null;
  const { DatabaseSync } = await import("node:sqlite");
  return new DatabaseSync(file, { readOnly: true });
}

/** `asks`: a question the AI put to the person, kept whatever it writes next. @typedef {{ who: "USER" | "AI", at: string, text: string, asks?: boolean }} Exchange */
/** @typedef {{ title: string, cwd: string, exchanges: Exchange[], own: boolean, last: number }} Read */

/** Only the AI's last written answer after each message of the person counts, as for Claude Code, and the questions it asked them. */
function push(exchanges, who, at, text, asks = false) {
  const t = String(text ?? "").trim();
  if (!t) return;
  const x = { who, at, text: t, ...(asks ? { asks } : {}) };
  const last = exchanges.at(-1);
  if (who === "AI" && last?.who === "AI" && !last.asks) exchanges[exchanges.length - 1] = x;
  else exchanges.push(x);
}

// ------------------------------------------------------------------ Codex

const codexHome = () => process.env.CODEX_HOME || join(HOME(), ".codex");
/** What Codex adds itself as messages of the person: its instructions and its context. */
const codexInjected = (t) => /^\s*(# AGENTS\.md instructions|<environment_context>|<user_instructions>|<INSTRUCTIONS>)/.test(t);

function codexFiles() {
  const out = [];
  const walk = (dir, depth) => {
    let entries = [];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.isDirectory() && depth < 4) walk(join(dir, e.name), depth + 1);
      else if (e.isFile() && /^rollout-.*\.jsonl$/.test(e.name)) out.push(join(dir, e.name));
    }
  };
  for (const d of ["sessions", "archived_sessions"]) walk(join(codexHome(), d), 0);
  return out;
}

/** The files of each session, in the order they were written: a long one goes on in a second file, "rollout-<date>-<its id>_<another>.jsonl". */
function codexSessions() {
  /** @type {Map<string, string[]>} */
  const sessions = new Map();
  for (const f of codexFiles().sort((a, b) => (name(a) < name(b) ? -1 : 1))) {
    const id = /^rollout-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-([^_]+)(?:_.+)?\.jsonl$/.exec(name(f))?.[1] ?? f;
    sessions.set(id, [...(sessions.get(id) ?? []), f]);
  }
  return sessions;
}
const name = (f) => fwd(f).split("/").at(-1) ?? "";

/** What a line of a Codex file says of the conversation: who, the text, and whether it is a completed item or a message as an older file has it. */
function codexSaid(e) {
  const p = e?.payload ?? {};
  if (e?.type === "event_msg" && p.type === "item_completed") {
    const item = p.item ?? {};
    const who = item.type === "UserMessage" ? "USER" : item.type === "AgentMessage" ? "AI" : null;
    if (!who) return null;
    const said = (item.content ?? []).map((c) => c?.text ?? "").join("\n");
    // A question it asks the person, with the choices it gives them.
    const questions = Array.isArray(item.questions) ? item.questions : [];
    const choices = questions.flatMap((q) => (Array.isArray(q?.options) ? q.options : [])).map((o) => (typeof o === "string" ? o : String(o?.label ?? o?.title ?? ""))).filter((o) => o && !said.includes(o));
    return { who, item: true, asks: questions.length > 0, text: [said, ...choices.map((o) => `- ${o}`)].join("\n") };
  }
  if (e?.type === "response_item" && p.type === "message") {
    const text = (p.content ?? []).map((c) => c?.text ?? "").join("\n");
    if (p.role === "user" && !codexInjected(text)) return { who: "USER", item: false, text };
    if (p.role === "assistant") return { who: "AI", item: false, text };
  }
  return null;
}
/** The words without which a line says nothing of the conversation: looked for in its bytes, before it is decoded. */
const CODEX_WORDS = ['"session_meta"', '"UserMessage"', '"AgentMessage"', '"message"'].map((w) => Buffer.from(w));

const CODEX_KEPT = "conversations-codex.json";
/** The end of what was read, recognised when the file is taken up again: a file written anew is read from its start. */
const mark = (file, to) => createHash("sha256").update(bytesAt(file, Math.max(0, to - 512), Math.min(512, to))).digest("hex").slice(0, 16);

/**
 * Where a session's file holds its conversation: `items` (the completed ones)
 * and `old` (the messages of an older file), each [is it the person's, where
 * the line starts, its length, its time, 1 for a question the AI asks].
 * @typedef {{ s: string, to: number, mark: string, id: string, cwd: string, own: boolean, items: number[][], old: number[][] }} Places
 */

/** Finds them, from what is kept of the file. Its `s` stays empty when the deadline came before the end. @returns {Places} */
function codexPlaces(file, kept, deadline = Infinity) {
  const st = statSync(file);
  const s = `${st.mtimeMs}:${st.size}`;
  if (kept?.s === s) return kept;
  const goesOn = kept && kept.to > 0 && kept.to <= st.size && mark(file, kept.to) === kept.mark;
  /** @type {Places} */
  const k = goesOn ? { ...kept, items: [...kept.items], old: [...kept.old] } : { s: "", to: 0, mark: "", id: "", cwd: "", own: true, items: [], old: [] };
  const r = eachLine(
    file,
    (bytes, at) => {
      if (!CODEX_WORDS.some((w) => bytes.includes(w))) return;
      const e = parsed(bytes);
      if (e?.type === "session_meta") {
        const p = e.payload ?? {};
        // The first one is the file's own; a sub-agent's file has its parent's next.
        if (k.id || !p.id) return;
        k.id = String(p.id);
        k.cwd = String(p.cwd ?? "");
        // A run with nobody in front of it (exec), or a sub-agent (its source is an object): not the person's.
        if (p.source === "exec" || (p.source && typeof p.source !== "string")) k.own = false;
        return;
      }
      const said = codexSaid(e);
      if (!said?.text.trim()) return;
      const list = said.item ? k.items : k.old;
      const place = [said.who === "USER" ? 1 : 0, at, bytes.length, Date.parse(e.timestamp) || 0, ...(said.asks ? [1] : [])];
      const last = list[list.length - 1];
      if (!place[0] && last && !last[0] && !last[4]) list[list.length - 1] = place;
      else list.push(place);
    },
    { from: k.to, deadline },
  );
  k.to = r.to;
  k.mark = mark(file, r.to);
  k.s = r.done ? s : "";
  return k;
}
/** An older file records no completed item of the person: its messages are read instead. */
const placesOf = (k) => (k.items.some((x) => x[0]) ? k.items : k.old);

/** A session, from the places of its files, its exchanges read there (`first`: only up to the person's first message). @returns {Read & { id: string, mine: number }} */
function codexRead(files, places, { first = false } = {}) {
  /** @type {Exchange[]} */
  const exchanges = [];
  const all = files.flatMap((file, i) => placesOf(places[i]).map((x) => ({ file, x })));
  for (const { file, x } of all) {
    if (first && !x[0]) continue;
    const e = parsed(bytesAt(file, x[1], x[2]));
    push(exchanges, x[0] ? "USER" : "AI", e?.timestamp, codexSaid(e)?.text, Boolean(x[4]));
    if (first) break;
  }
  const own = places.every((k) => k.own) && !judgeRoom(places[0].cwd);
  const title = (exchanges.find((x) => x.who === "USER")?.text ?? "").split("\n")[0].slice(0, 80);
  return { id: places[0].id, title, cwd: places.at(-1)?.cwd ?? "", exchanges, own, last: all.reduce((n, { x }) => Math.max(n, x[3]), 0), mine: all.filter(({ x }) => x[0]).length };
}

/** The sessions of Codex that settled, their files read up to `deadline`: what is left is said, and read at the next pass. */
function codexList({ since, deadline }) {
  const kept = keptFiles(CODEX_KEPT);
  /** @type {Record<string, any>} */
  const next = {};
  const out = [];
  let left = 0;
  let unreadable = 0;
  let saved = Date.now();
  let moved = false;
  for (const files of codexSessions().values()) {
    try {
      for (const f of files) if (kept[f]) next[f] = kept[f];
      // Files that did not move since `since` hold nothing newer.
      if (files.every((f) => statSync(f).mtimeMs < since)) continue;
      const places = files.map((f) => {
        const k = codexPlaces(f, next[f], deadline);
        if (k !== next[f]) moved = true;
        return (next[f] = k);
      });
      if (moved && Date.now() - saved > 10_000) {
        keepFiles(CODEX_KEPT, { ...kept, ...next });
        saved = Date.now();
      }
      if (places.some((k) => !k.s)) left++;
      else if (places[0].id) out.push(codexRead(files, places, { first: true }));
    } catch {
      // a file being written, or gone: the next pass
      if (files.every((f) => existsSync(f))) unreadable++;
    }
  }
  if (moved || Object.keys(next).length !== Object.keys(kept).length) keepFiles(CODEX_KEPT, next);
  return { out, left, unreadable };
}

/** One session of Codex, read whole. @returns {(Read & { id: string }) | null} */
function codexOne(id) {
  const files = codexSessions().get(id);
  if (!files) return null;
  const kept = keptFiles(CODEX_KEPT);
  const places = files.map((f) => codexPlaces(f, kept[f]));
  if (files.some((f, i) => places[i] !== kept[f])) keepFiles(CODEX_KEPT, { ...kept, ...Object.fromEntries(files.map((f, i) => [f, places[i]])) });
  return codexRead(files, places);
}

// ------------------------------------------------------------------ OpenCode

const opencodeBase = () => join(process.env.XDG_DATA_HOME || join(HOME(), ".local", "share"), "opencode", "opencode.db");

/** @returns {Promise<(Read & { id: string })[]>} with `ids` only those, else every session updated since `since` */
async function opencodeRead({ since = 0, ids } = {}) {
  const db = await openBase(opencodeBase());
  if (!db) return [];
  try {
    const sessions = ids
      ? ids.map((id) => db.prepare("select id, parent_id, directory, title, time_updated from session where id = ?").get(id)).filter(Boolean)
      : db.prepare("select id, parent_id, directory, title, time_updated from session where time_updated >= ?").all(since);
    const out = [];
    for (const s of sessions) {
      const messages = db.prepare("select id, data from message where session_id = ? order by time_created").all(s.id);
      const parts = db.prepare("select message_id, data from part where session_id = ? order by time_created").all(s.id);
      /** @type {Map<string, string[]>} */
      const texts = new Map();
      for (const p of parts) {
        let d;
        try {
          d = JSON.parse(p.data);
        } catch {
          continue;
        }
        // Only what was written: no tool call, no reasoning, nothing the platform added itself.
        if (d?.type !== "text" || d.synthetic === true || d.ignored === true) continue;
        if (!texts.has(p.message_id)) texts.set(p.message_id, []);
        texts.get(p.message_id)?.push(String(d.text ?? ""));
      }
      /** @type {Exchange[]} */
      const exchanges = [];
      let own = !s.parent_id && !judgeRoom(s.directory);
      for (const m of messages) {
        let d;
        try {
          d = JSON.parse(m.data);
        } catch {
          continue;
        }
        if (/^brain-judge/.test(String(d?.agent ?? d?.mode ?? ""))) own = false;
        const at = iso(Number(d?.time?.created));
        push(exchanges, d?.role === "user" ? "USER" : "AI", at, (texts.get(m.id) ?? []).join("\n"));
      }
      out.push({ id: String(s.id), title: String(s.title ?? "").replace(/^New session - .*$/, "").slice(0, 100), cwd: String(s.directory ?? ""), exchanges, own, last: Math.max(0, ...exchanges.map((x) => Date.parse(x.at) || 0)) });
    }
    return out;
  } finally {
    db.close();
  }
}

// ------------------------------------------------------------------ Antigravity

const antigravityBase = () => join(HOME(), ".gemini", "antigravity-cli", "conversation_summaries.db");
/** Antigravity's times: "2026-12-05 16:35:14.39+00:00", or nanoseconds. */
const agyTime = (v) => {
  const s = String(v ?? "");
  if (/^\d{16,}$/.test(s)) return Math.round(Number(s.slice(0, 13)));
  return Date.parse(s.replace(" ", "T").replace(/(\.\d{3})\d+/, "$1")) || 0;
};

/** The parts of one side of a chunk, each with the step it belongs to: [[step, byte offset], ...] over its text. */
function sides(body, offsets) {
  let list = [];
  try {
    list = JSON.parse(String(offsets ?? "[]"));
  } catch {
    list = [];
  }
  const bytes = Buffer.from(String(body ?? ""), "utf8");
  return list.map(([step, from], i) => ({ step: Number(step), text: bytes.subarray(Number(from), i + 1 < list.length ? Number(list[i + 1][1]) : bytes.length).toString("utf8") }));
}

/** @returns {Promise<(Read & { id: string })[]>} */
async function antigravityRead({ since = 0, ids } = {}) {
  const db = await openBase(antigravityBase());
  if (!db) return [];
  try {
    const all = db.prepare("select conversation_id id, title, cast(last_modified_time as text) modified, workspace_uris, agent_name, parent_conversation_id parent, nesting_depth depth from conversation_summaries").all();
    const wanted = ids ? all.filter((c) => ids.includes(c.id)) : all.filter((c) => agyTime(c.modified) >= since);
    const out = [];
    for (const c of wanted) {
      const chunks = db.prepare("select cast(c1 as integer) chunk, cast(c8 as text) uoff, cast(c9 as text) aoff, c13 ub, c14 ab from conversations_fts_content where cast(c0 as text) = ? and cast(c1 as integer) >= 0 order by cast(c1 as integer)").all(c.id);
      const parts = [];
      for (const ch of chunks) {
        for (const p of sides(ch.ub, ch.uoff)) parts.push({ ...p, who: "USER" });
        for (const p of sides(ch.ab, ch.aoff)) parts.push({ ...p, who: "AI" });
      }
      parts.sort((a, b) => a.step - b.step || (a.who === "USER" ? -1 : 1));
      const last = agyTime(c.modified);
      /** @type {Exchange[]} */
      const exchanges = [];
      // (No time for each exchange: each carries the conversation's last one.)
      for (const p of parts) push(exchanges, p.who, iso(last), p.text);
      let cwd = "";
      try {
        cwd = decodeURIComponent(String(JSON.parse(c.workspace_uris ?? "[]")[0] ?? "").replace(/^file:\/\/\/?/, ""));
      } catch {
        cwd = "";
      }
      const own = !c.parent && !(Number(c.depth) > 0) && !/^brain-judge/.test(String(c.agent_name ?? "")) && !judgeRoom(cwd);
      out.push({ id: String(c.id), title: String(c.title ?? "").slice(0, 100), cwd, exchanges, own, last });
    }
    return out;
  } finally {
    db.close();
  }
}

// ------------------------------------------------------------------ the list and the reading

/**
 * The conversations of the other platforms worth judging, as conversation.mjs
 * lists Claude Code's: the person's own, three messages of theirs or more,
 * quiet for `calm` milliseconds, their last exchange after `since`.
 * `deadline`: the time (ms) past which no more of Codex's files is read;
 * `left`: how many conversations wait for the next pass for it;
 * `unreadable`: how many (or the whole base of a platform) could not be opened.
 * @param {{ since: number, calm: number, deadline?: number }} o
 */
export async function listOthers({ since, calm, deadline = Infinity }) {
  const now = Date.now();
  const list = [];
  const keep = (scheme, x) => {
    const mine = x.mine ?? x.exchanges.filter((m) => m.who === "USER").length;
    if (!x.own || mine < 3 || !x.last || x.last < since || now - x.last < calm) return;
    list.push({ id: x.id, ref: `${scheme}://session/${x.id}`, platform: NAMES[scheme], project: NAMES[scheme], cwd: x.cwd, title: x.title, modified: new Date(x.last).toISOString(), messages: mine });
  };
  const codex = codexList({ since, deadline });
  for (const x of codex.out) keep("codex", x);
  let unreadable = codex.unreadable;
  for (const [scheme, reading] of /** @type {const} */ ([["opencode", opencodeRead], ["antigravity", antigravityRead]])) {
    try {
      for (const x of await reading({ since })) keep(scheme, x);
    } catch {
      // its base cannot be read today: the others are listed all the same
      unreadable++;
    }
  }
  return { list, left: codex.left, unreadable };
}

/** One conversation of another platform, or null when it is no longer on this computer. Throws when it is there and cannot be read. @returns {Promise<Read | null>} */
export async function readOther(ref) {
  const r = parseRef(ref);
  if (!r) return null;
  if (r.scheme === "codex") return codexOne(r.id);
  // (A base that is there and cannot be read throws: it is not a conversation that is gone.)
  const [x] = r.scheme === "opencode" ? await opencodeRead({ ids: [r.id] }) : await antigravityRead({ ids: [r.id] });
  return x ?? null;
}
