#!/usr/bin/env node
// hub-juges.mjs - The checks of the zone "background program, sources and
// judges" (the audit of 0.8.2, corrected on 2026-11-21): one check for each
// correction that keeps a run, an item or an alert from being lost, and for
// the person's decision on the vault (the judges' token outside it, the keys
// of the sources in it, a closed vault a wait). A throwaway brain in the
// system's temporary folder, a fake home (HVBRAIN_HOME), nothing of the
// person's is touched, no AI is called (a stand-in program takes Claude's
// place, tests/faux-claude.mjs or one written here).
//
//   node tests/zones/hub-juges.mjs [--keep]

import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, truncateSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPTS = join(HERE, "..", "..", "scripts");
// The notice of the system, which the evening's launcher carries the text of (scripts/notify.mjs): handed to that text when the zone takes it as it is.
const { notify } = await import(pathToFileURL(join(SCRIPTS, "notify.mjs")).href);
const BASE = join(tmpdir(), `hvb-zone-hub-juges-${process.pid}`);
const BRAIN = join(BASE, "brain");
const HOME = join(BASE, "home");
const HB = join(HOME, ".hypervibe-brain");
mkdirSync(HB, { recursive: true });

const env = {
  ...process.env, HVBRAIN_HOME: HOME, HVBRAIN_DIR: "", HVBRAIN_VAULT: "off", HVBRAIN_NO_WINDOW: "1", HVBRAIN_NO_OPEN: "1", HVBRAIN_CLAUDE: "no-claude-for-the-zone", HVBRAIN_WHO: "",
  HVBRAIN_HUB_VAULT: "", HVBRAIN_JUDGE_BATCH: "", HVBRAIN_VAULT_OPEN_AT: "", CLAUDE_CODE_OAUTH_TOKEN: "", ANTHROPIC_API_KEY: "", OPENAI_API_KEY: "", EMBEDDINGS_API_KEY: "",
  BREVO_API_KEY: "", RESEND_API_KEY: "", GIT_CONFIG_NOSYSTEM: "1",
};
// Never the real home, never the real brain.
if (!env.HVBRAIN_HOME.startsWith(tmpdir()) || env.HVBRAIN_DIR !== "") {
  console.error("the zone's checks only run on a throwaway home");
  process.exit(2);
}

