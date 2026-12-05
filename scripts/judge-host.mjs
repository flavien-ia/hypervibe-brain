// judge-host.mjs - Starts a judge on the AI platform this plugin runs in, when
// that platform is not Claude Code (2026-12-05).
//
// WHY. A judge is the person's own AI run with nobody in front of it. It was
// `claude -p` and nothing else: a person whose AI is Codex had no judge at
// all, so nothing read their conversations, their mail or their documents for
// the brain. Each platform has a program of its own for such a run, and its
// own way to be closed; this file knows them, one function per platform.
//
// CLOSED THE SAME WAY EVERYWHERE. What a judge may do does not depend on the
// platform: its instructions as its system prompt, an empty room, and ONE
// server, the judge's own (judge-mcp.mjs), which holds the tools and the
// programs its rules name. Every tool of the platform itself is taken away
// (its shell, its files, the web, its sub-agents, its plugins, its memory):
// none of them can be narrowed to "this command and no other", so none is
// left. The person's own settings of the platform are not read.
//
// EACH PLATFORM IS CLOSED AS IT WAS SEEN TO CLOSE, on a real run with a
// harmless server (which tools it still lists, whether it reaches a file
// outside its room, whether it writes one, whether it reaches the web or a
// sub-agent): what is written below for a platform was tried on it, with the
// version named. A platform that was not tried yet has no entry: its judges do
// not run, and it is said.
//
// It answers what judge.mjs reads of Claude: one JSON object with the text
// ("result") and the tokens ("usage"), whatever the platform printed.

import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { host, hosts } from "./hosts.mjs";
import { setUserConfig, userConfig } from "./lib.mjs";

//   node scripts/judge-host.mjs state                      where judges run here, and with which model on each platform
//   node scripts/judge-host.mjs model <platform> [<model>]  the model the judges use on that platform on this computer (none: the platform's own choice)
//
// THE MODEL (2026-12-05). A judge on Claude Code runs with the model its source
// names (sonnet, haiku...). Those names mean nothing elsewhere: on another
// platform the judge takes, in this order, the model the person named for the
// judges on this computer (`model`, kept in the plugin's settings here), the
// one the platform's own settings name, or the platform's own default. Seen on
// a real computer: OpenCode, with no model named anywhere, chose a variant the
// person's account refuses; the failure then says how to name one.
/** The model the person named for the judges on this platform, on this computer. @param {string} id */
export const namedModel = (id) => String(userConfig().judgeModels?.[id] ?? "");

const fwd = (p) => String(p).replaceAll("\\", "/");
const HERE_SCRIPTS = fwd(dirname(fileURLToPath(import.meta.url)));
const SERVER = () => join(HERE_SCRIPTS, "judge-mcp.mjs");

