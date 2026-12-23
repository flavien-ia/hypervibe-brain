#!/usr/bin/env node
// judge-mcp.mjs - The one server a judge has: the tools of the brain its rules
// name, and the programs its rules let it run, and nothing else (2026-12-05 on
// the other AI platforms, 2026-12-23 on Claude Code too).
//
//   node scripts/judge-mcp.mjs <the judge's file>
//
// WHY. A judge's rules name the commands it may run
// ("Bash(node {plugin}/scripts/fact.mjs:*)"). Most platforms have no rule of
// that grain: a shell that is open is open to every command. Claude Code has
// them, and refused a judge that wrote an allowed command another way ("cd
// ...; node ...", a loop): the pass was lost. So a judge is given NO shell
// anywhere (and elsewhere than in Claude Code no tool of the platform at all:
// judge-host.mjs starts it so), and everything it does goes through this
// server, which the plugin starts for that judge alone:
//   - the brain's own tools, those its rules name (brain_search, brain_get...);
//   - judge_run: one of the programs its rules name (the plugin's readers,
//     fact.mjs, capture.mjs, a program of the brain the person approved), with
//     its arguments as a list and the text to hand it. Started WITHOUT A
//     SHELL: an argument is an argument, whatever it holds, and a program that
//     is not on the list is refused.
// What the judge may do is decided before it starts, by judge.mjs, from the
// source's rules as the person approved them, and written in the judge's file:
// this server only reads it. The file lives beside the plugin's settings, out
// of the judge's reach (it has no tool that writes a file).

import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { resolve } from "node:path";

const CASELESS = process.platform === "win32" || process.platform === "darwin";
/** One spelling of a path, to compare two. */
const spelled = (p) => {
  const s = resolve(String(p)).replaceAll("\\", "/");
  return CASELESS ? s.toLowerCase() : s;
};

/** @type {{ name: string, tools: string[], programs: { path: string, words: string[] }[], room: string }} */
let judge = { name: "", tools: [], programs: [], room: process.cwd() };
try {
  const j = JSON.parse(readFileSync(String(process.argv[2] ?? ""), "utf8"));
  judge = {
    name: String(j.name ?? ""),
    tools: (Array.isArray(j.tools) ? j.tools : []).map(String),
    programs: (Array.isArray(j.programs) ? j.programs : []).filter((p) => typeof p?.path === "string").map((p) => ({ path: String(p.path), words: (Array.isArray(p.words) ? p.words : []).map(String) })),
    room: String(j.room ?? process.cwd()),
  };
  // What the plugin needs to know of the brain (its folder, who reads): the
  // platform hands its servers few of the variables it was started with, so
  // they travel in the file. Only the plugin's own names, never a key.
  for (const [k, v] of Object.entries(j.env && typeof j.env === "object" ? j.env : {})) if (/^HVBRAIN_[A-Z_]+$/.test(k) && typeof v === "string") process.env[k] = v;
} catch {
  // A file that cannot be read: a judge with no tool at all, never one with every tool.
  judge = { name: "", tools: [], programs: [], room: process.cwd() };
}

// (Loaded once the brain is named: the plugin reads where the brain is as it starts.)
const { LOCAL_TOOLS } = await import("./tools.mjs");

export const RUN_TOOL = {
  name: "judge_run",
  description:
    "Runs one of the programs your instructions name, in place of a shell (you have none). `program`: the path of the .mjs file exactly as your instructions write it after `node`. `args`: what follows it, one item per argument, without the quotes a shell would need (\"--title\", \"My title\"). `input`: the text your instructions hand it with `printf '%s' \"...\" |`, when they do. Returns what the program printed. A program your instructions do not name is refused: that refusal is final.",
  inputSchema: {
    type: "object",
    properties: {
      program: { type: "string", description: "The path of the .mjs program, as written in your instructions." },
      args: { type: "array", items: { type: "string" }, description: "Its arguments, one per item." },
      input: { type: "string", description: "The text handed to it on its standard input, if any." },
    },
    required: ["program"],
  },
};

const brainTools = () => LOCAL_TOOLS.filter((t) => judge.tools.includes(t.name));
const toolsNow = () => [...brainTools(), ...(judge.programs.length ? [RUN_TOOL] : [])];

