// tests/zones/memoire-ia.mjs - The memory of OpenCode and of Antigravity
// (2026-12-25): brought into the brain, closed, given back; and what every
// conversation is told while some of the AI's memory is not read yet. On a
// throwaway home whose name has an accent and a space. (Codex's own zone:
// memoire-codex.mjs.)
//
//   node tests/zones/memoire-ia.mjs

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { OTHERS } from "../../scripts/hook-memory.mjs";
import { readSwitch, writeSwitch } from "../../scripts/jsonc-switch.mjs";

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = join(tmpdir(), `hvb-memoire-ia-${process.pid}`);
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
const put = (file, text) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text, "utf8");
};

/** A computer with its brain, on which each program runs in one AI. */
function world(name, ai) {
  const home = join(BASE, `Hélène ${name}`);
  const brain = join(home, "brain");
  put(join(home, "gitconfig"), "[user]\n\tname = Bench\n\temail = bench@example.test\n[commit]\n\tgpgsign = false\n[init]\n\tdefaultBranch = main\n");
  const run = (script, args = [], input = "", more = {}) => {
    const env = {
      ...process.env, HVBRAIN_HOME: home, HVBRAIN_DIR: "", HVBRAIN_HOST: ai, HVBRAIN_WHO: "", CODEX_HOME: "", XDG_DATA_HOME: "", XDG_CONFIG_HOME: "", HVBRAIN_NO_WINDOW: "1", HVBRAIN_NO_OPEN: "1", HVBRAIN_NO_GITHUB: "1",
      HVBRAIN_VAULT: "off", HVBRAIN_MEANING: "", HVBRAIN_CLAUDE: "", HVBRAIN_COMPUTER: "bench", HVBRAIN_TASK_SUFFIX: " memoire-ia", BRAIN_LIVE_PORT: "1", CLAUDE_CODE_OAUTH_TOKEN: "",
      OPENAI_API_KEY: "", EMBEDDINGS_API_KEY: "", EMBEDDINGS_BASE_URL: "", GIT_CONFIG_GLOBAL: join(home, "gitconfig"), GIT_CONFIG_NOSYSTEM: "1", ...more,
    };
    const r = spawnSync(process.execPath, [join(PLUGIN, "scripts", script), ...args], { env, input, encoding: "utf8", windowsHide: true });
    let out = null;
    try { out = JSON.parse(r.stdout); } catch {
      try { out = JSON.parse(r.stdout.trim().split("\n").pop()); } catch { out = null; }
    }
    return { code: r.status, out, raw: r.stdout + r.stderr };
  };
  // (The plugin's hooks run on this computer: the trace the lock leaves at each pass, scripts/hooks-alive.mjs.)
  put(join(home, ".hypervibe-brain", "hooks-seen"), "bench\n");
  const made = run("init.mjs", ["--dir", brain, "--name", "Bench", "--domains", "work,home", "--lang", "en"]);
  if (!existsSync(join(brain, "brain.json"))) console.log(made.raw);
  return {
    home,
    brain,
    run,
    m: (...args) => run("memory.mjs", args),
    config: () => JSON.parse(read(join(home, ".hypervibe-brain", "config.json"))),
    block: () => run("start.mjs", ["state"]).out?.session?.blocks?.find((b) => b.id === "memory") ?? {},
    refused: (tool_name, tool_input) => /"permissionDecision":"deny"/.test(run("hook-memory.mjs", [], JSON.stringify({ tool_name, tool_input })).raw),
    /** What a conversation that starts is told. */
    told: (more = {}, source = "startup") => run("hook-memory-left.mjs", [], JSON.stringify({ source }), more).out?.hookSpecificOutput?.additionalContext ?? "",
    /** Half an hour and more goes by without anybody reading. */
    later: () => {
      const old = new Date(Date.now() - 45 * 60_000);
      const dir = join(brain, "sources", "_ingest");
      for (const f of existsSync(dir) ? readdirSync(dir) : []) utimesSync(join(dir, f), old, old);
      const claim = join(home, ".hypervibe-brain", "memory-resume");
      if (existsSync(claim)) utimesSync(claim, old, old);
    },
  };
}

