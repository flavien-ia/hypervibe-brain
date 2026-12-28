// tests/zones/acces.mjs - the brain's folder is declared to the AI platform as
// a folder the AI works in (2026-12-06, scripts/access.mjs). On a throwaway
// home: it is posed by itself when a brain becomes this computer's, once; what
// else the settings hold is kept, and a copy of them is made first; an entry
// the person took away is not put back; `off` takes away only what the plugin
// posed; a brain that moves or is replaced is followed; settings that cannot
// be read are never written over; no command steers it to another folder, and
// a folder that holds the person's home is never declared; another platform is
// left alone; the brain's server poses it once for a brain that was there
// before; the brain's rules say where a skill is changed.
//
//   node tests/zones/acces.mjs

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPTS = join(PLUGIN, "scripts");
// (The real path: a Mac's temporary folder is reached through a link, and a brain behind a link is
// declared under both its names. That case has its own section, played on every system.)
const BASE = join(realpathSync.native(tmpdir()), `hvb-acces-${process.pid}`);
const HOME = join(BASE, "home");
const HB = join(HOME, ".hypervibe-brain");
const PLATFORM = join(HOME, ".claude");
const SETTINGS = join(PLATFORM, "settings.json");
const BRAIN = join(BASE, "brain");
const SECOND = join(BASE, "second");
const MOVED = join(BASE, "moved");
rmSync(BASE, { recursive: true, force: true });
mkdirSync(HOME, { recursive: true });

let failures = 0;
let total = 0;
const check = (name, cond, detail = "") => {
  total++;
  if (cond) console.log(`  ok    ${name}`);
  else {
    failures++;
    console.log(`  FAIL  ${name}${detail ? `\n        ${String(detail).slice(0, 1400)}` : ""}`);
  }
};
const fwd = (p) => String(p).replaceAll("\\", "/");
const clean = (s) => String(s ?? "").split("\n").filter((l) => !/ExperimentalWarning|trace-warnings/.test(l)).join("\n").trim();
const base = {
  ...process.env, HVBRAIN_HOME: HOME, HVBRAIN_DIR: "", HVBRAIN_HOST: "", HVBRAIN_ACCESS: "", HVBRAIN_VAULT: "off", HVBRAIN_NO_WINDOW: "1", HVBRAIN_NO_OPEN: "1", HVBRAIN_CLAUDE: "no-claude-for-the-zone", HVBRAIN_WHO: "", HVBRAIN_RULES_BLOCK: "off",
  OPENAI_API_KEY: "", EMBEDDINGS_API_KEY: "", EMBEDDINGS_BASE_URL: "", CLAUDE_CODE_OAUTH_TOKEN: "",
};
const node = (script, a = [], o = {}) => {
  const r = spawnSync(process.execPath, [join(SCRIPTS, script), ...a], { cwd: BASE, env: { ...base, ...(o.env ?? {}) }, input: "", encoding: "utf8", windowsHide: true, timeout: 120_000 });
  return { ok: r.status === 0, status: r.status, out: `${r.stdout ?? ""}`, all: `${r.stdout ?? ""}${clean(r.stderr)}` };
};
const json = (s) => {
  try {
    return JSON.parse(String(s));
  } catch {
    return null;
  }
};
const readJ = (f) => json(readFileSync(f, "utf8"));
const access = (command, o) => {
  const r = node("access.mjs", [command], o);
  return { ...(json(r.out) ?? {}), status: r.status, all: r.all };
};
const CASELESS = process.platform === "win32" || process.platform === "darwin";
const spelled = (p) => (CASELESS ? fwd(resolve(p)).toLowerCase() : fwd(resolve(p)));
const list = () => readJ(SETTINGS)?.permissions?.additionalDirectories ?? [];
const declared = (dir) => list().some((e) => spelled(e) === spelled(dir));
const mark = () => readJ(join(HB, "config.json"))?.access ?? null;
const copies = () => (existsSync(join(HB, "backups", "access")) ? readdirSync(join(HB, "backups", "access")).length : 0);
const brainAt = (dir, lang = "en") => {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "brain.json"), JSON.stringify({ name: "Camille", lang, format: "en" }), "utf8");
};
const OTHER = fwd(join(BASE, "a-folder-of-the-person"));
/** The settings as a person has them: a mode, a folder of their own, a hook. */
const theirs = () => ({ permissions: { defaultMode: "acceptEdits", additionalDirectories: [OTHER] }, hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "node guard.mjs" }] }] }, model: "their-model" });

