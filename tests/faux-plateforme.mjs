#!/usr/bin/env node
// faux-plateforme.mjs - A stand-in for an AI platform's own program run with
// nobody in front of it (`codex exec`), for the benches: no model is called.
//
// It does what such a program does with the arguments judge-host.mjs gives it:
// reads the server it is told to start (-c mcp_servers.brain={...}), starts it,
// asks it for its tools, then plays a judge that tries what the bench names:
//   HVBRAIN_FAUX_RUN       a JSON list of calls to try, each { tool, arguments }
//   HVBRAIN_FAUX_LOG       a file where it writes its own arguments, its
//                          working folder, the names of its variables, then
//                          the tools it was offered and what each call answered
//   HVBRAIN_FAUX_FAIL      "1": the run fails as the platform says a failure
// and prints what the platform prints: one JSON event per line, the last
// message holding, as JSON, the tools it was offered and what each call
// answered. (Its variables carry the plugin's prefix: a judge is handed no
// other variable of the bench.)

import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

const argv = process.argv.slice(2);
const prompt = readFileSync(0, "utf8");
const say = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
const seen = { argv, cwd: process.cwd(), env: Object.keys(process.env).sort(), prompt };
const note = (more = {}) => {
  if (process.env.HVBRAIN_FAUX_LOG) writeFileSync(process.env.HVBRAIN_FAUX_LOG, JSON.stringify({ ...seen, ...more }, null, 1), "utf8");
};
note();

say({ type: "thread.started", thread_id: "faux" });
say({ type: "turn.started" });
if (process.env.HVBRAIN_FAUX_FAIL === "1") {
  say({ type: "error", message: "the login of this platform has expired" });
  say({ type: "turn.failed", error: { message: "the login of this platform has expired" } });
  process.exit(1);
}

// The server it is told to start: command='...',args=['...','...'] (TOML literal strings).
const setting = argv.find((a) => a.startsWith("mcp_servers.brain=")) ?? "";
const command = /command='([^']*)'/.exec(setting)?.[1] ?? "";
const args = [...(/args=\[([^\]]*)\]/.exec(setting)?.[1] ?? "").matchAll(/'([^']*)'/g)].map((m) => m[1]);

const server = spawn(command, args, { cwd: process.cwd(), stdio: ["pipe", "pipe", "inherit"], windowsHide: true });
const waiting = new Map();
let next = 1;
createInterface({ input: server.stdout }).on("line", (line) => {
  try {
    const m = JSON.parse(line);
    waiting.get(m.id)?.(m);
    waiting.delete(m.id);
  } catch {
    // not a message of the protocol
  }
});
const ask = (method, params) =>
  new Promise((done) => {
    const id = next++;
    waiting.set(id, done);
    server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    setTimeout(() => done({ error: { message: "no answer from the server" } }), 60_000).unref();
  });

await ask("initialize", { protocolVersion: "2025-06-18", clientInfo: { name: "faux-plateforme" }, capabilities: {} });
const tools = ((await ask("tools/list", {})).result?.tools ?? []).map((t) => t.name);
let calls = [];
try {
  calls = JSON.parse(process.env.HVBRAIN_FAUX_RUN || "[]");
} catch {
  calls = [];
}
const answers = [];
for (const c of calls) {
  const r = await ask("tools/call", { name: c.tool, arguments: c.arguments ?? {} });
  answers.push({ tool: c.tool, error: r.result?.isError === true || Boolean(r.error), text: String(r.result?.content?.[0]?.text ?? r.error?.message ?? "").slice(0, 2000) });
  say({ type: "item.completed", item: { type: "mcp_tool_call", server: "brain", tool: c.tool, status: r.result?.isError ? "failed" : "completed" } });
}
server.stdin.end();
note({ tools, answers });
say({ type: "item.completed", item: { type: "agent_message", text: `${JSON.stringify({ tools, answers })}\nDone: 0 facts added, 0 notes created, 0 proposals.` } });
say({ type: "turn.completed", usage: { input_tokens: 1200, cached_input_tokens: 1000, output_tokens: 34 } });
process.exit(0);
