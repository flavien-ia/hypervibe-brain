#!/usr/bin/env node
// hook-guards.mjs - Runs the person's own guards on an AI platform where no
// settings file wires them: the plugin carries them (2026-12-05).
//
// WHY. In Claude Code the guards of the brain's executive floor are wired in
// the platform's settings (executive.mjs place): one line per guard, per moment
// and per pattern of tools, each run through the launcher that checks its
// fingerprint (hook-guard.mjs). Codex, OpenCode, Antigravity and Mistral Vibe
// have no such file this plugin may write, but each runs the hooks of the
// plugin itself, fed what Claude Code feeds them (the porting engine sees to
// it). So this one hook stands at the moments below, and runs the person's
// guards for them.
//
// THE SAME RULES AS A WIRED GUARD. What it runs is what `place` recorded on
// this computer once the person approved the guard here (the settings of the
// brain on this computer, `carriedGuards`: the guard's path, its moments, its
// patterns of tools), never what the brain's guards.json says today: a wiring
// that arrives by a pull changes nothing until it is approved, exactly as a
// settings file does not rewrite itself. Each guard goes through the launcher:
// one that changed since its approval is not run, the version approved runs
// instead, from its copy (hook-guard.mjs, "the approved copies").
//
// INERT IN CLAUDE CODE, where the settings do this work: it leaves at once.
//
// SEVERAL GUARDS, ONE ANSWER. They run together. A refusal wins over a
// question, a question over a plain answer. A guard that does not answer in
// its time refuses, before an action: a guard that cannot decide must not let
// the action through.

import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** The moments this hook stands at (hooks/hooks.json): a guard wired at another one is not carried, and `place` says so. */
export const CARRIED_MOMENTS = ["PreToolUse", "UserPromptSubmit", "Stop", "SessionStart"];

/** The assistants that show the person the question of a hook, and wait for their answer. */
const ASKS_THE_PERSON = new Set(["claude", "antigravity"]);

const fwd = (p) => String(p).replaceAll("\\", "/");
const CASELESS = process.platform === "win32" || process.platform === "darwin";
/** One spelling of a folder, to compare two. */
const spelled = (p) => {
  const s = fwd(p).replace(/\/+$/, "");
  return CASELESS ? s.toLowerCase() : s;
};

/** What `place` recorded for this brain on this computer: { <file>: { path, hooks } }. @param {any} settings @param {string} brain */
export function carriedOf(settings, brain) {
  const all = settings?.carriedGuards;
  if (!all || typeof all !== "object" || !brain) return {};
  const key = Object.keys(all).find((k) => spelled(k) === spelled(brain));
  const found = key ? all[key] : null;
  return found && typeof found === "object" ? found : {};
}

/**
 * Whether a pattern of tools names this one. Read as Claude Code reads it: no
 * pattern, an empty one or "*" names everything; a list of names names those;
 * anything else is a pattern. In doubt the guard runs: one that runs once too
 * often answers nothing, one that does not run guards nothing.
 * @param {unknown} matcher @param {string} subject
 */
export function names(matcher, subject) {
  if (matcher === undefined || matcher === null || matcher === "" || matcher === "*") return true;
  const m = String(matcher);
  if (/^[\w|]+$/.test(m)) return m.split("|").includes(subject);
  try {
    return new RegExp(m).test(subject);
  } catch {
    return true;
  }
}

/** The moments whose pattern names tools (at the others it names something else: how a session starts). */
export const TOOL_MOMENTS = ["PreToolUse", "PostToolUse", "PostToolUseFailure", "PermissionRequest"];

/** The tools that run a command on this computer, the text of it in `tool_input.command`. */
export const COMMAND_TOOLS = ["Bash", "PowerShell", "Monitor", "mcp__terminal__run_in_terminal"];

/**
 * The pattern of tools a guard is really wired for (2026-12-24). Claude runs a
 * command through Bash, through PowerShell on Windows, through Monitor or in
 * the terminal of its app, as it chooses: a guard wired for Bash alone saw
 * nothing of the commands of the others, and nothing said so. So a pattern
 * that names Bash watches every tool that runs a command. Only the wiring is
 * wider: the line of guards.json, which the person approved, stays as it is,
 * and nothing is to be approved again.
 * @param {string} event @param {any} matcher @returns {any}
 */
export function watched(event, matcher) {
  if (!TOOL_MOMENTS.includes(event) || typeof matcher !== "string" || !names(matcher, "Bash")) return matcher;
  const more = COMMAND_TOOLS.filter((t) => !names(matcher, t));
  if (!more.length) return matcher;
  return /^[\w|]+$/.test(matcher) ? [matcher, ...more].join("|") : [matcher, ...more.map((t) => `^${t}$`)].join("|");
}

