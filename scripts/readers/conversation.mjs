#!/usr/bin/env node
// readers/conversation.mjs - A conversation of the person with their AI, condensed for a judge.
//
//   node scripts/readers/conversation.mjs <claude://session/<id>#<version> | id> [--since <ISO date>] [--page N]
//   node scripts/readers/conversation.mjs <codex|opencode|antigravity>://session/<id>#<version> [--since <ISO date>] [--page N]
//   node scripts/readers/conversation.mjs --list [--since <ISO date>] [--calm <minutes>] [--budget <seconds>]
//   node scripts/readers/conversation.mjs --where <id> [<id> ...]
//
// READING. The person's messages and Claude's written answers, in order;
// NEVER the tool outputs, the files read, the system reminders nor the pasted
// attachments (that is where secrets and volume lie). A very long message
// shows its beginning and its end, and says what is left out between them. A
// long conversation is read in pages of 20 000 characters, cut between messages
// (`--page N`), under the size (30 KB) above which Claude Code stores an output
// in a file and shows only a preview (seen 2026-11-09: a judge saw 2 000
// characters and concluded the conversation was erased). `--since` keeps only
// the exchanges after a date: a conversation taken up again is not read twice.
//
// WHAT THE PERSON SAID WITHOUT TYPING A MESSAGE (2026-12-23). Two things they
// say were passed over: their answers to the questions Claude asks with
// choices (kept in the file as the output of a tool), and what they send while
// Claude is at work (kept as an attachment). Decisions are taken there: both
// are shown, an answer with its question.
//
// TAKEN UP AGAIN, IT KEEPS ITS THREAD (2026-12-23). `--since` begins at a
// message of the person, often an answer ("1) yes"): Claude's last words before
// it are shown first, marked as already read.
//
// GONE OR UNREADABLE (2026-12-23). A conversation whose file is no longer there
// has nothing left to read, and counts as read. One that is there and cannot be
// opened is said so, and does not: the judge keeps it for a later try.
//
// LISTING. The conversations worth judging, as JSON. A conversation counts if
// it is the person's own (not a sub-agent, not a background run of `claude -p`,
// the judge's own runs among them), has at least three messages from them, and
// has settled: no message for `--calm` minutes (30 by default).
//
// A CONVERSATION IS DATED BY ITS LAST EXCHANGE, not by its file (2026-11-10):
// the Claude app touches the date of its files when it opens (493 at once that
// morning, writing nothing in them), and every one of them looked taken up
// again.
//
// A CONVERSATION IS READ ONCE PER VERSION OF ITS FILE (2026-11-19). Listing
// read every conversation whole, each time: 1 618 files and 7 GB on a real
// computer, thirty seconds to three minutes at every pass of the watch. What
// the list needs of a conversation (how it was started, how many messages of
// the person, its last exchange, its folder, its title) is kept beside the
// plugin's other caches, by the date and size of its file: a conversation
// that did not move is not opened. Nothing of what was said is kept there.
//
// A LIST THAT ALWAYS ENDS (2026-12-23). Past `--budget` seconds (300) no more
// file is opened: what was read is kept, the conversations left are counted on
// the error output ("left: 3"), and the next pass goes on from there. A
// computer with a great many conversations, or a slow one, was stopped by the
// time limit of whoever asked, with nothing kept, and began again each time.
//
// Reads only (and writes that cache). Born in the brain this plugin grew from
// (2026-11-09), moved here on 2026-11-10 so that every brain has it.
//
// EVERY AI OF THIS COMPUTER (2026-12-05, readers/platforms.mjs). The
// conversations with Codex, OpenCode and Antigravity kept on this computer are
// listed and read too, by the same rules, each under an address of its own
// (codex://session/<id>...). Claude Code's are read here as before.

import { existsSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { eachLine, keepFiles, keptFiles, parsed, shown } from "./files.mjs";
import { sayAndLeave } from "./leave.mjs";
import { opened } from "./opened.mjs";
import { NAMES, isOtherRef, listOthers, parseRef, readOther } from "./platforms.mjs";

const PROJECTS = join(process.env.HVBRAIN_HOME || homedir(), ".claude", "projects");
const PAGE = 20_000;
const args = process.argv.slice(2);
/** The value of an option, under its name or the name it had before the move. */
const val = (...names) => {
  for (const n of names) if (args.includes(n)) return args[args.indexOf(n) + 1];
  return undefined;
};

/** `chosen`: an answer to a question with choices, which is not a message of the person's own. @typedef {{ who: "USER" | "CLAUDE", at: string, text: string, chosen?: boolean }} Exchange */

/** The top-level conversation files (sub-agents live in a sub-folder). */
function conversations() {
  /** @type {{ project: string, path: string, id: string }[]} */
  const out = [];
  if (!existsSync(PROJECTS)) return out;
  for (const p of readdirSync(PROJECTS, { withFileTypes: true })) {
    if (!p.isDirectory()) continue;
    for (const f of readdirSync(join(PROJECTS, p.name), { withFileTypes: true })) {
      if (f.isFile() && f.name.endsWith(".jsonl")) out.push({ project: p.name, path: join(PROJECTS, p.name, f.name), id: f.name.slice(0, -6) });
    }
  }
  return out;
}

/** The text of a message, without system reminders nor command tags. */
function textOf(content) {
  const raw = typeof content === "string" ? content : (content ?? []).filter((b) => b?.type === "text").map((b) => b.text).join("\n");
  return raw
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, "")
    .replace(/<(command-[a-z-]+|local-command-[a-z-]+|task-notification|pasted_content[^>]*)>[\s\S]*?<\/\1>/g, "")
    .replace(/<\/?pasted_content[^>]*>/g, "")
    .trim();
}

