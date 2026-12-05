// platform-lists.mjs - Two lists the brain keeps of what the AI's platform
// holds on each computer, so that it can be rebuilt on another computer or for
// another AI: WHEN each scheduled task runs, and WHICH services are plugged
// in. With the copies of platform-keep.mjs (which calls this file), they are
// what a computer that receives the brain is offered to put back.
//
// THE PLANNING OF THE SCHEDULED TASKS (executive/scheduled-tasks.json,
// 2026-12-05). A scheduled task has two halves. Its instructions are a file
// (~/.claude/scheduled-tasks/<name>/SKILL.md), which platform-keep.mjs copies
// at each save. Its planning (when it runs, with which model, on or off) lives
// in the platform's application, on that computer, in a place of its own that
// no program should depend on. So the planning is noted here when it moves:
//   - a hook of the plugin (hook-tasks.mjs, after the platform's own tools)
//     notes a task the AI created, changed or deleted, and takes the whole
//     planning each time the AI lists the tasks;
//   - a task made or removed by hand in the application triggers no hook: the
//     save sees a task with no planning (`unplanned`), the status and the start
//     say so, and the AI lists the tasks, which records them.
// A task deleted in the platform keeps its instructions file on the disk: only
// the list says it is gone (`gone`), and the copy then leaves it alone.
//
// THE SERVICES PLUGGED IN (executive/connectors.json): the servers the person
// declared for their AI (their name, how they are reached, the NAMES of the
// variables they are given), and the connectors of their account that were
// plugged in at least once. Never a value: an address loses what follows its
// path, an argument that looks like a secret is left out, a variable is its
// name alone.
//
// By computer in both files: two computers do not have the same tasks nor the
// same services. Neither file ever goes to the brain's online copy.

import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { HOME, ROOT, computerName, readJsonFile, writeFileAtomic } from "./lib.mjs";
import { scanSecrets } from "./secret-scan.mjs";

const fwd = (p) => String(p).replaceAll("\\", "/");
const FLOOR = () => join(ROOT, "executive");
const COMPUTER = () => computerName().replace(/[^\w.-]+/g, "-") || "computer";
const today = () => new Date().toISOString().slice(0, 10);
export const KEPT_PLANNING = () => join(FLOOR(), "scheduled-tasks.json");
export const KEPT_CONNECTORS = () => join(FLOOR(), "connectors.json");
const TASK_NAME = /^[\w.-]+$/;

const read = (file) => {
  try {
    const raw = readFileSync(file, "utf8");
    return raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
  } catch {
    return null;
  }
};
/** Writes a file only when its text changed. */
function keep(file, text) {
  if (read(file) === text) return false;
  mkdirSync(dirname(file), { recursive: true });
  writeFileAtomic(file, text);
  return true;
}
/** A file of the floor kept by computer: its `computers`, or {} when it is not there. Null when it cannot be read (never written over). */
function computersOf(file) {
  const r = readJsonFile(file, null);
  if (r.unreadable) return null;
  const c = r.value?.computers;
  return c && typeof c === "object" ? c : {};
}

// ------------------------------------------------------------------ the planning

const PLANNING_WHAT = "When each scheduled task runs, on each computer: its planning (cron in the computer's local time, or a single moment), its model, whether it is on. The instructions of each task are beside, in scheduled-tasks/<name>/SKILL.md. Written by the brain's plugin (platform-lists.mjs) when a task is created, changed, deleted or listed.";
const str = (v, max = 400) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);

/** One task as the list keeps it, from what the platform's tools say of it. */
function taskEntry(t, was = {}) {
  const cron = str(t.cronExpression ?? t.cron, 80);
  const fireAt = str(t.fireAt, 40);
  const out = { ...was };
  for (const [k, v] of [["title", str(t.title, 200)], ["description", str(t.description, 600)], ["model", str(t.model, 80)]]) if (v !== undefined) out[k] = v;
  // A planning replaces the other: a cron clears a single moment, and the reverse.
  if (cron !== undefined) { out.cron = cron; delete out.fireAt; }
  else if (fireAt !== undefined) { out.fireAt = fireAt; delete out.cron; }
  if (typeof t.enabled === "boolean") out.enabled = t.enabled;
  else if (out.enabled === undefined) out.enabled = true;
  return out;
}

