// tests/zones/memoire-codex.mjs - The memory of Codex (2026-12-25): brought
// into the brain, switched off in its own settings, given back by the
// uninstall, and Claude's own memory on the same computer never touched by
// any of it. On a throwaway home whose name has an accent and a space.
//
//   node tests/zones/memoire-codex.mjs

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readSwitch, writeSwitch } from "../../scripts/toml-switch.mjs";

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = join(tmpdir(), `hvb-memoire-codex-${process.pid}`);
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

/** A computer with its brain, on which each program runs in the AI named. */
function world(name) {
  const home = join(BASE, `Hélène ${name}`);
  const brain = join(home, "brain");
  put(join(home, "gitconfig"), "[user]\n\tname = Bench\n\temail = bench@example.test\n[commit]\n\tgpgsign = false\n[init]\n\tdefaultBranch = main\n");
  const run = (ai, script, args = [], input = "", more = {}) => {
    const env = {
      ...process.env, HVBRAIN_HOME: home, HVBRAIN_DIR: "", HVBRAIN_HOST: ai, CODEX_HOME: "", HVBRAIN_NO_WINDOW: "1", HVBRAIN_NO_OPEN: "1", HVBRAIN_NO_GITHUB: "1",
      HVBRAIN_VAULT: "off", HVBRAIN_MEANING: "", HVBRAIN_CLAUDE: "", HVBRAIN_COMPUTER: "bench", HVBRAIN_TASK_SUFFIX: " memoire-codex", BRAIN_LIVE_PORT: "1", CLAUDE_CODE_OAUTH_TOKEN: "",
      OPENAI_API_KEY: "", EMBEDDINGS_API_KEY: "", EMBEDDINGS_BASE_URL: "", GIT_CONFIG_GLOBAL: join(home, "gitconfig"), GIT_CONFIG_NOSYSTEM: "1", ...more,
    };
    const r = spawnSync(process.execPath, [join(PLUGIN, "scripts", script), ...args], { env, input, encoding: "utf8", windowsHide: true });
    let out = null;
    try { out = JSON.parse(r.stdout); } catch {
      try { out = JSON.parse(r.stdout.trim().split("\n").pop()); } catch { out = null; }
    }
    return { code: r.status, out, raw: r.stdout + r.stderr };
  };
  const made = run("claude", "init.mjs", ["--dir", brain, "--name", "Bench", "--domains", "work,home", "--lang", "en"]);
  if (!existsSync(join(brain, "brain.json"))) console.log(made.raw);
  return {
    home,
    brain,
    x: join(home, ".codex"),
    config: () => JSON.parse(read(join(home, ".hypervibe-brain", "config.json"))),
    codex: (script, ...args) => run("codex", script, args),
    claude: (script, ...args) => run("claude", script, args),
    run,
    block: (ai = "codex") => run(ai, "start.mjs", ["state"]).out?.session?.blocks?.find((b) => b.id === "memory") ?? {},
    refused: (ai, tool_name, tool_input) => /"permissionDecision":"deny"/.test(run(ai, "hook-memory.mjs", [], JSON.stringify({ tool_name, tool_input })).raw),
  };
}