let failures = 0;
let total = 0;
const check = (name, cond, detail = "") => {
  total++;
  if (cond) console.log(`  ok    ${name}`);
  else {
    failures++;
    console.log(`  FAIL  ${name}${detail ? `\n        ${String(detail).slice(0, 900)}` : ""}`);
  }
};
const clean = (s) => String(s ?? "").split("\n").filter((l) => !/ExperimentalWarning|trace-warnings/.test(l)).join("\n").trim();
const run = (cmd, a, o = {}) => {
  const r = spawnSync(cmd, a, { cwd: o.cwd ?? BASE, env: { ...env, ...o.env }, input: o.input ?? "", encoding: "utf8", windowsHide: true, timeout: o.timeout ?? 180_000 });
  const err = clean(r.stderr);
  return { ok: r.status === 0, status: r.status, out: r.status === 0 ? r.stdout : `${r.stdout}${err}`, err };
};
const node = (script, a = [], o = {}) => run(process.execPath, [join(SCRIPTS, script), ...a], o);
const url = (name) => JSON.stringify(pathToFileURL(join(SCRIPTS, name)).href);
const mod = (code, a = [], o = {}) => run(process.execPath, ["--input-type=module", "-e", code, ...a], o);
// One JSON answer, on one line or spread over several (--json); the last line
// that is one when a program printed several.
const json = (s) => {
  const text = String(s);
  const i = text.search(/^[[{]/m);
  try {
    return JSON.parse(i >= 0 ? text.slice(i) : text);
  } catch {
    const lines = text.split("\n").filter((l) => /^[[{]/.test(l.trim()));
    return JSON.parse(lines.at(-1) ?? text);
  }
};
const fwd = (p) => String(p).replace(/\\/g, "/");
const read = (f) => readFileSync(f, "utf8");
const readJ = (f, d = null) => {
  try {
    return JSON.parse(read(f));
  } catch {
    return d;
  }
};
const SRC = (n) => join(BRAIN, "sources", n);
const QUEUE = join(HB, "queue.json");
const LOCK_EVENING = join(HB, "nightly.lock");
const HUB_LOCK = join(HB, "hub.lock");
const pileFile = (n) => join(HB, "judge", `${n}.json`);
const pile = (n) => readJ(pileFile(n), { items: [] }).items;
const state = (n) => readJ(join(SRC(n), "state.json"), {});
const define = (n, d) => {
  mkdirSync(SRC(n), { recursive: true });
  writeFileSync(join(SRC(n), "source.json"), `${JSON.stringify(d, null, 2)}\n`, "utf8");
  // A judge runs only once approved on this computer (trust.mjs, 2026-11-27):
  // the bench approves the judges it defines, as the person would.
  if (d.kind === "claude" && d.live === true && existsSync(join(SRC(n), "instructions.md"))) node("sources.mjs", ["trust", n]);
};
const patch = (n, extra) => define(n, { ...readJ(join(SRC(n), "source.json"), {}), ...extra });
const hub = (extra = {}) => {
  const o = node("hub.mjs", ["--once"], { env: extra });
  try {
    return json(o.out);
  } catch {
    return { crashed: o.out };
  }
};
const ran = (h, n) => (h.runs ?? []).filter((x) => x.name === n);
const hubLog = () => (existsSync(join(HB, "logs")) ? readdirSync(join(HB, "logs")).filter((n) => /^hub-/.test(n)).map((n) => read(join(HB, "logs", n))).join("") : "");
const eveningLog = () => (existsSync(join(HB, "logs")) ? readdirSync(join(HB, "logs")).filter((n) => /^nightly-/.test(n)).map((n) => read(join(HB, "logs", n))).join("") : "");
/** A process number that no program bears any more: one that has just ended. */
const deadPid = () => spawnSync(process.execPath, ["-e", ""], { windowsHide: true }).pid;
const FAUX = join(HERE, "..", "faux-claude.mjs");
const SCRIPT_PROGRAM = [
  'import { readFileSync } from "node:fs";',
  'for (const x of JSON.parse(readFileSync("data.json", "utf8"))) console.log(JSON.stringify(x));',
  "",
].join("\n");
/** A source of kind script, approved on this computer, that prints what data.json holds. */
const scriptSource = (n, items, extra = []) => {
  const r = node("sources.mjs", ["add", n, "--kind", "script", "--every", "day", "--type", "note", "--domains", "work", ...extra]);
  writeFileSync(join(SRC(n), "run.mjs"), SCRIPT_PROGRAM, "utf8");
  writeFileSync(join(SRC(n), "data.json"), JSON.stringify(items), "utf8");
  node("sources.mjs", ["trust", n]);
  return r;
};
/** A judge (kind "claude", "live": true), its instructions written. */
const judge = (n, extra = {}) => {
  mkdirSync(SRC(n), { recursive: true });
  writeFileSync(join(SRC(n), "instructions.md"), "Read each item, then say what you did.\n", "utf8");
  define(n, { name: n, kind: "claude", live: true, every: "week", gather: "0", hours: [0, 24], enabled: true, ...extra });
};
const toPile = (n, refs) => {
  for (const ref of refs) node("judge.mjs", ["add", "--source", n, "--ref", ref, "--title", `Item ${ref}`]);
};
const setState = (n, s) => writeFileSync(join(SRC(n), "state.json"), JSON.stringify(s), "utf8");
const ago = (hours) => new Date(Date.now() - hours * 3600_000).toISOString();

/** The piece of the launchers that looks for the plugin, taken from routines.mjs as it is. @param {string} text */
const findPluginOf = (text) => {
  const at = text.indexOf("const FIND_PLUGIN = `") + "const FIND_PLUGIN = `".length;
  return new Function(`return \`${text.slice(at, text.indexOf("`;", at))}\`;`)();
};

let r;
try {
  r = node("init.mjs", ["--dir", BRAIN, "--name", "T", "--domains", "work,writing", "--lang", "en", "--switch", "--no-git"]);
  if (!r.ok) throw new Error(`the throwaway brain could not be created: ${r.out}`);

  // --------------------------------------------------------- the evening's lock
  console.log("\nThe evening save and the hub (audit 1, 5)");
  {
    // The launcher the scheduler runs is written by routines.mjs from a text:
    // that text is taken as it is and given this fake home.
    const text = read(join(SCRIPTS, "routines.mjs"));
    const from = text.indexOf("const LAUNCHER_CODE = `") + "const LAUNCHER_CODE = `".length;
    const body = text.slice(from, text.indexOf("\n`;", from) + 1);
    const code = new Function("fwd", "HOME", "notify", "FIND_PLUGIN", `return \`${body}\`;`)(fwd, HOME, notify, findPluginOf(text));
    const launcher = join(HB, "nightly.mjs");
    writeFileSync(launcher, code, "utf8");
    r = run(process.execPath, ["--check", launcher]);
    check("the evening's launcher, as routines.mjs writes it, is a program that runs", r.ok, r.out);
    const evening = () => run(process.execPath, [launcher, "--force"], { timeout: 60_000 });
    writeFileSync(LOCK_EVENING, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }), "utf8");
    const held = read(LOCK_EVENING);
    r = evening();
    check("an evening already at work (its lock as one JSON object) stops a second one, which leaves that lock alone", r.ok && /another save is running/.test(eveningLog()) && read(LOCK_EVENING) === held, eveningLog().slice(-400));
    writeFileSync(LOCK_EVENING, String(process.pid), "utf8");
    rmSync(join(HB, "logs"), { recursive: true, force: true });
    r = evening();
    check("the bare number a launcher of before wrote stops it too", /another save is running/.test(eveningLog()) && read(LOCK_EVENING) === String(process.pid), eveningLog().slice(-400));
    writeFileSync(LOCK_EVENING, JSON.stringify({ pid: deadPid(), at: new Date().toISOString() }), "utf8");
    rmSync(join(HB, "logs"), { recursive: true, force: true });
    r = evening();
    // No plugin under this fake home: the evening stops right after its lock, and removes it.
    check("a lock left by an evening that is gone is taken, then removed by the one that took it", /plugin was not found/.test(eveningLog()) && !/another save is running/.test(eveningLog()) && !existsSync(LOCK_EVENING), eveningLog().slice(-400));

    writeFileSync(LOCK_EVENING, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }), "utf8");
    let h = hub();
    check("the hub starts nothing while the evening runs (its lock as one JSON object)", h.skipped === "the evening save is running", JSON.stringify(h));
    writeFileSync(LOCK_EVENING, String(process.pid), "utf8");
    h = hub();
    check("nor while an evening armed by an earlier version runs (a bare number)", h.skipped === "the evening save is running", JSON.stringify(h));
    rmSync(LOCK_EVENING, { force: true });
    h = hub();
    check("and the beat leaves no mark of its own behind it", !h.skipped && !existsSync(join(HB, "hub-beat.json")), JSON.stringify(h));
  }

  // ------------------------------------------------------------- the hub's lock
  console.log("\nOne hub at a time, and a lock that can be trusted (audit 8)");
  {
    const start = () => node("hub.mjs", [], { timeout: 30_000, env: { HVBRAIN_HUB_BEAT_MS: "3600000", HVBRAIN_HUB_VAULT: "unlocked" } });
    writeFileSync(HUB_LOCK, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }), "utf8");
    r = start();
    check("a hub of before that holds the lock (no pulse) stops a second one at once", r.ok && /already runs/.test(r.out), r.out);
    writeFileSync(HUB_LOCK, JSON.stringify({ pid: process.pid, at: new Date().toISOString(), pulse: true }), "utf8");
    r = start();
    check("a hub whose pulse beats stops a second one at once", r.ok && /already runs/.test(r.out), r.out);
    r = node("routines.mjs", ["hub", "state"]);
    check("its state says it runs", json(r.out).running === process.pid, r.out);
    const old = new Date(Date.now() - 10 * 60_000);
    utimesSync(HUB_LOCK, old, old);
    r = node("routines.mjs", ["hub", "state"]);
    check("a lock whose pulse stopped ten minutes ago names no running hub, whatever program bears its number now", json(r.out).running === null, r.out);
    // A hub started over that lock takes it, a pulse later (some forty seconds).
    const child = spawn(process.execPath, [join(SCRIPTS, "hub.mjs")], { cwd: BASE, env: { ...env, HVBRAIN_HUB_BEAT_MS: "3600000", HVBRAIN_HUB_VAULT: "unlocked" }, stdio: "ignore", windowsHide: true });
    let took = false;
    for (let i = 0; i < 90 && !took; i++) {
      await new Promise((res) => setTimeout(res, 1000));
      took = readJ(HUB_LOCK, {})?.pid === child.pid;
    }
    check("a hub started over such a lock takes it, instead of answering that a hub already runs", took, read(HUB_LOCK));
    try {
      child.kill();
    } catch {
      // gone already
    }
    await new Promise((res) => setTimeout(res, 1000));
    rmSync(HUB_LOCK, { force: true });
  }

  // ------------------------------------------------------------ the vault queue
  console.log("\nThe keys of the sources stay in the vault, a closed vault is a wait (decision of 2026-11-21, audit 12)");
  {
    r = node("sources.mjs", ["add", "x-bad", "--kind", "step", "--every", "day", "--needs", "TWO WORDS"]);
    check("--needs refuses what cannot be the name of a vault item", !r.ok && !existsSync(SRC("x-bad")), r.out);
    r = scriptSource("cle", [{ id: "c1", title: "What the key opened", body: "A note read with a key of the vault." }], ["--needs", "SOME_KEY,OTHER_KEY"]);
    check("add --needs writes the vault items in source.json", r.ok && JSON.stringify(readJ(join(SRC("cle"), "source.json")).needs) === JSON.stringify(["SOME_KEY", "OTHER_KEY"]), r.out);
    const started = new Date().toISOString();
    r = node("sources.mjs", ["run", "--due"], { env: { HVBRAIN_HUB_VAULT: "locked" } });
    const q = readJ(QUEUE, {});
    check(
      "the evening's run (--due) with the vault closed puts the source in the queue instead of running it: no error, no state written",
      r.ok && json(r.out).runs.some((x) => x.name === "cle" && x.waiting === "vault") && typeof q.cle?.at === "string" && !existsSync(join(SRC("cle"), "state.json")),
      `${r.out} ${JSON.stringify(q)}`,
    );
    r = node("letter.mjs", ["alert", "--since", started], { input: JSON.stringify({ failed: [], vaultLocked: true }) });
    check("and the evening's alert has nothing to say about it", r.ok && json(r.out).alert === false, r.out);
    r = node("status.mjs", ["--json"]);
    check("the status says which sources wait for the vault", r.ok && JSON.stringify(json(r.out).waitingForVault) === JSON.stringify(["cle"]), r.out.slice(-600));
    let h = hub({ HVBRAIN_HUB_VAULT: "locked" });
    check("the hub keeps it waiting while the vault stays closed", (h.waiting ?? []).includes("cle") && !ran(h, "cle").length && readJ(QUEUE, {}).cle?.at === q.cle.at, JSON.stringify(h));
    h = hub({ HVBRAIN_HUB_VAULT: "unresponsive" });
    check("nor does it run while the vault's tool does not answer: that is a wait too", (h.waiting ?? []).includes("cle") && !ran(h, "cle").length, JSON.stringify(h));
    r = node("sources.mjs", ["run", "cle"], { env: { HVBRAIN_HUB_VAULT: "unresponsive" } });
    check("a source run by name says that the vault does not answer, and stays in the queue", json(r.out).runs[0]?.waiting === "vault" && json(r.out).runs[0].unresponsive === true && Boolean(readJ(QUEUE, {}).cle), r.out);
    h = hub({ HVBRAIN_HUB_VAULT: "unlocked" });
    check("the vault open, the hub runs the source of the evening's rhythm at once, and the queue empties", ran(h, "cle").some((x) => x.ok) && !readJ(QUEUE, {}).cle && Boolean(state("cle").lastSuccess), JSON.stringify(h));

    // THE VAULT, OPEN, DOES NOT ANSWER THE SOURCE'S OWN PROGRAM (2026-12-28): a wait
    // too, tried again once in the background, and told only if that fails as well.
    // (The program writes in the vault's journal what the vault would have written.)
    const silent = (n, extra) => {
      scriptSource(n, [], extra);
      writeFileSync(join(SRC(n), "run.mjs"), [
        'import { appendFileSync, existsSync, mkdirSync } from "node:fs";',
        'import { join } from "node:path";',
        'const dir = join(process.env.HVBRAIN_HOME, ".hypervibe");',
        "mkdirSync(dir, { recursive: true });",
        'if (existsSync("silent")) appendFileSync(join(dir, "vault-journal.jsonl"), JSON.stringify({ at: new Date().toISOString(), cwd: process.cwd(), event: "verdict", verdict: "closed", why: "no-answer" }) + "\\n");',
        'if (existsSync("silent") || existsSync("broken")) { console.error("the key could not be read"); process.exit(1); }',
        "",
      ].join("\n"), "utf8");
      node("sources.mjs", ["trust", n]);
    };
    const open = { HVBRAIN_HUB_VAULT: "unlocked" };
    const early = () => {
      const all = readJ(QUEUE, {});
      for (const e of Object.values(all)) delete e.notBefore;
      writeFileSync(QUEUE, JSON.stringify(all), "utf8");
    };
    silent("muet", []);
    writeFileSync(join(SRC("muet"), "silent"), "", "utf8");
    const evening = new Date().toISOString();
    r = node("sources.mjs", ["run", "muet"], { env: open });
    check(
      "a source the open vault did not answer waits instead of failing, even when it does not declare its key",
      json(r.out).runs[0]?.waiting === "vault" && json(r.out).runs[0].unresponsive === true && readJ(QUEUE, {}).muet?.tried === true && Date.parse(readJ(QUEUE, {}).muet.notBefore) > Date.now() && !state("muet").lastError,
      r.out + read(QUEUE),
    );
    r = node("letter.mjs", ["alert", "--since", evening], { input: JSON.stringify({ failed: [] }) });
    check("the evening's alert says nothing of it", r.ok && json(r.out).alert === false, r.out);
    h = hub(open);
    check("the hub leaves the computer time to breathe before the second try", !ran(h, "muet").length && Boolean(readJ(QUEUE, {}).muet), JSON.stringify(h));
    early();
    rmSync(join(SRC("muet"), "silent"));
    h = hub(open);
    check("then runs it, and it is as if nothing had happened", ran(h, "muet").some((x) => x.ok) && !readJ(QUEUE, {}).muet && Boolean(state("muet").lastSuccess) && !/failed again/.test(hubLog()), JSON.stringify(h));

    writeFileSync(join(SRC("muet"), "silent"), "", "utf8");
    node("sources.mjs", ["run", "muet"], { env: open });
    early();
    h = hub(open);
    check(
      "a second try that fails is told: the error in its state, an alert, and no third try on its own",
      ran(h, "muet").some((x) => !x.ok) && !readJ(QUEUE, {}).muet && /could not be read/.test(state("muet").lastError ?? "") && /muet: failed again/.test(hubLog()) && /muet/.test(JSON.stringify(readJ(join(HB, "alert.json"), {}).problems ?? [])),
      JSON.stringify(h) + hubLog().slice(-500),
    );
    rmSync(join(SRC("muet"), "silent"));
    writeFileSync(join(SRC("muet"), "broken"), "", "utf8");
    r = node("sources.mjs", ["run", "muet"], { env: open });
    check("a source that fails while the vault answers is a failure at once, whatever the vault did before", json(r.out).runs[0]?.ok === false && !readJ(QUEUE, {}).muet, r.out);
    rmSync(SRC("muet"), { recursive: true, force: true });
    rmSync(join(HB, "alert.json"), { force: true });

    writeFileSync(QUEUE, JSON.stringify({ ghost: { at: new Date().toISOString() }, cle: { at: new Date().toISOString() } }), "utf8");
    node("sources.mjs", ["disable", "cle"]);
    h = hub({ HVBRAIN_HUB_VAULT: "unlocked" });
    check("a source that is gone or disabled does not stay in the queue (the hub)", Object.keys(readJ(QUEUE, { x: 1 })).length === 0, `${JSON.stringify(h)} ${read(QUEUE)}`);
    node("sources.mjs", ["enable", "cle"]);
    writeFileSync(QUEUE, JSON.stringify({ ghost: { at: new Date().toISOString() } }), "utf8");
    node("sources.mjs", ["run", "--due"], { env: { HVBRAIN_HUB_VAULT: "locked" } });
    check("nor for an evening without a hub (sources.mjs run --due)", !readJ(QUEUE, {}).ghost, read(QUEUE));
    writeFileSync(QUEUE, "{ a queue cut short", "utf8");
    mkdirSync(join(HB, "due"), { recursive: true });
    writeFileSync(join(HB, "due", "cle"), "{}", "utf8");
    hub({ HVBRAIN_HUB_VAULT: "locked" });
    check("a queue that cannot be read is never written over", read(QUEUE) === "{ a queue cut short", read(QUEUE));
    rmSync(QUEUE, { force: true });
    rmSync(join(HB, "due"), { recursive: true, force: true });

    // DUE IN THE EVENING after a success earlier the same day (a morning catch-up).
    const at = new Date(Date.now() - 60_000);
    const time = `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
    mod(`import { setUserConfig, userConfig } from ${url("lib.mjs")}; setUserConfig({ routines: { ...(userConfig().routines ?? {}), save: { time: ${JSON.stringify(time)} } } });`);
    const slot = new Date(at);
    slot.setSeconds(0, 0);
    setState("cle", { lastRun: new Date(slot.getTime() - 30_000).toISOString(), lastSuccess: new Date(slot.getTime() - 30_000).toISOString() });
    const due = () => json(node("sources.mjs", ["list", "--json"]).out).sources.find((s) => s.name === "cle")?.due;
    check("a source of the evening that succeeded before the evening's hour is due at the evening", due() === true);
    setState("cle", { lastRun: new Date(Date.now() - 5_000).toISOString(), lastSuccess: new Date(Date.now() - 5_000).toISOString() });
    check("and not again once it ran since that hour", due() === false);
  }

  // ------------------------------------------------------------ the judge's token
  console.log("\nThe judges' access to Claude lives outside the vault (decision of 2026-11-21)");
  {
    const tok = (a, o = {}) => node("judge-token.mjs", a, o);
    const T1 = `sk-ant-oat01-${"a".repeat(80)}`;
    const T2 = `sk-ant-oat01-${"b".repeat(80)}`;
    const tokenFile = join(HB, "judge-token.json");
    // A Hypervibe vault on this computer (a stand-in, in this fake home),
    // registered as the platform registers a plugin: a vault.mjs found
    // anywhere else is never taken for one (lib.mjs, 2026-11-27).
    const vaultDir = join(HOME, ".claude", "plugins", "faux-coffre", "scripts", "vault");
    mkdirSync(vaultDir, { recursive: true });
    writeFileSync(join(HOME, ".claude", "plugins", "installed_plugins.json"), JSON.stringify({ version: 2, plugins: { "hypervibe@bench": [{ installPath: join(HOME, ".claude", "plugins", "faux-coffre") }] } }), "utf8");
    writeFileSync(join(vaultDir, "vault.mjs"), [
      'import { existsSync, readFileSync } from "node:fs";',
      'import { dirname, join } from "node:path";',
      'import { fileURLToPath } from "node:url";',
      "const DIR = dirname(fileURLToPath(import.meta.url));",
      'const locked = () => existsSync(join(DIR, "locked"));',
      'const read = () => { try { return JSON.parse(readFileSync(join(DIR, "vault.json"), "utf8")); } catch { return {}; } };',
      "export function putItem() { throw new Error(\"nothing is written in this vault\"); }",
      'if (String(process.argv[1] ?? "").replaceAll("\\\\", "/").endsWith("/scripts/vault/vault.mjs")) {',
      "  const [cmd, item, field] = process.argv.slice(2);",
      '  if (cmd === "status") console.log(existsSync(join(DIR, "silent")) ? "unresponsive" : locked() ? "locked" : "unlocked");',
      '  else if (cmd === "get") { if (locked()) process.exit(2); const v = read()[item]?.[field]; if (!v) process.exit(4); console.log(v); }',
      "  else process.exit(1);",
      "}",
      "",
    ].join("\n"), "utf8");
    writeFileSync(join(vaultDir, "launch.mjs"), "process.exit(0);\n", "utf8");
    writeFileSync(join(vaultDir, "vault.json"), JSON.stringify({ CLAUDE_CODE: { oauth_token: T2 } }), "utf8");
    const withVault = { HVBRAIN_VAULT: "" };
    const lockVault = (on) => (on ? writeFileSync(join(vaultDir, "locked"), "", "utf8") : rmSync(join(vaultDir, "locked"), { force: true }));

    r = tok(["state"], { env: withVault });
    check("a token found only in the vault is still read", r.ok && json(r.out).found === "vault", r.out);
    r = tok(["keep-outside"], { env: withVault });
    check(
      "keep-outside copies the vault's token into the plugin's file, says where from and where to, and never shows it",
      r.ok && JSON.stringify(json(r.out)) === JSON.stringify({ ok: true, from: "vault", to: "file" }) && !r.out.includes(T2) && readJ(tokenFile)?.token === T2,
      r.out,
    );
    if (process.platform !== "win32") check("the file is for the person's account alone (mode 600)", (statSync(tokenFile).mode & 0o777) === 0o600, (statSync(tokenFile).mode & 0o777).toString(8));
    r = tok(["state"], { env: withVault });
    check("the file is read before the vault", json(r.out).found === "file", r.out);
    r = tok(["set"], { env: withVault, input: T1 });
    check("set writes the file, even with the vault open, and leaves the vault alone", r.ok && json(r.out).stored === "file" && readJ(tokenFile)?.token === T1 && readJ(join(vaultDir, "vault.json")).CLAUDE_CODE.oauth_token === T2, r.out);
    tok(["forget"], { env: withVault });
    lockVault(true);
    r = tok(["keep-outside"], { env: withVault });
    check("keep-outside with the vault locked says why, and copies nothing", !r.ok && json(r.out).why === "vault-locked" && !existsSync(tokenFile), r.out);
    // (Its tool does not answer: the vault is not said to be closed.)
    writeFileSync(join(vaultDir, "silent"), "", "utf8");
    r = tok(["state"], { env: withVault });
    const kept = tok(["keep-outside"], { env: withVault });
    check("a vault whose tool does not answer is not called locked, and nothing is copied", json(r.out).places.vault === "unresponsive" && json(r.out).found === null && !kept.ok && json(kept.out).why === "vault-unresponsive" && !existsSync(tokenFile), r.out + kept.out);
    rmSync(join(vaultDir, "silent"), { force: true });
    r = tok(["keep-outside"]);
    check("and without any vault, says that too", !r.ok && json(r.out).why === "no-vault", r.out);
    lockVault(false);
    rmSync(join(HOME, ".claude"), { recursive: true, force: true });

    // A judge whose token is outside the vault never waits for it.
    tok(["set"], { input: T1 });
    judge("lit", { needs: ["CLAUDE_CODE"] });
    toPile("lit", ["test:lit-1"]);
    const claude = { HVBRAIN_CLAUDE: FAUX, FAUX_CLAUDE_LOG: "", FAUX_CLAUDE_EXIT: "", FAUX_CLAUDE_ADD: "", FAUX_CLAUDE_TOKENS: "", FAUX_CLAUDE_PROMPT: "" };
    // What the person took out of the brain is told to the judge, in what changes at each pass.
    const domains = JSON.parse(readFileSync(join(BRAIN, "brain.json"), "utf8")).domains;
    const anyDomain = Array.isArray(domains) ? domains[0] : Object.keys(domains)[0];
    node("capture.mjs", ["--title", "A thought taken out", "--type", "note", "--domains", anyDomain, "--no-commit"], { input: "A thought the person did not want in the end." });
    node("reject.mjs", ["--note", "a-thought-taken-out"]);
    const heard = join(BASE, "lit-prompt.txt");
    let h = hub({ ...claude, FAUX_CLAUDE_PROMPT: heard, HVBRAIN_HUB_VAULT: "locked" });
    const message = existsSync(`${heard}.message`) ? readFileSync(`${heard}.message`, "utf8") : "";
    check("the judge is told what the person took out of the brain", /^- A thought taken out$/m.test(message) && /test:lit-1/.test(message), message.slice(0, 600));
    check("a judge whose token is in the plugin's file runs while the vault is locked", ran(h, "lit").some((x) => x.ok) && !(h.waiting ?? []).includes("lit") && pile("lit").length === 0, JSON.stringify(h));
    patch("lit", { needs: ["CLAUDE_CODE", "OTHER_KEY"] });
    toPile("lit", ["test:lit-2"]);
    h = hub({ ...claude, HVBRAIN_HUB_VAULT: "locked" });
    check("unless its source.json names other keys to take there: then it waits", (h.waiting ?? []).includes("lit") && !ran(h, "lit").length && pile("lit").length === 1, JSON.stringify(h));
    patch("lit", { needs: ["CLAUDE_CODE"] });
    tok(["forget"]);
    h = hub({ ...claude, HVBRAIN_HUB_VAULT: "locked" });
    check("a token kept only in the vault: the judge waits for the vault, as a source does", (h.waiting ?? []).includes("lit") && !ran(h, "lit").length, JSON.stringify(h));
    patch("lit", { paused: true });
    rmSync(QUEUE, { force: true });
  }

  // ---------------------------------------------------------------- the judges
  console.log("\nA judge's pass, its pile and its limits (audit 2, 3, 4, 6, 7, 11, 15)");
  {
    // A Claude that opens the first two items it is handed, then, with FAUX_CLAUDE_SLOW (a judge only gets the variables it needs, and the stand-in's own),
    // works on until the judge's time limit stops it.
    const slow = join(BASE, "slow-claude.mjs");
    const told = join(BASE, "slow-claude.jsonl");
    writeFileSync(slow, [
      'import { appendFileSync, readFileSync } from "node:fs";',
      `import { opened } from ${JSON.stringify(pathToFileURL(join(SCRIPTS, "readers", "opened.mjs")).href)};`,
      'const refs = readFileSync(0, "utf8").split("\\n").map((l) => /^\\d+\\. .*\\((.+)\\)$/.exec(l.trim())?.[1]).filter(Boolean);',
      `appendFileSync(${JSON.stringify(told)}, JSON.stringify({ items: refs.length }) + "\\n");`,
      "for (const ref of refs.slice(0, 2)) opened(ref);",
      'if (process.env.FAUX_CLAUDE_SLOW) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30000);',
      'console.log("Read them.");',
      "",
    ].join("\n"), "utf8");
    // (Fifteen seconds: three were not enough for a program to start on a busy computer.)
    judge("lent", { proof: true, batch: 4, timeoutMin: 0.25, allowedTools: ["Bash(node {plugin}/scripts/readers/conversation.mjs:*)"] });
    toPile("lent", ["s1", "s2", "s3", "s4"].map((s) => `claude://session/${s}#2026-11-20T10:00:00.000Z`));
    r = node("judge.mjs", ["run", "lent"], { env: { HVBRAIN_CLAUDE: slow, FAUX_CLAUDE_SLOW: "1" } });
    const left = pile("lent").map((i) => i.ref.slice(17, 19));
    const seen = Object.keys(readJ(join(SRC("lent"), "seen.json"), {}));
    check(
      "a pass stopped at its time limit still marks read what the trace proves read (the item opened last excepted)",
      json(r.out).ok === false && JSON.stringify(left) === JSON.stringify(["s2", "s3", "s4"]) && seen.length === 1 && seen[0].includes("s1"),
      `${r.out} ${JSON.stringify(left)} ${JSON.stringify(seen)}`,
    );
    check("and hands over half as many items the next time", state("lent").nextBatch === 2 && state("lent").failures === 1, JSON.stringify(state("lent")));
    r = node("judge.mjs", ["run", "lent"], { env: { HVBRAIN_CLAUDE: slow, FAUX_CLAUDE_SLOW: "" } });
    const passes = read(told).trim().split("\n").map((l) => JSON.parse(l).items);
    check("the next pass is handed two items, and the batch grows back once a pass ends well", json(r.out).ok === true && passes[1] === 2 && state("lent").nextBatch === undefined && state("lent").failures === 0, `${r.out} ${JSON.stringify(passes)} ${JSON.stringify(state("lent"))}`);

    node("sources.mjs", ["set", "lent", "dailyTokens", "1000000"]);
    mod(`import { logEvent } from ${url("journal.mjs")}; logEvent({ act: "run", who: "source:lent", ok: false, judged: 0, minutes: 30, tokensEstimated: 12345 });`);
    r = node("judge.mjs", ["state"]);
    check("the daily cap counts what a pass stopped before it could say it used (its estimate)", (json(r.out).live.find((j) => j.name === "lent")?.spentToday ?? 0) >= 12345, r.out.slice(0, 600));
    patch("lent", { paused: true });

    r = mod(`import { pruneSeen } from ${url("judge.mjs")}; const old = new Date(Date.now() - 90 * 86400000).toISOString(); console.log(JSON.stringify(Object.keys(pruneSeen({ "claude://session/a#2026-01-02": old, "claude://session/a#2025-12-01": old, "x://plain": old, "claude://session/b#2026-11-20": new Date().toISOString() })).sort()));`);
    check("what was judged long ago leaves seen.json, except the latest version of each conversation", r.ok && r.out.trim() === JSON.stringify(["claude://session/a#2026-01-02", "claude://session/b#2026-11-20"]), r.out);

    judge("vide");
    r = node("judge.mjs", ["now", "vide"]);
    check("a \"now\" asked on an empty pile is not kept", r.ok && json(r.out).now === false && !existsSync(join(HB, "judge", "vide.now")), r.out);
    judge("pause", { paused: true });
    toPile("pause", ["test:pause-1"]);
    writeFileSync(join(HB, "judge", "pause.now"), ago(2), "utf8");
    let h = hub({ HVBRAIN_CLAUDE: FAUX, FAUX_CLAUDE_LOG: "" });
    check("a \"now\" older than an hour no longer wakes a paused judge, and is dropped", !ran(h, "pause").length && !existsSync(join(HB, "judge", "pause.now")) && pile("pause").length === 1, JSON.stringify(h));

    judge("nuit", { hours: [22, 6] });
    r = node("judge.mjs", ["state"]);
    const nuit = json(r.out).live.find((j) => j.name === "nuit");
    check("hours across midnight, which a judge does not run with, are said in its state", JSON.stringify(nuit?.hoursIgnored) === "[22,6]" && JSON.stringify(nuit?.hours) === "[7,23]", JSON.stringify(nuit));

    writeFileSync(pileFile("vide"), "{ a pile cut short", "utf8");
    r = node("judge.mjs", ["add", "--source", "vide", "--ref", "test:x", "--title", "X"]);
    check("an item added to a pile that cannot be read is refused, and the pile is not written over", !r.ok && /cannot be read/.test(r.out) && read(pileFile("vide")) === "{ a pile cut short", r.out);
    mkdirSync(SRC("cassee"), { recursive: true });
    writeFileSync(join(SRC("cassee"), "source.json"), "{ a source cut short", "utf8");
    r = node("sources.mjs", ["pause", "cassee"]);
    check("a source.json that cannot be read is not replaced by the one field a command changes", !r.ok && read(join(SRC("cassee"), "source.json")) === "{ a source cut short", r.out);
    rmSync(SRC("cassee"), { recursive: true, force: true });
    rmSync(pileFile("vide"), { force: true });

    // An alert that could not leave is not an alert given.
    const brainJson = join(BRAIN, "brain.json");
    const keptBrain = read(brainJson);
    writeFileSync(brainJson, JSON.stringify({ ...JSON.parse(keptBrain), letter: { channel: "brevo", to: "person@example.invalid", from: "brain@example.invalid" } }, null, 2), "utf8");
    judge("panne");
    toPile("panne", ["test:panne-1"]);
    setState("panne", { lastRun: ago(2), lastError: "exit 1: the login expired", failures: 1, failingSince: ago(5) });
    const failing = { HVBRAIN_CLAUDE: FAUX, FAUX_CLAUDE_LOG: "", FAUX_CLAUDE_EXIT: "1", FAUX_CLAUDE_SAYS: "OAuth token has expired" };
    h = hub(failing);
    check("a judge's alert that could not leave (no key for its mail) is not noted as given", ran(h, "panne").length === 1 && state("panne").failures === 2 && !state("panne").alertedAt && /alert NOT sent/.test(hubLog()), `${JSON.stringify(h)} ${JSON.stringify(state("panne"))}`);
    writeFileSync(brainJson, keptBrain, "utf8");
    node("judge.mjs", ["now", "panne"]);
    h = hub(failing);
    check("the next failure tries again, and an alert kept on this computer by design is noted as given", state("panne").failures === 3 && Boolean(state("panne").alertedAt), `${JSON.stringify(h)} ${JSON.stringify(state("panne"))}`);
    check("the alert notes its cause, for the judges that fail later for the same one", state("panne").alertedCause === "token", JSON.stringify(state("panne")));

    // SAME CAUSE, ONE MAIL (2026-12-20). Two judges down for the plan's limit sent two mails, an hour apart.
    judge("panne2");
    toPile("panne2", ["test:panne2-1"]);
    setState("panne2", { lastRun: ago(2), lastError: "exit 1: OAuth token has expired", failures: 1, failingSince: ago(5) });
    h = hub(failing);
    check("a second judge down for the same cause the same day sends no mail of its own: it is covered by the first", state("panne2").failures === 2 && Boolean(state("panne2").alertedAt) && state("panne2").alertedWith === "panne" && /panne2: .*same cause as panne/.test(hubLog()), `${JSON.stringify(state("panne2"))} ${hubLog().split("\n").filter((l) => /panne2/.test(l)).join(" | ")}`);
    const kept2 = readJ(join(HB, "alert.json"), {});
    check("and the alert kept on this computer still names it, with the judge whose alert covers it", (kept2.judges ?? []).some((j) => j.judge === "panne2" && j.with === "panne"), JSON.stringify(kept2.judges));
    // A cause of its own (an error nobody has seen), the others paused: its own alert.
    patch("panne", { paused: true });
    patch("panne2", { paused: true });
    judge("autre");
    toPile("autre", ["test:autre-1"]);
    setState("autre", { lastRun: ago(2), lastError: "exit 1: something nobody has seen", failures: 1, failingSince: ago(5) });
    h = hub({ ...failing, FAUX_CLAUDE_SAYS: "something nobody has seen" });
    check("a judge down for a cause of its own (an error nobody has seen) still has its own alert", state("autre").failures === 2 && Boolean(state("autre").alertedAt) && state("autre").alertedCause === "other" && !state("autre").alertedWith, JSON.stringify(state("autre")));
    // Judges already down for the same cause when the alert leaves are named in it: one mail, every judge.
    r = node("letter.mjs", ["alert", "--dry"], { input: JSON.stringify({ judge: { name: "conversations", error: "exit 1: You've hit your weekly limit", failures: 2, waiting: 2, since: ago(1), with: [{ name: "jugement", waiting: 3 }] } }) });
    const both = json(r.out);
    check("one mail for two judges down for the same cause names both, in its subject and its text, with all that waits", r.ok && /conversations/.test(both.subject ?? "") && /jugement/.test(both.subject ?? "") && /jugement/.test(both.text ?? "") && /5 /.test(both.text ?? "") && /same cause|même cause/.test(both.text ?? ""), r.out.slice(0, 900));
    patch("autre", { paused: true });
  }

  // ------------------------------------------- git that fails, settings that break
  console.log("\nGit that fails, settings that cannot be read (the writes' corrector, 2026-11-21)");
  {
    writeFileSync(join(BRAIN, ".git"), "gitdir: a-folder-that-is-not-there\n", "utf8");
    r = node("status.mjs", ["--json"]);
    const st = json(r.out);
    check("the status tells git that fails from no git at all, and says why", r.ok && st.git === false && typeof st.gitError === "string" && st.gitError.length > 0, r.out.slice(0, 400));
    rmSync(join(BRAIN, ".git"), { force: true });
    r = node("status.mjs", ["--json"]);
    check("and without git at all, says no error", r.ok && json(r.out).git === false && !("gitError" in json(r.out)), r.out.slice(0, 300));

    const CONFIG = join(HB, "config.json");
    const kept = read(CONFIG);
    const broken = kept.replace(/\}\s*$/, ",\n}\n");
    const said = () => (hubLog().match(/cannot be read \(/g) ?? []).length;
    rmSync(join(HB, "logs"), { recursive: true, force: true });
    rmSync(join(HB, "alert.json"), { force: true });
    writeFileSync(CONFIG, broken, "utf8");
    let h = hub();
    const h2 = hub();
    const alert = readJ(join(HB, "alert.json"), {});
    check(
      "settings there and unreadable: the hub runs nothing, says it once in its log and keeps one alert, and does not stop",
      h.skipped === "the settings of this computer cannot be read" && h2.skipped === h.skipped && said() === 1 && alert.settings === true && read(CONFIG) === broken,
      `${JSON.stringify(h)} ${said()} ${JSON.stringify(alert)}`,
    );
    // A hub that knows its brain (it read it before the file broke) sends the alert by the letter.
    rmSync(join(HB, "settings-alert.json"), { force: true });
    rmSync(join(HB, "alert.json"), { force: true });
    h = hub({ HVBRAIN_DIR: BRAIN });
    const byLetter = readJ(join(HB, "alert.json"), {});
    check("a hub that knows its brain gives the alert by the letter's channel, in its own words", h.skipped === "the settings of this computer cannot be read" && byLetter.settings === true && /Settings of this computer/.test(JSON.stringify(byLetter.problems)) && /settings: alert kept on this computer only/.test(hubLog()), `${JSON.stringify(h)} ${JSON.stringify(byLetter)}`);
    const text = read(join(SCRIPTS, "routines.mjs"));
    const from = text.indexOf("const LAUNCHER_CODE = `") + "const LAUNCHER_CODE = `".length;
    const launcher = join(HB, "nightly.mjs");
    writeFileSync(launcher, new Function("fwd", "HOME", "notify", "FIND_PLUGIN", `return \`${text.slice(from, text.indexOf("\n`;", from) + 1)}\`;`)(fwd, HOME, notify, findPluginOf(text)), "utf8");
    const evening = () => run(process.execPath, [launcher, "--force"], { timeout: 60_000 });
    const a = evening();
    const b = evening();
    const lines = (eveningLog().match(/cannot be read/g) ?? []).length;
    check("the evening save says it once too, and the runs after it end quietly", a.ok && b.ok && lines === 1 && read(CONFIG) === broken, `${a.out} ${b.out} ${eveningLog().slice(-300)}`);
    writeFileSync(CONFIG, kept, "utf8");
    h = hub();
    check("the file repaired, the hub goes on and forgets what it said", !h.skipped && !existsSync(join(HB, "settings-alert.json")), JSON.stringify(h));
    evening();
    check("and the evening too", !existsSync(join(HB, "nightly-settings.json")) && /plugin was not found/.test(eveningLog()), eveningLog().slice(-300));
    rmSync(join(HB, "alert.json"), { force: true });
  }

  // ---------------------------------------------------- the skills' two commands
  console.log("\nTwo commands for the skills, and the catalogue (audit 14)");
  {
    r = node("sources.mjs", ["set", "lent", "proof", "off"]);
    check("set <judge> proof off takes the line out of source.json", r.ok && json(r.out).proof === false && !("proof" in readJ(join(SRC("lent"), "source.json"))), r.out);
    r = node("sources.mjs", ["set", "lent", "proof", "on"]);
    const d = readJ(join(SRC("lent"), "source.json"));
    check("set <judge> proof on writes \"proof\": true, and changes nothing else", r.ok && d.proof === true && d.batch === 4 && d.paused === true && d.dailyTokens === 1000000, JSON.stringify(d));
    r = node("sources.mjs", ["set", "lent", "proof", "maybe"]);
    check("anything but on or off is refused", !r.ok, r.out);
    r = node("sources.mjs", ["set", "cle", "proof", "on"]);
    check("and a source that is not a judge is refused", !r.ok && !("proof" in readJ(join(SRC("cle"), "source.json"))), r.out);

    scriptSource("agenda", [
      { kind: "entry", address: "agenda://event-1", title: "A first title", text: "The first line sent." },
      { kind: "entry", address: "agenda://event-1", title: "The title kept", text: "The second line sent, for the same address." },
    ]);
    r = node("sources.mjs", ["run", "agenda"]);
    const first = json(r.out).runs[0];
    r = node("sources.mjs", ["run", "agenda"]);
    const second = json(r.out).runs[0];
    check("a source that sends two lines for one address says it wrote once, then nothing while the file does not change", first.entries > 0 && second.entries === 0 && second.ok, `${JSON.stringify(first)} ${JSON.stringify(second)}`);

    // WHAT A SOURCE THAT CRASHED SAYS (2026-12-08): the line that names the error, never the end of the crash ("} | } | Node.js v24").
    const failing = (n, kind, program) => {
      node("sources.mjs", ["add", n, "--kind", kind, "--every", "day", ...(kind === "script" ? ["--type", "note", "--domains", "work"] : [])]);
      writeFileSync(join(SRC(n), "run.mjs"), program, "utf8");
      node("sources.mjs", ["trust", n]);
      const run = json(node("sources.mjs", ["run", n]).out)?.runs?.[0] ?? {};
      return { ...run, kept: readJ(join(SRC(n), "state.json")).lastError };
    };
    const network = 'throw new TypeError("fetch failed", { cause: Object.assign(new Error("getaddrinfo ENOTFOUND agenda.example.invalid"), { errno: -3008, code: "ENOTFOUND" }) });\n';
    const said = failing("reseau", "step", network);
    check("a program that crashed on the network says the error and its cause, not the braces that close the crash", said.ok === false && /^exit 1: TypeError: fetch failed \| \[cause\]: Error: getaddrinfo ENOTFOUND agenda\.example\.invalid$/.test(said.error) && said.kept === said.error, JSON.stringify(said));
    check("a source that writes notes says it the same way", /^exit 1: TypeError: fetch failed \| \[cause\]: Error: getaddrinfo ENOTFOUND/.test(failing("reseau-notes", "script", network).error ?? ""));
    // One that starts another program, which crashes, then says which: both are kept.
    const child = failing(
      "enfant",
      "step",
      'import { spawnSync } from "node:child_process";\nconst r = spawnSync(process.execPath, ["-e", "throw new Error(\'the token was refused\')"], { encoding: "utf8" });\nprocess.stderr.write(r.stderr);\nconsole.error("connector.mjs: exit 1");\nprocess.exit(1);\n',
    );
    check("when the crash is of a program it started, its error and what the source said after it are both kept", /^exit 1: Error: the token was refused \| connector\.mjs: exit 1$/.test(child.error ?? ""), JSON.stringify(child));
    const plain = failing("simple", "step", 'console.error("first line");\nconsole.error("The vault is locked.");\nconsole.error("Open it, then run this again.");\nconsole.error("(four lines in all)");\nprocess.exit(2);\n');
    check("a program that stops without crashing still says its last three lines", plain.error === "exit 2: The vault is locked. | Open it, then run this again. | (four lines in all)", JSON.stringify(plain));
  }

  console.log("\nThe conversations judge reads the person's conversations with every AI of this computer, each in its own format");
  {
    const { DatabaseSync } = await import("node:sqlite");
    const ago = (min) => new Date(Date.now() - min * 60_000).toISOString();
    const room = fwd(join(HOME, ".hypervibe-brain", "judge", "room"));
    // Codex: one file a session; what it adds itself as a message of the person is not theirs.
    const day = join(HOME, ".codex", "sessions", "2026", "12", "05");
    mkdirSync(day, { recursive: true });
    const codexFile = (id, source, cwd, turns) => {
      const lines = [{ timestamp: ago(200), type: "session_meta", payload: { id, cwd, source, originator: "codex" } }];
      lines.push({ timestamp: ago(199), type: "response_item", payload: { type: "message", role: "user", content: [{ type: "input_text", text: "# AGENTS.md instructions\nA rule of the person's own file." }] } });
      turns.forEach(([u, a], i) => {
        lines.push({ timestamp: ago(190 - i * 10), type: "event_msg", payload: { type: "item_completed", item: { type: "UserMessage", content: [{ type: "text", text: u }] } } });
        lines.push({ timestamp: ago(189 - i * 10), type: "event_msg", payload: { type: "item_completed", item: { type: "AgentMessage", content: [{ type: "Text", text: "A step on the way." }] } } });
        lines.push({ timestamp: ago(188 - i * 10), type: "event_msg", payload: { type: "item_completed", item: { type: "AgentMessage", content: [{ type: "Text", text: a }] } } });
      });
      writeFileSync(join(day, `rollout-2026-12-05T10-00-00-${id}.jsonl`), `${lines.map((l) => JSON.stringify(l)).join("\n")}\n`, "utf8");
    };
    const three = [["We keep the blue cover, because the printer said so.", "Noted: the blue cover."], ["And the price stays at twelve euros.", "Twelve euros."], ["Write it down for the book.", "Done."]];
    codexFile("aaaaaaaa-0000-0000-0000-000000000001", "cli", "C:/work/book", three);
    codexFile("aaaaaaaa-0000-0000-0000-000000000002", "exec", "C:/work/book", three);
    codexFile("aaaaaaaa-0000-0000-0000-000000000003", "cli", room, three);
    codexFile("aaaaaaaa-0000-0000-0000-000000000004", "cli", "C:/work/book", three.slice(0, 2));
    // OpenCode: one base, its sessions, their messages, the text parts of each.
    mkdirSync(join(HOME, ".local", "share", "opencode"), { recursive: true });
    const oc = new DatabaseSync(join(HOME, ".local", "share", "opencode", "opencode.db"));
    oc.exec("create table session (id text, parent_id text, directory text, title text, time_updated integer); create table message (id text, session_id text, time_created integer, data text); create table part (id text, message_id text, session_id text, time_created integer, data text);");
    const ocSession = (id, parent, dir, agent) => {
      oc.prepare("insert into session values (?, ?, ?, ?, ?)").run(id, parent, dir, "The garden plan", Date.now() - 100 * 60_000);
      three.forEach(([u, a], i) => {
        const t = Date.now() - (200 - i * 10) * 60_000;
        oc.prepare("insert into message values (?, ?, ?, ?)").run(`${id}-u${i}`, id, t, JSON.stringify({ role: "user", time: { created: t }, agent }));
        oc.prepare("insert into part values (?, ?, ?, ?, ?)").run(`${id}-pu${i}`, `${id}-u${i}`, id, t, JSON.stringify({ type: "text", text: u.replace("cover", "garden") }));
        oc.prepare("insert into message values (?, ?, ?, ?)").run(`${id}-a${i}`, id, t + 1, JSON.stringify({ role: "assistant", time: { created: t + 1 }, agent }));
        oc.prepare("insert into part values (?, ?, ?, ?, ?)").run(`${id}-pt${i}`, `${id}-a${i}`, id, t + 1, JSON.stringify({ type: "tool", tool: "read", state: { output: "a secret file's content" } }));
        oc.prepare("insert into part values (?, ?, ?, ?, ?)").run(`${id}-pa${i}`, `${id}-a${i}`, id, t + 2, JSON.stringify({ type: "text", text: a }));
      });
    };
    ocSession("ses_mine", null, "C:/work/garden", "build");
    ocSession("ses_child", "ses_mine", "C:/work/garden", "build");
    ocSession("ses_judge", null, "C:/elsewhere", "brain-judge");
    oc.close();
    // Antigravity: the base of its summaries, each side of a conversation with the step of each part.
    mkdirSync(join(HOME, ".gemini", "antigravity-cli"), { recursive: true });
    const ag = new DatabaseSync(join(HOME, ".gemini", "antigravity-cli", "conversation_summaries.db"));
    ag.exec("create table conversation_summaries (conversation_id text, title text, last_modified_time text, workspace_uris text, agent_name text, parent_conversation_id text, nesting_depth integer); create table conversations_fts_content (id integer, c0, c1, c2, c3, c4, c5, c6, c7, c8, c9, c10, c11, c12, c13, c14);");
    const agConv = (id, agent, depth) => {
      const when = new Date(Date.now() - 100 * 60_000).toISOString().replace("T", " ").replace("Z", "+00:00");
      ag.prepare("insert into conversation_summaries values (?, ?, ?, ?, ?, ?, ?)").run(id, "The trip to Lyon", when, JSON.stringify(["file:///C:/work/trip"]), agent, "", depth);
      const users = ["We take the train, never the plane.", "Book the hotel near the station.", "Façade rouge, à garder."];
      const answers = ["The train it is.", "Near the station.", "Gardée."];
      const body = (list) => list.join("");
      const offsets = (list, first) => {
        let at = 0;
        return JSON.stringify(list.map((t, i) => {
          const o = [first + i * 2, at];
          at += Buffer.byteLength(t, "utf8");
          return o;
        }));
      };
      ag.prepare("insert into conversations_fts_content (c0, c1, c8, c9, c13, c14) values (?, -1, '', '', '', '')").run(id);
      ag.prepare("insert into conversations_fts_content (c0, c1, c8, c9, c13, c14) values (?, 0, ?, ?, ?, ?)").run(id, offsets(users, 0), offsets(answers, 1), body(users), body(answers));
    };
    agConv("ag-mine", "", 0);
    agConv("ag-judge", "brain-judge-conversations", 0);
    agConv("ag-sub", "research", 1);
    ag.close();

    const conv = (...a) => node(join("readers", "conversation.mjs"), a, { env: { HVBRAIN_NOTES_CACHE: "off" } });
    let r = conv("--list", "--calm", "30");
    const list = json(r.out);
    const refs = list.map((c) => c.ref).sort();
    check("the list holds the person's own conversations with Codex, OpenCode and Antigravity", refs.join() === ["antigravity://session/ag-mine", "codex://session/aaaaaaaa-0000-0000-0000-000000000001", "opencode://session/ses_mine"].sort().join(), r.out.slice(0, 600));
    check("and leaves out a run with nobody in front of it, a judge's run or room, a sub-agent, and one with two messages of the person", !refs.some((x) => /0002|0003|0004|ses_child|ses_judge|ag-judge|ag-sub/.test(x)), JSON.stringify(refs));
    check("each says which AI it was held with, and the folder it was held in", list.every((c) => c.platform && c.cwd) && list.find((c) => c.ref.startsWith("opencode"))?.cwd === "C:/work/garden", JSON.stringify(list));
    r = conv(`codex://session/aaaaaaaa-0000-0000-0000-000000000001#${ago(170)}`, "--page", "1");
    check("a Codex conversation reads as the person's messages and the AI's last answer after each", /CONVERSATION WITH CODEX/.test(r.out) && /We keep the blue cover/.test(r.out) && /Noted: the blue cover/.test(r.out) && !/A step on the way/.test(r.out), r.out.slice(0, 800));
    check("without what Codex adds itself as a message of the person", !/AGENTS\.md instructions|A rule of the person's own file/.test(r.out), r.out.slice(0, 800));
    r = conv("opencode://session/ses_mine", "--page", "1");
    check("an OpenCode conversation reads the written parts, never a tool's output", /CONVERSATION WITH OPENCODE/.test(r.out) && /We keep the blue garden/.test(r.out) && /Twelve euros/.test(r.out) && !/secret file/.test(r.out), r.out.slice(0, 800));
    r = conv("antigravity://session/ag-mine", "--page", "1");
    const order = ["We take the train", "The train it is", "Book the hotel", "Near the station", "Façade rouge", "Gardée"].map((t) => r.out.indexOf(t));
    check("an Antigravity conversation reads both sides in their order, accents kept", /CONVERSATION WITH ANTIGRAVITY/.test(r.out) && order.every((p, i) => p > 0 && (i === 0 || p > order[i - 1])), r.out.slice(0, 800));
    r = conv("codex://session/not-there", "--page", "1");
    check("a conversation that is gone is said gone, and counts as read", /no longer exists on this computer/.test(r.out), r.out);
    // (2026-12-23) Codex keeps the outputs of its tools in the same file: gigabytes on a real computer.
    {
      const HOME8 = join(BASE, "maison-codex");
      const there = join(HOME8, ".codex", "sessions", "2026", "12", "15");
      mkdirSync(there, { recursive: true });
      const keptIn = join(HOME8, ".hypervibe-brain", "cache", "conversations-codex.json");
      const at8 = (...a) => node(join("readers", "conversation.mjs"), a, { env: { HVBRAIN_HOME: HOME8, HVBRAIN_NOTES_CACHE: "on" } });
      const meta = (id, source = "vscode") => ({ timestamp: ago(300), type: "session_meta", payload: { id, cwd: "C:/work/book", source } });
      const turn = (min, u, a) => [["UserMessage", u, min], ["AgentMessage", a, min - 1]].map(([type, text, m]) => ({ timestamp: ago(Number(m)), type: "event_msg", payload: { type: "item_completed", item: { type, content: [{ type: "text", text }] } } }));
      const written = (lines) => lines.map((l) => JSON.stringify(l)).join("\n");
      const mine = "bbbbbbbb-0000-0000-0000-000000000001";
      const file = join(there, `rollout-2026-12-15T10-00-00-${mine}.jsonl`);
      const listed = (...a) => {
        const out = at8("--list", "--calm", "30", ...a);
        return { all: json(out.out) ?? [], one: (json(out.out) ?? []).find((c) => c.id === mine), left: /left: (\d+)/.exec(out.err ?? out.all ?? "")?.[1] };
      };

      // A line longer than a piece of the reading, one that no text could hold, a last line without its end.
      writeFileSync(file, `${written([meta(mine), ...turn(290, "The first word, façade rouge.", "Noted."), { timestamp: ago(288), type: "response_item", payload: { type: "custom_tool_call_output", output: "x".repeat(9_000_000) } }, ...turn(280, "The second word.", "Noted too.")])}\n`, "utf8");
      truncateSync(file, 600 * 1024 * 1024);
      appendFileSync(file, `\n${written(turn(270, "The third word, after the great line.", "Third."))}`, "utf8");
      let l = listed();
      check("a Codex conversation is listed whatever the size of its file, beyond what one text can hold", l.one?.messages === 3 && l.one?.title === "The first word, façade rouge.", JSON.stringify(l).slice(0, 500));
      let t = at8(`codex://session/${mine}`, "--page", "1").out;
      check("and read whole, on both sides of its longest lines", /façade rouge/.test(t) && /The second word/.test(t) && /after the great line/.test(t) && /Third\./.test(t), t.slice(0, 600));
      check("what is kept of it says where its messages lie, never a word of them", existsSync(keptIn) && !/façade|second word|great line/.test(readFileSync(keptIn, "utf8")), existsSync(keptIn) ? readFileSync(keptIn, "utf8").slice(0, 400) : "no cache");

      // Written anew, then grown.
      writeFileSync(file, written([meta(mine), ...turn(260, "Another start.", "Yes."), ...turn(250, "And its middle.", "Yes."), ...turn(240, "And its end.", "Yes.")]), "utf8");
      l = listed();
      t = at8(`codex://session/${mine}`, "--page", "1").out;
      check("a file written anew is read from its start", l.one?.messages === 3 && l.one?.title === "Another start." && !/first word/.test(t) && /And its end/.test(t), JSON.stringify(l.one));
      const before = readJ(keptIn)?.files?.[file]?.to;
      appendFileSync(file, `\n${written(turn(230, "One more, said later.", "Heard."))}\n`, "utf8");
      l = listed();
      t = at8(`codex://session/${mine}`, "--since", ago(235), "--page", "1").out;
      check("one that grew goes on from where it stood", before > 0 && l.one?.messages === 4 && /One more, said later/.test(t) && !/And its end/.test(t), JSON.stringify([before, l.one, t.slice(0, 300)]));

      // The same session goes on in a second file.
      writeFileSync(join(there, `rollout-2026-12-17T10-00-00-${mine}_cccccccc-0000-0000-0000-000000000009.jsonl`), `${written([meta(mine), ...turn(220, "Said in the second file.", "Followed.")])}\n`, "utf8");
      l = listed();
      t = at8(`codex://session/${mine}`, "--page", "1").out;
      check("a session that goes on in a second file is one conversation, in its order", l.all.filter((c) => c.id === mine).length === 1 && l.one?.messages === 5 && t.indexOf("Another start") > 0 && t.indexOf("Said in the second file") > t.indexOf("One more, said later"), JSON.stringify(l.all));

      // A sub-agent's file: its own header, then its parent's.
      writeFileSync(join(there, "rollout-2026-12-16T10-00-00-dddddddd-0000-0000-0000-000000000002.jsonl"), `${written([meta("dddddddd-0000-0000-0000-000000000002", { subagent: { thread_spawn: { parent_thread_id: mine } } }), meta(mine), ...turn(200, "An order of the AI.", "a"), ...turn(190, "Another order.", "b"), ...turn(180, "A third order.", "c")])}\n`, "utf8");
      l = listed();
      check("a sub-agent's file, which carries its parent's header after its own, is not the person's conversation", l.all.length === 1 && l.one?.messages === 5, JSON.stringify(l.all));

      // Out of time: said, and taken up again at the next pass.
      rmSync(keptIn);
      l = listed("--budget", "0");
      const next = listed();
      check("out of time, the list ends all the same, says how many conversations are left, and has them at the next pass", l.all.length === 0 && Number(l.left) === 2 && next.one?.messages === 5 && next.left === undefined, JSON.stringify([l, next]));
      r = mod(`import { listFailure } from ${url("watch.mjs")}; console.log(JSON.stringify([listFailure({ status: null, stderr: "", error: { code: "ETIMEDOUT" } }), listFailure({ status: 1, stderr: "Error: the disk is full" }), listFailure({ status: 3, stderr: "" })]));`);
      const why = json(r.out) ?? [];
      check("when the list does not come, its alert says why: stopped by its time limit, or what the program said", /stopped after \d+ min/.test(why[0]) && why[1] === "Error: the disk is full" && /exit 3/.test(why[2]), r.out);
    }
    // The watch puts them on the judge's pile, under their own address, saying which AI.
    judge("conversations-ia");
    r = mod(`import { watchConversations } from ${url("watch.mjs")}; console.log(JSON.stringify(watchConversations({ judge: "conversations-ia", calm: 30 })));`, [], { env: { HVBRAIN_DIR: BRAIN, HVBRAIN_NOTES_CACHE: "off" } });
    const piled = pile("conversations-ia");
    r = mod(`import { sourceProblem } from ${url("lib.mjs")}; const cfg = { sourceSchemes: ["dropbox://", "claude://"] }; console.log(JSON.stringify([sourceProblem("codex://session/abc", cfg), sourceProblem("antigravity://session/abc", cfg), sourceProblem("codex://session/abc", { sourceSchemes: ["dropbox://"] })]));`);
    const sp = json(r.out);
    check("a brain that follows the conversations with Claude Code follows those with the other AI, and only that brain", sp[0] === null && sp[1] === null && typeof sp[2] === "string", r.out);
    check("the watch puts them on the judge's pile, each under its own address, its title naming the AI", piled.length === 3 && piled.some((i) => /^codex:\/\/session\/.+#/.test(i.ref) && /with Codex/.test(i.title)) && piled.some((i) => /^opencode:\/\//.test(i.ref) && /with OpenCode/.test(i.title)), JSON.stringify(piled).slice(0, 700));
  }

  console.log("\nWhat a conversation shows, and what cannot be read (2026-12-23)");
  {
    // (All of it an hour old: the list only takes what has been calm for half an hour.)
    const ago = (min) => new Date(Date.now() - (60 + min) * 60_000).toISOString();
    const HOME9 = join(BASE, "maison-lecture");
    const there = join(HOME9, ".claude", "projects", "C--work");
    mkdirSync(there, { recursive: true });
    const read9 = (...a) => node(join("readers", "conversation.mjs"), a, { env: { HVBRAIN_HOME: HOME9, HVBRAIN_NOTES_CACHE: "off" } });
    const said = (min, role, text, extra = {}) => ({ type: role, timestamp: ago(min), entrypoint: "cli", cwd: "C:/work", message: { role, content: role === "user" ? text : [{ type: "text", text }] }, ...extra });
    const sent = (min, prompt, extra = {}) => ({ type: "attachment", timestamp: ago(min), attachment: { type: "queued_command", commandMode: "prompt", origin: { kind: "human" }, prompt, ...extra } });
    const keep = (id, lines) => {
      const f = join(there, `${id}.jsonl`);
      writeFileSync(f, `${lines.map((l) => JSON.stringify(l)).join("\n")}\n`, "utf8");
      const when = new Date(Date.now() - 3 * 3600_000);
      utimesSync(f, when, when);
    };
    const question = "Which price for the workshop?";
    const answered = { type: "user", timestamp: ago(12), message: { role: "user", content: [{ type: "tool_result", tool_use_id: "t", content: "ok" }] }, toolUseResult: { questions: [{ question, options: [{ label: "90" }, { label: "120" }] }], answers: { [question]: "120, materials included" } } };
    const long = `The start of a long answer. ${"word ".repeat(3000)} 1) Do we keep the blue cover?`;
    keep("conv-a", [
      said(20, "user", "We prepare the workshop."), said(19, "assistant", "Here is a question."), answered, said(11, "assistant", "Noted."),
      sent(10, "Never a red cover."), sent(9.9, [{ type: "text", text: "Said in blocks." }]),
      sent(9.8, "A task is done.", { commandMode: "task-notification", origin: { kind: "task-notification" } }), sent(9.7, "Another session speaks.", { origin: { kind: "peer" } }), sent(9.6, "A reminder of the program.", { isMeta: true }),
      said(9, "assistant", long), said(8, "user", "1) yes"), said(7, "assistant", "Kept."),
    ]);
    let t = read9("claude://session/conv-a", "--page", "1").out;
    check("the person's answer to a question with choices is shown, with its question", t.includes(`(asked: ${question})`) && t.includes("120, materials included"), t.slice(0, 900));
    check("and so is what they sent while the AI was at work, whichever way it is written", /Never a red cover/.test(t) && /Said in blocks/.test(t), t.slice(0, 900));
    check("never the news of a task, another session's message or the program's own reminders", !/A task is done|Another session speaks|A reminder of the program/.test(t), t.slice(0, 900));
    check("a very long answer keeps its beginning and its end, where the questions are, and says what is left out", /The start of a long answer/.test(t) && /Do we keep the blue cover\?/.test(t) && /\[\.\.\. \d+ characters left out \.\.\.\]/.test(t), t.slice(0, 900));
    t = read9("claude://session/conv-a", "--since", ago(8.5), "--page", "1").out;
    check("taken up again, a conversation first shows what the next message answers, marked as already read", /already read/.test(t) && t.indexOf("Do we keep the blue cover?") > 0 && t.indexOf("Do we keep the blue cover?") < t.indexOf("1) yes") && !/We prepare the workshop/.test(t), t.slice(0, 900));
    keep("conv-b", [said(20, "user", "One."), said(19, "assistant", "a"), answered, said(11, "user", "Two."), said(10, "assistant", "b")]);
    const listed9 = (json(read9("--list", "--calm", "30").out) ?? []).map((c) => c.id);
    check("a choice is not a message of the person's own: two messages and an answer stay below the three it takes", listed9.includes("conv-a") && !listed9.includes("conv-b"), JSON.stringify(listed9));

    // Gone, or there and not readable: only the first counts as read.
    const trace = join(HOME9, ".hypervibe-brain", "judge", "lecteur.opened");
    const traced = (ref) => {
      rmSync(trace, { force: true });
      const o = node(join("readers", "conversation.mjs"), [ref, "--page", "1"], { env: { HVBRAIN_HOME: HOME9, HVBRAIN_NOTES_CACHE: "off", HVBRAIN_WHO: "ai:lecteur" } });
      return { out: o.out, counted: existsSync(trace) && read(trace).includes(ref) };
    };
    keep("conv-empty", [{ type: "ai-title", aiTitle: "Nothing in it" }]);
    mkdirSync(join(HOME9, ".local", "share", "opencode"), { recursive: true });
    writeFileSync(join(HOME9, ".local", "share", "opencode", "opencode.db"), "this is no database", "utf8");
    const gone = traced("claude://session/not-there");
    const empty = traced("claude://session/conv-empty");
    const shut = traced("opencode://session/ses_x");
    check("a conversation that is gone is said gone and counts as read", /no longer exists/.test(gone.out) && gone.counted, JSON.stringify(gone));
    check("one that is there and in which nothing can be read is said so, and does not count as read", /cannot be read for now/.test(empty.out) && !empty.counted, JSON.stringify(empty));
    check("nor does one whose base cannot be opened", /cannot be read for now/.test(shut.out) && !shut.counted, JSON.stringify(shut));
    r = read9("--list", "--calm", "30");
    check("the list goes on without it, and says that something could not be opened", (json(r.out) ?? []).some((c) => c.id === "conv-a") && /unreadable: 1/.test(r.err), r.out.slice(0, 300) + r.err);

    // Codex: a question it asks, with its choices, stays whatever it writes next.
    const codexHome = join(HOME9, ".codex", "sessions", "2026", "12", "20");
    mkdirSync(codexHome, { recursive: true });
    const item = (min, type, text, extra = {}) => ({ timestamp: ago(min), type: "event_msg", payload: { type: "item_completed", item: { type, content: [{ type: "text", text }], ...extra } } });
    writeFileSync(join(codexHome, "rollout-2026-12-20T10-00-00-eeeeeeee-0000-0000-0000-000000000001.jsonl"), `${[{ timestamp: ago(21), type: "session_meta", payload: { id: "eeeeeeee-0000-0000-0000-000000000001", cwd: "C:/work", source: "vscode" } }, item(20, "UserMessage", "Choose the paper."), item(19, "AgentMessage", "Which paper?", { questions: [{ title: "Which paper?", options: ["Cream", { label: "White" }] }] }), item(18, "AgentMessage", "I wait for your answer."), item(17, "UserMessage", "The first."), item(16, "AgentMessage", "Cream it is.")].map((l) => JSON.stringify(l)).join("\n")}\n`, "utf8");
    t = read9("codex://session/eeeeeeee-0000-0000-0000-000000000001", "--page", "1").out;
    check("a question Codex asks is shown with its choices, even when it writes again after it", /Which paper\?/.test(t) && /- Cream/.test(t) && /- White/.test(t) && /I wait for your answer/.test(t) && t.indexOf("- Cream") < t.indexOf("The first."), t.slice(0, 900));
  }

  console.log("\nA source that is read has its circle, always (2026-12-23)");
  {
    const BRAIN9 = join(BASE, "brain-cercles");
    // (With a home of its own: the zone's stays on its brain.)
    node("init.mjs", ["--dir", BRAIN9, "--name", "C", "--domains", "work,home", "--lang", "en", "--no-git"], { env: { HVBRAIN_HOME: join(BASE, "home-circles") } });
    const source = (n, d, seen) => {
      mkdirSync(join(BRAIN9, "sources", n), { recursive: true });
      writeFileSync(join(BRAIN9, "sources", n, "source.json"), JSON.stringify({ name: n, kind: "script", every: "day", ...d }), "utf8");
      if (seen) writeFileSync(join(BRAIN9, "sources", n, "seen.json"), JSON.stringify(Object.fromEntries(seen.map((s) => [s, "2026-12-20T00:00:00.000Z"]))), "utf8");
    };
    const ring = () => json(mod(`import { connectedTools, sourcesNotDrawn } from ${JSON.stringify(pathToFileURL(join(SCRIPTS, "..", "live", "tools.mjs")).href)}; const x = connectedTools(process.argv[1], { fresh: true }); console.log(JSON.stringify({ tools: x.tools.map((t) => ({ id: t.id, name: t.name, parent: t.parent ?? null, children: t.children ?? null })), by: Object.fromEntries(x.bySource), missing: sourcesNotDrawn(process.argv[1]) }));`, [BRAIN9], { env: { HVBRAIN_DIR: BRAIN9 } }).out);
    source("conversations", { kind: "claude", live: true, tools: [{ id: "claude-code" }] }, ["claude://session/a#1"]);
    let x = ring();
    check("conversations read with Claude Code alone: its circle, and none for an AI nobody uses", x.by.conversations?.join() === "claude-code" && !x.tools.some((t) => ["codex", "opencode", "antigravity"].includes(t.id)), JSON.stringify(x));
    source("conversations", { kind: "claude", live: true, tools: [{ id: "claude-code" }] }, ["claude://session/a#1", "codex://session/b#1"]);
    mkdirSync(join(HB, "judge"), { recursive: true });
    const waiting9 = join(HB, "judge", "conversations.json");
    const had = existsSync(waiting9) ? read(waiting9) : null;
    writeFileSync(waiting9, JSON.stringify({ items: [{ ref: "antigravity://session/c#1", title: "c" }] }), "utf8");
    x = ring();
    check("a conversation read with another AI, or waiting to be, brings the circle of that AI, tied to its source", ["codex", "antigravity", "claude-code"].every((i) => x.by.conversations?.includes(i) && x.tools.some((t) => t.id === i)) && !x.tools.some((t) => t.id === "opencode") && x.tools.find((t) => t.id === "codex")?.name === "Codex", JSON.stringify(x));
    if (had === null) rmSync(waiting9); else writeFileSync(waiting9, had, "utf8");
    source("alone", { description: "Works on the brain itself." });
    source("odd-tool", { tools: ["some-unknown_tool"] });
    source("empty-tools", { tools: [] });
    source("strange", { tools: "not a list" });
    source("off", { enabled: false });
    x = ring();
    check("a source with no tool works on the brain itself: it is not on the ring", ["alone", "empty-tools", "strange"].every((n) => !x.by[n]?.length) && !x.tools.some((t) => /^source-|inner-workings/.test(t.id)), JSON.stringify(x));
    check("a tool that is named and never described has a circle with its name", x.tools.some((t) => t.id === "some-unknown_tool" && t.name === "Some unknown tool"), JSON.stringify(x.tools));
    check("a source switched off has none", !x.by.off && !x.tools.some((t) => t.id === "source-off"), JSON.stringify(x.by));
    check("and no enabled source that reads a tool is ever missing, whatever it declares", Array.isArray(x.missing) && x.missing.length === 0 && ["conversations", "odd-tool"].every((n) => x.by[n]?.length), JSON.stringify([x.missing, x.by]));

    // WHERE EACH ONE SITS (2026-12-24): what feeds the brain, what it only finds again, or both.
    {
      const cfgFile = join(BRAIN9, "brain.json");
      const before = readFileSync(cfgFile, "utf8");
      const cfg9 = JSON.parse(before);
      cfg9.data = { ...cfg9.data, works: { adapter: "http", appearance: { id: "museum" } }, books: { adapter: "http", appearance: { id: "accounts" } }, press: { adapter: "http", appearance: { id: "press" } }, disk: { adapter: "files" } };
      writeFileSync(cfgFile, JSON.stringify(cfg9), "utf8");
      mkdirSync(join(BRAIN9, "catalogue"), { recursive: true });
      const listed = (n) => writeFileSync(join(BRAIN9, "catalogue", `${n}.jsonl`), '{"address":"works://1","title":"A"}\n', "utf8");
      source("works", { tools: [{ id: "museum", name: "Museum" }] }, []);
      listed("works");
      source("accounts", { tools: [{ id: "accounts", name: "Accounts" }], zones: ["billing"] }, []);
      listed("accounts");
      source("press", { tools: [{ id: "press", name: "Press" }] }, []);
      source("papers", { tools: ["folders"] }, []);
      const roles = () => json(mod(`import { connectedTools } from ${JSON.stringify(pathToFileURL(join(SCRIPTS, "..", "live", "tools.mjs")).href)}; console.log(JSON.stringify(Object.fromEntries(connectedTools(process.argv[1], { fresh: true }).tools.map((t) => [t.id, t.sector + ":" + t.roles.join("+")]))))`, [BRAIN9]).out);
      let r9 = roles();
      check("a tool whose source only fills the catalogue is among the data alone; one that keeps zones, or has brought nothing yet, stays in both", r9.museum === "base:base" && r9.accounts === "source:source+base" && r9.press === "source:source+base", JSON.stringify(r9));
      check("the folders the brain follows are among the sources alone, even when a file can be opened on demand", r9.folders === "source:source", JSON.stringify(r9));
      source("works", { tools: [{ id: "museum", name: "Museum" }] }, ["works://1"]);
      r9 = roles();
      check("with its first note, it is a source again", r9.museum === "source:source+base", JSON.stringify(r9));
      for (const n of ["works", "accounts", "press", "papers"]) rmSync(join(BRAIN9, "sources", n), { recursive: true, force: true });
      rmSync(join(BRAIN9, "catalogue"), { recursive: true, force: true });
      writeFileSync(cfgFile, before, "utf8");
    }

    // THE LOGO OF WHAT A SOURCE READS (logo.mjs, 2026-12-24). The libraries are a folder here: nothing goes online.
    const LOGOS = join(BASE, "logos");
    for (const [lib, n, svg] of [
      ["simple-icons", "readbook", '<svg fill="#12ab34" role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><title>ReadBook</title><path d="M0 0h24v24H0z"/></svg>'],
      ["lobe-icons", "thinker", '<svg fill="currentColor" fill-rule="evenodd" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><title>Thinker</title><path clip-rule="evenodd" d="M1 1h9v9H1z"></path><path d="M12 12h3v3h-3z"></path></svg>'],
      ["simple-icons", "trap", '<svg viewBox="0 0 24 24"><script>alert(1)</script><path d="M0 0h1"/></svg>'],
      ["simple-icons", "quote", '<svg viewBox="0 0 24 24"><path d="M0 0&quot; onload=1"/></svg>'],
    ]) {
      mkdirSync(join(LOGOS, lib), { recursive: true });
      writeFileSync(join(LOGOS, lib, `${n}.svg`), svg, "utf8");
    }
    const logo = (...a) => json(node("logo.mjs", a, { env: { HVBRAIN_DIR: BRAIN9, HVBRAIN_LOGOS_DIR: LOGOS } }).out);
    const logos = () => json(mod(`import { connectedTools } from ${JSON.stringify(pathToFileURL(join(SCRIPTS, "..", "live", "tools.mjs")).href)}; const x = connectedTools(process.argv[1], { fresh: true }); console.log(JSON.stringify({ logos: x.logos, tools: x.tools, families: x.families }));`, [BRAIN9], { env: { HVBRAIN_DIR: BRAIN9 } }).out);
    const toolsOf = (n) => readJ(join(BRAIN9, "sources", n, "source.json")).tools;
    let l = logos();
    check("the circle of another AI has its logo, not its initials", /^M/.test(l.logos.codex?.path ?? "") && l.logos.codex.evenodd === true, JSON.stringify(Object.keys(l.logos)));
    let o = logo("set", "alone", "--tool", "Read Book", "--role", "The books read.");
    l = logos();
    check(
      "a source that reads a service gets its logo by its name, with the colour of the brand, and its circle on the map",
      o.found && o.title === "ReadBook" && toolsOf("alone")[0].logo.hex === "12AB34" && l.logos["read-book"]?.path === "M0 0h24v24H0z" && l.tools.some((t) => t.id === "read-book" && t.name === "Read Book" && t.family === "other" && t.role === "The books read.") && l.families.other.name !== "other",
      JSON.stringify([o, toolsOf("alone"), l.families]),
    );
    o = logo("set", "empty-tools", "--tool", "Read Book");
    check("the same service read by a second source keeps one description and one logo", o.kept && o.describedBy === "alone" && toolsOf("empty-tools").join() === "read-book", JSON.stringify([o, toolsOf("empty-tools")]));
    o = logo("set", "odd-tool", "--tool", "Thinker", "--id", "some-unknown_tool");
    check("a tool that was only named is described in its place, and the second library is asked when the first has nothing", o.found && o.library === "lobe-icons" && toolsOf("odd-tool").length === 1 && toolsOf("odd-tool")[0].logo.path === "M1 1h9v9H1zM12 12h3v3h-3z" && toolsOf("odd-tool")[0].logo.evenodd === true, JSON.stringify([o, toolsOf("odd-tool")]));
    source("nowhere", { description: "Reads a service nobody knows." });
    o = logo("set", "nowhere", "--tool", "Unknown Service");
    const st = logo("state");
    check("no logo found: the service has its circle all the same, the answer says what to try, and the state lists it", o.ok && o.found === false && /--image/.test(o.next) && !toolsOf("nowhere")[0].logo && st.without.map((t) => t.tool).join() === "unknown-service" && !st.without.some((t) => t.tool === "codex"), JSON.stringify([o, st]));
    check("of what a library sends, only a plain outline is kept", logo("find", "Trap").found === false && logo("find", "Quote").found === false && logo("find", "ReadBook").found === true);
    const svg = join(BASE, "icon.svg");
    writeFileSync(svg, '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><path d="M0 0h1"/></svg>', "utf8");
    const bad = logo("set", "nowhere", "--tool", "Unknown Service", "--image", svg);
    writeFileSync(svg, '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://example.invalid/x.png"/></svg>', "utf8");
    const bad2 = logo("set", "nowhere", "--tool", "Unknown Service", "--image", svg);
    writeFileSync(svg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><defs><linearGradient id="g"/></defs><path fill="url(#g)" d="M0 0h1"/></svg>', "utf8");
    o = logo("set", "nowhere", "--tool", "Unknown Service", "--image", svg, "--round");
    l = logos();
    check("an image taken from the service's own site is copied beside the source and served; one that holds a script or an address is refused", !bad.ok && !bad2.ok && o.found && existsSync(join(BRAIN9, "sources", "nowhere", "logo-unknown-service.svg")) && l.logos["unknown-service"]?.image === "/api/logo?id=unknown-service" && l.logos["unknown-service"].round === true && fwd(l.logos["unknown-service"].file).endsWith("nowhere/logo-unknown-service.svg"), JSON.stringify([bad, bad2, o, l.logos["unknown-service"]]));
    o = json(node("sources.mjs", ["add", "my-reads", "--kind", "script", "--every", "day", "--type", "note", "--domains", "work", "--description", "What I read"], { env: { HVBRAIN_DIR: BRAIN9 } }).out);
    check("whoever adds a source is told to look for its logo", o.ok && /logo\.mjs set my-reads --tool/.test(o.logo ?? ""), JSON.stringify(o));
  }

  console.log("\nOn another AI platform, a judge runs with that platform's own program, and with no tool of it: only its own server");
  {
    const PLATFORM = join(HERE, "..", "faux-plateforme.mjs");
    const LOG = join(BASE, "faux-plateforme.json");
    const plugin = fwd(join(SCRIPTS, ".."));
    judge("ailleurs", { allowedTools: ["mcp__plugin_brain_brain__brain_search", "Bash(node {plugin}/scripts/fact.mjs:*)", "Bash(printf:*)"] });
    const tries = [
      { tool: "brain_search", arguments: { query: "anything" } },
      { tool: "judge_run", arguments: { program: `${plugin}/scripts/fact.mjs`, args: [] } },
      { tool: "judge_run", arguments: { program: `${plugin}/scripts/sync.mjs`, args: ["--quiet"] } },
      { tool: "judge_run", arguments: { program: "C:/Windows/System32/cmd.exe", args: ["/c", "echo hi"] } },
      { tool: "brain_get", arguments: { slug: "x" } },
    ];
    const on = (id, extra = {}) => ({ HVBRAIN_CLAUDE: "", HVBRAIN_HOST: id, HVBRAIN_JUDGE_PROGRAM: PLATFORM, HVBRAIN_FAUX_LOG: LOG, HVBRAIN_FAUX_RUN: JSON.stringify(tries), HVBRAIN_FAUX_FAIL: "", OPENAI_API_KEY: `sk-${"bench-never-handed-over"}`, ...extra });
    // How each platform is closed, as judge-host.mjs starts it.
    const closedAs = {
      codex: (seen) => ["--ignore-user-config", "--ephemeral", "read-only", "shell_tool", "unified_exec", "multi_agent", "plugins", "web_search='disabled'", "project_doc_max_bytes=0"].every((x) => seen.argv.includes(x)),
      opencode: (seen) => ["run", "--pure", "--agent", "brain-judge"].every((x) => seen.argv.includes(x)) && ["OPENCODE_CONFIG_CONTENT", "OPENCODE_DISABLE_PROJECT_CONFIG", "OPENCODE_DISABLE_CLAUDE_CODE", "XDG_CONFIG_HOME"].every((x) => seen.env.includes(x)),
      antigravity: (seen) => /^tools: \[\]$/m.test(seen.agentFile ?? "") && /^subagent: false$/m.test(seen.agentFile ?? "") && /Read each item/.test(seen.agentFile ?? "") && ["read_file(*)", "command(*)", "write_file(*)", "read_url(*)"].every((x) => seen.argv.join(" ").includes(x)),
    };
    for (const id of ["codex", "opencode", "antigravity"]) {
      rmSync(LOG, { force: true });
      toPile("ailleurs", [`test:${id}-a`, `test:${id}-b`]);
      const r = node("judge.mjs", ["run", "ailleurs"], { env: on(id) });
      const out = json(r.out);
      const seen = readJ(LOG, { argv: [], env: [] });
      check(`${id}: it runs without any token of Claude's, and the pass ends well`, out.ok === true && out.judged === 2 && pile("ailleurs").length === 0, r.out);
      check(`${id}: started closed, the person's own settings of that platform left out`, closedAs[id](seen), JSON.stringify({ argv: seen.argv, env: seen.env.filter((e) => /^(OPENCODE|XDG)/.test(e)) }).slice(0, 900));
      check(`${id}: the list of what awaits judging reaches it`, seen.prompt.includes(`test:${id}-a`) && seen.prompt.includes(`test:${id}-b`), seen.prompt.slice(0, 300));
      check(`${id}: in its empty room, and handed no key of the session that started it`, fwd(seen.cwd ?? "").endsWith("/.hypervibe-brain/judge/room") && !seen.env.includes("OPENAI_API_KEY"), `${seen.cwd} ${JSON.stringify(seen.env)}`);
      check(`${id}: its only tools are those its rules name, the brain's search and the programs it may run`, JSON.stringify(seen.tools) === JSON.stringify(["brain_search", "judge_run"]), JSON.stringify(seen.tools));
      const [search, fact, sync, cmd, get] = seen.answers ?? [];
      check(`${id}: a tool of the brain its rules name answers, and a program they name is run`, search && !/^refused/.test(search.text) && fact && !/^refused/.test(fact.text), JSON.stringify([search, fact]));
      check(`${id}: another program of the plugin, a program of the system and a tool its rules do not name are refused`, sync?.error === true && /not a program your instructions let you run/.test(sync.text) && cmd?.error === true && /^refused/.test(cmd.text) && get?.error === true && /^refused/.test(get.text), JSON.stringify([sync, cmd, get]));
      const ev = read(join(HB, "events.jsonl")).split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.act === "run" && e.who === "source:ailleurs").pop();
      check(`${id}: what it cost is counted as for Claude, its cache apart`, ev?.tokens?.in === 200 && ev.tokens.cacheRead === 1000 && ev.tokens.out === 34, JSON.stringify(ev));
      toPile("ailleurs", [`test:${id}-c`]);
      const f = node("judge.mjs", ["run", "ailleurs"], { env: on(id, { HVBRAIN_FAUX_FAIL: "1" }) });
      check(`${id}: a run the platform says failed is a failure, its words kept, and the item waits`, json(f.out).ok === false && /login of this platform has expired/.test(state("ailleurs").lastError ?? "") && pile("ailleurs").length === 1, f.out);
      node("judge.mjs", ["run", "ailleurs"], { env: on(id) });
    }
    // The model the person names for the judges on a platform, on this computer.
    let m = node("judge-host.mjs", ["model", "codex", "a-model-of-their-own"]);
    check("the person names the model of the judges on a platform, kept on this computer", json(m.out).ok === true && readJ(join(HB, "config.json"), {}).judgeModels?.codex === "a-model-of-their-own", m.out);
    rmSync(LOG, { force: true });
    toPile("ailleurs", ["test:model"]);
    node("judge.mjs", ["run", "ailleurs"], { env: on("codex") });
    const withModel = readJ(LOG, { argv: [] });
    check("and the platform is started with it", withModel.argv.join(" ").includes("-m a-model-of-their-own"), JSON.stringify(withModel.argv));
    m = node("judge-host.mjs", ["model", "codex", "bad name; rm"]);
    check("a model's name that is not one is refused, and nothing changes", json(m.out).ok === false && readJ(join(HB, "config.json"), {}).judgeModels?.codex === "a-model-of-their-own", m.out);
    m = node("judge-host.mjs", ["model", "codex"]);
    check("named with nothing, it goes back to the platform's own choice", json(m.out).ok === true && !readJ(join(HB, "config.json"), {}).judgeModels?.codex, m.out);
    check("there is no such model on Claude Code, where each judge names its own", json(node("judge-host.mjs", ["model", "claude", "x"]).out).ok === false);
    const system = read(join(HB, "judge", "ailleurs.system.md"));
    check("its instructions say what stands in place of the shell", /call the tool judge_run instead/.test(system) && /Read each item/.test(system), system.slice(0, 400));
    // A platform where closing a judge was not tried: the judge does not run, and says why.
    toPile("ailleurs", ["test:vibe"]);
    let r = node("judge.mjs", ["run", "ailleurs"], { env: on("vibe") });
    check("on a platform where closing a judge was not tried, it does not run, and it is said", json(r.out).ok === false && /not made to run in Mistral Vibe yet/.test(state("ailleurs").lastError ?? "") && pile("ailleurs").length === 1, r.out);
    r = node("judge-token.mjs", ["state"], { env: on("codex") });
    check("no token of Claude's is asked for there: the platform keeps its own login", json(r.out).found === "platform", r.out);
  }

  console.log("\nThe live view is started again when it is gone, and the hub starts again on request (2026-12-11)");
  {
    // The hub looks at the live view between two beats (hub.mjs, watchView): a launcher of the zone
    // stands for the view's own, and only notes that it was started.
    const launcher = join(HB, "zone-view-launcher.mjs");
    const marker = join(HB, "zone-view-started.txt");
    writeFileSync(launcher, `import { appendFileSync } from "node:fs";\nappendFileSync(${JSON.stringify(marker)}, "started\\n");\n`, "utf8");
    const code = `
      import { createServer } from "node:http";
      import { existsSync, readFileSync } from "node:fs";
      import { watchView } from ${url("hub.mjs")};
      const LAUNCHER = ${JSON.stringify(launcher)};
      const MARKER = ${JSON.stringify(marker)};
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const started = () => (existsSync(MARKER) ? readFileSync(MARKER, "utf8").split("\\n").filter(Boolean).length : 0);
      const port = await new Promise((res) => { const s = createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => res(port)); }); });
      const out = {};
      const memory = { down: 0, tries: 0 };
      const look = () => watchView(memory, { port, launcher: LAUNCHER, timeout: 500 });
      out.notWanted = await watchView(memory, { port, launcher: LAUNCHER + ".absent", timeout: 500 });
      out.first = await look();
      out.second = await look();
      await sleep(1500);
      out.startedOnce = started();
      const more = [];
      for (let i = 0; i < 8; i++) more.push(await look());
      await sleep(1500);
      out.more = more.join(",");
      out.startedInAll = started();
      const view = createServer((req, res) => res.end("brain-live\\n\\n{}")).listen(port, "127.0.0.1");
      await new Promise((r) => view.once("listening", r));
      out.up = await look();
      out.memory = memory;
      view.close();
      console.log(JSON.stringify(out));
      process.exit(0);
    `;
    const watched = mod(code, [], { timeout: 60_000 });
    let w = {};
    try { w = json(watched.out); } catch { w = {}; }
    check("a view the person does not start with their session is left alone", w.notWanted === "not-wanted", watched.out);
    check("a view that does not answer is waited for once (it may be starting itself again), then started", w.first === "waiting" && w.second === "started" && w.startedOnce === 1, watched.out);
    check("three tries, then silence: a view that cannot start is not started every minute", w.more === "waiting,started,waiting,started,waiting,given-up,given-up,given-up" && w.startedInAll === 3, watched.out);
    check("a view that answers again is left running, and the count starts anew", w.up === "up" && w.memory?.down === 0 && w.memory?.tries === 0, watched.out);

    // The hub starts again on request (routines.mjs hub restart): never one the person did not turn on.
    const config = join(HB, "config.json");
    const before = read(config);
    r = node("routines.mjs", ["hub", "restart", "--dry-run"]);
    check("a hub the person never turned on is not started by a restart: said, nothing done", json(r.out).ok === false && json(r.out).on === false && /not on/.test(json(r.out).error ?? ""), r.out);
    writeFileSync(config, JSON.stringify({ ...JSON.parse(before), routines: { ...(JSON.parse(before).routines ?? {}), hub: { task: "the zone's hub", on: new Date().toISOString() } } }), "utf8");
    r = node("routines.mjs", ["hub", "restart", "--dry-run"]);
    check("a hub that is on would be restarted (dry run: nothing is stopped, nothing is started)", json(r.out).ok === true && json(r.out).dryRun === true && !existsSync(join(HB, "hub-launch.mjs")), r.out);
    writeFileSync(config, before, "utf8");
  }

  console.log("\nWhat waits for the person's accord is said by a notice of the computer (2026-12-12)");
  {
    // The whole rule is one function without a clock or a screen (accord-notice.mjs, decide), and
    // the look that reads, decides and shows takes what it reads and how it shows as parameters:
    // nothing is ever shown on the screen of who runs the zone.
    const keptFile = join(HB, "zone-accord-notice.json");
    const pageFile = join(HB, "zone-accord-page.json");
    const code = `
      import { writeFileSync, existsSync, readFileSync } from "node:fs";
      import { decide, words, watchAccord, waitingNow, WAIT_MS, REMIND_MS, PAGE_MS } from ${url("accord-notice.mjs")};
      import { notify } from ${url("notify.mjs")};
      const KEPT = ${JSON.stringify(keptFile)};
      const PAGE = ${JSON.stringify(pageFile)};
      const MIN = 60_000;
      const T = Date.parse("2026-12-12T09:00:00Z");
      const out = {};
      // One thing, look after look.
      let k = null;
      const steps = [];
      for (const [at, waiting] of [[0, ["guard:a"]], [1, ["guard:a"]], [2, ["guard:a"]], [3, ["guard:a"]], [4, []], [5, ["guard:a"]], [6, ["guard:a"]], [7, ["guard:a"]]]) {
        const d = decide(k, waiting, T + at * MIN);
        k = d.kept;
        steps.push(d.say ? d.say.things.join("+") + (d.say.reminder ? "!" : "") : "-");
      }
      out.one = steps.join(" ");
      // What arrives together is said together; what is first seen at the very look of the notice waits for the next.
      k = null;
      const burst = [];
      for (const [at, waiting] of [[0, ["skill:a"]], [1, ["skill:a", "skill:b"]], [2, ["skill:a", "skill:b", "skill:c"]], [3, ["skill:a", "skill:b", "skill:c"]], [4, ["skill:a", "skill:b", "skill:c"]]]) {
        const d = decide(k, waiting, T + at * MIN);
        k = d.kept;
        burst.push(d.say ? d.say.things.join("+") : "-");
      }
      out.burst = burst.join(" ");
      // A file changed and put back within the minute is never said.
      k = decide(null, ["guard:a"], T).kept;
      out.putBack = decide(k, [], T + MIN).say === null && Object.keys(decide(k, [], T + MIN).kept.things).length === 0;
      // The accord page open: quiet, then said once the quiet time is over.
      k = decide(null, ["guard:a"], T).kept;
      const quiet = decide(k, ["guard:a"], T + 3 * MIN, { pageAt: T + 2 * MIN });
      out.pageQuiet = quiet.say === null;
      out.pageThen = decide(quiet.kept, ["guard:a"], T + 2 * MIN + PAGE_MS + MIN, { pageAt: T + 2 * MIN }).say?.things.join("+");
      // A reminder a day, at most.
      k = decide(decide(null, ["guard:a", "source:b"], T).kept, ["guard:a", "source:b"], T + WAIT_MS).kept;
      const day = decide(k, ["guard:a", "source:b"], T + WAIT_MS + REMIND_MS);
      out.reminder = [decide(k, ["guard:a", "source:b"], T + WAIT_MS + REMIND_MS - MIN).say === null, day.say?.reminder === true && day.say.things.length === 2, decide(day.kept, ["guard:a", "source:b"], T + WAIT_MS + REMIND_MS + MIN).say === null];
      // The words.
      out.frGuard = words("fr", [{ id: "guard:x", kind: "guard", name: "envoi-guard" }], { click: true });
      out.frSeveral = words("fr", [{ id: "a", kind: "skill", name: "a" }, { id: "b", kind: "source", name: "b" }, { id: "c", kind: "judge", name: "c" }], { reminder: true });
      out.enJudge = words("en", [{ id: "source:j", kind: "judge", name: "reader" + String.fromCharCode(7, 10) + "second line" }]);
      // The look itself, with what it reads and how it shows handed to it.
      const shown = [];
      const look = (at, things) => watchAccord({ now: T + at * MIN, read: async () => things, say: (title, text, o) => shown.push({ title, text, open: o?.open ?? null }), lang: "fr", kept: KEPT, page: PAGE, open: () => "C:/somewhere/open.vbs" });
      const guard = [{ id: "guard:envoi-guard.mjs", kind: "guard", name: "envoi-guard" }];
      const looks = [];
      for (const at of [0, 1, 2, 3]) looks.push((await look(at, guard)).said);
      out.looks = looks.join();
      out.shown = shown;
      out.keptOnDisk = JSON.parse(readFileSync(KEPT, "utf8"));
      writeFileSync(PAGE, JSON.stringify({ at: new Date(T + 10 * MIN).toISOString() }));
      const other = [...guard, { id: "skill:essai", kind: "skill", name: "essai" }];
      out.quietLooks = [(await look(10, other)).said, (await look(13, other)).said].join();
      out.afterPage = (await look(10 + PAGE_MS / MIN + 1, other)).things;
      // Nothing on the screen of who runs the zone, and what really waits here reads as things.
      out.silent = notify("Zone", "Nothing is shown.") === false;
      const real = await waitingNow();
      out.real = Array.isArray(real) && real.every((t) => typeof t.id === "string" && typeof t.kind === "string" && typeof t.name === "string");
      console.log(JSON.stringify(out));
      process.exit(0);
    `;
    const noticed = mod(code, [], { timeout: 60_000 });
    let n = {};
    try { n = json(noticed.out); } catch { n = {}; }
    check("a thing that waits is said once, after two minutes, and again only if it was settled and waits anew", n.one === "- - guard:a - - - - guard:a", noticed.out);
    check("what arrives together is said together, and what was first seen at that very look waits for the next", n.burst === "- - skill:a+skill:b - skill:c", noticed.out);
    check("a file changed and put back within the minute is never said, and is forgotten", n.putBack === true, noticed.out);
    check("while the accord page is open the notices keep quiet, and what still waits is said afterwards", n.pageQuiet === true && n.pageThen === "guard:a", noticed.out);
    check("what still waits is recalled a day later, once, and not the minute after", JSON.stringify(n.reminder) === "[true,true,true]", noticed.out);
    check("the words are the person's: what waits, what it costs meanwhile, what to do, in their language", /^Le garde-fou envoi-guard attend ton accord/.test(n.frGuard?.text ?? "") && /sa nouvelle version ne tourne pas/.test(n.frGuard.text) && /Clique ici pour voir et autoriser\.$/.test(n.frGuard.text) && n.frGuard.title === "Ton brain attend ton accord" && /^Rappel : 3 éléments attendent ton accord/.test(n.frSeveral?.text ?? "") && /Ouvre ton brain pour voir et autoriser\.$/.test(n.frSeveral.text) && /^The judge reader second line waits for your accord/.test(n.enJudge?.text ?? ""), JSON.stringify([n.frGuard, n.frSeveral, n.enJudge]));
    check("a notice is short, on one line, and carries no long dash", [n.frGuard, n.frSeveral, n.enJudge].every((w) => w && w.text.length < 200 && ![10, 0x2013, 0x2014].some((c) => (w.title + w.text).includes(String.fromCodePoint(c)))), JSON.stringify([n.frGuard, n.frSeveral, n.enJudge]));
    check("the look reads, decides, keeps what it said, then shows: one notice in four looks, with what a click opens", n.looks === "false,false,true,false" && n.shown?.length === 2 && n.shown[0].open === "C:/somewhere/open.vbs" && /envoi-guard/.test(n.shown[0].text) && Number.isFinite(n.keptOnDisk?.things?.["guard:envoi-guard.mjs"]?.said), noticed.out);
    check("the look keeps quiet while the accord page is noted open, then says what arrived meanwhile", n.quietLooks === "false,false" && JSON.stringify(n.afterPage) === '["skill:essai"]' && /La skill essai attend ton accord/.test(n.shown?.[1]?.text ?? ""), noticed.out);
    check("nothing is shown on the screen of who runs the checks, and what really waits here reads as things", n.silent === true && n.real === true, noticed.out);

    // HOW IT SPEAKS: a window of the brain's own, which the system's "do not disturb" does not silence; the
    // system's notice only where the window cannot be shown. No setting changes it (2026-12-24).
    const channelKept = join(HB, "zone-accord-channel");
    // A choice made in the settings of before (2026-12-12 to 2026-12-24) no longer changes anything.
    const config = join(HB, "config.json");
    const before = read(config);
    writeFileSync(config, JSON.stringify({ ...JSON.parse(before), accordNotice: "off" }), "utf8");
    const chan = mod(`
      import { watchAccord } from ${url("accord-notice.mjs")};
      import { openWindow, canShow } from ${url("accord-window.mjs")};
      const T = Date.parse("2026-12-12T09:00:00Z");
      const MIN = 60_000;
      const guard = [{ id: "guard:g.mjs", kind: "guard", name: "g" }];
      const run = async (windowWorks) => {
        const seen = { window: [], system: [], closed: 0 };
        const kept = ${JSON.stringify(channelKept)} + "-" + windowWorks + ".json";
        const o = { read: async () => guard, lang: "fr", kept, page: kept + ".page", window: (w) => { seen.window.push(w); return windowWorks; }, say: (title, text) => seen.system.push({ title, text }), close: () => { seen.closed += 1; return false; }, open: () => undefined };
        await watchAccord({ ...o, now: T });
        const r = await watchAccord({ ...o, now: T + 2 * MIN });
        const closedBefore = seen.closed;
        await watchAccord({ ...o, now: T + 3 * MIN, read: async () => [] });
        return { by: r.by ?? null, said: r.said, seen, closedBefore };
      };
      console.log(JSON.stringify({
        window: await run(true), fallback: await run(false),
        silent: canShow() === false && openWindow({ title: "t", text: "x", yes: "y", later: "l" }) === false,
      }));
      process.exit(0);
    `);
    writeFileSync(config, before, "utf8");
    let c = {};
    try { c = json(chan.out); } catch { c = {}; }
    const win = c.window?.seen?.window?.[0];
    check("the brain says it in a window of its own: the words, two buttons, and no line telling where to click", c.window?.by === "window" && c.window.seen.system.length === 0 && win?.title === "Ton brain attend ton accord" && /^Le garde-fou g attend ton accord/.test(win.text) && !/Clique|Ouvre ton brain/.test(win.text) && win.yes === "Voir et autoriser" && win.later === "Plus tard", chan.out);
    check("where the window cannot be shown, the system's notice says it, with what to do", c.fallback?.by === "system" && c.fallback.seen.window.length === 1 && /Ouvre ton brain pour voir et autoriser\.$/.test(c.fallback.seen.system[0]?.text ?? ""), chan.out);
    check("once nothing waits any more, a window still open is closed", c.window?.closedBefore === 0 && c.window.seen.closed === 1, chan.out);
    check("the window too shows nothing on the screen of who runs the checks", c.silent === true, chan.out);
    {
      // The window is drawn into an image instead of being shown (Windows): what it looks like can be read without a screen.
      const png = join(HB, "zone-accord-window.png");
      r = node("accord-window.mjs", ["shot", png], { env: { HVBRAIN_ACCORD_WINDOW: JSON.stringify({ title: "Ton brain attend ton accord", text: "Le garde-fou g attend ton accord : d’ici là, ce qu’il garde est refusé.", yes: "Voir et autoriser", later: "Plus tard" }) }, timeout: 180_000 });
      if (process.platform === "win32") check("on Windows the window draws: its words and its two buttons fit in a small frame", json(r.out).ok === true && /^\d{3,4}x\d{2,4}$/.test(json(r.out).size ?? "") && existsSync(png) && statSync(png).size > 2000, r.out);
      else check("elsewhere than on Windows the window is not drawn into an image, and says so", json(r.out).ok === false && /only drawn/.test(json(r.out).error ?? ""), r.out);
    }
    const hubText = read(join(SCRIPTS, "hub.mjs"));
    check("the hub looks at what waits between two beats, and a look that fails never stops it", /watchAccord\(\)/.test(hubText) && /setInterval\(\(\) => \{\s*watchAccord\(\)[\s\S]{0,700}\.catch\(/.test(hubText));
    check("the accord page says that it is open: by the plugin's command that opens it, and by the view when the page asks what waits", /notePage\(\);/.test(read(join(SCRIPTS, "live.mjs"))) && /accord-page\.json/.test(read(join(SCRIPTS, "..", "live", "server.mjs"))));
  }
} catch (e) {
  failures++;
  console.log(`  FAIL  the checks stopped: ${e.stack ?? e}`);
} finally {
  if (!process.argv.includes("--keep")) {
    try {
      rmSync(BASE, { recursive: true, force: true });
    } catch {
      // a file still held for an instant on Windows: the system's temporary folder empties itself
    }
  }
}

console.log(`\n${total - failures} ok, ${failures} FAIL (of ${total})${process.argv.includes("--keep") ? `, kept in ${BASE}` : ""}\n`);
process.exit(failures ? 1 : 0);