/** A path that may be written between quotes, in a command line, a TOML or a YAML file: no quote, no percent sign, no line break. */
const plainPath = (p) => {
  const s = fwd(p);
  if (/['"%\r\n]/.test(s)) throw new Error(`a folder on the way holds a quote or a percent sign (${s.slice(0, 120)}): a judge cannot be started from there on this platform. Move the brain or the plugin to a folder without one`);
  return s;
};
/** A path as a TOML literal string. */
const literal = (p) => `'${plainPath(p)}'`;
const readText = (f) => {
  try {
    return readFileSync(f, "utf8");
  } catch {
    return "";
  }
};
/** The one object judge.mjs reads, from what a platform said. */
const result = ({ failure, text, done, turns, input, cached, output }) => {
  const failed = Boolean(failure) || !done;
  return {
    type: "result",
    subtype: failed ? "error_during_execution" : "success",
    is_error: failed,
    result: failed ? failure || text || "the run ended without an answer" : text,
    num_turns: turns,
    usage: { input_tokens: Math.max(0, input), output_tokens: output, cache_read_input_tokens: cached, cache_creation_input_tokens: 0 },
  };
};
/** Each line of a platform's output that is a JSON object. */
const events = (stdout) =>
  String(stdout ?? "")
    .split("\n")
    .map((line) => {
      try {
        const e = JSON.parse(line);
        return e && typeof e === "object" ? e : null;
      } catch {
        return null;
      }
    })
    .filter(Boolean);

// ------------------------------------------------------------------ Codex
//
// Tried on Codex CLI 0.160 (Windows): with the settings below, the run lists
// its own "exec" (a closed interpreter through which it calls its tools: no
// file, no process, no network in it), apply_patch (refused: read-only, nobody
// to ask), the reading of a server's resources, and the judge's server. It
// could not read a file outside its room, nor write one anywhere. The web
// search and the sub-agents are gone. What it still reads: the person's global
// AGENTS.md of Codex (no setting leaves it out): tokens, not a way out.
// `--ignore-user-config` also drops the person's choice of model, and the
// default one is not open to every account: their own is read from their
// settings file and passed. Then a real judge on a throwaway brain: two items
// judged in 25 seconds, two notes written with their right source.
const CODEX_OFF = ["shell_tool", "unified_exec", "apps", "plugins", "browser_use", "computer_use", "image_generation", "multi_agent", "view_image", "hooks", "skill_search", "tool_suggest", "goals", "sleep_tool", "memories"];

function codexModel() {
  // (Where the codex program itself reads it: CODEX_HOME, else the person's own home, whatever home the plugin is given.
  // Before the first table: a `model` further down belongs to a profile or a provider.)
  const top = readText(join(process.env.CODEX_HOME || join(homedir(), ".codex"), "config.toml")).split(/^\s*\[/m)[0];
  return /^\s*model\s*=\s*"([^"\r\n]+)"/m.exec(top)?.[1] ?? "";
}

function codex({ systemFile, judgeFile, model }) {
  const chosen = model || namedModel("codex") || codexModel();
  return {
    model: chosen,
    args: [
      "exec", "--ignore-user-config", "--ignore-rules", "--ephemeral", "--skip-git-repo-check", "-s", "read-only", "--json",
      ...(chosen ? ["-m", chosen] : []),
      ...CODEX_OFF.flatMap((f) => ["--disable", f]),
      "-c", `mcp_servers.brain={command=${literal(process.execPath)},args=[${literal(SERVER())},${literal(judgeFile)}],default_tools_approval_mode='approve'}`,
      "-c", "web_search='disabled'",
      "-c", "agents.enabled=false",
      "-c", "project_doc_max_bytes=0",
      "-c", `model_instructions_file=${literal(systemFile)}`,
      "-",
    ],
    /** What Codex printed (one JSON event per line). */
    answer(stdout) {
      const o = { failure: "", text: "", done: false, turns: 0, input: 0, cached: 0, output: 0 };
      for (const e of events(stdout)) {
        if (e.type === "item.completed" && e.item?.type === "agent_message") o.text = String(e.item.text ?? "");
        else if (e.type === "turn.completed") {
          o.done = true;
          o.turns++;
          o.input += Number(e.usage?.input_tokens) || 0;
          o.cached += Number(e.usage?.cached_input_tokens) || 0;
          o.output += Number(e.usage?.output_tokens) || 0;
        } else if (e.type === "turn.failed" || e.type === "error") o.failure = String(e.error?.message ?? e.message ?? "the run failed").slice(0, 600);
      }
      // (Codex counts what it read from its cache inside what it read: taken out, as Claude counts.)
      return result({ ...o, input: o.input - o.cached });
    },
  };
}

// ------------------------------------------------------------------ OpenCode
//
// Tried on OpenCode 1.18.34 (Windows, signed in with an OpenAI account): the
// judge's configuration is handed whole in OPENCODE_CONFIG_CONTENT, the
// person's own (their global folder) and the project's are not read, nor any
// CLAUDE.md, and every permission is refused but the tools of the judge's
// server. The run listed the server's tool and a helper that calls it several
// times at once, and nothing else: it could not read nor write a file, nor run
// a command. No file of instructions was read: about 1 600 tokens for a turn.
// Then a real judge on a throwaway brain: two items in 17 seconds, two notes
// with their right source, four times fewer tokens than on Codex.
// The person's choice of model is read from their own settings, since those
// are not loaded.
function opencodeModel() {
  const base = process.env.XDG_CONFIG_HOME || join(homedir(), ".config");
  for (const f of ["opencode.json", "opencode.jsonc", "config.json"]) {
    const m = /"model"\s*:\s*"([^"\r\n]+)"/.exec(readText(join(base, "opencode", f)));
    if (m) return m[1];
  }
  return "";
}

