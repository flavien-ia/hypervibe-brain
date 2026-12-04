#!/usr/bin/env node
// computers.mjs - One brain on several computers.
//
//   node scripts/computers.mjs state
//        this computer's name, whether it is the runner, whether it may sync,
//        and `known`: the other computers that wrote in this brain, with the
//        last day each did (what the start asks the person about when a brain
//        arrives on a computer: is that one still in use, and which one runs it)
//   node scripts/computers.mjs make-runner [--take-over] [--computer <name>]
//        this computer runs the brain (sources, vectors, directory, reviews,
//        cold copy): written in brain.json and committed, so that the
//        other computer knows (--take-over: when another computer was the
//        runner, a decision of the person's; --computer: another computer of
//        this brain runs it, named from `known`)
//   node scripts/computers.mjs allow-sync on|off
//        the person's agreement, ON THIS COMPUTER, that the brain commits and
//        pushes by itself (kept in ~/.hypervibe-brain/config.json, never in the brain)
//   node scripts/computers.mjs clone --url <repository> --dir <folder> [--switch]
//        on the second computer: the brain from GitHub, made the active brain here
//        (--switch: in place of another brain active here, adopt.mjs)
//
// One JSON line on stdout.

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { journalFiles } from "./journal.mjs";
import { BRAIN, HOME, PLUGIN_ROOT, computerName, hasBrain, readJsonFile, setUserConfig, userConfig } from "./lib.mjs";