/** What the person answered to questions with choices, each with its question; "" when the line is no such answer. */
function chosen(e) {
  const r = e.toolUseResult;
  if (!r || typeof r !== "object" || !Array.isArray(r.questions) || !r.answers || typeof r.answers !== "object") return "";
  return Object.entries(r.answers)
    .map(([q, a]) => {
      const note = r.annotations?.[q]?.notes;
      return `(asked: ${q})\n${[].concat(a).join(", ")}${note ? ` (${note})` : ""}`;
    })
    .join("\n");
}
/** What the person sent while Claude was at work: neither the news of a background task, nor another session's message. */
const sentMeanwhile = (e) => {
  const a = e.attachment;
  if (e.type !== "attachment" || a?.type !== "queued_command" || a.commandMode !== "prompt" || a.isMeta) return "";
  if (a.origin && a.origin.kind !== "human") return "";
  return textOf(a.prompt);
};

/** A conversation's exchanges, with its title, its folder and how it was started. */
function read(path) {
  /** @type {Exchange[]} */
  const exchanges = [];
  let title = "";
  let cwd = "";
  let entry = "";
  eachLine(path, (bytes) => {
    const e = parsed(bytes);
    if (!e) return;
    if (e.type === "custom-title" || e.type === "ai-title") title = e.customTitle ?? e.aiTitle ?? e.title ?? title;
    if (e.cwd) cwd = e.cwd;
    if (e.entrypoint) entry = e.entrypoint;
    if (e.isSidechain || e.isMeta || e.isCompactSummary || e.isVisibleInTranscriptOnly) return;
    const sent = sentMeanwhile(e);
    if (sent) exchanges.push({ who: "USER", at: e.timestamp, text: sent });
    else if (e.type === "user" && e.message?.role === "user") {
      const c = e.message.content;
      if (Array.isArray(c) && c.some((b) => b?.type === "tool_result")) {
        const answer = chosen(e);
        if (answer) exchanges.push({ who: "USER", at: e.timestamp, text: answer, chosen: true });
        return;
      }
      const t = textOf(c);
      if (t) exchanges.push({ who: "USER", at: e.timestamp, text: t });
    } else if (e.type === "assistant") {
      const t = textOf(e.message?.content);
      // Only Claude's LAST written answer after each message of the person
      // counts: the small sentences between two tools teach nothing.
      if (!t) return;
      if (exchanges.at(-1)?.who === "CLAUDE") exchanges[exchanges.length - 1] = { who: "CLAUDE", at: e.timestamp, text: t };
      else exchanges.push({ who: "CLAUDE", at: e.timestamp, text: t });
    }
  });
  return { title, cwd, entry, exchanges };
}

if (args.includes("--list") || args.includes("--lister")) {
  const since = Date.parse(val("--since", "--depuis") ?? "") || Date.now() - 30 * 86400_000;
  const calm = Number(val("--calm", "--calme") ?? 30) * 60_000;
  const deadline = Date.now() + (Number(val("--budget") ?? 300) || 0) * 1000;
  // What the list needs of each conversation, kept by the version of its file.
  const KEPT = "conversations.json";
  const kept = keptFiles(KEPT);
  const next = {};
  let moved = false;
  let saved = Date.now();
  let left = 0;
  let unreadable = 0;
  const list = [];
  for (const c of conversations()) {
    let k;
    try {
      const st = statSync(c.path);
      const stamp = `${st.mtimeMs}:${st.size}`;
      if (kept[c.path]?.s === stamp) next[c.path] = kept[c.path];
      if (st.mtimeMs < since || Date.now() - st.mtimeMs < calm) continue;
      k = next[c.path];
      if (!k) {
        if (Date.now() > deadline) {
          left++;
          continue;
        }
        const x = read(c.path);
        k = { s: stamp, entry: x.entry, mine: x.exchanges.filter((m) => m.who === "USER" && !m.chosen).length, last: x.exchanges.reduce((n, m) => Math.max(n, Date.parse(m.at) || 0), 0), cwd: x.cwd, title: x.title };
        next[c.path] = k;
        moved = true;
        if (Date.now() - saved > 10_000) {
          keepFiles(KEPT, { ...kept, ...next });
          saved = Date.now();
        }
      }
    } catch {
      // a file gone, or that cannot be read just now: the next pass
      if (existsSync(c.path)) unreadable++;
      continue;
    }
    // A background run (claude -p: a judge, a routine) is not a conversation.
    if (/^sdk/i.test(k.entry)) continue;
    if (k.mine < 3) continue;
    if (!k.last || Date.now() - k.last < calm) continue;
    // `cwd`: the folder of the project the conversation was held in. It is
    // what a judge's exclusions are checked against (2026-11-17).
    list.push({ id: c.id, ref: `claude://session/${c.id}`, platform: "Claude Code", project: c.project, cwd: k.cwd, title: k.title, modified: new Date(k.last).toISOString(), messages: k.mine });
  }
  if (moved || Object.keys(next).length !== Object.keys(kept).length) keepFiles(KEPT, next);
  // The other AI platforms of this computer, by the same rules (platforms.mjs).
  try {
    const others = await listOthers({ since, calm, deadline });
    list.push(...others.list);
    left += others.left;
    unreadable += others.unreadable;
  } catch {
    // a platform whose conversations cannot be read today: Claude Code's are listed all the same
  }
  if (left) console.error(`left: ${left}`);
  if (unreadable) console.error(`unreadable: ${unreadable}`);
  await sayAndLeave(JSON.stringify(list.sort((a, b) => a.modified.localeCompare(b.modified))));
}

