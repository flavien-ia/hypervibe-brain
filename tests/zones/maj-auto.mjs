// tests/zones/maj-auto.mjs - the updates that install themselves (2026-12-24, scripts/auto-update.mjs),
// on a throwaway home, with a copy of the plugin where the Claude app keeps an archive the person
// added. The update script is a stand-in that writes down what it is asked and does the swap in one
// line: the real one, its signature and its swap are checked by tests/banc-update.mjs. Here:
//   - the hook of a new conversation, that never waits;
//   - what is installed, and what is only said, by the person's choice and by the place of the copy;
//   - a version nobody signed, never installed;
//   - what goes with an update (scripts/after-update.mjs): only what the person has;
//   - the lock of the plugin lets the skill write down their choice.
//
//   node tests/zones/maj-auto.mjs

import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = join(tmpdir(), `hvb-maj-auto-${process.pid}`);
rmSync(BASE, { recursive: true, force: true });

let failures = 0;
let total = 0;
const check = (name, cond, detail = "") => {
  total++;
  if (cond) console.log(`  ok    ${name}`);
  else {
    failures++;
    console.log(`  FAIL  ${name}${detail ? `\n        ${String(detail).slice(0, 700)}` : ""}`);
  }
};
const readJ = (p) => {
  try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; }
};
const write = (p, text) => {
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, text, "utf8");
};
const OLD = "0.28.0";
const NEW = "0.29.0";

// The stand-in: what it answers is in answers.json, what it was asked goes to asked.txt.
const UPDATER = `import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const H = process.env.HVBRAIN_HOME, verb = process.argv[2];
appendFileSync(join(H, "asked.txt"), process.argv.slice(2).join(" ") + "\\n");
const a = JSON.parse(readFileSync(join(H, "answers.json"), "utf8"))[verb];
if (a?.wait) await new Promise((r) => setTimeout(r, a.wait));
if (verb === "install" && a.ok) writeFileSync(join(import.meta.dirname, "..", ".claude-plugin", "plugin.json"), JSON.stringify({ name: "brain", version: "${NEW}" }));
console.log(JSON.stringify(a));
`;
const GOOD = {
  check: { ok: true, publishedVersion: NEW },
  download: { ok: true, file: "x.zip", sha256: "ab", signatureVerified: true },
  install: { ok: true, version: NEW, oldVersion: OLD },
};
const APP = ["AppData", "Local", "Claude-Data", "claude_x", "rpm", "a859f234", "c851960e", "plugin_01UVkjmZuD76Yg1jejTikWSY"];
const APP_MAC = ["Library", "Application Support", "Claude", "local-agent-mode-sessions", "a859f234", "c851960e", "rpm", "plugin_01UVkjmZuD76Yg1jejTikWSY"];
let n = 0;
/** A throwaway computer, the plugin at `place` in its home. */
function computer(place, answers = GOOD) {
  const home = join(BASE, `Hélène O'Test ${(n += 1)}`);
  const dir = join(home, ...place);
  for (const f of ["auto-update.mjs", "auto-update.json"]) {
    mkdirSync(join(dir, "scripts"), { recursive: true });
    cpSync(join(PLUGIN, "scripts", f), join(dir, "scripts", f));
  }
  write(join(dir, ".claude-plugin", "plugin.json"), JSON.stringify({ name: "brain", version: OLD }));
  write(join(dir, "scripts", "update.mjs"), UPDATER);
  write(join(dir, "scripts", "after-update.mjs"), 'console.log(JSON.stringify({ ok: true, follow: true }));\n');
  write(join(home, "answers.json"), JSON.stringify(answers));
  const env = { ...process.env, HVBRAIN_HOME: home };
  delete env.CLAUDE_CODE_ENTRYPOINT;
  delete env.CLAUDE_CODE_SESSION_ATTENDED;
  const state = join(home, ".hypervibe", "auto-update", "brain.json");
  return {
    home,
    dir,
    run: (...args) => new Promise((done) => {
      const t0 = Date.now();
      const p = spawn(process.execPath, [join(dir, "scripts", "auto-update.mjs"), ...args], { env, windowsHide: true });
      let out = "";
      p.stdout.on("data", (d) => (out += d));
      p.on("close", (code) => {
        let json = null;
        try { json = JSON.parse(out); } catch {}
        done({ code, out: out.trim(), json, ms: Date.now() - t0 });
      });
    }),
    version: () => readJ(join(dir, ".claude-plugin", "plugin.json"))?.version,
    asked: () => (existsSync(join(home, "asked.txt")) ? readFileSync(join(home, "asked.txt"), "utf8").trim().split("\n") : []),
    state: () => readJ(state) ?? {},
  };
}
const until = async (test, ms = 12_000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) if (test()) return true;
  return false;
};

