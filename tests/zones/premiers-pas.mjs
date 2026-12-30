// tests/zones/premiers-pas.mjs - what a person meets who installs the plugin
// for the first time, and who leaves it (2026-12-22, before the first beta), on
// a throwaway home whose name has an accent, a space and an apostrophe: the
// hooks that never fail a conversation, Claude found wherever it was
// installed, the small starters written for an accented folder, a key never
// used without a yes, the vault kept for later and asked for only when a key
// is needed, the settings that follow a plugin whose folder changed, an online
// copy that refuses said as such, and the uninstall.
//
//   node tests/zones/premiers-pas.mjs

import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = join(tmpdir(), `hvb-premiers-pas-${process.pid}`);
const HOME = join(BASE, "Hélène O'Test");
const BRAIN = join(HOME, "brain");
const DIR = join(HOME, ".hypervibe-brain");
rmSync(BASE, { recursive: true, force: true });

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
const fwd = (p) => String(p).replaceAll("\\", "/");
const read = (p) => readFileSync(p, "utf8");
const env = {
  ...process.env, HVBRAIN_HOME: HOME, HVBRAIN_DIR: "", HVBRAIN_HOST: "", HVBRAIN_NO_WINDOW: "1", HVBRAIN_NO_OPEN: "1", HVBRAIN_NO_GITHUB: "1",
  HVBRAIN_VAULT: "off", HVBRAIN_MEANING: "", HVBRAIN_CLAUDE: "", HVBRAIN_COMPUTER: "", HVBRAIN_TASK_SUFFIX: " premiers-pas", BRAIN_LIVE_PORT: "1", CLAUDE_CODE_OAUTH_TOKEN: "",
  OPENAI_API_KEY: "", EMBEDDINGS_API_KEY: "", EMBEDDINGS_BASE_URL: "", GIT_CONFIG_GLOBAL: join(BASE, "gitconfig"), GIT_CONFIG_NOSYSTEM: "1",
};
const node = (script, args = [], more = {}) => {
  const r = spawnSync(process.execPath, [join(PLUGIN, "scripts", script), ...args], { env: { ...env, ...more }, encoding: "utf8", windowsHide: true });
  let out = null;
  try { out = JSON.parse(r.stdout); } catch {
    try { out = JSON.parse(r.stdout.trim().split("\n").pop()); } catch { out = null; }
  }
  return { code: r.status, out, raw: r.stdout + r.stderr };
};
/** A few lines run in a process of their own, on the throwaway home, that print one JSON value. */
const ask = (code, more = {}) => {
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", code.replace(/@(\w[\w-]*\.mjs)/g, (_, f) => pathToFileURL(join(PLUGIN, "scripts", f)).href)], { env: { ...env, ...more }, encoding: "utf8", windowsHide: true });
  try { return JSON.parse(r.stdout); } catch { return { raw: r.stdout + r.stderr }; }
};
const config = () => JSON.parse(read(join(DIR, "config.json")));
const git = (...a) => spawnSync("git", ["-C", BRAIN, ...a], { env, encoding: "utf8", windowsHide: true });
const CLAUDE_MD = join(HOME, ".claude", "CLAUDE.md");
const SETTINGS = join(HOME, ".claude", "settings.json");

