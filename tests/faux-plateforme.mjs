#!/usr/bin/env node
// faux-plateforme.mjs - A stand-in for an AI platform's own program run with
// nobody in front of it, for the benches: no model is called. It plays the one
// judge-host.mjs starts, read from its arguments:
//   `codex exec ...`         the server from -c mcp_servers.brain={...}, the
//                            prompt on its input, one JSON event a line;
//   `opencode run ...`       the server from OPENCODE_CONFIG_CONTENT, the
//                            prompt on its input, OpenCode's events;
//   `agy --agent <name> ...` the server from the agent's file in its working
//                            folder, the prompt in -p=, one JSON object.
// It starts that server, asks it for its tools, then tries what the bench names:
//   HVBRAIN_FAUX_RUN       a JSON list of calls to try, each { tool, arguments }
//   HVBRAIN_FAUX_LOG       a file where it writes its own arguments, its
//                          working folder, the names of its variables, then
//                          the tools it was offered and what each call answered
//   HVBRAIN_FAUX_FAIL      "1": the run fails as the platform says a failure
// (Its variables carry the plugin's prefix: a judge is handed no other
// variable of the bench.)

import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";

const argv = process.argv.slice(2);
const style = argv.includes("--agent") && argv.some((a) => a.startsWith("-p=")) ? "agy" : argv[0] === "run" ? "opencode" : "codex";
const prompt = style === "agy" ? String(argv.find((a) => a.startsWith("-p=")) ?? "").slice(3) : readFileSync(0, "utf8");
const seen = { style, argv, cwd: process.cwd(), env: Object.keys(process.env).sort(), prompt };
const note = (more = {}) => {
  if (process.env.HVBRAIN_FAUX_LOG) writeFileSync(process.env.HVBRAIN_FAUX_LOG, JSON.stringify({ ...seen, ...more }, null, 1), "utf8");
};
note();
const say = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
const failed = process.env.HVBRAIN_FAUX_FAIL === "1";
const why = "the login of this platform has expired";

/** The server the platform is told to start: [command, ...args]. */
function serverOf() {
  if (style === "codex") {
    const setting = argv.find((a) => a.startsWith("mcp_servers.brain=")) ?? "";
    return [/command='([^']*)'/.exec(setting)?.[1] ?? "", ...[...(/args=\[([^\]]*)\]/.exec(setting)?.[1] ?? "").matchAll(/'([^']*)'/g)].map((m) => m[1])];
  }
  if (style === "opencode") {
    try {
      return JSON.parse(process.env.OPENCODE_CONFIG_CONTENT ?? "{}").mcp?.brain?.command ?? [];
    } catch {
      return [];
    }
  }
  const name = argv[argv.indexOf("--agent") + 1];
  let text = "";
  try {
    text = readFileSync(join(process.cwd(), ".agents", "agents", `${name}.md`), "utf8");
  } catch {
    text = "";
  }
  seen.agentFile = text;
  const command = /^\s+command: "([^"]*)"/m.exec(text)?.[1] ?? "";
  const args = [...(/^\s+args: \[([^\]]*)\]/m.exec(text)?.[1] ?? "").matchAll(/"([^"]*)"/g)].map((m) => m[1]);
  return [command, ...args];
}

if (failed) {
  if (style === "codex") {
    say({ type: "turn.started" });
    say({ type: "turn.failed", error: { message: why } });
  } else if (style === "opencode") say({ type: "error", error: { name: "ProviderAuthError", data: { message: why } } });
  else say({ status: "ERROR", response: "", error: why, num_turns: 1, usage: { input_tokens: 0, output_tokens: 0 } });
  process.exit(1);
}

const [command, ...args] = serverOf();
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
}
server.stdin.end();
note({ tools, answers });
const text = `${JSON.stringify({ tools, answers })}\nDone: 0 facts added, 0 notes created, 0 proposals.`;
if (style === "codex") {
  say({ type: "thread.started", thread_id: "faux" });
  say({ type: "item.completed", item: { type: "agent_message", text } });
  say({ type: "turn.completed", usage: { input_tokens: 1200, cached_input_tokens: 1000, output_tokens: 34 } });
} else if (style === "opencode") {
  say({ type: "step_start", part: {} });
  say({ type: "step_finish", part: { reason: "tool-calls", tokens: { input: 150, output: 10, reasoning: 4, cache: { read: 600, write: 0 } } } });
  say({ type: "text", part: { text } });
  say({ type: "step_finish", part: { reason: "stop", tokens: { input: 50, output: 20, reasoning: 0, cache: { read: 400, write: 0 } } } });
} else say({ status: "SUCCESS", response: text, num_turns: 1, usage: { input_tokens: 1200, output_tokens: 30, thinking_tokens: 4, cache_read_tokens: 1000 } });
process.exit(0);
