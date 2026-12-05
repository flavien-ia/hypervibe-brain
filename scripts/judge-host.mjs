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
// outside its room, whether it writes one): what is written below for a
// platform was tried on it, with the version named. A platform that was not
// tried yet has no entry: its judges do not run, and it is said.
//
// It answers what judge.mjs reads of Claude: one JSON object with the text
// ("result") and the tokens ("usage"), whatever the platform printed.

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { host } from "./hosts.mjs";

const fwd = (p) => String(p).replaceAll("\\", "/");
const HERE_SCRIPTS = fwd(dirname(fileURLToPath(import.meta.url)));

/** A path as a TOML literal string. Such a string cannot hold a quote, and the Windows command line cannot carry a percent sign safely. */
const literal = (p) => {
  const s = fwd(p);
  if (/['"%\r\n]/.test(s)) throw new Error(`a folder on the way holds a quote or a percent sign (${s.slice(0, 120)}): a judge cannot be started from there on this platform. Move the brain or the plugin to a folder without one`);
  return `'${s}'`;
};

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
// settings file and passed.
const CODEX_OFF = ["shell_tool", "unified_exec", "apps", "plugins", "browser_use", "computer_use", "image_generation", "multi_agent", "view_image", "hooks", "skill_search", "tool_suggest", "goals", "sleep_tool", "memories"];

function codexModel() {
  try {
    // (Before the first table: a `model` further down belongs to a profile or a provider.)
    // (Where the codex program itself reads it: CODEX_HOME, else the person's own home, whatever home the plugin is given.)
    const top = readFileSync(join(process.env.CODEX_HOME || join(homedir(), ".codex"), "config.toml"), "utf8").split(/^\s*\[/m)[0];
    return /^\s*model\s*=\s*"([^"\r\n]+)"/m.exec(top)?.[1] ?? "";
  } catch {
    return "";
  }
}

function codex({ systemFile, judgeFile, model }) {
  const chosen = model || codexModel();
  return {
    model: chosen,
    args: [
      "exec", "--ignore-user-config", "--ignore-rules", "--ephemeral", "--skip-git-repo-check", "-s", "read-only", "--json",
      ...(chosen ? ["-m", chosen] : []),
      ...CODEX_OFF.flatMap((f) => ["--disable", f]),
      "-c", `mcp_servers.brain={command=${literal(process.execPath)},args=[${literal(join(HERE_SCRIPTS, "judge-mcp.mjs"))},${literal(judgeFile)}],default_tools_approval_mode='approve'}`,
      "-c", "web_search='disabled'",
      "-c", "agents.enabled=false",
      "-c", "project_doc_max_bytes=0",
      "-c", `model_instructions_file=${literal(systemFile)}`,
      "-",
    ],
    /** What Codex printed (one JSON event per line), as the one object judge.mjs reads. */
    answer(stdout) {
      let text = "";
      let failure = "";
      let done = false;
      const usage = { input: 0, cached: 0, output: 0 };
      let turns = 0;
      for (const line of String(stdout ?? "").split("\n")) {
        let e;
        try {
          e = JSON.parse(line);
        } catch {
          continue;
        }
        if (e?.type === "item.completed" && e.item?.type === "agent_message") text = String(e.item.text ?? "");
        else if (e?.type === "turn.completed") {
          done = true;
          turns++;
          usage.input += Number(e.usage?.input_tokens) || 0;
          usage.cached += Number(e.usage?.cached_input_tokens) || 0;
          usage.output += Number(e.usage?.output_tokens) || 0;
        } else if (e?.type === "turn.failed" || e?.type === "error") failure = String(e.error?.message ?? e.message ?? "the run failed").slice(0, 600);
      }
      const failed = Boolean(failure) || !done;
      return {
        type: "result",
        subtype: failed ? "error_during_execution" : "success",
        is_error: failed,
        result: failed ? failure || text || "the run ended without an answer" : text,
        num_turns: turns,
        // (Codex counts what it read from its cache inside what it read: taken out, as Claude counts.)
        usage: { input_tokens: Math.max(0, usage.input - usage.cached), output_tokens: usage.output, cache_read_input_tokens: usage.cached, cache_creation_input_tokens: 0 },
      };
    },
  };
}

const PLATFORMS = { codex };

/** Whether judges can run on this platform, and why not otherwise. @param {string} [id] */
export function judgeHost(id = host().id) {
  if (id === "claude") return { ok: true, id, native: true };
  if (PLATFORMS[id]) return { ok: true, id, native: false };
  return { ok: false, id, error: `the judges are not made to run in ${host(id).name} yet: closing a judge was not tried on that platform, and a judge that is not closed reads what nobody checked with every tool at hand. Until it is, they run where the brain is plugged into Claude Code or Codex` };
}

/**
 * Runs a judge on a platform that is not Claude Code.
 * @param {{ id: string, systemFile: string, judgeFile: string, prompt: string, model?: string, cwd: string, env: Record<string, string>, timeoutMs: number }} o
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
  // On Windows the platform's program is often a command file (installed by a
  // package manager), which only the system's interpreter starts: each
  // argument is then quoted for it (none holds a quote or a percent sign,
  // see `literal`; the prompt and the instructions never travel there).
  const shell = !viaNode && process.platform === "win32" && !/\.exe$/i.test(program);
  const options = { cwd: o.cwd, input: o.prompt, encoding: /** @type {const} */ ("utf8"), windowsHide: true, timeout: o.timeoutMs, maxBuffer: 256 * 1024 * 1024, env: { ...o.env, ...(process.env.CODEX_HOME ? { CODEX_HOME: process.env.CODEX_HOME } : {}) } };
  const r = shell ? spawnSync(`${program} ${plan.args.map((a) => `"${a}"`).join(" ")}`, { ...options, shell: true }) : spawnSync(viaNode ? process.execPath : program, [...(viaNode ? [program] : []), ...plan.args], options);
  const answer = plan.answer(r.stdout);
  return { status: r.status, stdout: JSON.stringify(answer), stderr: String(r.stderr ?? "").split("\n").filter((l) => l.trim() && !/failed to refresh available models/.test(l)).join("\n"), error: r.error, model: plan.model };
}