try {
  mkdirSync(join(HOME, ".claude"), { recursive: true });
  writeFileSync(join(BASE, "gitconfig"), "[user]\n\tname = Bench\n\temail = bench@example.test\n[commit]\n\tgpgsign = false\n[init]\n\tdefaultBranch = main\n", "utf8");
  writeFileSync(CLAUDE_MD, "# My own rules\n\nAlways answer in rhymes.\n", "utf8");
  writeFileSync(SETTINGS, `${JSON.stringify({ theme: "dark" }, null, 2)}\n`, "utf8");

  console.log("\nThe hooks never fail a conversation");
  {
    const commands = Object.values(JSON.parse(read(join(PLUGIN, "hooks", "hooks.json"))).hooks).flat().flatMap((g) => g.hooks.map((h) => h.command));
    check("each command ends well whatever happens to its program", commands.length > 0 && commands.every((c) => /; exit 0$/.test(c)), commands.filter((c) => !/; exit 0$/.test(c)).join("\n"));
  }

  console.log("\nThe same brain, whatever the AI the plugin was made for");
  {
    // A version for another AI is this plugin with the name of its host's rules
    // file written in place of Claude Code's, in the scripts, never in templates/.
    const other = join(BASE, "made for another");
    for (const d of ["scripts", "templates", ".claude-plugin"]) cpSync(join(PLUGIN, d), join(other, d), { recursive: true });
    for (const f of ["init.mjs", "lib.mjs"]) writeFileSync(join(other, "scripts", f), read(join(other, "scripts", f)).replaceAll(["CLAUDE", "md"].join("."), "AGENTS.md"), "utf8");
    const home = join(BASE, "other home");
    const its = join(home, "brain");
    mkdirSync(home, { recursive: true });
    const run = (/** @type {string[]} */ ...a) => spawnSync(process.execPath, a, { env: { ...env, HVBRAIN_HOME: home, HVBRAIN_HOST: "codex" }, encoding: "utf8", windowsHide: true });
    const made = run(join(other, "scripts", "init.mjs"), "--dir", its, "--name", "Camille", "--domains", "work,home", "--lang", "fr");
    const has = (/** @type {string} */ f) => existsSync(join(its, f));
    check("the brain is created there too, with the same files", made.status === 0 && has("CLAUDE.md") && has("vault/CLAUDE.md") && has("AGENTS.md") && read(join(its, "AGENTS.md")).includes("(CLAUDE.md)") && !read(join(its, "AGENTS.md")).includes("{{"), made.stdout + made.stderr);
    const seen = run("--input-type=module", "-e", `import { listFiches } from ${JSON.stringify(pathToFileURL(join(other, "scripts", "lib.mjs")).href)}; console.log(JSON.stringify(listFiches()));`);
    check("and its format document is not taken for a note", seen.status === 0 && !/CLAUDE|AGENTS/.test(seen.stdout), seen.stdout + seen.stderr);
  }

  console.log("\nClaude, wherever it was installed");
  {
    const npm = join(BASE, "npm");
    mkdirSync(join(npm, "node_modules", "@anthropic-ai", "claude-code"), { recursive: true });
    writeFileSync(join(npm, "node_modules", "@anthropic-ai", "claude-code", "cli.js"), "", "utf8");
    writeFileSync(join(npm, "claude.cmd"), '@ECHO off\r\nIF EXIST "%dp0%\\node.exe" (\r\n  SET "_prog=%dp0%\\node.exe"\r\n)\r\n"%_prog%"  "%dp0%\\node_modules\\@anthropic-ai\\claude-code\\cli.js" %*\r\n', "utf8");
    const w = ask(`import { claudeProgram } from "@claude-program.mjs"; console.log(JSON.stringify(claudeProgram({ home: ${JSON.stringify(HOME)}, os: "win32", env: { PATH: ${JSON.stringify(npm)} } })));`);
    check("installed by npm on Windows: its script is started by Node, without a shell", w.found === true && w.program === process.execPath && fwd(w.before?.[0]).endsWith("claude-code/cli.js"), JSON.stringify(w));
    mkdirSync(join(HOME, ".local", "bin"), { recursive: true });
    writeFileSync(join(HOME, ".local", "bin", "claude"), "", "utf8");
    const m = ask(`import { claudeProgram } from "@claude-program.mjs"; console.log(JSON.stringify(claudeProgram({ home: ${JSON.stringify(HOME)}, os: "darwin", env: { PATH: "" } })));`);
    check("installed by Anthropic's own program on a Mac, in a folder the scheduler does not know: found", m.found === true && fwd(m.program).endsWith("/.local/bin/claude"), JSON.stringify(m));
  }

  console.log("\nA brain in a home with an accent, a space and an apostrophe");
  {
    const r = node("init.mjs", ["--dir", BRAIN, "--name", "Le brain d’Hélène", "--domains", "travail,atelier", "--lang", "fr"], { HVBRAIN_COMPUTER: "mac-d-helene" });
    check("the brain is created", r.out?.ok === true, r.raw);
    check("the name of the computer is kept: a Mac changes its own with the network", config().computer === "mac-d-helene", JSON.stringify(config()));
    const starter = join(BASE, "starter.vbs");
    ask(`import { writeHiddenStarter } from "@lib.mjs"; writeHiddenStarter(${JSON.stringify(starter)}, "Hélène"); console.log("1");`);
    const b = readFileSync(starter);
    check("a hidden starter is written so that Windows reads the accent", b[0] === 0xff && b[1] === 0xfe && b.subarray(2).toString("utf16le") === "Hélène", b.toString("hex"));
  }

  console.log("\nWhat a person writes by hand");
  {
    const f = ask(`import { parseFrontmatter } from "@lib.mjs"; console.log(JSON.stringify(parseFrontmatter("title: Une fiche\\ntags: [l'atelier, l'encre, \\"a, b\\"]\\nÉtat d'avancement: en cours\\ndate de début: 2026-12-01")));`);
    const fm = f.fm ?? f.data ?? f;
    check("a list whose words have an apostrophe keeps its items", JSON.stringify(fm.tags) === JSON.stringify(["l'atelier", "l'encre", "a, b"]), JSON.stringify(f));
    check("a property with an accent, a space or an apostrophe is kept", JSON.stringify(f).includes("en cours") && JSON.stringify(f).includes("2026-12-01"), JSON.stringify(f));
    const n = spawnSync(process.execPath, [join(PLUGIN, "scripts", "capture.mjs"), "--title", "Le prix $' et $& du papier", "--type", "note", "--domains", "travail", "--source", "a test"], { env, input: "Un texte.", encoding: "utf8", windowsHide: true });
    check("a note is written there", n.status === 0, n.stdout + n.stderr);
    node("build.mjs");
  }

  console.log("\nA key of the computer is never used without a yes");
  {
    const available = (more) => ask('import { embeddingsAvailable } from "@embeddings.mjs"; console.log(JSON.stringify(embeddingsAvailable()));', more);
    check("a key left in the session for another project: search by meaning stays off", available({ OPENAI_API_KEY: "sk-of-another-project" }) === false);
    writeFileSync(join(BRAIN, ".env"), "OPENAI_API_KEY=sk-of-the-brain\n", "utf8");
    check("the brain's own key is a yes", available({}) === true);
    // Which key leaves: read on the request itself, which goes nowhere.
    const sent = ask('import { embed } from "@embeddings.mjs"; let seen = ""; globalThis.fetch = async (_url, o) => { seen = o.headers.Authorization; return new Response(JSON.stringify({ data: [{ index: 0, embedding: [1] }] })); }; await embed(["x"], { embeddings: { model: "m", dims: 1 } }); console.log(JSON.stringify(seen));', { OPENAI_API_KEY: "sk-of-another-project" });
    check("and it goes before a general key of the computer: it is the one that is limited", sent === "Bearer sk-of-the-brain", JSON.stringify(sent));
    rmSync(join(BRAIN, ".env"));
    node("components.mjs", ["set", "meaning", "on"]);
    check("turned on: the key of the computer serves", available({ OPENAI_API_KEY: "sk-of-another-project" }) === true);
    node("components.mjs", ["set", "meaning", "off"]);
    check("turned off again: it serves no more", available({ OPENAI_API_KEY: "sk-of-another-project" }) === false);
  }

  console.log("\nThe vault, kept for later and asked for when a key is needed");
  {
    const HV = join(BASE, "hv");
    mkdirSync(join(HV, "scripts", "vault"), { recursive: true });
    mkdirSync(join(HOME, ".claude", "plugins"), { recursive: true });
    writeFileSync(join(HOME, ".claude", "plugins", "installed_plugins.json"), JSON.stringify({ version: 2, plugins: { "hypervibe@a-market": [{ installPath: HV }] } }), "utf8");
    const vault = (signedIn) => {
      writeFileSync(join(HV, "scripts", "vault", "vault.mjs"), `if (process.argv[2] === "account") { process.stdout.write(${JSON.stringify(JSON.stringify({ signedIn }))}); process.exit(0); } process.exit(1);\n`, "utf8");
      writeFileSync(join(HV, "scripts", "vault", "launch.mjs"), "", "utf8");
    };
    const on = { HVBRAIN_VAULT: "" };
    const step = () => node("start.mjs", ["state"], on).out;
    const of = (s) => s?.steps?.find((x) => x.id === "vault")?.state;
    vault(false);
    check("no account: the vault is to do, and comes first", of(step()) === "todo" && step().next === "vault", JSON.stringify(step()?.next));
    const later = node("start.mjs", ["mark", "vault", "later"], on);
    check("kept for later: the start goes on", later.out?.ok === true && of(step()) === "later" && step().next !== "vault", later.raw);
    check("it still cannot be declined", node("start.mjs", ["mark", "vault", "declined"], on).code !== 0);
    check("and no password window without an account", ask('import { vaultSignedIn } from "@vault-queue.mjs"; console.log(JSON.stringify(vaultSignedIn()));', on) === false);
    vault(true);
    check("an account connected meanwhile: done, whatever was said", of(step()) === "done");

    const needed = () => node("vault-here.mjs", ["needed"], on).out;
    check("a brain without any key leaves the vault alone in the evening", needed()?.needed === false, JSON.stringify(needed()));
    mkdirSync(join(BRAIN, "sources", "boutique"), { recursive: true });
    const source = (o) => writeFileSync(join(BRAIN, "sources", "boutique", "source.json"), JSON.stringify({ name: "boutique", needs: ["SHOP"], ...o }), "utf8");
    source({});
    check("a source that takes a key asks for it, by its name", needed()?.needed === true && needed().by.includes("boutique"), JSON.stringify(needed()));
    source({ paused: true });
    check("not when it is paused", needed()?.needed === false, JSON.stringify(needed()));
    rmSync(join(BRAIN, "sources", "boutique"), { recursive: true });
    rmSync(join(HOME, ".claude", "plugins"), { recursive: true });
  }

  console.log("\nThe settings follow a plugin whose folder changed");
  {
    const copy = (name, version) => {
      const root = join(BASE, name);
      mkdirSync(join(root, ".claude-plugin"), { recursive: true });
      mkdirSync(join(root, "scripts"), { recursive: true });
      writeFileSync(join(root, ".claude-plugin", "plugin.json"), JSON.stringify({ name: "brain", version }), "utf8");
      writeFileSync(join(root, "scripts", "save.mjs"), "", "utf8");
      return root;
    };
    const [older, newest] = [copy("brain~g1", "0.26.0"), copy("brain~g2", "0.27.0")];
    const follow = (own) => ask(`import { followPlugin } from "@plugin-follow.mjs"; console.log(JSON.stringify(followPlugin(${JSON.stringify(own)})));`);
    const name = (root) => ask(`import { setUserConfig } from "@lib.mjs"; setUserConfig({ pluginRoot: ${JSON.stringify(root)} }); console.log("1");`);
    check("nothing turned on: nothing to follow", follow(newest) === "nothing-named" && config().pluginRoot === undefined);
    name(fwd(older));
    check("a newer copy is followed", follow(newest) === "followed" && config().pluginRoot === fwd(newest), JSON.stringify(config()));
    check("an older one never is", follow(older) === "kept" && config().pluginRoot === fwd(newest));
    name(fwd(join(BASE, "gone")));
    check("the folder is gone: the copy that runs is named", follow(older) === "followed" && config().pluginRoot === fwd(older));
    mkdirSync(join(newest, ".git"));
    check("a folder of development never takes over", follow(newest) === "development" && config().pluginRoot === fwd(older));
    ask('import { setUserConfig } from "@lib.mjs"; setUserConfig({ pluginRoot: undefined }); console.log("1");');
  }

  console.log("\nAn online copy that refuses");
  {
    const said = ask('import { remoteProblem as p } from "@git.mjs"; console.log(JSON.stringify([p("fatal: unable to access \'https://github.com/a/b/\': The requested URL returned error: 403"), p("remote: Repository not found.\\nfatal: repository \'https://github.com/a/b/\' not found"), p("git@github.com: Permission denied (publickey).\\nfatal: Could not read from remote repository."), p("fatal: unable to access \'https://github.com/a/b/\': Could not resolve host: github.com"), p("! [rejected] main -> main (fetch first)")]));');
    check("a refusal is told from a network that is away", JSON.stringify(said) === JSON.stringify(["refused", "refused", "refused", "offline", "other"]), JSON.stringify(said));
    const server = spawn(process.execPath, ["-e", 'require("node:http").createServer((q, r) => { r.statusCode = 403; r.end("no"); }).listen(0, "127.0.0.1", function () { console.log(this.address().port); })'], { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
    const port = await new Promise((res) => server.stdout.once("data", (d) => res(Number(String(d).trim()))));
    git("remote", "add", "origin", `http://127.0.0.1:${port}/a/brain.git`);
    git("config", "branch.main.remote", "origin");
    git("config", "branch.main.merge", "refs/heads/main");
    const b = JSON.parse(read(join(BRAIN, "brain.json")));
    writeFileSync(join(BRAIN, "brain.json"), `${JSON.stringify({ ...b, autoPush: true }, null, 2)}\n`, "utf8");
    const s = node("save.mjs", ["--now"]);
    check("the save says that the copy did not leave, and the evening hears of it", s.code === 1 && /NOT sent to the online copy: .*403/.test(s.raw), s.raw);
    check("the notes are saved here all the same", /saved: \d+ file/.test(s.raw) && !git("status", "--porcelain", "--", "vault", "brain.json").stdout.trim(), git("status", "--porcelain").stdout);
    server.kill();
    git("remote", "remove", "origin");
  }

  console.log("\nThe uninstall");
  {
    node("rules-block.mjs");
    ask('import { grantAccess } from "@access.mjs"; console.log(JSON.stringify(grantAccess()));');
    // (The plugin's hooks run on this computer: the trace the lock leaves at each pass, scripts/hooks-alive.mjs.)
    writeFileSync(join(DIR, "hooks-seen"), "bench\n", "utf8");
    node("memory.mjs", ["lock", "on"]);
    node("auto-update.mjs", ["set", "off"]);
    const settings = () => JSON.parse(read(SETTINGS));
    check("before: the rules, the folder of work and the memory's lock are laid", read(CLAUDE_MD).includes("hypervibe-brain:rules") && settings().permissions?.additionalDirectories?.length > 0 && settings().autoMemoryEnabled === false, read(SETTINGS));
    const s = node("uninstall.mjs", ["state"]);
    check("the state says what goes and what stays, and touches nothing", s.out?.goes?.rulesInClaudeMd === true && s.out.goes.memoryLock === true && s.out.goes.folderOfWork === true && s.out.stays.brainFolder === fwd(BRAIN) && settings().autoMemoryEnabled === false, s.raw);

    const locked = spawnSync(process.execPath, [join(PLUGIN, "scripts", "hook-locks.mjs"), "--computer-home", HOME], { env, input: JSON.stringify({ tool_name: "Bash", tool_input: { command: `node "${fwd(PLUGIN)}/scripts/uninstall.mjs" go` }, cwd: BASE }), encoding: "utf8" });
    check("the AI cannot do it in the person's place", /"permissionDecision":\s*"deny"/.test(locked.stdout), locked.stdout + locked.stderr);
    const seen = spawnSync(process.execPath, [join(PLUGIN, "scripts", "hook-locks.mjs"), "--computer-home", HOME], { env, input: JSON.stringify({ tool_name: "Bash", tool_input: { command: `node "${fwd(PLUGIN)}/scripts/uninstall.mjs" window` }, cwd: BASE }), encoding: "utf8" });
    check("but it opens the window for them", !/"deny"/.test(seen.stdout), seen.stdout);

    const notes = git("ls-files", "vault").stdout;
    const g = node("uninstall.mjs", ["go"]);
    check("it is done", g.out?.ok === true, g.raw);
    check("the person's own instructions stay, the brain's rules go", read(CLAUDE_MD) === "# My own rules\n\nAlways answer in rhymes.\n", read(CLAUDE_MD));
    check("Claude has its own memory back, and its other settings as they were", !("autoMemoryEnabled" in settings()) && !settings().permissions && settings().theme === "dark", read(SETTINGS));
    check("the brain is whole", existsSync(join(BRAIN, "brain.json")) && git("ls-files", "vault").stdout === notes && !git("status", "--porcelain", "--", "vault").stdout.trim());
    const after = node("uninstall.mjs", ["state"]).out;
    check("no conversation tells of a new version any more", node("auto-update.mjs", ["state"]).out?.choice === "silent");
    check("nothing is left to take away", after && Object.values(after.goes).every((v) => v === false), JSON.stringify(after?.goes));

    node("rules-block.mjs");
    ask('import { grantAccess } from "@access.mjs"; console.log(JSON.stringify(grantAccess()));');
    check("a conversation opened meanwhile puts nothing back", !read(CLAUDE_MD).includes("hypervibe-brain:rules") && !settings().permissions, read(CLAUDE_MD));
    check("run again, it finds nothing to do and says so", node("uninstall.mjs", ["go"]).out?.ok === true);

    const back = node("start.mjs", ["state"]);
    check("the start brings back the rules and the access", back.out?.cameBack?.changed === true && back.out.cameBack.memoryLockWas === true && read(CLAUDE_MD).includes("hypervibe-brain:rules") && settings().permissions?.additionalDirectories?.length > 0 && config().left === undefined, back.raw.slice(0, 600));
    check("and what they had chosen for the updates", node("auto-update.mjs", ["state"]).out?.choice === "off");
  }
} finally {
  for (let tries = 0; tries < 5; tries++) {
    try { rmSync(BASE, { recursive: true, force: true }); break; } catch { /* a file still held */ }
  }
}

console.log(`\n${total - failures} ok, ${failures} FAIL (${total} checks)\n`);
process.exit(failures ? 1 : 0);