/** This computer's part of the planning, and a way to write it back. */
function myPlanning() {
  const computers = computersOf(KEPT_PLANNING());
  if (computers === null) return null;
  const mine = computers[COMPUTER()] ?? {};
  const tasks = mine.tasks && typeof mine.tasks === "object" ? { ...mine.tasks } : {};
  const gone = mine.gone && typeof mine.gone === "object" ? { ...mine.gone } : {};
  const write = () => {
    const before = JSON.stringify({ tasks: mine.tasks ?? {}, gone: mine.gone ?? {} });
    const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
    const next = { tasks: sorted(tasks), ...(Object.keys(gone).length ? { gone: sorted(gone) } : {}) };
    if (before === JSON.stringify({ tasks: next.tasks, gone: next.gone ?? {} })) return false;
    return keep(KEPT_PLANNING(), `${JSON.stringify({ what: PLANNING_WHAT, computers: { ...computers, [COMPUTER()]: { at: today(), ...next } } }, null, 2)}\n`);
  };
  return { tasks, gone, write };
}

/** A task was created or changed on this computer: its planning is noted. */
export function taskNoted(id, t = {}) {
  if (!TASK_NAME.test(String(id))) return { ok: false, error: "not a task's name" };
  const p = myPlanning();
  if (!p) return { ok: false, error: "the planning cannot be read: left as it is" };
  p.tasks[id] = taskEntry(t, p.tasks[id]);
  delete p.gone[id];
  return { ok: true, task: id, changed: p.write() };
}

/** A task was deleted on this computer: it leaves the planning, and the copy of its instructions is no longer fed from here. */
export function taskGone(id) {
  if (!TASK_NAME.test(String(id))) return { ok: false, error: "not a task's name" };
  const p = myPlanning();
  if (!p) return { ok: false, error: "the planning cannot be read: left as it is" };
  delete p.tasks[id];
  p.gone[id] = today();
  return { ok: true, task: id, changed: p.write() };
}

/**
 * The whole planning of this computer, as the platform lists it (the AI's
 * listing of the scheduled tasks): what is listed is the planning, and a task
 * the list no longer holds is gone.
 * @param {any[]} list the tasks, each with its taskId
 */
export function planningSet(list) {
  if (!Array.isArray(list)) return { ok: false, error: "a list of tasks is expected" };
  const p = myPlanning();
  if (!p) return { ok: false, error: "the planning cannot be read: left as it is" };
  const seen = new Set();
  for (const t of list) {
    const id = String(t?.taskId ?? t?.id ?? "");
    if (!TASK_NAME.test(id)) continue;
    seen.add(id);
    p.tasks[id] = taskEntry(t, {});
    delete p.gone[id];
  }
  for (const id of Object.keys(p.tasks)) if (!seen.has(id)) { delete p.tasks[id]; p.gone[id] = today(); }
  return { ok: true, tasks: seen.size, changed: p.write() };
}

/** The tasks this computer deleted: the copy of the instructions skips them, their file is still on the disk. */
export function goneHere() {
  return new Set(Object.keys(myPlanning()?.gone ?? {}));
}

/**
 * A task that is gone is only remembered while its file is still on the disk
 * (that is all the memory is for: the copy must not feed from that leftover
 * file). Once the file is gone too, nothing of the task is kept.
 * @param {string[]} files the tasks that have their file on this computer
 */
export function forgetGone(files) {
  const p = myPlanning();
  if (!p) return false;
  for (const id of Object.keys(p.gone)) if (!files.includes(id)) delete p.gone[id];
  return p.write();
}

/** Of the tasks that have their file on this computer, those whose planning the brain does not know. @param {string[]} here */
export function unplanned(here) {
  const p = myPlanning();
  if (!p) return [];
  return here.filter((n) => !p.tasks[n] && !p.gone[n]);
}