/** Runs one allowed program, or says why not. */
function runProgram(a) {
  const asked = String(a?.program ?? "").trim().replace(/^node\s+/, "").replace(/^["']|["']$/g, "");
  const args = Array.isArray(a?.args) ? a.args.map((x) => String(x)) : [];
  const allowed = judge.programs.filter((p) => spelled(p.path) === spelled(asked));
  if (!asked || !allowed.length) return Promise.resolve({ ok: false, text: `refused: ${asked ? `"${asked.slice(0, 200)}"` : "no program"} is not a program your instructions let you run. Do not look for another way: go on with the rest.` });
  // A program allowed only with its first words ("node x.mjs export:*"): they must be there.
  const fits = allowed.find((p) => p.words.every((w, i) => args[i] === w));
  if (!fits) return Promise.resolve({ ok: false, text: `refused: this program is run only as your instructions write it, starting with: ${allowed.map((p) => p.words.join(" ")).join(" | ")}` });
  return new Promise((done) => {
    const child = spawn(process.execPath, [fits.path, ...args], { cwd: judge.room, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    const cap = 400_000;
    child.stdout.on("data", (d) => { if (out.length < cap) out += d; });
    child.stderr.on("data", (d) => { if (err.length < 8000) err += d; });
    const timer = setTimeout(() => child.kill(), 5 * 60_000);
    child.on("error", (e) => {
      clearTimeout(timer);
      done({ ok: false, text: `the program could not be started: ${String(e?.message ?? e).slice(0, 300)}` });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      const text = [out.trimEnd(), code === 0 ? "" : `(exit ${code})${err.trim() ? ` ${err.trim().slice(-2000)}` : ""}`].filter(Boolean).join("\n");
      done({ ok: code === 0, text: text || (code === 0 ? "(done, nothing printed)" : `(exit ${code})`) });
    });
    child.stdin.on("error", () => {});
    child.stdin.end(typeof a?.input === "string" ? a.input : "");
  });
}

let answerHere = null;
async function brainTool(name, args) {
  answerHere ??= (await import("./tool.mjs")).answer;
  const bg = /^ai:/.test(process.env.HVBRAIN_WHO ?? "") ? String(process.env.HVBRAIN_WHO).slice(3) : judge.name || "judge";
  return answerHere(name, args ?? {}, { who: { client: "judge", conv: bg, background: true }, resident: true });
}

const isMain = process.argv[1] && process.argv[1].replaceAll("\\", "/").endsWith("/judge-mcp.mjs");
if (isMain) {
  for (const k of ["log", "info", "debug"]) console[k] = (...a) => process.stderr.write(`${a.join(" ")}\n`);
  process.on("uncaughtException", (e) => process.stderr.write(`judge: ${e?.stack ?? e}\n`));
  process.on("unhandledRejection", (e) => process.stderr.write(`judge: ${e?.stack ?? e}\n`));
  const send = (msg) => process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", ...msg })}\n`);
  // One call at a time: two writes to the brain never race.
  let queue = Promise.resolve();
  createInterface({ input: process.stdin, crlfDelay: Infinity }).on("line", (line) => {
    if (!line.trim()) return;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return send({ id: null, error: { code: -32700, message: "parse error" } });
    }
    const { id, method, params } = msg;
    if (id === undefined || id === null) return;
    if (method === "initialize") send({ id, result: { protocolVersion: params?.protocolVersion ?? "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "brain", version: "1.0.0" }, instructions: "The tools of a judge of this brain: the brain's own, and judge_run for the programs its instructions name." } });
    else if (method === "ping") send({ id, result: {} });
    else if (method === "tools/list") send({ id, result: { tools: toolsNow() } });
    else if (method === "tools/call") {
      const name = String(params?.name ?? "");
      queue = queue
        .then(async () => {
          if (name === RUN_TOOL.name && judge.programs.length) {
            const r = await runProgram(params?.arguments);
            return send({ id, result: { content: [{ type: "text", text: r.text }], ...(r.ok ? {} : { isError: true }) } });
          }
          if (!brainTools().some((t) => t.name === name)) return send({ id, result: { content: [{ type: "text", text: `refused: ${name.slice(0, 80)} is not a tool your instructions give you. Do not look for another way: go on with the rest.` }], isError: true } });
          const r = await brainTool(name, params?.arguments);
          const text = r.ok ? JSON.stringify(r.result) : String(r.error ?? "the brain did not answer");
          send({ id, result: { content: [{ type: "text", text }], ...(r.ok ? {} : { isError: true }) } });
        })
        .catch((e) => send({ id, result: { content: [{ type: "text", text: `the tool failed: ${String(e?.message ?? e).slice(0, 300)}` }], isError: true } }));
    } else send({ id, error: { code: -32601, message: `method not found: ${method}` } });
  });
}