// WHERE some conversations were held: their project and its folder, nothing
// of what was said. For an exclusion added while they already wait on a pile.
if (args.includes("--where")) {
  const ids = new Set(args.slice(args.indexOf("--where") + 1).filter((a) => !a.startsWith("--")));
  await sayAndLeave(JSON.stringify(conversations().filter((c) => ids.has(c.id)).map((c) => ({ id: c.id, project: c.project, cwd: read(c.path).cwd }))));
}

const ref = args.find((a) => !a.startsWith("--")) ?? "";
const other = isOtherRef(ref) ? parseRef(ref) : null;
const id = other ? other.id : ref.replace(/^claude:\/\/session\//, "").replace(/#.*$/, "");
const key = other ? `${other.scheme}://session/${id}` : `claude://session/${id}`;
const platform = other ? NAMES[other.scheme] : "Claude Code";
const found = other ? null : conversations().find((c) => c.id === id);
let x = null;
let trouble = "";
try {
  x = other ? await readOther(ref) : found ? read(found.path) : null;
  if (x && !x.exchanges.length) trouble = "nothing that was said could be found in it";
} catch (e) {
  trouble = String(e?.message ?? e).split("\n")[0].slice(0, 200);
}
if (trouble) {
  // There, and not read: nothing is noted, so that it does not count as read.
  console.log(`The conversation ${id} is on this computer and cannot be read for now (${platform}: ${trouble}). It is not counted as read: it will be handed over again later. Go on with the next item.`);
  process.exit(0);
}
if (!x) {
  console.log(`The conversation ${id} no longer exists on this computer (${platform} may have erased it).`);
  // Nothing is left to read: for the judge that asked, it is read.
  opened(key);
  process.exit(0);
}
const since = Date.parse(val("--since", "--depuis") ?? "") || 0;
const kept = x.exchanges.filter((m) => !since || Date.parse(m.at) > since);
// What the AI had just said when the conversation was left: what follows often answers it.
const before = since && kept.length ? x.exchanges.slice(0, x.exchanges.indexOf(kept[0])).findLast((m) => m.who !== "USER") : null;
// The person's own words keep more room than the AI's.
const SIZES = { USER: { whole: 8000, start: 5000, end: 3000 }, AI: { whole: 5000, start: 2000, end: 3000 } };
const head = [
  `CONVERSATION WITH ${platform.toUpperCase()}: ${x.title || "(untitled)"}`,
  `PROJECT: ${x.cwd || found?.project || "?"}`,
  `FROM ${x.exchanges[0]?.at?.slice(0, 16) ?? "?"} TO ${x.exchanges.at(-1)?.at?.slice(0, 16) ?? "?"}`,
  ...(since ? [`(only what follows ${new Date(since).toISOString().slice(0, 16)})`] : []),
].join("\n");
const blocks = [
  ...(before ? [`--- ${before.who} (${String(before.at ?? "").slice(0, 16)}, already read: what the next message answers)\n${shown(before.text, { whole: 2500, start: 500, end: 2000 })}`] : []),
  ...kept.map((m) => `--- ${m.who} (${String(m.at ?? "").slice(0, 16)})\n${shown(m.text, m.who === "USER" ? SIZES.USER : SIZES.AI)}`),
];
const pages = [];
let current = "";
for (const b of blocks) {
  if (current && current.length + b.length + 2 > PAGE) {
    pages.push(current);
    current = "";
  }
  current += (current ? "\n\n" : "") + b;
}
if (current || !pages.length) pages.push(current);
const n = Math.min(Math.max(1, Number(val("--page") ?? 1) || 1), pages.length);
// The page a judge opens is kept (opened.mjs): a conversation counts as read
// once each of its pages was.
opened(key, n, pages.length);
console.log(`${head}\nPAGE ${n}/${pages.length}${n < pages.length ? `: read page ${n + 1} next (--page ${n + 1})` : ": the last one"}${kept.length ? "" : "\n(nothing new since that date)"}\n\n${pages[n - 1]}`);