/** The planning the person's other computers keep for a task, the one noted last. @returns {Map<string, any>} */
export function planningElsewhere() {
  const computers = computersOf(KEPT_PLANNING()) ?? {};
  const me = COMPUTER();
  const out = new Map();
  for (const [computer, c] of Object.entries(computers).filter(([n]) => n !== me).sort((a, b) => String(a[1]?.at ?? "").localeCompare(String(b[1]?.at ?? "")))) {
    for (const [id, t] of Object.entries(c?.tasks ?? {})) out.set(id, { ...t, onComputer: computer });
  }
  return out;
}

/** This computer's planning as it stands. */
export function planningHere() {
  const p = myPlanning();
  return { tasks: p?.tasks ?? {}, gone: Object.keys(p?.gone ?? {}) };
}

// ------------------------------------------------------------------ the hook's reading of a tool call

const TASK_TOOL = /scheduled[-_]tasks?__(create|update|delete|list)_scheduled_tasks?$/i;
/** Whether a tool is one of the platform's own for its scheduled tasks. */
export const isTaskTool = (name) => TASK_TOOL.test(String(name ?? ""));
/** The text of what a tool answered, whatever its shape. */
function answerText(r) {
  if (typeof r === "string") return r;
  if (Array.isArray(r)) return r.map((x) => (typeof x === "string" ? x : x?.text ?? "")).join("\n");
  if (r && typeof r === "object") return answerText(r.content ?? r.text ?? r.result ?? "");
  return "";
}
/**
 * What a call of one of the platform's task tools changes in the planning.
 * Only for a call that went through: a refusal changes nothing.
 * @param {{ tool_name?: string, tool_input?: any, tool_response?: any }} input what the platform hands the hook
 */
export function noteToolCall(input) {
  const kind = TASK_TOOL.exec(String(input?.tool_name ?? ""))?.[1]?.toLowerCase();
  if (!kind) return { ok: true, noted: null };
  const args = input?.tool_input ?? {};
  const text = answerText(input?.tool_response);
  if (input?.tool_response?.isError === true || input?.tool_response?.is_error === true) return { ok: true, noted: null };
  if (kind === "list") {
    // The list as the tool prints it: a JSON array of tasks.
    const from = text.indexOf("[");
    const to = text.lastIndexOf("]");
    if (from < 0 || to <= from) return { ok: true, noted: null };
    let list = null;
    try {
      list = JSON.parse(text.slice(from, to + 1));
    } catch {
      return { ok: true, noted: null };
    }
    if (!Array.isArray(list) || (list.length && !list.every((t) => t && typeof t === "object" && (t.taskId || t.id)))) return { ok: true, noted: null };
    return { ...planningSet(list), noted: "list" };
  }
  // (A name already taken, a moment in the past: the tool answers a refusal in words.)
  if (/\b(refused|already in use|not found|must be in the future|invalid)\b/i.test(text) && !/\b(created|updated|deleted)\b/i.test(text)) return { ok: true, noted: null };
  const id = String(args.taskId ?? "");
  if (!TASK_NAME.test(id)) return { ok: true, noted: null };
  if (kind === "delete") return { ...taskGone(id), noted: "delete" };
  return { ...taskNoted(id, args), noted: kind };
}

// ------------------------------------------------------------------ the services plugged in

const CONNECTORS_WHAT = "The services plugged into the AI on each computer: the servers the person declared (name, how each is reached, the names of the variables it is given, never a value) and the connectors of their account that were plugged in at least once. Written at each save by the brain's plugin (platform-lists.mjs); read to plug them in again on another computer.";
/** An address without what follows its path (a key is sometimes carried there), nor the name it signs in with. */
function plainUrl(u) {
  try {
    const url = new URL(String(u));
    const bare = `${url.protocol}//${url.host}${url.pathname === "/" ? "" : url.pathname}`;
    return scanSecrets(bare).length ? `${url.protocol}//${url.host}` : bare;
  } catch {
    return "";
  }
}
const SECRET_ARG = /^(sk-|ghp_|gho_|xox[abp]-|eyJ|AKIA)|[A-Za-z0-9_-]{32,}/;
/** An argument of a command, left out when it looks like a secret. */
const plainArg = (a) => (SECRET_ARG.test(String(a)) || scanSecrets(String(a)).length ? "<left out: it looks like a secret>" : String(a).slice(0, 300));