try {
  console.log("\nOne setting of a TOML file");
  {
    const on = (text) => writeSwitch(text, "features", "memories", false);
    const back = (text, value, dropTable) => writeSwitch(text, "features", "memories", value, { dropTable });
    const own = '# mine\r\nmodel = "x"\r\n\r\n[mcp_servers.a]\r\ncommand = "b"\r\n';
    const added = on(own);
    check("a table is added at the end, the line endings kept, the rest untouched", added.ok && added.addedTable && added.text === `${own}\r\n[features]\r\nmemories = false\r\n`, JSON.stringify(added));
    check("and taken out again, the file is as it was, to the byte", back(added.text, null, true).text === own, JSON.stringify(back(added.text, null, true).text));
    const has = "[features]\nmemories = true # yes\nother = true\n\n[x]\nmemories = 3\n";
    check("a value is changed in its place, its comment kept, another table's own key left", on(has).text === has.replace("memories = true #", "memories = false #") && back(on(has).text, true).text === has);
    const near = "[features]\nother = true\n";
    check("in a table that is there, the key alone is added, then taken out", on(near).addedTable === false && back(on(near).text, null, false).text === near, JSON.stringify(on(near)));
    const dotted = 'features.memories = true\n[a]\nb = 1\n';
    check("the dotted form is understood", on(dotted).text === dotted.replace("true", "false"), JSON.stringify(on(dotted)));
    check("a form it does not know is refused, never guessed", on("features = { memories = true }\n").ok === false && on('[features]\nmemories = "yes"\n').ok === false);
    check("a text of several lines is not read as settings", readSwitch('a = """\n[features]\nmemories = true\n"""\n', "features", "memories").value === null);
  }

  console.log("\nThe memory of Codex comes into the brain");
  const w = world("one");
  const CONFIG = 'model = "gpt"\n\n[features]\nmemories = true\n';
  put(join(w.x, "config.toml"), CONFIG);
  put(join(w.x, "auth.json"), "{}");
  const files = { "MEMORY.md": "# The handbook\n\nNever mock the database.\n", "memory_summary.md": "They like short sentences.\n", "raw_memories.md": "Raw.\n", "rollout_summaries/one.md": "What was done one day.\n", "skills/deploy/SKILL.md": "How they deploy.\n" };
  for (const [rel, text] of Object.entries(files)) put(join(w.x, "memories", rel), text);
  put(join(w.x, "memories", ".git", "HEAD"), "ref: refs/heads/main\n");
  put(join(w.x, "memories", "phase2_workspace_diff.md"), "a working file\n");
  put(join(w.x, "memories_v2", "MEMORY.md"), "The newer form.\n");
  // What Codex lays there by itself: its instructions, never a memory.
  put(join(w.x, "memories", "extensions", "ad_hoc", "instructions.md"), "# Ad-hoc notes\n");
  // Claude has a memory of its own on this computer, and settings of its own.
  const hers = join(w.home, ".claude", "projects", "C--work", "memory", "tone.md");
  put(hers, "Claude's own note.\n");
  const settings = join(w.home, ".claude", "settings.json");
  if (!existsSync(settings)) put(settings, '{"theme":"dark"}');
  const settingsBefore = read(settings);

  let r = w.codex("memory.mjs", "find");
  check("both of its folders are counted, its own history and working file apart, Claude's memory not at all", r.out?.files === 6 && r.out.projects.map((p) => p.project).join() === "codex-memories,codex-memories_v2", r.raw);
  check("the start has it to do", w.block().state === "todo" && w.block().files === 6, JSON.stringify(w.block()));
  r = w.codex("memory.mjs", "archive");
  check("nothing moves before a whole backup", r.out?.ok === false && existsSync(join(w.x, "memories", "MEMORY.md")), r.raw);
  r = w.codex("memory.mjs", "backup");
  check("the backup holds every file, checked", r.out?.verified === true && r.out.files === 6, r.raw);
  r = w.codex("memory.mjs", "archive");
  const day = existsSync(join(w.x, "memory-archive")) ? readdirSync(join(w.x, "memory-archive"))[0] : "";
  const kept = join(w.x, "memory-archive", day);
  check("the files are set beside, whole, and what is Codex's own stays", r.out?.archived === 6 && read(join(kept, "memories", "rollout_summaries", "one.md")) === files["rollout_summaries/one.md"] && existsSync(join(kept, "memories_v2", "MEMORY.md")) && existsSync(join(w.x, "memories", ".git", "HEAD")) && !existsSync(join(kept, "memories", ".git")), r.raw);
  check("no page is left in its folder", !existsSync(join(w.x, "memories", "MEMORY.md")));
  const lot = r.out?.ledgers?.[0]?.name;
  const items = w.codex("ledger.mjs", "next", lot, "--n", "10").out;
  check("each file is an item of a ledger, found again on the disk", items?.left === 6 && items.next.every((i) => i.ref.startsWith("codex-memory://") && existsSync(i.path)), JSON.stringify(items));
  check("the place kept for these addresses is the folder of the archives, not the one of its keys", w.config().sourceRoots?.["codex-memory"] === fwd(join(w.x, "memory-archive")), JSON.stringify(w.config().sourceRoots));
  const note = (title, ref) => w.run("codex", "capture.mjs", ["--title", title, "--type", "note", "--domains", "work", "--nature", "lesson", "--source", ref, "--no-commit"], `The text of ${title}.`);
  r = note("Never mock the database", items.next.find((i) => i.ref.endsWith("codex-memories/MEMORY.md") || /memories\/MEMORY\.md$/.test(i.ref)).ref);
  check("a note that names a file takes it out of the ledger", w.codex("ledger.mjs", "next", lot).out?.left === 5, r.raw);
  for (const i of w.codex("ledger.mjs", "next", lot, "--n", "10").out.next) w.codex("ledger.mjs", "skip", lot, String(i.n), "--why", "bench");
  w.codex("ledger.mjs", "close", lot, "--agreed");

  console.log("\nIts memory is switched off, and only its own");
  check("before the lock, a write into it passes", !w.refused("codex", "Write", { file_path: join(w.x, "memories", "new.md") }));
  r = w.codex("memory.mjs", "lock", "on");
  check("its own setting is off, the rest of its file untouched, a copy kept beside", r.out?.ok === true && read(join(w.x, "config.toml")) === CONFIG.replace("true", "false") && read(join(w.x, "config.toml.before-brain-memory")) === CONFIG, r.raw);
  check("the block is done", w.block().state === "done", JSON.stringify(w.block()));
  check("a write into its folders is refused, in both", w.refused("codex", "Write", { file_path: join(w.x, "memories", "new.md") }) && w.refused("codex", "Bash", { command: `echo x > "${fwd(join(w.x, "memories_v2", "new.md"))}"` }));
  const patch = (/** @type {string} */ what) => ({ command: `*** Begin Patch\n*** ${what}\n+x\n*** End Patch` });
  check("Codex's own way to change a file is refused there too, and only there", w.refused("codex", "apply_patch", patch(`Add File: ${fwd(join(w.x, "memories", "new.md"))}`)) && w.refused("codex", "apply_patch", patch(`Update File: ${fwd(join(w.home, "a.md"))}\n*** Move to: ${fwd(join(w.x, "memories", "a.md"))}`)) && !w.refused("codex", "apply_patch", patch(`Add File: ${fwd(join(w.home, "a.md"))}`)));
  check("its settings, its archives and a folder of that name elsewhere are not concerned", !w.refused("codex", "Write", { file_path: join(w.x, "config.toml") }) && !w.refused("codex", "Write", { file_path: join(w.x, "memory-archive", "x.md") }) && !w.refused("codex", "Write", { file_path: join(w.home, "work", "memories", "x.md") }));
  const agents = () => (existsSync(join(w.x, "AGENTS.md")) ? read(join(w.x, "AGENTS.md")) : "");
  check("its instructions say where to write instead, and name its own folder", agents().includes("~/.codex/memories") && !agents().includes("~/.claude/projects"), agents());
  check("Claude's memory, settings and lock are untouched", read(hers) === "Claude's own note.\n" && read(settings) === settingsBefore && w.config().memory === undefined && !w.refused("claude", "Write", { file_path: hers }), JSON.stringify(w.config()));
  check("and Claude's still shows as to do, in Claude", w.block("claude").state === "todo" && w.block("claude").files === 1, JSON.stringify(w.block("claude")));
  r = w.codex("memory.mjs", "lock", "on");
  check("locked twice, what it was before is still known", r.out?.ok === true && w.config().memoryOf.codex.before.value === true, JSON.stringify(w.config().memoryOf));

  console.log("\nThe uninstall gives it back");
  w.run("codex", "capture.mjs", ["--title", "No red buttons", "--type", "note", "--domains", "work", "--nature", "lesson", "--source", "chat://2026-12-25", "--no-commit"], "They do not like red.");
  r = w.codex("uninstall.mjs", "state");
  check("the state counts its files and what it learnt since", r.out?.goes?.memoryLock === true && JSON.stringify(r.out?.canGiveBack?.memory) === JSON.stringify({ files: 6, learnt: 1 }), r.raw);
  r = w.codex("uninstall.mjs", "go", "--give", "memory");
  check("every file is back in its place", r.out?.ok === true && Object.entries(files).every(([rel, text]) => existsSync(join(w.x, "memories", rel)) && read(join(w.x, "memories", rel)) === text) && read(join(w.x, "memories_v2", "MEMORY.md")) === "The newer form.\n", r.raw);
  check("its settings are as they were, to the byte", read(join(w.x, "config.toml")) === CONFIG, read(join(w.x, "config.toml")));
  check("what it learnt since is a list in its own folder, which its instructions tell it to read", existsSync(join(w.x, "brain-memory", "no-red-buttons.md")) && agents().includes("brain-memory/MEMORY.md") && /Before a task/.test(agents()) && !existsSync(join(w.home, ".claude", "brain-memory")), agents());
  check("a write into its memory passes again", !w.refused("codex", "Write", { file_path: join(w.x, "memories", "new.md") }));
  put(join(w.x, "memories", "new.md"), "Learnt without the brain.\n");
  r = w.codex("uninstall.mjs", "back");
  check("the plugin back: what was already in the brain leaves again, what is new waits to be read", r.out?.memoryLockWas === true && !existsSync(join(w.x, "memories", "MEMORY.md")) && w.codex("memory.mjs", "find").out?.files === 1 && !existsSync(join(w.x, "brain-memory")), r.raw);
  check("Claude's memory was not touched by any of it", read(hers) === "Claude's own note.\n" && read(settings) === settingsBefore);

  console.log("\nCodex as most people have it: its memory never turned on");
  {
    const v = world("two");
    const mine = 'model = "gpt"\n';
    put(join(v.x, "config.toml"), mine);
    check("nothing to bring in, only to be closed", v.block().state === "todo" && v.block().files === 0 && v.block().ownMemoryOn === true, JSON.stringify(v.block()));
    v.codex("memory.mjs", "lock", "on");
    check("closed, it stays so even if it is turned on by default one day", /\[features\]\nmemories = false\n$/.test(read(join(v.x, "config.toml"))) && v.block().state === "na", JSON.stringify(v.block()));
    v.codex("uninstall.mjs", "go");
    check("and the uninstall leaves the file as it was", read(join(v.x, "config.toml")) === mine, read(join(v.x, "config.toml")));

    put(join(v.x, "config.toml"), "[features]\nmemory_tool = true\n");
    v.codex("memory.mjs", "lock", "on");
    check("the former name of the setting, which Codex still reads, is the one switched off", read(join(v.x, "config.toml")) === "[features]\nmemory_tool = false\n", read(join(v.x, "config.toml")));
    v.codex("memory.mjs", "lock", "off");
    check("and given back", read(join(v.x, "config.toml")) === "[features]\nmemory_tool = true\n");
    const inline = "features = { memories = true }\n";
    put(join(v.x, "config.toml"), inline);
    let l = v.codex("memory.mjs", "lock", "on");
    check("settings written in a way it does not know: untouched, not locked, and it is said", l.out?.ok === false && read(join(v.x, "config.toml")) === inline && v.config().memoryOf.codex.lock !== true, l.raw);
    l = v.run("codex", "memory.mjs", ["lock", "on"], "", { CODEX_HOME: join(v.home, "elsewhere") });
    check("Codex living in another folder: nothing is written in this one, and it is said", l.out?.ok === false && /another folder/.test(l.raw), l.raw);
  }

  console.log("\nThe three gestures in one, for the person's window");
  {
    const v = world("four");
    put(join(v.x, "config.toml"), CONFIG);
    put(join(v.x, "memories", "MEMORY.md"), "One thing.\n");
    const line = v.codex("memory.mjs", "window");
    check("without a screen, no window opens and the line to paste is given", line.out?.opened === false && /memory\.mjs" bring$/.test(line.out.byHand) && existsSync(join(v.x, "memories", "MEMORY.md")), line.raw);
    const b = v.codex("memory.mjs", "bring");
    const after = v.codex("memory.mjs", "state").out;
    check("the files are copied, set aside and listed, and the memory is off", b.out?.ok === true && b.out.files === 1 && after.lock === true && after.found.files === 0 && after.left === 1 && read(join(v.x, "config.toml")).includes("memories = false"), b.raw);
    check("run again, it finds nothing to do", v.codex("memory.mjs", "bring").out?.files === 0);

    const note = (/** @type {string} */ title, /** @type {string} */ text) => v.run("codex", "capture.mjs", ["--title", title, "--type", "note", "--domains", "work", "--no-commit"], text);
    const lost = note("Closed on Mondays", "La librairie est ferm?e le lundi.");
    check("a text whose accents were lost in PowerShell is refused, with the way that keeps them", lost.code !== 0 && /--body-file/.test(lost.raw) && !existsSync(join(v.brain, "vault", "notes", "closed-on-mondays.md")), lost.raw);
    const fine = note("Opening hours", "Est-elle ouverte ? Oui, dès 9 h. Why?\nhttps://example.test/a?b=c");
    check("a question and an address with a question mark pass", fine.code === 0, fine.raw);
  }

  console.log("\nAn AI whose memory is not known");
  {
    const v = world("three");
    put(join(v.home, ".claude", "projects", "p", "memory", "a.md"), "Claude's.\n");
    check("nothing is counted, and Claude's memory is not taken for its own", v.run("vibe", "memory.mjs", ["find"]).out?.files === 0);
    const l = v.run("vibe", "memory.mjs", ["lock", "on"]);
    check("it gets the rule, and Claude's settings are left alone", l.out?.ok === true && v.config().memoryOf.vibe.lock === true && v.config().memory === undefined && existsSync(join(v.home, ".claude", "projects", "p", "memory", "a.md")), l.raw);
  }
} finally {
  for (let tries = 0; tries < 5; tries++) {
    try { rmSync(BASE, { recursive: true, force: true }); break; } catch { /* a file still held */ }
  }
}

console.log(`\n${total - failures} checks passed out of ${total}`);
process.exitCode = failures ? 1 : 0;