const args = process.argv.slice(2);
const [command, a1] = args;
const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const out = (o) => console.log(JSON.stringify(o));
const fail = (error) => {
  out({ ok: false, error });
  process.exit(1);
};
const git = (a, cwd = BRAIN) => {
  const r = spawnSync("git", a, { cwd, encoding: "utf8", windowsHide: true, timeout: 300_000, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
  return { ok: r.status === 0, out: String(r.stdout ?? "").trim(), err: String(r.stderr ?? "").trim() };
};
const brainCfg = () => JSON.parse(readFileSync(join(BRAIN, "brain.json"), "utf8"));

/**
 * THE OTHER COMPUTERS THIS BRAIN KNOWS (2026-12-04): those that wrote in its
 * journal, those whose plugins it lists, those that have a file of their own
 * in its executive floor, and the one it says runs it. Each with the last day
 * the brain saw it write, when it can tell. Read from the brain alone: a
 * computer that receives it knows at once where it lived before.
 * @returns {{ name: string, lastSeen: string | null, runs: boolean }[]}
 */
function knownComputers(cfg) {
  const me = computerName();
  /** @type {Map<string, string | null>} */
  const seen = new Map();
  const note = (name, day) => {
    const n = String(name ?? "").trim().toLowerCase();
    if (!n || n === me) return;
    const d = /^\d{4}-\d{2}(-\d{2})?/.exec(String(day ?? ""))?.[0] ?? null;
    if (!seen.has(n) || (d && d > (seen.get(n) ?? ""))) seen.set(n, d ?? seen.get(n) ?? null);
  };
  try {
    for (const f of journalFiles()) {
      let last = f.month || null;
      try {
        const lines = readFileSync(f.file, "utf8").trimEnd().split("\n");
        last = JSON.parse(lines[lines.length - 1]).at?.slice(0, 10) ?? last;
      } catch {
        // a journal that cannot be read still names its computer
      }
      note(f.computer, last);
    }
  } catch {
    // no journal
  }
  for (const [name, list] of Object.entries(readJsonFile(join(BRAIN, "executive", "plugins.json"), null).value?.computers ?? {})) note(name, list?.at);
  try {
    for (const f of readdirSync(join(BRAIN, "executive", "computers"))) if (f.endsWith(".md")) note(f.slice(0, -3), null);
  } catch {
    // no file of a computer
  }
  if (cfg.runner) note(cfg.runner, null);
  const runs = String(cfg.runner ?? "").toLowerCase();
  return [...seen].map(([name, lastSeen]) => ({ name, lastSeen, runs: name === runs })).sort((a, b) => String(b.lastSeen ?? "").localeCompare(String(a.lastSeen ?? "")) || a.name.localeCompare(b.name));
}

if (command === "state") {
  const cfg = hasBrain() ? brainCfg() : {};
  out({
    ok: true,
    computer: computerName(),
    brain: hasBrain() ? BRAIN.replace(/\\/g, "/") : null,
    runner: cfg.runner ?? null,
    isRunner: !cfg.runner || String(cfg.runner).toLowerCase() === computerName(),
    syncAllowed: userConfig().sync === true,
    remote: hasBrain() ? git(["remote", "get-url", "origin"]).out || null : null,
    known: hasBrain() ? knownComputers(cfg) : [],
  });
} else if (command === "make-runner") {
  if (!hasBrain()) fail("no brain on this computer");
  if (!git(["remote", "get-url", "origin"]).ok) fail("the brain has no online copy yet: two computers meet on GitHub (/brain:add-backup first)");
  const file = join(BRAIN, "brain.json");
  const raw = brainCfg();
  // Another computer of this brain may be named: only one the brain knows (a name mistyped would leave the brain with nobody to run it).
  const other = opt("--computer") ? String(opt("--computer")).trim().toLowerCase() : null;
  if (other && other !== computerName() && !knownComputers(raw).some((k) => k.name === other)) fail(`this brain knows no computer "${other.slice(0, 80)}" (it knows: ${knownComputers(raw).map((k) => k.name).join(", ") || "none but this one"})`);
  const to = other ?? computerName();
  if (raw.runner && String(raw.runner).toLowerCase() !== to && !args.includes("--take-over")) fail(`the runner is ${raw.runner}: giving its place to another computer is a decision (repeat with --take-over, and remove its weekly review there)`);
  raw.runner = to;
  writeFileSync(file, `${JSON.stringify(raw, null, 2)}\n`, "utf8");
  const c = git(["commit", "-q", "--only", "-m", `runner: ${raw.runner}`, "--", "brain.json"]);
  out({ ok: true, runner: raw.runner, committed: c.ok || /nothing to commit/.test(c.out + c.err) });
} else if (command === "allow-sync") {
  if (!["on", "off"].includes(a1)) fail("allow-sync on|off");
  setUserConfig({ sync: a1 === "on" });
  out({ ok: true, computer: computerName(), syncAllowed: a1 === "on" });
} else if (command === "clone") {
  const url = opt("--url");
  const dir = opt("--dir") ? resolve(String(opt("--dir")).replace(/^~(?=[\\/]|$)/, HOME)) : null;
  if (!url || !dir) fail("--url and --dir are required");
  if (existsSync(dir) && readdirSync(dir).length) fail(`${dir} exists and is not empty`);
  const c = git(["clone", "-q", url, dir], process.cwd());
  if (!c.ok) fail(`the clone failed: ${c.err.split("\n")[0]}`);
  const a = spawnSync(process.execPath, [join(PLUGIN_ROOT, "scripts", "adopt.mjs"), "--dir", dir, ...(args.includes("--switch") ? ["--switch"] : [])], { encoding: "utf8", windowsHide: true });
  const adopted = JSON.parse(String(a.stdout).trim().split("\n").pop() || "{}");
  if (!adopted.ok) fail(adopted.error ?? "the brain could not be made active here");
  out({ ok: true, dir: dir.replace(/\\/g, "/"), name: adopted.name, runner: JSON.parse(readFileSync(join(dir, "brain.json"), "utf8")).runner ?? null, computer: computerName() });
} else {
  console.log("usage: computers.mjs state | make-runner [--take-over] [--computer <name>] | allow-sync on|off | clone --url <repository> --dir <folder>");
  process.exitCode = 2;
}