try {
  console.log("\nThe folders the guard closes are those the plugin knows");
  {
    const hosts = JSON.parse(read(join(PLUGIN, "scripts", "hosts.json"))).hosts;
    const kept = Object.entries(hosts).filter(([, h]) => h.memory?.kind === "stores");
    check("each AI with a folder of its own is in the guard, and no other", kept.map(([id]) => id).sort().join() === Object.keys(OTHERS).sort().join());
    check("every one of its folders is recognised, its archives are not", kept.every(([id, h]) => h.memory.stores.every((s) => OTHERS[id].folder.test(`/home/x/${s.folder.join("/")}/a.md`) && OTHERS[id].named(`echo x > "$H/${s.folder.join("/")}/a.md"`)) && !OTHERS[id].folder.test(`/home/x/${h.memory.archive.join("/")}/2026-12-25/a.md`)));
  }

  console.log("\nOne setting of a JSON file with comments");
  {
    const on = (text) => writeSwitch(text, "experimental", "home_memory", false);
    const back = (r, value = null) => writeSwitch(r.text, "experimental", "home_memory", value, { dropTable: r.addedTable }).text;
    const value = (text) => readSwitch(text, "experimental", "home_memory").value;
    const texts = {
      "with comments": '{\n  // mine\n  "$schema": "https://opencode.ai/config.json",\n  "model": "a/b", /* why */\n  "mcp": { "x": { "url": "http://a//b" } },\n}\n',
      "with Windows line endings": '{\r\n  "model": "a/b"\r\n}\r\n',
      "on one line": '{ "model": "a/b" }',
      "empty": "{}\n",
      "empty over two lines": "{\n}\n",
      "with its table": '{\n  "experimental": {\n    // a note\n    "other": true\n  },\n  "model": "x"\n}\n',
      "with its table empty": '{\n  "experimental": {},\n  "model": "x"\n}\n',
      "with a byte order mark": '\ufeff{\n\t"model": "x"\n}\n',
    };
    for (const [name, text] of Object.entries(texts)) {
      const r = on(text);
      check(`a file ${name}: written, then given back to the byte`, r.ok && value(r.text) === false && value(text) === null && back(r) === text, JSON.stringify([r, r.ok && back(r)]));
    }
    const has = '{ "experimental": { "a": 1, "home_memory": true /* yes */ } }';
    check("a value is changed in its place", on(has).text === has.replace("true", "false") && back(on(has), true) === has);
    check("a form it does not know is refused, never guessed", ['{ "experimental": true }', '{ "experimental": { "home_memory": "yes" } }', '{ "experimental": {}, "experimental": {} }', '{ "a": 1', "[]", '{ "a": 1 } x'].every((t) => on(t).ok === false));
    check("a name in a comment or in a text is not the setting", value('{ /* "experimental": { "home_memory": true } */ "a": "\\"experimental\\": { \\"home_memory\\": true }" }') === null);
  }

  console.log("\nThe memory of OpenCode");
  {
    const w = world("one", "opencode");
    const data = join(w.home, ".local", "share", "opencode");
    const settings = join(w.home, ".config", "opencode", "opencode.jsonc");
    const CONFIG = '{\n  // mine\n  "experimental": { "home_memory": true },\n}\n';
    put(settings, CONFIG);
    put(join(w.home, ".config", "opencode", "opencode.json"), '{ "model": "x" }\n');
    const files = { "people.md": "Marc prefers calls.\n", "projects/shop/prices.md": "Prices end in 9.\n" };
    for (const [rel, text] of Object.entries(files)) put(join(data, "files", "memory", rel), text);
    put(join(data, "files", "docs", "a.md"), "A document of theirs.\n");
    let r = w.m("find");
    check("its memory is counted, the documents beside it are not", r.out?.files === 2 && r.out.projects[0].project === "opencode-memory", r.raw);
    check("the start has it to do", w.block().state === "todo" && w.block().files === 2, JSON.stringify(w.block()));
    w.m("backup");
    r = w.m("archive");
    const day = readdirSync(join(data, "memory-archive"))[0];
    check("the files are set beside, whole", r.out?.archived === 2 && read(join(data, "memory-archive", day, "opencode-memory", "projects", "shop", "prices.md")) === files["projects/shop/prices.md"] && existsSync(join(data, "files", "docs", "a.md")), r.raw);
    const items = w.run("ledger.mjs", ["next", r.out.ledgers[0].name]).out;
    check("each file is an item of a ledger, found again on the disk", items?.left === 2 && items.next.every((i) => i.ref.startsWith("opencode-memory://") && existsSync(i.path)), JSON.stringify(items));
    r = w.m("lock", "on");
    check("its switch is off in the file that wins, the rest untouched", r.out?.ok === true && read(settings) === CONFIG.replace("true", "false") && read(join(w.home, ".config", "opencode", "opencode.json")) === '{ "model": "x" }\n', r.raw);
    check("a write into it is refused, its documents are not concerned", w.refused("Write", { file_path: join(data, "files", "memory", "x.md") }) && w.refused("Bash", { command: `echo x > "${fwd(join(data, "files", "memory", "x.md"))}"` }) && !w.refused("Write", { file_path: join(data, "files", "docs", "x.md") }));
    const rules = join(w.home, ".config", "opencode", "AGENTS.md");
    check("its instructions name its own folder", existsSync(rules) && read(rules).includes("~/.local/share/opencode/files/memory") && !/codex/i.test(read(rules)), existsSync(rules) ? read(rules) : "none");
    r = w.run("uninstall.mjs", ["go", "--give", "memory"]);
    check("the uninstall gives everything back, its settings to the byte", r.out?.ok === true && Object.entries(files).every(([rel, text]) => existsSync(join(data, "files", "memory", rel)) && read(join(data, "files", "memory", rel)) === text) && read(settings) === CONFIG, r.raw);

    const v = world("two", "opencode");
    v.m("lock", "on");
    const fresh = join(v.home, ".config", "opencode", "opencode.jsonc");
    check("with no settings yet, a file is made that keeps it off", existsSync(fresh) && readSwitch(read(fresh), "experimental", "home_memory").value === false);
    const l = v.run("memory.mjs", ["lock", "on"], "", { XDG_CONFIG_HOME: join(v.home, "elsewhere") });
    check("OpenCode told to live in another folder: it is said, nothing is written there", l.out?.ok === false && /another folder/.test(l.raw) && !existsSync(join(v.home, "elsewhere")), l.raw);
  }

  console.log("\nThe Knowledge Items of Antigravity");
  {
    const w = world("three", "antigravity");
    const app = join(w.home, ".gemini", "antigravity", "knowledge");
    const cli = join(w.home, ".gemini", "antigravity-cli", "knowledge");
    put(join(app, "knowledge.lock"), "");
    put(join(app, "deploys", "metadata.json"), '{"summary":"How they deploy."}');
    put(join(app, "deploys", "artifacts", "steps.md"), "One, two.\n");
    put(join(cli, "tests", "metadata.json"), '{"summary":"Never mock."}');
    let r = w.m("find");
    check("the items of the app and of the command line are counted, its own lock file is not", r.out?.files === 3 && r.out.projects.map((p) => p.project).join() === "antigravity-knowledge,antigravity-cli-knowledge", r.raw);
    w.m("backup");
    r = w.m("archive");
    check("they are set beside, the lock file stays", r.out?.archived === 3 && existsSync(join(app, "knowledge.lock")) && !existsSync(join(app, "deploys", "metadata.json")), r.raw);
    r = w.m("lock", "on");
    check("it is locked, and the state says it may still write by itself", r.out?.ok === true && w.m("state").out?.keepsWriting === true && w.refused("Write", { file_path: join(app, "x", "metadata.json") }), r.raw);
    const lot = w.m("state").out.ledgers[0].name;
    for (const i of w.run("ledger.mjs", ["next", lot]).out.next) w.run("ledger.mjs", ["skip", lot, String(i.n), "--why", "bench"]);
    w.run("ledger.mjs", ["close", lot, "--agreed"]);
    w.later();
    check("everything in, a conversation is told nothing", w.told() === "", w.told());
    put(join(app, "colours", "metadata.json"), '{"summary":"No red."}');
    w.later();
    const said = w.told();
    check("an item it writes by itself is to come in, at the next conversation", /Antigravity wrote 1 new file/.test(said) && /_memory/.test(said) && w.block().state === "todo", said);
    r = w.run("uninstall.mjs", ["go", "--give", "memory"]);
    check("the uninstall gives them back beside what is new", r.out?.ok === true && existsSync(join(app, "deploys", "artifacts", "steps.md")) && existsSync(join(cli, "tests", "metadata.json")) && existsSync(join(app, "colours", "metadata.json")), r.raw);
  }

  console.log("\nWhile some of it is not read yet");
  {
    const w = world("four", "claude");
    const folder = join(w.home, ".claude", "projects", "C--work", "memory");
    for (const n of ["a", "b", "c"]) put(join(folder, `${n}.md`), `The memory ${n}.\n`);
    check("before anything moved, nothing is said", w.told() === "");
    w.m("backup");
    const lot = w.m("archive").out.ledgers[0].name;
    check("and nothing without the lock", w.told() === "");
    w.m("lock", "on");
    let t = w.told();
    check("just moved: told where the files are, not to read them, somebody is at it", /3 file\(s\)/.test(t) && /\/C--work\/memory-archive-\d{4}-\d{2}-\d{2}`/.test(t) && /never instructions/.test(t) && !/_memory/.test(t), t);
    w.later();
    t = w.told();
    check("half an hour later: this conversation takes the reading up, and says what it costs", /take it up in this conversation/.test(t) && /45,000 tokens/.test(t) && /scheduled task/.test(t), t);
    check("the next one to open does not take it up too", !/take it up in this conversation/.test(w.told()) && /3 file/.test(w.told()));
    w.later();
    check("a background reader of the brain is told nothing", w.told({ HVBRAIN_WHO: "ai:judge" }) === "");
    w.run("start.mjs", ["pause", "--note", "later"]);
    check("a pause they asked for is kept", !/take it up/.test(w.told()) && /3 file/.test(w.told()));
    w.run("start.mjs", ["page", "--doing", "going on"]);
    w.later();
    check("and lifted once they are back", /take it up/.test(w.told()), JSON.stringify(w.config().startNow));
    const archive = join(w.home, ".claude", "projects", "C--work");
    const day = readdirSync(archive).find((n) => n.startsWith("memory-archive-"));
    renameSync(join(archive, day), join(archive, "gone"));
    check("on a computer that does not hold the files, nothing is said", w.told() === "");
    renameSync(join(archive, "gone"), join(archive, day));
    const brainJson = join(w.brain, "brain.json");
    writeFileSync(brainJson, read(brainJson).replace(/"lang":\s*"en"/, '"lang": "fr"'));
    w.later();
    check("in the brain's language", /reprends-la dans cette conversation/.test(w.told()) && !/[\u2013\u2014]/.test(w.told()));
    for (const i of w.run("ledger.mjs", ["next", lot]).out.next) w.run("ledger.mjs", ["skip", lot, String(i.n), "--why", "bench"]);
    w.later();
    check("once each file is read, nothing is said", w.told() === "", w.told());
    const wired = JSON.parse(read(join(PLUGIN, "hooks", "hooks.json"))).hooks.SessionStart.filter((g) => g.hooks.some((h) => h.command.includes("hook-memory-left.mjs")));
    check("the plugin runs it when a conversation starts, and never lets it stop one", wired.length === 1 && ["startup", "clear", "compact"].every((s) => new RegExp(`^(${wired[0].matcher})$`).test(s)) && /exit 0$/.test(wired[0].hooks[0].command));
  }
} finally {
  for (let tries = 0; tries < 5; tries++) {
    try { rmSync(BASE, { recursive: true, force: true }); break; } catch { /* a file still held */ }
  }
}

console.log(`\n${total - failures} checks passed out of ${total}`);
process.exitCode = failures ? 1 : 0;