function opencode({ systemFile, judgeFile, model, cwd, home }) {
  const chosen = model || namedModel("opencode") || opencodeModel();
  // An empty folder in place of the person's own configuration folder (their sign-in is kept elsewhere, and stays).
  const empty = join(home, ".hypervibe-brain", "judge", "opencode-config");
  mkdirSync(empty, { recursive: true });
  const closed = { "*": "deny", "brain_*": "allow" };
  const config = {
    $schema: "https://opencode.ai/config.json",
    ...(chosen ? { model: chosen } : {}),
    share: "disabled",
    autoupdate: false,
    instructions: [],
    mcp: { brain: { type: "local", command: [plainPath(process.execPath), plainPath(SERVER()), plainPath(judgeFile)], enabled: true } },
    agent: { "brain-judge": { mode: "primary", prompt: `{file:${plainPath(systemFile)}}`, permission: closed } },
    permission: closed,
  };
  return {
    model: chosen,
    args: ["run", "--format", "json", "--pure", "--agent", "brain-judge", "--dir", plainPath(cwd)],
    env: { OPENCODE_CONFIG_CONTENT: JSON.stringify(config), OPENCODE_DISABLE_PROJECT_CONFIG: "1", OPENCODE_DISABLE_CLAUDE_CODE: "1", OPENCODE_DISABLE_AUTOUPDATE: "1", XDG_CONFIG_HOME: empty },
    /** What OpenCode printed (one JSON event per line). */
    answer(stdout) {
      const o = { failure: "", text: "", done: false, turns: 0, input: 0, cached: 0, output: 0 };
      for (const e of events(stdout)) {
        if (e.type === "text") o.text += String(e.part?.text ?? "");
        else if (e.type === "step_finish") {
          o.turns++;
          if (e.part?.reason !== "tool-calls") o.done = true;
          o.input += Number(e.part?.tokens?.input) || 0;
          o.output += (Number(e.part?.tokens?.output) || 0) + (Number(e.part?.tokens?.reasoning) || 0);
          o.cached += Number(e.part?.tokens?.cache?.read) || 0;
        } else if (e.type === "error") o.failure = String(e.error?.data?.message ?? e.error?.message ?? e.error?.name ?? "the run failed").slice(0, 600);
      }
      return result(o);
    },
  };
}

// ------------------------------------------------------------------ Antigravity
//
// Tried on Antigravity CLI 1.5.9 (Windows). Its permission rules alone did not
// close it: a read outside the workspace went through although the settings
// forbade it, and its web search, its sub-agents, its scheduling had no rule
// at all. What closes it is an agent of its own, written in the judge's room
// (.agents/agents/<name>.md) with an empty list of tools and the judge's
// server: the run then listed the call of a server's tool, the reading of its
// resources and a list of tasks of its own, and nothing else (no file read or
// written, no command, no web search, no sub-agent). The permission rules are
// kept on top, as a second lock. The prompt travels on the command line (this
// platform reads no prompt on its input): the program is started without the
// system's interpreter, so the text is one argument whatever it holds. Then
// a real judge on a throwaway brain: two items in 24 seconds, two notes with
// their right source.
const AGY_SETTINGS = {
  agentMode: "",
  toolPermission: "request-review",
  allowNonWorkspaceAccess: false,
  enableTerminalSandbox: true,
  artifactReviewPolicy: "asks-for-review",
  permissions: { allow: ["mcp(brain/*)"], ask: [], deny: ["command(*)", "write_file(*)", "read_file(*)", "read_url(*)", "execute_url(*)", "download_url(*)"] },
};

function antigravity({ systemFile, judgeFile, cwd, prompt, name, model }) {
  const chosen = model || namedModel("antigravity");
  const agent = `brain-judge-${String(name).toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 40)}`;
  mkdirSync(join(cwd, ".agents", "agents"), { recursive: true });
  writeFileSync(
    join(cwd, ".agents", "agents", `${agent}.md`),
    [
      "---",
      `name: ${agent}`,
      "description: A judge of the person's second brain, run with nobody in front of it.",
      "tools: []",
      "mainAgent: true",
      "subagent: false",
      "commandExecutionPolicy: off",
      "mcpServers:",
      "  - name: brain",
      `    command: "${plainPath(process.execPath)}"`,
      `    args: ["${plainPath(SERVER())}", "${plainPath(judgeFile)}"]`,
      "---",
      "",
      readText(systemFile),
      "",
    ].join("\n"),
    "utf8",
  );
  return {
    model: chosen,
    direct: true,
    input: "",
    args: ["--agent", agent, "--output-format", "json", "--disable-slash-commands", ...(chosen ? ["--model", chosen] : []), "--settings", JSON.stringify(AGY_SETTINGS), `-p=${prompt}`],
    /** What Antigravity printed: one JSON object. */
    answer(stdout) {
      const j = events(stdout).pop() ?? {};
      const ok = j.status === "SUCCESS";
      const cached = Number(j.usage?.cache_read_tokens) || 0;
      return result({
        failure: ok ? "" : String(j.error ?? j.status ?? "the run failed").slice(0, 600),
        text: String(j.response ?? ""),
        done: ok,
        turns: Number(j.num_turns) || 0,
        // (On a run of one step it counts what it read from its cache inside what
        // it read, like Codex; on a longer run, seen on a real judge, the cache
        // went beyond it: then what it read is counted as it says.)
        input: (Number(j.usage?.input_tokens) || 0) >= cached ? (Number(j.usage?.input_tokens) || 0) - cached : Number(j.usage?.input_tokens) || 0,
        cached,
        output: (Number(j.usage?.output_tokens) || 0) + (Number(j.usage?.thinking_tokens) || 0),
      });
    },
  };
}

const PLATFORMS = { codex, opencode, antigravity };