try {
  console.log("\nThe hook");
  const hooks = readJ(join(PLUGIN, "hooks", "hooks.json")).hooks;
  const group = hooks.SessionStart.find((g) => g.hooks.some((h) => /scripts\/auto-update\.mjs" start/.test(h.command)));
  check("hooks.json declares it for a new conversation only, next to the others", group?.matcher === "startup" && group.hooks[0].timeout <= 10 && hooks.SessionStart.length >= 3, JSON.stringify(hooks.SessionStart));
  const own = readJ(join(PLUGIN, "scripts", "auto-update.json"));
  check("what it names is in the plugin", existsSync(join(PLUGIN, own.updater)) && existsSync(join(PLUGIN, own.after)) && existsSync(join(PLUGIN, "skills", own.skill, "SKILL.md")));

  console.log("\nWith the person's yes");
  let pc = computer(APP, { ...GOOD, check: { ...GOOD.check, wait: 3000 } });
  let r = await pc.run("state");
  check("an archive added in the Claude app is recognised, and the person was never asked", r.json?.place === "upload" && r.json.canInstall && r.json.choice === null, r.out);
  await pc.run("set", "on");
  r = await pc.run("start");
  check("a conversation does not wait for the network, and nothing is said yet", r.code === 0 && r.out === "" && r.ms < 2500, `${r.ms} ms ${r.out}`);
  check("the new version is installed in the background, from what was downloaded and checked", (await until(() => pc.state().installed?.follow === true)) && pc.version() === NEW && pc.asked().at(-1) === "install --zip x.zip --sha256 ab", JSON.stringify([pc.state(), pc.asked()]));
  r = await pc.run("start");
  check("the next conversation says so, and offers what is left to do with the person", r.out.includes(`from ${OLD} to ${NEW}`) && r.out.includes("/brain:update-brain"), r.out);
  check("once", (await pc.run("start")).out === "");

  pc = computer(APP_MAC);
  await pc.run("set", "on");
  r = await pc.run("state");
  await pc.run("run");
  check("the same where the app keeps it on a Mac: recognised, and installed", r.json?.place === "upload" && r.json.canInstall && pc.version() === NEW, r.out);

  console.log("\nWithout it");
  pc = computer(APP);
  await pc.run("run");
  r = await pc.run("start");
  check("never asked: the version is said, nothing is installed", r.out.includes(`Version ${NEW}`) && r.out.includes("set on") && pc.version() === OLD && pc.asked().join() === "check", r.out);
  pc = computer(["AppData", "elsewhere", "brain"]);
  await pc.run("set", "on");
  await pc.run("run");
  check("a copy that is not an uploaded one is never replaced, even with a yes", pc.version() === OLD && pc.asked().join() === "check");

  console.log("\nA version its author did not sign");
  for (const [what, download, reason] of [["refused by the update script", { ok: false, reason: "signature-invalid" }, "signature-invalid"], ["let through without a word on its signature", { ok: true, file: "x.zip" }, "not-signed"]]) {
    pc = computer(APP, { ...GOOD, download });
    await pc.run("set", "on");
    r = await pc.run("run");
    const said = await pc.run("start");
    check(`${what}: not installed, and the person knows why`, r.json?.reason === reason && pc.version() === OLD && !pc.asked().some((a) => a.startsWith("install")) && said.out.includes(`(${reason})`) && said.out.includes("Never install it another way"), r.out + said.out);
  }

  console.log("\nWhat goes with an update");
  /** after-update.mjs next to stand-ins of the three programs, which write down what they are asked. */
  const after = (name, says) => {
    const dir = join(BASE, name);
    write(join(dir, "after-update.mjs"), readFileSync(join(PLUGIN, "scripts", "after-update.mjs"), "utf8"));
    for (const p of ["routines", "live", "cloud"]) {
      write(join(dir, `${p}.mjs`), `import { appendFileSync } from "node:fs"; const a = process.argv.slice(2).join(" "); appendFileSync(${JSON.stringify(join(dir, "asked.txt"))}, "${p} " + a + "\\n"); const s = ${JSON.stringify(says[p] ?? {})}; const o = s[a]; if (o === undefined) { console.error("no"); process.exit(1); } console.log(JSON.stringify(o));\n`);
    }
    const out = spawnSync(process.execPath, [join(dir, "after-update.mjs")], { encoding: "utf8", windowsHide: true }).stdout;
    return { out: JSON.parse(out), asked: readFileSync(join(dir, "asked.txt"), "utf8").trim().split("\n") };
  };
  let a = after("all", {
    routines: { "hub state": { on: true }, "hub on": { ok: true }, "state --json": { armed: true, time: "19:30" }, "arm --time 19:30": { ok: true } },
    live: { state: { installed: true, running: true, current: false }, on: { ok: true } },
    cloud: { state: { ok: true, serverBehind: true } },
  });
  check("the background program, the evening save at its hour and the live view follow", a.out.ok && a.out.done.join() === "backgroundProgram,eveningSave,liveView", JSON.stringify(a));
  check("the server of the online copy waits for the person", a.out.follow === true && !a.asked.some((x) => x.startsWith("cloud deploy")), a.asked.join());
  a = after("none", { routines: { "hub state": { on: false }, "state --json": { armed: false, time: null } }, live: { state: { installed: false, running: false } } });
  check("nothing is turned on for who has none of it, and nothing is left to do", a.out.ok && a.out.done.length === 0 && a.out.follow === false && a.asked.length === 4, JSON.stringify(a));
  a = after("broken", { routines: { "hub state": { on: true }, "hub on": { ok: false }, "state --json": { armed: false } }, live: { state: { installed: false } } });
  check("a step that did not go through is left to see with the person", a.out.ok === false && a.out.follow === true && a.out.problems.join() === "backgroundProgram", JSON.stringify(a));

  console.log("\nThe lock of the plugin");
  const home = join(BASE, "lock");
  mkdirSync(home, { recursive: true });
  const line = `node "${join(PLUGIN, "scripts", "auto-update.mjs").replaceAll("\\", "/")}" set on`;
  const locks = spawnSync(process.execPath, [join(PLUGIN, "scripts", "hook-locks.mjs"), "--computer-home", home], { env: { ...process.env, HVBRAIN_HOME: home }, input: JSON.stringify({ tool_name: "Bash", tool_input: { command: line }, cwd: home }), encoding: "utf8" });
  check("lets the skill write down what the person chose", locks.status === 0 && !/"deny"/.test(locks.stdout), locks.stdout + locks.stderr);
} finally {
  for (let tries = 0; tries < 5; tries++) {
    try { rmSync(BASE, { recursive: true, force: true }); break; } catch { await new Promise((r) => setTimeout(r, 200)); }
  }
}

console.log(`\n${total - failures} ok, ${failures} FAIL (${total} checks)\n`);
process.exit(failures ? 1 : 0);
