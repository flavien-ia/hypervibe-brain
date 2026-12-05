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
//     "response_item" messages, read then without those instructions.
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
// WHAT IS NOT A CONVERSATION OF THE PERSON: a run with nobody in front of it
// (Codex's `exec`), a sub-agent's (a parent conversation, a nesting), and
// above all the brain's own judges, which run in these platforms too: their
// room (~/.hypervibe-brain/judge/room) or their agent (brain-judge...).

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const HOME = () => process.env.HVBRAIN_HOME || homedir();
/** The schemes of the conversations of the other platforms, as a reference writes them: <scheme>://session/<id>#<its last exchange>. */
export const SCHEMES = ["codex", "opencode", "antigravity"];
export const NAMES = { codex: "Codex", opencode: "OpenCode", antigravity: "Antigravity" };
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

/** A base opened read-only, or null (none on this computer, or a version that cannot be read). */
async function openBase(file) {
  if (!existsSync(file)) return null;
  try {
    const { DatabaseSync } = await import("node:sqlite");
    return new DatabaseSync(file, { readOnly: true });
  } catch {
    return null;
  }
}

/** @typedef {{ who: "USER" | "AI", at: string, text: string }} Exchange */
/** @typedef {{ title: string, cwd: string, exchanges: Exchange[], own: boolean, last: number }} Read */

/** Only the AI's last written answer after each message of the person counts, as for Claude Code. */
function push(exchanges, who, at, text) {
  const t = String(text ?? "").trim();
  if (!t) return;
  if (who === "AI" && exchanges.at(-1)?.who === "AI") exchanges[exchanges.length - 1] = { who, at, text: t };
  else exchanges.push({ who, at, text: t });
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

/** @returns {Read & { id: string }} */
function codexRead(file) {
  /** @type {Exchange[]} */
  const exchanges = [];
  const fallback = [];
  let id = "";
  let cwd = "";
  let own = true;
  let completed = false;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    let e;
    try {
      e = JSON.parse(line);
    } catch {
      continue;
    }
    const p = e?.payload ?? {};
    if (e?.type === "session_meta") {
      id = String(p.id ?? id);
      cwd = String(p.cwd ?? cwd);
      // A run with nobody in front of it (exec), or a sub-agent (its source is an object): not the person's.
      if (p.source === "exec" || (p.source && typeof p.source !== "string")) own = false;
    } else if (e?.type === "event_msg" && p.type === "item_completed") {
      const item = p.item ?? {};
      const text = (item.content ?? []).map((c) => c?.text ?? "").join("\n");
      if (item.type === "UserMessage") {
        completed = true;
        push(exchanges, "USER", e.timestamp, text);
      } else if (item.type === "AgentMessage") push(exchanges, "AI", e.timestamp, text);
    } else if (e?.type === "response_item" && p.type === "message") {
      const text = (p.content ?? []).map((c) => c?.text ?? "").join("\n");
      if (p.role === "user" && !codexInjected(text)) fallback.push(["USER", e.timestamp, text]);
      else if (p.role === "assistant") fallback.push(["AI", e.timestamp, text]);
    }
  }
  // An older file records no completed item: its messages are read instead.
  if (!completed) for (const [who, at, text] of fallback) push(exchanges, who, at, text);
  if (judgeRoom(cwd)) own = false;
  const first = exchanges.find((x) => x.who === "USER")?.text ?? "";
  return { id: id || file.replace(/^.*rollout-[^-]+-[^-]+-[^-]+-/, "").replace(/\.jsonl$/, ""), title: first.split("\n")[0].slice(0, 80), cwd, exchanges, own, last: Math.max(0, ...exchanges.map((x) => Date.parse(x.at) || 0)) };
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
  } catch {
    return [];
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
  } catch {
    return [];
  } finally {
    db.close();
  }
}

// ------------------------------------------------------------------ the list and the reading

/**
 * The conversations of the other platforms worth judging, as conversation.mjs
 * lists Claude Code's: the person's own, three messages of theirs or more,
 * quiet for `calm` milliseconds, their last exchange after `since`.
 * @param {{ since: number, calm: number }} o
 */
export async function listOthers({ since, calm }) {
  const now = Date.now();
  const out = [];
  const keep = (scheme, x) => {
    const mine = x.exchanges.filter((m) => m.who === "USER").length;
    if (!x.own || mine < 3 || !x.last || x.last < since || now - x.last < calm) return;
    out.push({ id: x.id, ref: `${scheme}://session/${x.id}`, platform: NAMES[scheme], project: NAMES[scheme], cwd: x.cwd, title: x.title, modified: new Date(x.last).toISOString(), messages: mine });
  };
  for (const f of codexFiles()) {
    try {
      // A file that did not move since `since` holds nothing newer.
      if (statSync(f).mtimeMs < since) continue;
      keep("codex", codexRead(f));
    } catch {
      // a file being written, or gone: the next pass
    }
  }
  for (const x of await opencodeRead({ since })) keep("opencode", x);
  for (const x of await antigravityRead({ since })) keep("antigravity", x);
  return out;
}

/** One conversation of another platform, or null when it is no longer on this computer. @returns {Promise<Read | null>} */
export async function readOther(ref) {
  const r = parseRef(ref);
  if (!r) return null;
  if (r.scheme === "codex") {
    for (const f of codexFiles()) {
      if (!f.includes(r.id)) continue;
      try {
        return codexRead(f);
      } catch {
        return null;
      }
    }
    return null;
  }
  const [x] = r.scheme === "opencode" ? await opencodeRead({ ids: [r.id] }) : await antigravityRead({ ids: [r.id] });
  return x ?? null;
}