/** Whether judges can run on this platform, and why not otherwise. @param {string} [id] */
export function judgeHost(id = host().id) {
  if (id === "claude") return { ok: true, id, native: true };
  if (PLATFORMS[id]) return { ok: true, id, native: false };
  return { ok: false, id, error: `the judges are not made to run in ${host(id).name} yet: closing a judge was not tried on that platform, and a judge that is not closed reads what nobody checked with every tool at hand. Until it is, they run where the brain is plugged into Claude Code, Codex, OpenCode or Antigravity` };
}

/**
 * Runs a judge on a platform that is not Claude Code.
 * @param {{ id: string, name: string, systemFile: string, judgeFile: string, prompt: string, model?: string, cwd: string, home: string, env: Record<string, string>, timeoutMs: number }} o
 * @returns {{ status: number | null, stdout: string, stderr: string, error?: any, model: string }} as spawnSync answers, its output rewritten as the one object judge.mjs reads
 */
export function runJudgeOn(o) {
  const platform = PLATFORMS[o.id];
  if (!platform) return { status: 1, stdout: "", stderr: judgeHost(o.id).error ?? "", model: "" };
  let plan;
  try {
    plan = platform(o);
  } catch (e) {
    return { status: 1, stdout: "", stderr: String(e?.message ?? e), model: "" };
  }
  // HVBRAIN_JUDGE_PROGRAM (the test bench) puts another program in the platform's place; a Node script is run by this Node.
  const program = process.env.HVBRAIN_JUDGE_PROGRAM || String(host(o.id).headless?.command ?? o.id);
  const viaNode = /\.[cm]?js$/i.test(program);
  // On Windows a platform's program is often a command file (installed by a
  // package manager), which only the system's interpreter starts: each
  // argument is then quoted for it (none holds a quote or a percent sign, see
  // `plainPath`; the prompt and the instructions never travel there). A
  // platform that takes its prompt on the command line is a real program
  // (`direct`), started without that interpreter.
  const shell = !viaNode && !plan.direct && process.platform === "win32" && !/\.exe$/i.test(program);
  const options = {
    cwd: o.cwd,
    input: plan.input ?? o.prompt,
    encoding: /** @type {const} */ ("utf8"),
    windowsHide: true,
    timeout: o.timeoutMs,
    maxBuffer: 256 * 1024 * 1024,
    env: { ...o.env, ...(process.env.CODEX_HOME ? { CODEX_HOME: process.env.CODEX_HOME } : {}), ...(plan.env ?? {}) },
  };
  const r = shell ? spawnSync(`${program} ${plan.args.map((a) => `"${a}"`).join(" ")}`, { ...options, shell: true }) : spawnSync(viaNode ? process.execPath : program, [...(viaNode ? [program] : []), ...plan.args], options);
  const answer = plan.answer(r.stdout);
  // A failure with no model named anywhere: the person is told how to name one.
  if (answer.is_error && !plan.model) answer.result = `${answer.result} (no model is named for the judges in ${host(o.id).name} on this computer: the person names one with node scripts/judge-host.mjs model ${o.id} <model>)`;
  return { status: r.status, stdout: JSON.stringify(answer), stderr: String(r.stderr ?? "").split("\n").filter((l) => l.trim() && !/failed to refresh available models/.test(l)).join("\n"), error: r.error, model: plan.model };
}

const isMain = process.argv[1] && process.argv[1].replaceAll("\\", "/").endsWith("/scripts/judge-host.mjs");
if (isMain) {
  const [cmd, id, model] = process.argv.slice(2);
  const out = (o) => console.log(JSON.stringify(o));
  if (cmd === "model") {
    if (!PLATFORMS[id]) {
      out({ ok: false, error: `judges run with a model of their own on ${Object.keys(PLATFORMS).join(", ")}; on Claude Code each judge names its model in its source.json` });
      process.exitCode = 1;
    } else if (model !== undefined && !/^[\w.:/@-]{1,120}$/.test(model)) {
      out({ ok: false, error: "not a model's name" });
      process.exitCode = 1;
    } else {
      setUserConfig((c) => {
        const all = { ...(c.judgeModels ?? {}) };
        if (model) all[id] = model;
        else delete all[id];
        return { judgeModels: all };
      });
      out({ ok: true, platform: id, model: model || null });
    }
  } else if (cmd === "state") {
    const here = host().id;
    out({ ok: true, here, judges: judgeHost(here), models: Object.fromEntries(Object.keys(PLATFORMS).map((p) => [p, namedModel(p) || null])), platforms: Object.keys(hosts()).map((p) => ({ id: p, judges: judgeHost(p).ok })) });
  } else {
    out({ ok: false, error: "usage: judge-host.mjs state | model <platform> [<model>]" });
    process.exitCode = 1;
  }
}