try {
  console.log("\nA computer without the platform's folder: nothing is created there");
  let r = node("init.mjs", ["--dir", BRAIN, "--name", "Camille", "--domains", "work,writing", "--lang", "en", "--no-git"]);
  check("the brain is created", r.ok && existsSync(join(BRAIN, "brain.json")), r.all);
  check("the platform's folder is not created, and nothing is said of an access", !existsSync(PLATFORM) && !json(r.out)?.access && mark() === null, r.out);
  let s = access("on");
  check("asked by hand, it says why nothing is done", s.ok === true && s.applies === false && /is not there/.test(s.why ?? "") && !existsSync(PLATFORM), s.all);

  console.log("\nA brain that becomes this computer's is declared by itself, once");
  mkdirSync(PLATFORM, { recursive: true });
  writeFileSync(SETTINGS, `${JSON.stringify(theirs(), null, 2)}\n`, "utf8");
  s = access("state");
  check("before: the state says it is not declared", s.ok && s.applies === true && s.declared === false && s.off === false, s.all);
  r = node("adopt.mjs", ["--dir", BRAIN]);
  check("the adoption declares the brain's folder and says so", r.ok && json(r.out)?.access?.declared === true && declared(BRAIN), r.all);
  let now = readJ(SETTINGS);
  check("what the person had is kept: their mode, their own folder, their hook, their model", now?.permissions?.defaultMode === "acceptEdits" && list()[0] === OTHER && list().length === 2 && JSON.stringify(now.hooks) === JSON.stringify(theirs().hooks) && now.model === "their-model", JSON.stringify(now));
  check("a copy of the settings as they were is kept", copies() === 1 && JSON.stringify(readJ(join(HB, "backups", "access", readdirSync(join(HB, "backups", "access"))[0], "settings.json"))) === JSON.stringify(theirs()));
  check("what was posed is recorded in the settings of this computer", mark()?.posed?.length === 1 && spelled(mark().posed[0]) === spelled(BRAIN) && spelled(mark().brain) === spelled(BRAIN) && mark().host === "claude", JSON.stringify(mark()));
  check("nothing is allowed always, and the mode is not touched", !("allow" in now.permissions) && Object.keys(now.permissions).sort().join() === "additionalDirectories,defaultMode");
  const text = readFileSync(SETTINGS, "utf8");
  r = node("adopt.mjs", ["--dir", BRAIN]);
  check("a second time changes nothing", r.ok && !json(r.out)?.access && readFileSync(SETTINGS, "utf8") === text && copies() === 1, r.all);
  s = access("state");
  check("the state says it is declared", s.declared === true && s.posed.length === 1, s.all);

  console.log("\nAn entry the person took away by hand is not put back by itself");
  writeFileSync(SETTINGS, `${JSON.stringify(theirs(), null, 2)}\n`, "utf8");
  r = node("adopt.mjs", ["--dir", BRAIN]);
  check("the automatic way leaves it away", r.ok && !declared(BRAIN), JSON.stringify(list()));
  s = access("on", { env: { HOME, USERPROFILE: HOME } });
  check("and an `on` that is not the person's is refused", s.ok === false && /their own gesture/.test(s.error ?? "") && !declared(BRAIN), s.all);
  s = access("on");
  check("their own `on` puts it back", s.ok && s.changed === true && declared(BRAIN) && list()[0] === OTHER, s.all);

  console.log("\n`off` takes away what the plugin posed, and only that");
  s = access("off");
  check("the brain's folder is gone, the person's own folder stays", s.ok && s.changed === true && !declared(BRAIN) && list().length === 1 && list()[0] === OTHER && mark()?.off === true, JSON.stringify(list()));
  r = node("adopt.mjs", ["--dir", BRAIN]);
  check("after an off, nothing is declared by itself", r.ok && !declared(BRAIN) && mark()?.off === true, JSON.stringify(list()));
  // The person only: without a terminal, on their own home, `on` after their `off` is refused.
  const notThePerson = { env: { HOME, USERPROFILE: HOME } };
  s = access("on", notThePerson);
  check("what the person switched off is not put back for them: `on` is their own gesture", s.ok === false && s.status === 1 && /their own gesture/.test(s.error ?? "") && /access\.mjs" on$/.test(s.byHand ?? "") && !declared(BRAIN) && mark()?.off === true, s.all);
  s = access("off", notThePerson);
  check("(taking it away is anyone's to run)", s.ok === true && mark()?.off === true, s.all);
  // The person declares the brain themselves, then asks the plugin: it is theirs, not the plugin's.
  writeFileSync(SETTINGS, `${JSON.stringify({ ...theirs(), permissions: { ...theirs().permissions, additionalDirectories: [OTHER, fwd(BRAIN)] } }, null, 2)}\n`, "utf8");
  s = access("on");
  check("a folder the person declared themselves is not counted as the plugin's", s.ok && s.changed === false && mark()?.posed?.length === 0 && mark()?.off !== true, s.all);
  s = access("off");
  check("so `off` leaves it where the person put it", s.ok && s.changed === false && declared(BRAIN), JSON.stringify(list()));
  writeFileSync(SETTINGS, `${JSON.stringify({ model: "their-model" }, null, 2)}\n`, "utf8");
  s = access("on");
  check("settings without any permission get the one key", s.ok && declared(BRAIN) && Object.keys(readJ(SETTINGS).permissions).join() === "additionalDirectories" && readJ(SETTINGS).model === "their-model", s.all);
  s = access("off");
  check("and `off` leaves them as they were, without an empty key", s.ok && JSON.stringify(readJ(SETTINGS)) === JSON.stringify({ model: "their-model" }), readFileSync(SETTINGS, "utf8"));

  console.log("\nSettings that cannot be read are never written over");
  for (const [what, bad] of [["not JSON", "{ this is not json"], ["a list where an object is expected", "[1, 2]"], ["permissions that are not an object", JSON.stringify({ permissions: "all" })], ["folders that are not a list", JSON.stringify({ permissions: { additionalDirectories: "C:/" } })], ["a folder that is not a text", JSON.stringify({ permissions: { additionalDirectories: [OTHER, 3] } })]]) {
    writeFileSync(SETTINGS, bad, "utf8");
    s = access("on");
    check(`${what}: refused, the file left byte for byte`, s.ok === false && s.status === 1 && /nothing was changed/.test(s.error ?? "") && readFileSync(SETTINGS, "utf8") === bad, s.all);
  }
  writeFileSync(SETTINGS, `${JSON.stringify(theirs(), null, 2)}\n`, "utf8");
  s = access("on");
  check("repaired, it is declared again", s.ok && declared(BRAIN), s.all);

  console.log("\nNo command steers it to another folder");
  brainAt(SECOND);
  s = access("on", { env: { HVBRAIN_DIR: SECOND } });
  check("HVBRAIN_DIR does not change what is declared", s.ok && !declared(SECOND) && declared(BRAIN), JSON.stringify(list()));
  r = node("access.mjs", ["on", "--brain", SECOND]);
  check("--brain neither", r.ok && !declared(SECOND) && declared(BRAIN), JSON.stringify(list()));
  r = node("access.mjs", ["open-everything"]);
  check("an unknown command is refused", r.status === 1 && /unknown command/.test(r.out), r.all);

  console.log("\nA brain reached through a link is declared under both its names");
  {
    const REAL = join(BASE, "behind-a-link");
    const LINK = join(BASE, "a-link");
    const HOME2 = join(BASE, "home-link");
    const file = join(HOME2, ".claude", "settings.json");
    const at = { env: { HVBRAIN_HOME: HOME2 } };
    const names = () => (readJ(file)?.permissions?.additionalDirectories ?? []).map(spelled);
    const posed = () => (access("state", at).posed ?? []).map(spelled);
    const both = [spelled(LINK), spelled(REAL)];
    const are = (list, expected) => JSON.stringify(list) === JSON.stringify(expected);
    brainAt(REAL);
    symlinkSync(REAL, LINK, "junction");
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify(theirs(), null, 2)}\n`, "utf8");
    r = node("adopt.mjs", ["--dir", LINK], at);
    check("the link and the folder it leads to, once each, after the person's own", r.ok && are(names(), [spelled(OTHER), ...both]) && are(posed(), both), `${r.all} ${JSON.stringify(names())}`);
    s = access("off", at);
    check("`off` takes both away, and only them", s.ok && are(names(), [spelled(OTHER)]), JSON.stringify(names()));
    writeFileSync(file, `${JSON.stringify({ ...theirs(), permissions: { ...theirs().permissions, additionalDirectories: [OTHER, fwd(LINK)] } }, null, 2)}\n`, "utf8");
    s = access("on", at);
    check("the person had declared the link: only the folder behind it is the plugin's", s.ok && are(names(), [spelled(OTHER), ...both]) && are(posed(), [spelled(REAL)]), `${s.all} ${JSON.stringify(names())}`);
    s = access("off", at);
    check("and `off` leaves the link where the person put it", s.ok && are(names(), [spelled(OTHER), spelled(LINK)]), JSON.stringify(names()));
  }

  console.log("\nA brain that is replaced or moves is followed");
  r = node("adopt.mjs", ["--dir", SECOND, "--switch"]);
  check("another brain adopted: its folder is declared, the first one's is taken away", r.ok && declared(SECOND) && !declared(BRAIN) && list()[0] === OTHER && list().length === 2, `${r.all} ${JSON.stringify(list())}`);
  r = node("move.mjs", ["--to", MOVED]);
  check("the brain moved: the new place is declared, the old one is gone", r.ok && existsSync(join(MOVED, "brain.json")) && declared(MOVED) && !declared(SECOND) && list().length === 2 && spelled(mark().brain) === spelled(MOVED), `${r.all} ${JSON.stringify(list())}`);

  console.log("\nA folder that holds the person's home is never declared");
  brainAt(BASE);
  r = node("adopt.mjs", ["--dir", BASE, "--switch"]);
  s = access("on");
  check("a brain.json laid above the home, then adopted: refused, with the reason", r.ok && s.ok && s.applies === false && /holds the person's own folder/.test(s.why ?? "") && !declared(BASE), `${s.all} ${JSON.stringify(list())}`);
  brainAt(HOME);
  node("adopt.mjs", ["--dir", HOME, "--switch"]);
  s = access("on");
  check("the home itself: refused", s.applies === false && !declared(HOME), s.all);
  rmSync(join(BASE, "brain.json"), { force: true });
  rmSync(join(HOME, "brain.json"), { force: true });
  r = node("adopt.mjs", ["--dir", MOVED]);
  check("back to a brain of its own folder", r.ok && declared(MOVED), r.all);

  console.log("\nAnother platform is left alone");
  writeFileSync(SETTINGS, `${JSON.stringify(theirs(), null, 2)}\n`, "utf8");
  const before = readFileSync(SETTINGS, "utf8");
  s = access("on", { env: { HVBRAIN_HOST: "codex" } });
  check("in Codex nothing is declared, and it is said", s.ok && s.applies === false && /Codex/.test(s.why ?? "") && readFileSync(SETTINGS, "utf8") === before, s.all);
  s = access("on");
  check("(put back for what follows)", s.ok && declared(MOVED));

  console.log("\nThe brain's server poses it once for a brain that was there before");
  {
    // A brain of before: active on this computer, nothing recorded, nothing declared.
    const cfgFile = join(HB, "config.json");
    const cfg = readJ(cfgFile);
    delete cfg.access;
    writeFileSync(cfgFile, JSON.stringify(cfg, null, 2), "utf8");
    writeFileSync(SETTINGS, `${JSON.stringify(theirs(), null, 2)}\n`, "utf8");
    const serve = async (env) => {
      const child = spawn(process.execPath, [join(SCRIPTS, "mcp.mjs")], { cwd: BASE, env: { ...base, HVBRAIN_DIR: MOVED, ...env }, windowsHide: true });
      let got = "";
      child.stdout.on("data", (d) => (got += d));
      child.stderr.resume();
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "bench", version: "1" } } })}\n`);
      for (let t = 0; t < 200 && !(got.includes('"id":1') && (env.HVBRAIN_ACCESS === "off" || declared(MOVED))); t++) await new Promise((res) => setTimeout(res, 50));
      await new Promise((res) => setTimeout(res, 300));
      child.kill();
      return got;
    };
    let got = await serve({ HVBRAIN_ACCESS: "off" });
    check("HVBRAIN_ACCESS=off: the server answers and declares nothing", got.includes('"id":1') && !declared(MOVED) && mark() === null, got.slice(0, 300));
    got = await serve({});
    check("at its start the server declares the brain's folder", got.includes('"id":1') && declared(MOVED) && list()[0] === OTHER && spelled(mark()?.brain ?? "") === spelled(MOVED), `${got.slice(0, 200)} ${JSON.stringify(list())}`);
    writeFileSync(SETTINGS, `${JSON.stringify(theirs(), null, 2)}\n`, "utf8");
    got = await serve({});
    check("taken away by the person since: the next start leaves it away", got.includes('"id":1') && !declared(MOVED), JSON.stringify(list()));
  }

  console.log("\nThe brain's rules say where a skill is changed");
  {
    const md = join(BASE, "CLAUDE.md");
    writeFileSync(md, "# My own rules\n", "utf8");
    const block = (lang) => node("rules-block.mjs", ["--file", md, "--lang", lang], { env: { HVBRAIN_RULES_BLOCK: "" } });
    r = block("en");
    check("a brain that keeps no skill says nothing of it", r.ok && !/changed at its address/.test(readFileSync(md, "utf8")), r.all);
    mkdirSync(join(MOVED, "executive", "skills", "quote"), { recursive: true });
    r = block("en");
    let rules = readFileSync(md, "utf8");
    check("once it keeps some, the rule names the brain's folder and the platform's link", r.ok && rules.includes(`\`${fwd(MOVED)}/executive/skills/<name>/\``) && rules.includes("`~/.claude/skills/<name>`") && rules.startsWith("# My own rules"), rules);
    r = block("fr");
    rules = readFileSync(md, "utf8");
    check("what waits for an approval: the rule names the state and its `how`, never one way of its own", /trust\.mjs" state`/.test(rules) && /champ `how`/.test(rules) && !/trust\.mjs"? (chat|window)/.test(rules), rules);
    check("in French for a French brain, once, the English line gone", r.ok && rules.includes("se modifie à son adresse dans le brain") && !/changed at its address/.test(rules) && rules.split("<!-- hypervibe-brain:rules -->").length === 2 && ![0x2013, 0x2014].some((c) => rules.includes(String.fromCharCode(c))), rules);
    const again = node("rules-block.mjs", ["--file", md, "--lang", "fr"], { env: { HVBRAIN_HOST: "codex" } });
    check("another platform names its own folder of skills", again.ok && readFileSync(md, "utf8").includes("`~/.codex/skills/<nom>`"), readFileSync(md, "utf8"));
  }
} catch (e) {
  check(`the checks stopped: ${e?.stack ?? e}`, false);
} finally {
  for (let tries = 0; tries < 5; tries++) {
    try {
      rmSync(BASE, { recursive: true, force: true });
      break;
    } catch {
      // a file still held
    }
  }
}

console.log(`\n${total - failures} ok, ${failures} FAIL (${total} checks)\n`);
process.exit(failures ? 1 : 0);