/** The services plugged into the AI on this computer. */
export function connectorsHere() {
  const r = readJsonFile(join(HOME, ".claude.json"), null);
  const cfg = r.value && typeof r.value === "object" ? r.value : {};
  const servers = [];
  for (const [name, s] of Object.entries(cfg.mcpServers && typeof cfg.mcpServers === "object" ? cfg.mcpServers : {}).sort(([a], [b]) => a.localeCompare(b))) {
    if (!s || typeof s !== "object") continue;
    const remote = typeof s.url === "string";
    const entry = { name: String(name).slice(0, 120), reach: remote ? String(s.type ?? "http") : "program" };
    if (remote) entry.url = plainUrl(s.url);
    else {
      entry.command = String(s.command ?? "").slice(0, 300);
      if (Array.isArray(s.args) && s.args.length) entry.args = s.args.slice(0, 30).map(plainArg);
    }
    const env = Object.keys(s.env && typeof s.env === "object" ? s.env : {}).sort();
    const headers = Object.keys(s.headers && typeof s.headers === "object" ? s.headers : {}).sort();
    if (env.length) entry.variables = env;
    if (headers.length) entry.headers = headers;
    servers.push(entry);
  }
  const account = [...new Set((Array.isArray(cfg.claudeAiMcpEverConnected) ? cfg.claudeAiMcpEverConnected : []).map((n) => String(n).replace(/^claude\.ai\s+/i, "").trim().slice(0, 120)).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  return { servers, account, found: r.value !== null && !r.unreadable };
}

/** The list of this computer's services, kept in the brain beside the other computers'. */
export function copyConnectors() {
  const here = connectorsHere();
  if (!here.found) return { ok: true, kept: false, why: "no service declared on this computer" };
  const computers = computersOf(KEPT_CONNECTORS());
  if (computers === null) return { ok: false, kept: false, error: `${fwd(KEPT_CONNECTORS())} cannot be read: left as it is` };
  const me = COMPUTER();
  const mine = { servers: here.servers, account: here.account };
  const same = JSON.stringify({ servers: computers[me]?.servers ?? null, account: computers[me]?.account ?? null }) === JSON.stringify(mine);
  if (!here.servers.length && !here.account.length && !computers[me]) return { ok: true, kept: false, why: "no service declared on this computer" };
  const changed = same ? false : keep(KEPT_CONNECTORS(), `${JSON.stringify({ what: CONNECTORS_WHAT, computers: { ...computers, [me]: { at: today(), ...mine } } }, null, 2)}\n`);
  return { ok: true, kept: true, changed, servers: here.servers.length, account: here.account.length, file: fwd(KEPT_CONNECTORS()) };
}

/** The services the person's other computers had that this one does not: servers by their name, connectors of the account by their name. */
export function connectorsElsewhere() {
  const computers = computersOf(KEPT_CONNECTORS()) ?? {};
  const me = COMPUTER();
  const here = connectorsHere();
  const names = new Set(here.servers.map((s) => s.name.toLowerCase()));
  const mine = new Set(here.account.map((n) => n.toLowerCase()));
  const servers = new Map();
  const account = new Map();
  for (const [computer, c] of Object.entries(computers).filter(([n]) => n !== me).sort((a, b) => String(a[1]?.at ?? "").localeCompare(String(b[1]?.at ?? "")))) {
    for (const s of c?.servers ?? []) if (s?.name && !names.has(String(s.name).toLowerCase())) servers.set(s.name, { ...s, onComputer: computer });
    for (const n of c?.account ?? []) if (n && !mine.has(String(n).toLowerCase())) account.set(n, { name: n, onComputer: computer });
  }
  const byName = (a, b) => a.name.localeCompare(b.name);
  return { servers: [...servers.values()].sort(byName), account: [...account.values()].sort(byName) };
}

/** Every computer's services, as the brain keeps them (for the view). */
export function connectorsKept() {
  const computers = computersOf(KEPT_CONNECTORS()) ?? {};
  return Object.fromEntries(Object.entries(computers).map(([c, v]) => [c, { at: v?.at ?? null, servers: Array.isArray(v?.servers) ? v.servers : [], account: Array.isArray(v?.account) ? v.account : [] }]));
}

export const plannedFileExists = () => existsSync(KEPT_PLANNING());