/** Runs one guard through the launcher, the hook's input handed over as it is. */
function run(path, raw, seconds) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), "hook-guard.mjs"), path], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    let out = "";
    let err = "";
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      child.kill();
    }, seconds * 1000);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) => {
      clearTimeout(timer);
      done({ code: 1, out: "", err: String(e?.message ?? e), late: false, failed: true });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      done({ code: code ?? 1, out, err, late, failed: false });
    });
    child.stdin.on("error", () => {});
    child.stdin.end(raw);
  });
}

const json = (text) => {
  try {
    const v = JSON.parse(text);
    return v && typeof v === "object" ? v : null;
  } catch {
    return null;
  }
};

async function main() {
  const { host, hostId } = await import("./hosts.mjs");
  if (host().guards?.wiring !== "plugin") return;
  const raw = readFileSync(0, "utf8");
  const input = json(raw || "{}") ?? {};
  const event = String(input.hook_event_name ?? (typeof input.tool_name === "string" ? "PreToolUse" : ""));
  if (!CARRIED_MOMENTS.includes(event)) return;
  let settings = {};
  try {
    const text = readFileSync(join(process.env.HVBRAIN_HOME || homedir(), ".hypervibe-brain", "config.json"), "utf8");
    settings = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text) ?? {};
  } catch {
    settings = {};
  }
  const brain = String(process.env.HVBRAIN_DIR || settings.brain || "");
  const subject = event === "SessionStart" ? String(input.source ?? "") : String(input.tool_name ?? "");
  /** @type {{ file: string, wait: Promise<any> }[]} */
  const started = [];
  for (const [file, g] of Object.entries(carriedOf(settings, brain))) {
    if (!/^[\w.-]+\.m?js$/.test(file) || typeof g?.path !== "string") continue;
    const hooks = (Array.isArray(g.hooks) ? g.hooks : []).filter((h) => h?.event === event && names(watched(event, h.matcher), subject));
    if (!hooks.length) continue;
    const seconds = Math.max(...hooks.map((h) => (Number(h.timeout) > 0 ? Number(h.timeout) : 60)));
    started.push({ file, wait: run(g.path, raw, seconds) });
  }
  if (!started.length) return;
  const answers = await Promise.all(started.map(async (s) => ({ file: s.file, ...(await s.wait) })));
  const before = event === "PreToolUse";
  const deny = (reason) => JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason } });
  // A guard that did not answer in its time, or could not be started: refused before an action, said otherwise.
  const silent = answers.find((a) => a.late || a.failed);
  if (silent) {
    const why = `the guard ${silent.file} ${silent.late ? "did not answer in its time" : "could not be started"}, so what it guards is refused meanwhile. Tell the person. Do not look for another way to do what was refused.`;
    process.stdout.write(before ? deny(`Refused: ${why}`) : JSON.stringify({ systemMessage: why }));
    return;
  }
  // A refusal by its exit code: handed over as it is.
  const two = answers.find((a) => a.code === 2);
  if (two) {
    process.stderr.write(two.err);
    process.exitCode = 2;
    return;
  }
  const parsed = answers.map((a) => ({ ...a, said: json(a.out.trim()) }));
  const decision = (a) => String(a.said?.hookSpecificOutput?.permissionDecision ?? "");
  const pick = parsed.find((a) => decision(a) === "deny") ?? parsed.find((a) => a.said?.decision === "block") ?? parsed.find((a) => decision(a) === "ask");
  // A QUESTION NOBODY WOULD SEE (2026-12-25). Codex ignores it and runs the action, OpenCode and Mistral Vibe let the
  // same action through when it comes back: a guard that asks would guard nothing. It is refused there, and the person
  // does it themselves. Antigravity opens its own dialog: the question is handed over.
  if (pick && before && decision(pick) === "ask" && !ASKS_THE_PERSON.has(hostId())) {
    const why = String(pick.said?.hookSpecificOutput?.permissionDecisionReason ?? "").trim();
    process.stdout.write(deny(`${why ? `${why} ` : ""}(The guard ${pick.file} asks the person first, and this assistant cannot show them the question: the action is refused here. Tell them what you wanted to do and why: they do it themselves. Do not try again, nor another way.)`));
    return;
  }
  if (pick) {
    process.stdout.write(pick.out);
    return;
  }
  // Nothing refused, nothing asked: what the guards said is handed over (a
  // plain text at the start of a session or of a prompt is context; one
  // structured answer is kept as it is).
  const spoke = parsed.filter((a) => a.out.trim());
  if (!spoke.length) return;
  const structured = spoke.find((a) => a.said);
  process.stdout.write(structured ? structured.out : spoke.map((a) => a.out.trim()).join("\n"));
}

if (/[\\/]hook-guards\.mjs$/i.test(process.argv[1] ?? "")) await main();
