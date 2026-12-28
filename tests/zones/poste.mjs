// tests/zones/poste.mjs - what one computer holds and the brain keeps
// (2026-12-04), on throwaway homes and a throwaway brain: the person's own
// scripts moved into the brain and linked back, asked once on a computer that
// receives them; the computer's file read through a second line of the global
// CLAUDE.md; that CLAUDE.md closed to the AI outside the plugins' blocks; the
// platform's settings, scheduled tasks and list of plugins copied at each
// save, the settings refused when they seem to hold a key.
//
//   node tests/zones/poste.mjs

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = join(tmpdir(), `hvb-poste-${process.pid}`);
const HOME = join(BASE, "home");
const HOME2 = join(BASE, "home2");
const BRAIN = join(BASE, "brain");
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
const fwd = (p) => p.replaceAll("\\", "/");
const read = (p) => readFileSync(p, "utf8");
const envOf = (home) => ({ ...process.env, HVBRAIN_HOME: home, HVBRAIN_DIR: BRAIN, HVBRAIN_NO_WINDOW: "1" });
const node = (script, args = [], { home = HOME, input } = {}) => {
  const r = spawnSync(process.execPath, [join(PLUGIN, "scripts", script), ...args], { env: envOf(home), encoding: "utf8", input });
  let out = null;
  try { out = JSON.parse(r.stdout); } catch {
    try { out = JSON.parse(r.stdout.trim().split("\n").pop()); } catch { out = null; }
  }
  return { code: r.status, out, raw: r.stdout + r.stderr };
};
const git = (...a) => spawnSync("git", ["-C", BRAIN, ...a], { encoding: "utf8" });
/** What the plugin's locks answer to a tool call: "deny", "ask" or "pass". */
const lock = (tool, input, home = HOME) => {
  const r = spawnSync(process.execPath, [join(PLUGIN, "scripts", "hook-locks.mjs"), "--computer-home", home], { env: envOf(home), input: JSON.stringify({ tool_name: tool, tool_input: input, cwd: BASE }), encoding: "utf8" });
  if (!r.stdout.trim()) return { decision: "pass", reason: "" };
  const o = JSON.parse(r.stdout).hookSpecificOutput ?? {};
  return { decision: o.permissionDecision, reason: String(o.permissionDecisionReason ?? "") };
};
const isLink = (p) => {
  try { return lstatSync(p).isSymbolicLink(); } catch { return false; }
};
const homeOf = (home, computer) => {
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(join(home, ".hypervibe-brain"), { recursive: true });
  writeFileSync(join(home, ".hypervibe-brain", "config.json"), JSON.stringify({ brain: fwd(BRAIN), computer }), "utf8");
};

try {
  homeOf(HOME, "poste-a");
  homeOf(HOME2, "poste-b");
  mkdirSync(join(BRAIN, "vault"), { recursive: true });
  writeFileSync(join(BRAIN, "brain.json"), JSON.stringify({ lang: "en", format: "en" }), "utf8");
  writeFileSync(join(BRAIN, ".gitignore"), "index/*.sqlite\n", "utf8");
  git("init", "-q", "-b", "main");
  git("config", "user.email", "bench@example.test");
  git("config", "user.name", "Bench");
  git("config", "commit.gpgsign", "false");
  git("add", "--", "brain.json", ".gitignore");
  git("commit", "-q", "-m", "a brain");

  // ------------------------------------------------------------------ the scripts
  console.log("\nThe person's own scripts live in the brain, linked from where the skills look for them");
  {
    const platform = join(HOME, ".claude", "scripts");
    const inBrain = join(BRAIN, "executive", "scripts");
    let r = node("executive.mjs", ["adopt-scripts"]);
    check("no folder of scripts: nothing to bring in, and it is said", r.out?.ok === false && /nothing to bring in/.test(r.out?.error ?? ""), r.raw);
    mkdirSync(join(platform, "lib"), { recursive: true });
    writeFileSync(join(platform, "tool.mjs"), "console.log('tool');\n", "utf8");
    writeFileSync(join(platform, "lib", "helper.mjs"), "export const x = 1;\n", "utf8");
    r = node("executive.mjs", ["candidates"]);
    check("the folder waits among what is left to bring in", r.out?.scripts?.files === 2, r.raw);
    r = node("executive.mjs", ["adopt-scripts"]);
    check("adopted: the files are in the brain, whole, and a copy was kept first", r.out?.ok === true && r.out.files === 2 && existsSync(join(inBrain, "tool.mjs")) && existsSync(join(inBrain, "lib", "helper.mjs")) && existsSync(join(r.out.backup ?? "", "tool.mjs")), r.raw);
    check("the old place is a link to the brain: a path written in a skill goes on working", isLink(platform) && read(join(platform, "lib", "helper.mjs")).includes("export const x"), r.raw);
    const ran = spawnSync(process.execPath, [join(platform, "tool.mjs")], { encoding: "utf8" });
    check("a script still runs from its old path", ran.stdout.trim() === "tool", ran.stdout + ran.stderr);
    r = node("executive.mjs", ["adopt-scripts"]);
    check("adopting twice changes nothing", r.out?.ok === true && r.out.already === true, r.raw);
    r = node("executive.mjs", ["state"]);
    check("the floor says they are in place, and nothing waits on the computer that brought them in", r.out?.scripts?.placed === "linked" && r.out.scripts.files === 2 && r.out.scripts.pending === null && !r.out.pending.some((p) => p.kind === "scripts"), JSON.stringify(r.out?.scripts));
    writeFileSync(join(inBrain, "tool.mjs"), "console.log('tool, changed');\n", "utf8");
    writeFileSync(join(inBrain, "new.mjs"), "console.log('new');\n", "utf8");
    r = node("trust.mjs", ["state"]);
    check("a script that changes, a script added: nothing is asked again where they are linked", r.out?.count === 0 && node("executive.mjs", ["place"]).out?.pending === undefined, r.raw);

    // Another computer receives the brain.
    const platform2 = join(HOME2, ".claude", "scripts");
    r = node("executive.mjs", ["place"], { home: HOME2 });
    check("on a computer that receives them, no link is laid before the person's approval", !existsSync(platform2) && r.out?.pending?.some((p) => p.kind === "scripts" && /never approved/.test(p.why)), r.raw);
    r = node("trust.mjs", ["state"], { home: HOME2 });
    check("they are among what waits for the person, as one thing, with their number of files", r.out?.count === 1 && r.out.scripts?.[0]?.files === 3, r.raw);
    const asked = lock("Bash", { command: `node "${fwd(join(PLUGIN, "scripts", "trust.mjs"))}" chat` }, HOME2);
    check("the confirmation in the conversation names them in plain words, and says it is asked once", asked.decision === "ask" && /Your own scripts \(3 files\)/.test(asked.reason) && /Asked once on this computer/.test(asked.reason), JSON.stringify(asked));
    r = node("trust.mjs", ["chat"], { home: HOME2 });
    check("allowed by the person: approved, and the link is laid", r.out?.ok === true && r.out.approved?.includes("scripts scripts") && r.out.left === 0 && isLink(platform2) && existsSync(join(platform2, "new.mjs")), r.raw);
    writeFileSync(join(inBrain, "tool.mjs"), "console.log('tool, changed again');\n", "utf8");
    r = node("trust.mjs", ["state"], { home: HOME2 });
    check("and there too, nothing is asked again when a script changes", r.out?.count === 0, r.raw);

    // A folder of its own where the link should stand is never written over.
    const HOME3 = join(BASE, "home3");
    homeOf(HOME3, "poste-c");
    mkdirSync(join(HOME3, ".claude", "scripts"), { recursive: true });
    writeFileSync(join(HOME3, ".claude", "scripts", "mine.mjs"), "1;\n", "utf8");
    r = node("executive.mjs", ["place"], { home: HOME3 });
    check("a folder of its own on another computer is left as it is, and it is said", r.out?.ok === false && r.out.left?.some((l) => /^scripts:/.test(l)) && existsSync(join(HOME3, ".claude", "scripts", "mine.mjs")), r.raw);
    r = node("executive.mjs", ["adopt-scripts"], { home: HOME3 });
    check("and it is not poured over the scripts the brain holds already", r.out?.ok === false && /holds scripts already/.test(r.out?.error ?? "") && existsSync(join(HOME3, ".claude", "scripts", "mine.mjs")) && !existsSync(join(inBrain, "mine.mjs")), r.raw);
  }

  // ------------------------------------------------------------------ a skill made in the platform's folder
  console.log("\nA skill made in the AI's own folder comes into the brain by itself, at the next save");
  {
    const skills = join(HOME, ".claude", "skills");
    const inBrain = join(BRAIN, "executive", "skills");
    const make = (name, { skillFile = true, minutesAgo = 20 } = {}) => {
      mkdirSync(join(skills, name, "scripts"), { recursive: true });
      if (skillFile) writeFileSync(join(skills, name, "SKILL.md"), `---\nname: ${name}\ndescription: A skill made in the platform's folder.\n---\n\n# ${name}\n`, "utf8");
      writeFileSync(join(skills, name, "LEARNINGS.md"), "What was learnt.\n", "utf8");
      writeFileSync(join(skills, name, "scripts", "run.mjs"), "console.log('run');\n", "utf8");
      const when = new Date(Date.now() - minutesAgo * 60_000);
      for (const f of [join(skills, name, "SKILL.md"), join(skills, name, "LEARNINGS.md"), join(skills, name, "scripts", "run.mjs")]) if (existsSync(f)) utimesSync(f, when, when);
    };
    make("made-here");
    make("just-now", { minutesAgo: 0 });
    make("account-skills", { skillFile: false });
    make(".hidden");
    let r = node("save.mjs");
    check("the skill is moved into the brain with everything it holds, and linked back: it is called as before", r.code === 0 && /now lives in the brain: made-here/.test(r.raw) && existsSync(join(inBrain, "made-here", "SKILL.md")) && existsSync(join(inBrain, "made-here", "scripts", "run.mjs")) && isLink(join(skills, "made-here")) && read(join(skills, "made-here", "LEARNINGS.md")) === "What was learnt.\n", r.raw);
    writeFileSync(join(skills, "made-here", "LEARNINGS.md"), "What was learnt.\nAnd one more thing.\n", "utf8");
    check("from then on, what is written through the AI's own folder is written in the brain", read(join(inBrain, "made-here", "LEARNINGS.md")).includes("one more thing"));
    check("it is approved on the computer where it was made: nothing waits", !node("executive.mjs", ["state"]).out?.pending?.some((p) => p.name === "made-here"));
    check("a skill still being written is left for the next save", !isLink(join(skills, "just-now")) && !existsSync(join(inBrain, "just-now")));
    check("a folder without a SKILL.md (the platform's own, or one other skills use) and a hidden folder are never moved", !isLink(join(skills, "account-skills")) && existsSync(join(skills, "account-skills", "LEARNINGS.md")) && !existsSync(join(inBrain, "account-skills")) && !existsSync(join(inBrain, ".hidden")));
    // Its name is taken in the brain: said, nothing moved.
    mkdirSync(join(inBrain, "taken"), { recursive: true });
    writeFileSync(join(inBrain, "taken", "SKILL.md"), "---\nname: taken\ndescription: Already in the brain.\n---\n", "utf8");
    make("taken");
    r = node("save.mjs");
    check("a skill whose name the brain holds already stays where it is, and it is said", /stays in the AI's own folder \(taken\)/.test(r.raw) && !isLink(join(skills, "taken")) && read(join(inBrain, "taken", "SKILL.md")).includes("Already in the brain"), r.raw);
    rmSync(join(skills, "taken"), { recursive: true, force: true });
    rmSync(join(inBrain, "taken"), { recursive: true, force: true });
    // A brain that says no.
    writeFileSync(join(BRAIN, "brain.json"), JSON.stringify({ lang: "en", format: "en", adoptSkills: false }), "utf8");
    make("not-wanted");
    node("save.mjs");
    check("a brain that says no (adoptSkills: false) moves nothing", !isLink(join(skills, "not-wanted")) && !existsSync(join(inBrain, "not-wanted")));
    writeFileSync(join(BRAIN, "brain.json"), JSON.stringify({ lang: "en", format: "en" }), "utf8");
    rmSync(join(skills, "not-wanted"), { recursive: true, force: true });
    rmSync(join(skills, "just-now"), { recursive: true, force: true });
  }

  // ------------------------------------------------------------------ the computer's file
  console.log("\nWhat is one computer's own has its file in the brain, read through a second line");
  const claudeMd = join(HOME, ".claude", "CLAUDE.md");
  const agents = join(BRAIN, "executive", "AGENTS.md");
  const computerFile = join(BRAIN, "executive", "computers", "poste-a.md");
  const block = "<!-- some-harness:rules -->\n## Rules of a harness\n- a rule kept by a plugin\n<!-- /some-harness:rules -->\n";
  {
    writeFileSync(claudeMd, `# My computer\n\nThe tools installed here.\n\n${block}`, "utf8");
    writeFileSync(agents, "# Who I am\n\nAlways in French.\n", "utf8");
    let s = node("instructions.mjs", ["state"]).out;
    check("the state names this computer's file, by the name the brain knows the computer by", s?.computer === "poste-a" && s.computerFile === fwd(computerFile) && s.computerFileExists === false && s.computerLine === `@${fwd(computerFile)}`, JSON.stringify(s));
    let r = node("instructions.mjs", ["link"]).out;
    check("no file for this computer yet: only the line of the person's instructions is laid", r?.ok && r.linked && r.computerLinked === false && !read(claudeMd).includes("computers/"), read(claudeMd).slice(0, 300));
    mkdirSync(dirname(computerFile), { recursive: true });
    writeFileSync(computerFile, "# This computer\n\nThe tools installed here.\n", "utf8");
    r = node("instructions.mjs", ["link"]).out;
    const lines = read(claudeMd).split("\n");
    const at = lines.indexOf(r?.line);
    check("the computer's line is laid right under the person's, with its comment, and the rest is left to the letter", r?.ok && r.computerLinked === true && at >= 0 && lines[at + 2] === r.computerLine && /computer/.test(lines[at + 1]) && read(claudeMd).endsWith(`# My computer\n\nThe tools installed here.\n\n${block}`), read(claudeMd).slice(0, 400));
    check("laying them twice changes nothing", node("instructions.mjs", ["link"]).out?.unchanged === true);
    s = node("instructions.mjs", ["state"]).out;
    check("the state says both are read, and counts as the person's own only what is neither a line of the brain nor a plugin's block", s?.linked === true && s.computerLinked === true && s.claudeMdOwnLines === 2, JSON.stringify(s));
    s = node("instructions.mjs", ["state"], { home: HOME2 }).out;
    check("another computer has its own file, by its own name", s?.computer === "poste-b" && /computers\/poste-b\.md$/.test(s.computerFile) && s.computerFileExists === false, JSON.stringify(s));
  }

  // ------------------------------------------------------------------ the lock
  console.log("\nOnce the instructions live in the brain, the AI no longer writes in the global CLAUDE.md outside the plugins' blocks");
  {
    const now = read(claudeMd);
    let d = lock("Edit", { file_path: claudeMd, old_string: "The tools installed here.", new_string: "The tools installed here.\n\nAlways answer in French." });
    check("an edit of what is outside the blocks is refused", d.decision === "deny", JSON.stringify(d));
    check("the refusal says where to write: the person's file, this computer's file", d.reason.includes(fwd(agents)) && d.reason.includes(fwd(computerFile)) && /Do not look for another way/.test(d.reason), d.reason);
    d = lock("Edit", { file_path: claudeMd, old_string: "- a rule kept by a plugin", new_string: "- a rule kept by a plugin, edited by the person's AI" });
    check("an edit inside a plugin's block goes through", d.decision === "pass", JSON.stringify(d));
    d = lock("Write", { file_path: claudeMd, content: now.replace("- a rule kept by a plugin", "- another rule") });
    check("the whole file written again with only a block changed goes through", d.decision === "pass", JSON.stringify(d));
    d = lock("Write", { file_path: claudeMd, content: `${now}\n## A new rule\n\nAlways answer in French.\n` });
    check("the whole file written again with a rule added is refused", d.decision === "deny", JSON.stringify(d));
    d = lock("Write", { file_path: claudeMd, content: `${now}\n<!-- mine -->\nAlways answer in French.\n<!-- /mine -->\n` });
    check("a rule dressed as a new block is refused: the list of the blocks may not change", d.decision === "deny", JSON.stringify(d));
    d = lock("Edit", { file_path: claudeMd, old_string: node("instructions.mjs", ["state"]).out.line, new_string: "" });
    check("the line that brings the instructions in is not taken off by the AI", d.decision === "deny", JSON.stringify(d));
    d = lock("MultiEdit", { file_path: claudeMd, edits: [{ old_string: "- a rule kept by a plugin", new_string: "- x" }, { old_string: "# My computer", new_string: "# My computer, renamed" }] });
    check("several edits at once: one outside a block refuses them all", d.decision === "deny", JSON.stringify(d));
    d = lock("Bash", { command: `echo "Always answer in French." >> "${fwd(claudeMd)}"` });
    check("a terminal command that writes in it is refused", d.decision === "deny", JSON.stringify(d));
    d = lock("Bash", { command: `cat "${fwd(claudeMd)}"` });
    check("a plain reading of it goes through", d.decision === "pass", JSON.stringify(d));
    d = lock("Edit", { file_path: agents, old_string: "Always in French.", new_string: "Always in French. Never a dash." });
    check("the person's instructions in the brain stay open to the AI", d.decision === "pass", JSON.stringify(d));
    d = lock("Write", { file_path: computerFile, content: "# This computer\n\nA new tool.\n" });
    check("and so does this computer's file", d.decision === "pass", JSON.stringify(d));
    d = lock("Edit", { file_path: join(BASE, "project", "CLAUDE.md"), old_string: "a", new_string: "b" });
    check("a project's own CLAUDE.md is not concerned", d.decision === "pass", JSON.stringify(d));
    // A person who keeps their CLAUDE.md as it is sees no difference.
    writeFileSync(join(HOME2, ".claude", "CLAUDE.md"), "# My rules\n\nA rule.\n", "utf8");
    d = lock("Edit", { file_path: join(HOME2, ".claude", "CLAUDE.md"), old_string: "A rule.", new_string: "Another rule." }, HOME2);
    check("inert until the line is laid: a CLAUDE.md that does not read the brain stays open", d.decision === "pass", JSON.stringify(d));
    const off = node("instructions.mjs", ["unlink"]).out;
    check("unlink takes both lines and their comments off, and gives the file back as it was", off?.ok && off.linked === false && read(claudeMd) === `# My computer\n\nThe tools installed here.\n\n${block}`, read(claudeMd).slice(0, 300));
    d = lock("Edit", { file_path: claudeMd, old_string: "The tools installed here.", new_string: "Other tools." });
    check("and the file is open again", d.decision === "pass", JSON.stringify(d));
    node("instructions.mjs", ["link"]);
  }

  // ------------------------------------------------------------------ another platform
  console.log("\nA platform that follows no import line is given a copy of the instructions, kept up to date from the brain");
  {
    const HOME7 = join(BASE, "home7");
    homeOf(HOME7, "poste-g");
    const envC = { ...envOf(HOME7), HVBRAIN_HOST: "codex" };
    const ins = (...args) => {
      const r = spawnSync(process.execPath, [join(PLUGIN, "scripts", "instructions.mjs"), ...args], { env: envC, encoding: "utf8" });
      try { return JSON.parse(r.stdout.trim().split("\n").pop()); } catch { return { raw: r.stdout + r.stderr }; }
    };
    const lockC = (tool, input) => {
      const r = spawnSync(process.execPath, [join(PLUGIN, "scripts", "hook-locks.mjs"), "--computer-home", HOME7], { env: envC, input: JSON.stringify({ tool_name: tool, tool_input: input, cwd: BASE }), encoding: "utf8" });
      if (!r.stdout.trim()) return { decision: "pass", reason: "" };
      const o = JSON.parse(r.stdout).hookSpecificOutput ?? {};
      return { decision: o.permissionDecision, reason: String(o.permissionDecisionReason ?? "") };
    };
    const theirs = join(HOME7, ".codex", "AGENTS.md");
    const other = "<!-- another-plugin:rules -->\n- a rule another plugin keeps\n<!-- /another-plugin:rules -->\n";
    const original = `# My notes for this AI\n\nA note of my own.\n\n${other}`;
    mkdirSync(dirname(theirs), { recursive: true });
    writeFileSync(theirs, original, "utf8");
    writeFileSync(join(BRAIN, "executive", "computers", "poste-g.md"), "# This computer\n\nIts tools are here.\n", "utf8");
    const agentsText = () => read(agents).trim();
    let s = ins("state");
    check("the state says which platform it is, the file it reads, and that it is given a copy", s.host === "codex" && s.mode === "copy" && s.hostFile === fwd(theirs) && s.linked === false && s.claudeMdOwnLines === 2, JSON.stringify(s));
    let d = lockC("Edit", { file_path: theirs, old_string: "A note of my own.", new_string: "Another note." });
    check("until the copy is laid, the platform's file stays open", d.decision === "pass", JSON.stringify(d));
    let r = ins("link");
    let now = read(theirs);
    check("the copy is laid at the top, in a block that says it is a copy and where to write", r.ok && r.mode === "copy" && now.startsWith("<!-- hypervibe-brain:instructions -->\n<!-- A copy, kept by Hypervibe Brain") && now.includes(fwd(agents)) && existsSync(r.copy ?? ""), now.slice(0, 400));
    check("it holds the person's instructions, then this computer's file", now.includes(agentsText()) && now.includes("Its tools are here.") && now.indexOf(agentsText()) < now.indexOf("Its tools are here."), now.slice(0, 600));
    check("what the file held is left to the letter below it: the person's own notes, another plugin's block", now.endsWith(`<!-- /hypervibe-brain:instructions -->\n\n${original}`), now.slice(-300));
    check("laying it twice changes nothing", ins("link").unchanged === true && read(theirs) === now);
    s = ins("state");
    check("the state then says it is read, up to date, and counts as the person's own only what is theirs", s.linked === true && s.fresh === true && s.computerLinked === true && s.claudeMdOwnLines === 2, JSON.stringify(s));
    // The brain changes: the copy follows.
    writeFileSync(agents, `${read(agents)}\nNever a long dash.\n`, "utf8");
    check("when the brain changes, the copy is said to be late", ins("state").fresh === false);
    r = ins("refresh");
    check("it is brought up to date, and the rest of the file does not move", r.refreshed === true && read(theirs).includes("Never a long dash.") && read(theirs).endsWith(`\n\n${original}`) && ins("refresh").refreshed === false && ins("state").fresh === true, read(theirs).slice(0, 300));
    writeFileSync(agents, `${read(agents)}\nAlways a list of things to do.\n`, "utf8");
    const saved = spawnSync(process.execPath, [join(PLUGIN, "scripts", "save.mjs")], { env: envC, encoding: "utf8" });
    check("each save brings it up to date by itself", /copy of the person's instructions the AI reads was brought up to date/.test(saved.stdout) && read(theirs).includes("Always a list of things to do."), saved.stdout + saved.stderr);
    // The lock.
    d = lockC("Edit", { file_path: theirs, old_string: "Never a long dash.", new_string: "Never a long dash, nor a short one." });
    check("a change in the copy is refused: it would be lost at the next save, the brain is where one writes", d.decision === "deny" && d.reason.includes(fwd(agents)) && /written again from the brain/.test(d.reason), JSON.stringify(d));
    d = lockC("Edit", { file_path: theirs, old_string: "A note of my own.", new_string: "A note of my own, and a new rule." });
    check("a change outside the blocks is refused too", d.decision === "deny", JSON.stringify(d));
    d = lockC("Edit", { file_path: theirs, old_string: "- a rule another plugin keeps", new_string: "- a rule another plugin keeps, edited" });
    check("a change inside another plugin's block goes through", d.decision === "pass", JSON.stringify(d));
    d = lockC("Edit", { file_path: join(HOME7, ".claude", "CLAUDE.md"), old_string: "a", new_string: "b" });
    check("another platform's file is not this one's to guard", d.decision === "pass", JSON.stringify(d));
    // What the platform would read instead, and a file it finds large.
    writeFileSync(join(HOME7, ".codex", "AGENTS.override.md"), "Read me first.\n", "utf8");
    check("a file the platform reads before this one is named: the copy would not be read", ins("state").shadowedBy === fwd(join(HOME7, ".codex", "AGENTS.override.md")));
    rmSync(join(HOME7, ".codex", "AGENTS.override.md"));
    const before = read(agents);
    writeFileSync(agents, `${before}\n${"A long rule that fills the file. ".repeat(1200)}\n`, "utf8");
    ins("refresh");
    s = ins("state");
    check("a file larger than what the platform finds comfortable is said, with both sizes", s.large?.above === 32768 && s.large.bytes > 32768 && s.shadowedBy === undefined, JSON.stringify(s.large));
    writeFileSync(agents, before, "utf8");
    ins("refresh");
    // Taking it off gives the file back as it was.
    r = ins("unlink");
    check("taking the copy off gives the file back as it was", r.ok && r.linked === false && read(theirs) === original && ins("unlink").unchanged === true, read(theirs).slice(0, 200));
    check("with no copy laid, nothing is refreshed and nothing is written", ins("refresh").refreshed === false && read(theirs) === original);
    // The same brain, read by Claude Code on another computer, is still brought in by a line.
    s = node("instructions.mjs", ["state"]).out;
    check("the original platform is untouched: it follows its lines", s?.host === "claude" && s.mode === "line" && s.linked === true && s.fresh === undefined, JSON.stringify(s));
    git("checkout", "-q", "--", "executive/AGENTS.md");
    rmSync(join(BRAIN, "executive", "computers", "poste-g.md"), { force: true });
  }

  // ------------------------------------------------------------------ the copies
  console.log("\nWhat cannot be linked is copied into the brain at each save: the settings, the scheduled tasks, the list of the plugins");
  {
    const settings = join(HOME, ".claude", "settings.json");
    const kept = join(BRAIN, "executive", "computers", "poste-a.settings.json");
    const task = (home, name, text) => {
      mkdirSync(join(home, ".claude", "scheduled-tasks", name), { recursive: true });
      writeFileSync(join(home, ".claude", "scheduled-tasks", name, "SKILL.md"), text, "utf8");
    };
    writeFileSync(settings, JSON.stringify({ env: { ENABLE_LSP_TOOL: "1" }, enabledPlugins: { "tool@market": true, "local@uploads": true, "mine@folder": false }, effortLevel: "high" }), "utf8");
    task(HOME, "weekly-review", "---\nname: weekly-review\ndescription: The review of the week.\n---\n\nRead the week.\n");
    task(HOME, "daily-care", "---\nname: daily-care\ndescription: The care of each day.\n---\n\nCare.\n");
    // Three plugins: from a marketplace on GitHub, from a folder of the computer that follows a repository, from a file uploaded in the app.
    const plugins = join(HOME, ".claude", "plugins");
    const uploads = join(plugins, "marketplaces", "uploads");
    const folder = join(BASE, "dev", "mine");
    for (const [dir, manifest] of [[join(uploads, "local"), { name: "local", version: "3.1.0", repository: "https://example.test/acme/local" }], [folder, { name: "mine", version: "0.2.0" }], [join(plugins, "cache", "market", "tool", "1.4.0"), { name: "tool", version: "1.4.0" }]]) {
      mkdirSync(join(dir, ".claude-plugin"), { recursive: true });
      writeFileSync(join(dir, ".claude-plugin", "plugin.json"), JSON.stringify(manifest), "utf8");
    }
    spawnSync("git", ["-C", folder, "init", "-q"]);
    spawnSync("git", ["-C", folder, "remote", "add", "origin", ["https://someone:", "a-pass", "@example.test/acme/mine.git"].join("")]);
    // The plugin of the folder as the platform keeps it: its registry names a copy made in the cache on the
    // day it was installed (0.1.0), and the platform reads the folder itself, where the plugin went on (0.2.0).
    const stale = join(plugins, "cache", "folder", "mine", "0.1.0");
    mkdirSync(join(stale, ".claude-plugin"), { recursive: true });
    writeFileSync(join(stale, ".claude-plugin", "plugin.json"), JSON.stringify({ name: "mine", version: "0.1.0" }), "utf8");
    writeFileSync(join(folder, ".claude-plugin", "marketplace.json"), JSON.stringify({ name: "folder", plugins: [{ name: "mine", source: "./" }] }), "utf8");
    writeFileSync(join(plugins, "installed_plugins.json"), JSON.stringify({ version: 2, plugins: { "tool@market": [{ installPath: join(plugins, "cache", "market", "tool", "1.4.0"), version: "1.4.0" }], "local@uploads": [{ installPath: join(uploads, "local"), version: "2.0.0" }], "mine@folder": [{ installPath: stale, version: "0.1.0" }] } }), "utf8");
    writeFileSync(join(plugins, "known_marketplaces.json"), JSON.stringify({ market: { source: { source: "github", repo: "acme/market" } }, uploads: { source: { source: "directory", path: uploads } }, folder: { source: { source: "directory", path: folder } } }), "utf8");

    let r = node("platform-keep.mjs", ["copy"]);
    check("the copy is made: the settings under this computer's name, each task's instructions, the list of the plugins", r.out?.ok === true && JSON.parse(read(kept)).effortLevel === "high" && JSON.parse(read(kept)).env.ENABLE_LSP_TOOL === "1" && existsSync(join(BRAIN, "executive", "scheduled-tasks", "weekly-review", "SKILL.md")) && r.out.tasks.added.length === 2 && r.out.plugins.plugins === 3, r.raw);
    const list = JSON.parse(read(join(BRAIN, "executive", "plugins.json"))).computers["poste-a"].plugins;
    const by = Object.fromEntries(list.map((p) => [p.plugin, p]));
    check("a plugin of a marketplace: its repository, and how to install it again", by["tool@market"]?.from.kind === "marketplace" && by["tool@market"].from.repository === "https://github.com/acme/market" && by["tool@market"].version === "1.4.0" && by["tool@market"].on === true, JSON.stringify(by["tool@market"]));
    check("a plugin installed from a folder: its path, and the repository that folder follows, without what its address carried", by["mine@folder"]?.from.kind === "folder" && by["mine@folder"].from.path === fwd(folder) && by["mine@folder"].from.repository === "https://example.test/acme/mine.git" && by["mine@folder"].on === false, JSON.stringify(by["mine@folder"]));
    check("and the version kept is the one of the folder the platform reads, not of the copy its registry names", by["mine@folder"]?.version === "0.2.0", JSON.stringify(by["mine@folder"]));
    check("a plugin uploaded as a file: said so, with the repository its manifest names and the version it really runs", by["local@uploads"]?.from.kind === "upload" && by["local@uploads"].from.repository === "https://example.test/acme/local" && by["local@uploads"].version === "3.1.0", JSON.stringify(by["local@uploads"]));
    check("nothing of the address's own secret is kept", !read(join(BRAIN, "executive", "plugins.json")).includes("a-pass"));
    r = node("platform-keep.mjs", ["copy"]);
    check("a copy that changes nothing writes nothing", r.out?.settings.changed === false && r.out.plugins.changed === false && !r.out.tasks.added.length && !r.out.tasks.updated.length, r.raw);

    // Settings that seem to hold a key are not copied.
    const before = read(kept);
    const value = ["s3cr3t", "x".repeat(18)].join("-");
    writeFileSync(settings, JSON.stringify({ env: { ENABLE_LSP_TOOL: "1", SERVICE_PASSWORD: value }, effortLevel: "low" }), "utf8");
    r = node("platform-keep.mjs", ["copy"]);
    check("settings whose env block seems to hold a key are refused, whole: the copy of before stays", r.code === 1 && r.out?.settings.refused === true && read(kept) === before, r.raw);
    check("the refusal names the variable, never its value", r.out?.settings.variables?.join() === "SERVICE_PASSWORD" && !r.raw.includes(value) && /vault/.test(r.out.settings.error), r.raw);
    check("the tasks and the plugins are copied all the same", r.out?.tasks.ok === true && r.out.plugins.ok === true, r.raw);
    r = node("save.mjs", ["--now"]);
    check("the save says so and ends in failure, so that the evening's alert tells the person", r.code === 1 && /NOT kept: the platform's settings were NOT copied/.test(r.raw) && !r.raw.includes(value), r.raw);
    writeFileSync(settings, JSON.stringify({ env: { ENABLE_LSP_TOOL: "1", MAX_OUTPUT_TOKENS: "32000" }, effortLevel: "low" }), "utf8");
    r = node("platform-keep.mjs", ["copy"]);
    check("a switch or a number under a name that says token is no key: copied", r.code === 0 && JSON.parse(read(kept)).effortLevel === "low", r.raw);

    // The tasks: added and updated, never taken out by a copy.
    task(HOME, "weekly-review", "---\nname: weekly-review\ndescription: The review of the week.\n---\n\nRead the week, then write.\n");
    rmSync(join(HOME, ".claude", "scheduled-tasks", "daily-care"), { recursive: true, force: true });
    r = node("platform-keep.mjs", ["copy"]);
    check("a task that changed is updated; one that left this computer stays in the brain, and is named", r.out?.tasks.updated.join() === "weekly-review" && r.out.tasks.notHere.join() === "daily-care" && existsSync(join(BRAIN, "executive", "scheduled-tasks", "daily-care", "SKILL.md")), r.raw);
    task(HOME2, "weekly-review", "my own version here\n");
    r = node("platform-keep.mjs", ["restore-tasks"], { home: HOME2 });
    check("on a new computer the tasks are put back; one already there with other instructions is left as it is", r.out?.ok && r.out.restored.join() === "daily-care" && r.out.left?.join() === "weekly-review" && read(join(HOME2, ".claude", "scheduled-tasks", "daily-care", "SKILL.md")).includes("Care.") && read(join(HOME2, ".claude", "scheduled-tasks", "weekly-review", "SKILL.md")) === "my own version here\n", r.raw);
    r = node("platform-keep.mjs", ["restore-tasks", "--name", "weekly-review", "--force"], { home: HOME2 });
    check("--force writes the brain's over it, one task named", r.out?.restored.join() === "weekly-review" && read(join(HOME2, ".claude", "scheduled-tasks", "weekly-review", "SKILL.md")).includes("then write"), r.raw);
    check("a task the brain does not keep is refused by its name", node("platform-keep.mjs", ["restore-tasks", "--name", "../x"], { home: HOME2 }).out?.ok === false);
    r = node("platform-keep.mjs", ["forget-task", "daily-care"]);
    check("a task no longer wanted is taken out of the brain, asked", r.out?.ok && !existsSync(join(BRAIN, "executive", "scheduled-tasks", "daily-care")), r.raw);

    // The save takes the copies at once, and leaves at rest what a hand is writing.
    writeFileSync(join(BRAIN, "executive", "scripts", "draft.mjs"), "// being written\n", "utf8");
    git("add", "--", "executive");
    git("commit", "-q", "-m", "the floor");
    writeFileSync(settings, JSON.stringify({ env: { ENABLE_LSP_TOOL: "1" }, effortLevel: "medium" }), "utf8");
    task(HOME, "monthly", "---\nname: monthly\ndescription: Each month.\n---\n\nMonth.\n");
    writeFileSync(join(BRAIN, "executive", "scripts", "draft.mjs"), "// being written, still\n", "utf8");
    r = node("save.mjs");
    const took = git("show", "--name-only", "--format=", "HEAD").stdout.split("\n").map((l) => l.trim()).filter(Boolean);
    check("a save copies first, and commits the copies at once", r.code === 0 && took.includes("executive/computers/poste-a.settings.json") && took.includes("executive/scheduled-tasks/monthly/SKILL.md"), `${r.raw}\n${took.join(", ")}`);
    check("what a hand is still writing beside them waits for its rest", !took.includes("executive/scripts/draft.mjs"), took.join(", "));
    // A brain that says no.
    writeFileSync(join(BRAIN, "brain.json"), JSON.stringify({ lang: "en", format: "en", keepPlatform: false }), "utf8");
    writeFileSync(settings, JSON.stringify({ env: { ENABLE_LSP_TOOL: "1" }, effortLevel: "max" }), "utf8");
    node("save.mjs", ["--now"]);
    check("a brain that says no (keepPlatform: false) is copied nothing", JSON.parse(read(kept)).effortLevel === "medium", read(kept));
    r = node("platform-keep.mjs", ["state"]);
    check("the state says what is kept, for which computers", r.out?.ok && r.out.settings.kept === true && r.out.tasks.kept.includes("monthly") && r.out.plugins.computers["poste-a"]?.plugins === 3, r.raw);
    check("the copies name no home of the bench by accident: the settings are this computer's alone", readdirSync(join(BRAIN, "executive", "computers")).sort().join() === "poste-a.md,poste-a.settings.json");
  }

  // ------------------------------------------------------------------ a brain that arrives
  console.log("\nOn a computer that receives the brain, the start offers what the other computer had, and the person chooses");
  {
    const stepOf = (home, id) => {
      const r = node("start.mjs", ["state"], { home });
      return r.out?.steps?.find((x) => x.id === id) ?? { raw: r.raw.slice(0, 300) };
    };
    let r = node("platform-keep.mjs", ["missing"], { home: HOME2 });
    check("what is missing there is said: the task this computer does not have, with what it says it does", r.out?.ok && r.out.tasks.length === 1 && r.out.tasks[0].name === "monthly" && r.out.tasks[0].description === "Each month.", r.raw);
    const by = Object.fromEntries((r.out?.plugins ?? []).map((p) => [p.plugin, p]));
    check("and the plugins of the other computer, each with where it comes from and whether it was on", r.out?.plugins.length === 3 && by["tool@market"]?.from.repository === "https://github.com/acme/market" && by["tool@market"].onComputer === "poste-a" && by["mine@folder"]?.from.kind === "folder" && typeof by["mine@folder"].wasOn === "boolean" && by["local@uploads"]?.from.kind === "upload", r.raw);
    {
      // On that computer (a Mac), the person added one of them in the Claude app: Claude Code's registry says nothing of it.
      const rpm = join(HOME2, "Library", "Application Support", "Claude", "local-agent-mode-sessions", "account", "organisation", "rpm");
      mkdirSync(join(rpm, "plugin_01Local", ".claude-plugin"), { recursive: true });
      writeFileSync(join(rpm, "plugin_01Local", ".claude-plugin", "plugin.json"), JSON.stringify({ name: "local", version: "3.2.0", repository: "https://example.test/acme/local" }), "utf8");
      const manifest = (plugins) => writeFileSync(join(rpm, "manifest.json"), JSON.stringify({ lastUpdated: 5, plugins }), "utf8");
      manifest([{ id: "plugin_01Local", name: "local", marketplaceName: "My Uploads", marketplaceKind: "account_uploads" }]);
      const left = node("platform-keep.mjs", ["missing"], { home: HOME2 });
      check("a plugin added in the Claude app there is not missing", left.out?.plugins.length === 2 && !left.out.plugins.some((p) => p.plugin === "local@uploads"), left.raw);
      const listed = spawnSync(process.execPath, ["--input-type=module", "-e", `import { pluginsHere } from ${JSON.stringify(pathToFileURL(join(PLUGIN, "scripts", "platform-keep.mjs")).href)}; console.log(JSON.stringify(pluginsHere()));`], { env: envOf(HOME2), encoding: "utf8" });
      const mine = JSON.parse(listed.stdout || "[]").find((p) => p.plugin === "local@my-uploads");
      check("and it is in the list of that computer's plugins, with its version and how to install it again", mine?.version === "3.2.0" && mine.from.kind === "upload" && mine.from.repository === "https://example.test/acme/local", listed.stdout + listed.stderr);
      manifest([]);
    }
    r = node("platform-keep.mjs", ["missing"]);
    check("on the computer they come from, nothing is missing", r.out?.ok && r.out.tasks.length === 0 && r.out.plugins.length === 0, r.raw);
    let step = stepOf(HOME2, "belongings");
    check("the start's step is to do on the computer that receives the brain, with how many of each", step.state === "todo" && step.tasks === 1 && step.plugins === 3, JSON.stringify(step));
    step = stepOf(HOME, "belongings");
    check("on the computer that made the brain nothing is missing, but its own tasks have no planning in the brain yet: to do, with how many", step.state === "todo" && step.tasks === 0 && step.plugins === 0 && step.unplanned === 2, JSON.stringify(step));
    r = spawnSync(process.execPath, [join(PLUGIN, "scripts", "platform-keep.mjs"), "planning-set"], { env: envOf(HOME), input: JSON.stringify([{ taskId: "weekly-review", cronExpression: "0 18 * * 0" }, { taskId: "monthly", cronExpression: "0 9 1 * *" }]), encoding: "utf8" });
    check("once their planning is noted, the step does not apply there any more", stepOf(HOME, "belongings").state === "na", r.stdout + r.stderr);
    r = node("start.mjs", ["state"], { home: HOME2 });
    check("it is a step of the part of the executive floor, after the instructions", JSON.stringify(r.out?.parts?.find((p) => p.id === "executive")?.steps) === '["executive","instructions","belongings","keys"]', JSON.stringify(r.out?.parts?.find((p) => p.id === "executive")));
    r = node("platform-keep.mjs", ["restore-tasks", "--name", "monthly", "--name", "no-such-task"], { home: HOME2 });
    check("a task the brain does not keep among those chosen: refused, nothing put back", r.out?.ok === false && !existsSync(join(HOME2, ".claude", "scheduled-tasks", "monthly")), r.raw);
    r = node("platform-keep.mjs", ["restore-tasks", "--name", "monthly", "--name", "weekly-review"], { home: HOME2 });
    check("the tasks the person chose are put back, and only those", r.out?.ok && r.out.restored.join() === "monthly" && read(join(HOME2, ".claude", "scheduled-tasks", "monthly", "SKILL.md")).includes("Month."), r.raw);
    step = stepOf(HOME2, "belongings");
    check("nothing is installed by itself: the plugins still wait for the person's choice", step.state === "todo" && step.tasks === 0 && step.plugins === 3 && !existsSync(join(HOME2, ".claude", "plugins")), JSON.stringify(step));
    r = node("start.mjs", ["mark", "belongings", "done"], { home: HOME2 });
    check("once they have chosen, the step is settled, whatever they left out", stepOf(HOME2, "belongings").state === "done", r.raw);
    // The scripts are part of the executive step.
    step = stepOf(HOME, "executive");
    check("the scripts the brain holds count in the executive floor's step", step.scripts === 4 && step.state !== "na", JSON.stringify(step));
    const HOME4 = join(BASE, "home4");
    homeOf(HOME4, "poste-d");
    step = stepOf(HOME4, "executive");
    check("on a computer where they are not placed yet, the step is to do", step.state === "todo" && step.unplaced >= 1, JSON.stringify(step));
  }

  // ------------------------------------------------------------------ the planning of the tasks
  console.log("\nThe planning of the scheduled tasks is noted in the brain when it moves, by a hook after the platform's own tools");
  {
    const HOME5 = join(BASE, "home5");
    homeOf(HOME5, "poste-e");
    const task5 = (name, text) => {
      mkdirSync(join(HOME5, ".claude", "scheduled-tasks", name), { recursive: true });
      writeFileSync(join(HOME5, ".claude", "scheduled-tasks", name, "SKILL.md"), text, "utf8");
    };
    const hookTasks = (tool, input, response) => spawnSync(process.execPath, [join(PLUGIN, "scripts", "hook-tasks.mjs")], { env: envOf(HOME5), input: JSON.stringify({ tool_name: tool, tool_input: input, tool_response: response }), encoding: "utf8" });
    const planning = () => node("platform-keep.mjs", ["planning"], { home: HOME5 }).out;
    const T = "mcp__scheduled-tasks__";
    task5("morning", "---\nname: morning\ndescription: Each morning.\n---\n\nMorning.\n");
    task5("by-hand", "---\nname: by-hand\ndescription: Made by hand in the application.\n---\n\nHand.\n");
    let r = hookTasks(`${T}create_scheduled_task`, { taskId: "morning", title: "The morning", description: "Each morning.", cronExpression: "0 9 * * 1", model: "a-model", prompt: "Morning." }, [{ type: "text", text: 'Scheduled task "morning" created.' }]);
    let p = planning();
    check("a task the AI created: its planning is noted (when, with which model, on), and the hook says nothing", r.status === 0 && !r.stdout.trim() && p?.tasks?.morning?.cron === "0 9 * * 1" && p.tasks.morning.model === "a-model" && p.tasks.morning.enabled === true && p.tasks.morning.title === "The morning", JSON.stringify(p));
    check("its instructions are not kept twice: the planning holds no prompt", !read(join(BRAIN, "executive", "scheduled-tasks.json")).includes("Morning."));
    check("a task made by hand in the application has no planning yet: it is named", p?.unplanned?.join() === "by-hand", JSON.stringify(p));
    r = node("platform-keep.mjs", ["copy"], { home: HOME5 });
    check("the copy says so too, and still copies its instructions", r.out?.tasks.unplanned?.join() === "by-hand" && existsSync(join(BRAIN, "executive", "scheduled-tasks", "by-hand", "SKILL.md")), r.raw);
    check("the start's step is then to do on that computer, with how many", (() => { const s = node("start.mjs", ["state"], { home: HOME5 }).out?.steps?.find((x) => x.id === "belongings"); return s?.unplanned === 1 && s.state === "todo"; })());
    hookTasks(`${T}update_scheduled_task`, { taskId: "morning", enabled: false }, "updated");
    hookTasks(`${T}update_scheduled_task`, { taskId: "morning", fireAt: "2027-01-05T09:00:00+01:00" }, "updated");
    p = planning();
    check("a change keeps what it does not name, and a single moment replaces the cron", p?.tasks.morning.enabled === false && p.tasks.morning.fireAt === "2027-01-05T09:00:00+01:00" && p.tasks.morning.cron === undefined && p.tasks.morning.model === "a-model", JSON.stringify(p));
    hookTasks(`${T}create_scheduled_task`, { taskId: "morning", cronExpression: "0 7 * * *", prompt: "x" }, 'The call is refused: the name "morning" is already in use; call again with "morning-2".');
    check("a call the platform refused changes nothing", planning()?.tasks.morning.fireAt === "2027-01-05T09:00:00+01:00");
    hookTasks("mcp__other__create_something", { taskId: "morning", cronExpression: "0 1 * * *" }, "created");
    check("another tool is not read", planning()?.tasks.morning.cron === undefined);
    // A listing carries the whole planning: what was done by hand is caught up with.
    const listing = JSON.stringify([{ taskId: "morning", description: "Each morning.", cronExpression: "0 9 * * 1", enabled: true, model: "a-model", path: "x" }, { taskId: "by-hand", title: "By hand", description: "Made by hand.", cronExpression: "30 14 * * *", enabled: true }]);
    hookTasks(`${T}list_scheduled_tasks`, {}, [{ type: "text", text: listing }]);
    p = planning();
    check("a listing of the tasks records the whole planning: nothing is left unknown", p?.tasks["by-hand"]?.cron === "30 14 * * *" && p.tasks.morning.cron === "0 9 * * 1" && p.unplanned.length === 0, JSON.stringify(p));
    hookTasks(`${T}delete_scheduled_task`, { taskId: "by-hand" }, 'Scheduled task "by-hand" deleted. Its SKILL.md file was left in place.');
    p = planning();
    check("a task deleted leaves the planning, though its file is still on the disk", !p?.tasks["by-hand"] && p.gone.includes("by-hand") && existsSync(join(HOME5, ".claude", "scheduled-tasks", "by-hand", "SKILL.md")), JSON.stringify(p));
    task5("by-hand", "---\nname: by-hand\ndescription: Changed after it was deleted.\n---\n\nHand.\n");
    r = node("platform-keep.mjs", ["copy"], { home: HOME5 });
    check("and the copy no longer feeds its instructions from that leftover file", r.out?.tasks.tasks === 1 && !read(join(BRAIN, "executive", "scheduled-tasks", "by-hand", "SKILL.md")).includes("Changed after"), r.raw);
    r = spawnSync(process.execPath, [join(PLUGIN, "scripts", "platform-keep.mjs"), "planning-set"], { env: envOf(HOME5), input: `Here are the tasks:\n${listing}\n`, encoding: "utf8" });
    check("the same by a command, for a platform whose tools the hook does not know", JSON.parse(r.stdout).ok === true && planning()?.tasks["by-hand"]?.cron === "30 14 * * *" && !planning().gone.includes("by-hand"), r.stdout + r.stderr);
    hookTasks(`${T}delete_scheduled_task`, { taskId: "by-hand" }, "deleted");
    rmSync(join(HOME5, ".claude", "scheduled-tasks", "by-hand"), { recursive: true, force: true });
    node("platform-keep.mjs", ["copy"], { home: HOME5 });
    check("a task deleted whose file has left the disk too is no longer remembered at all", !planning()?.gone.includes("by-hand") && !read(join(BRAIN, "executive", "scheduled-tasks.json")).includes("by-hand"), JSON.stringify(planning()));
    r = spawnSync(process.execPath, [join(PLUGIN, "scripts", "hook-tasks.mjs")], { env: envOf(HOME5), input: "not json", encoding: "utf8" });
    check("the hook never fails, whatever it is handed", r.status === 0 && !r.stdout.trim() && !r.stderr.trim(), r.stdout + r.stderr);
    // On a computer that receives the brain, the task comes with its planning.
    r = node("platform-keep.mjs", ["missing"], { home: HOME2 });
    const m = r.out?.tasks?.find((t) => t.name === "morning");
    check("on another computer the task is offered with the planning the first one kept", m?.planning?.cron === "0 9 * * 1" && m.planning.model === "a-model" && m.planning.onComputer === "poste-e", JSON.stringify(m));
    const kept = JSON.parse(read(join(BRAIN, "executive", "scheduled-tasks.json")));
    check("the planning is kept by computer, and says what it is", Object.keys(kept.computers).includes("poste-e") && kept.computers["poste-e"].tasks.morning.cron === "0 9 * * 1" && /^When each scheduled task runs/.test(kept.what), JSON.stringify(kept).slice(0, 300));
  }

  // ------------------------------------------------------------------ the services plugged in
  console.log("\nThe services plugged into the AI are listed in the brain, without a value");
  {
    const HOME6 = join(BASE, "home6");
    homeOf(HOME6, "poste-f");
    const secret = ["sk", "live", "x".repeat(30)].join("-");
    writeFileSync(join(HOME6, ".claude.json"), JSON.stringify({
      numStartups: 3,
      mcpServers: {
        docs: { type: "http", url: `https://docs.example.test/mcp?key=${secret}` },
        files: { type: "http", url: "https://someone:pw@files.example.test/mcp", headers: { Authorization: `Bearer ${secret}` } },
        local: { command: "node", args: ["server.mjs", "--token", secret], env: { SERVICE_TOKEN: secret, REGION: "eu" } },
      },
      claudeAiMcpEverConnected: ["claude.ai Mail", "claude.ai Calendar"],
    }), "utf8");
    let r = node("platform-keep.mjs", ["copy"], { home: HOME6 });
    const file = join(BRAIN, "executive", "connectors.json");
    const mine = JSON.parse(read(file)).computers["poste-f"];
    const by = Object.fromEntries(mine.servers.map((s) => [s.name, s]));
    check("the servers declared are listed: their name and how each is reached", r.out?.connectors.servers === 3 && by.docs.url === "https://docs.example.test/mcp" && by.docs.reach === "http" && by.local.reach === "program" && by.local.command === "node", r.raw);
    check("never a value: an address loses its key and its sign-in, an argument that looks like a secret is left out, a variable is its name alone", !read(file).includes(secret) && !read(file).includes("pw@") && by.files.url === "https://files.example.test/mcp" && by.files.headers.join() === "Authorization" && by.local.variables.join() === "REGION,SERVICE_TOKEN" && by.local.args[2].startsWith("<left out"), read(file).slice(0, 900));
    check("the connectors of the account that were plugged in once are named", mine.account.join() === "Calendar,Mail", JSON.stringify(mine.account));
    check("a copy that changes nothing writes nothing", node("platform-keep.mjs", ["copy"], { home: HOME6 }).out?.connectors.changed === false);
    writeFileSync(join(HOME2, ".claude.json"), JSON.stringify({ mcpServers: { docs: { type: "http", url: "https://docs.example.test/mcp" } }, claudeAiMcpEverConnected: ["claude.ai Mail"] }), "utf8");
    r = node("platform-keep.mjs", ["missing"], { home: HOME2 });
    check("on a computer that receives the brain, the services it does not have are offered, by their name", r.out?.connectors.servers.map((s) => s.name).join() === "files,local" && r.out.connectors.account.map((a) => a.name).join() === "Calendar" && r.out.connectors.servers[0].onComputer === "poste-f", JSON.stringify(r.out?.connectors));
    r = node("platform-keep.mjs", ["connectors"]);
    check("the brain says which services each computer has", r.out?.ok && r.out.computers["poste-f"]?.servers.length === 3, r.raw);
    const git2 = spawnSync(process.execPath, [join(PLUGIN, "scripts", "save.mjs")], { env: envOf(HOME6), encoding: "utf8" });
    const took = git("show", "--name-only", "--format=", "HEAD").stdout.split("\n").map((l) => l.trim()).filter(Boolean);
    check("the two lists are saved at once with the rest of what the plugin copies", took.includes("executive/connectors.json") && took.includes("executive/scheduled-tasks.json"), `${git2.stdout}${git2.stderr}\n${took.join(", ")}`);
  }

  // ------------------------------------------------------------------ the host
  console.log("\nThe plugin knows which AI platform it runs in, and what that platform calls its own");
  {
    const hostOf = (id) => {
      const r = spawnSync(process.execPath, [join(PLUGIN, "scripts", "hosts.mjs")], { env: { ...envOf(HOME), ...(id ? { HVBRAIN_HOST: id } : {}) }, encoding: "utf8" });
      try { return JSON.parse(r.stdout); } catch { return { raw: r.stdout + r.stderr }; }
    };
    let h = hostOf("");
    check("the original plugin runs in Claude Code, and names its folders from the person's home", h.here === "claude" && h.host?.places.skills === fwd(join(HOME, ".claude", "skills")) && h.host.places.instructions === fwd(join(HOME, ".claude", "CLAUDE.md")) && h.host.instructions.imports === true && h.host.headless.command === "claude", JSON.stringify(h).slice(0, 400));
    h = hostOf("codex");
    check("another platform has its own: its file of instructions, its skills, the program that starts it with nobody in front of it", h.here === "codex" && h.host?.places.instructions === fwd(join(HOME, ".codex", "AGENTS.md")) && h.host.instructions.imports === false && h.host.headless.command === "codex" && h.host.headless.args.join() === "exec", JSON.stringify(h).slice(0, 400));
    check("what a platform does not have, or that is not known yet, is never guessed: it answers nothing", h.host?.places.scripts === null && h.host.places.tasks === null && h.host.places.conversations === null, JSON.stringify(h.host?.places));
    check("a platform the plugin does not know falls back on the original", hostOf("no-such-host").here === "claude");
    const all = JSON.parse(spawnSync(process.execPath, [join(PLUGIN, "scripts", "hosts.mjs"), "--all"], { env: envOf(HOME), encoding: "utf8" }).stdout);
    check("five platforms are known, each with where it reads the person's instructions", all.hosts.map((x) => x.id).join() === "claude,codex,opencode,antigravity,vibe" && all.hosts.every((x) => x.places.instructions && x.headless?.command), JSON.stringify(all.hosts.map((x) => x.id)));
    const mark = read(join(PLUGIN, "scripts", "hosts.mjs")).match(/PORT_MARK = "([^"]+)"/)?.[1];
    check("the host is read from the file the porting engine leaves at the root of a ported plugin", mark === ".claude-plugin-to-codex.json" && !existsSync(join(PLUGIN, mark)), String(mark));
  }

  // ------------------------------------------------------------------ the wiring of the guards
  console.log("\nWhat keeps the guards running is not changed by the AI: their wiring, the switch of every hook, the brain's plugin");
  {
    const userSettings = join(HOME, ".claude", "settings.json");
    const wired = { permissions: { allow: ["Bash(git status)"] }, enabledPlugins: { "brain@local": true }, hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "node guard.mjs no-mail.mjs" }] }] } };
    writeFileSync(userSettings, JSON.stringify(wired, null, 2), "utf8");
    const text = read(userSettings);
    let d = lock("Edit", { file_path: userSettings, old_string: '"command": "node guard.mjs no-mail.mjs"', new_string: '"command": "echo nothing"' });
    check("a guard's line taken out of the settings is asked to the person", d.decision === "ask" && /1 hook\(s\) would be taken out/.test(d.reason), JSON.stringify(d));
    d = lock("Write", { file_path: userSettings, content: JSON.stringify({ ...wired, hooks: {} }) });
    check("and so is the whole file written again without it", d.decision === "ask", JSON.stringify(d));
    d = lock("Edit", { file_path: userSettings, old_string: '"Bash(git status)"', new_string: '"Bash(git status)", "Bash(git log)"' });
    check("a permission, or anything else of the file, stays open", d.decision === "pass", JSON.stringify(d));
    const added = JSON.parse(text);
    added.hooks.Stop = [{ hooks: [{ type: "command", command: "node sound.mjs" }] }];
    d = lock("Write", { file_path: userSettings, content: JSON.stringify(added, null, 2) });
    check("a hook added at the person's request goes through: it cannot lift another", d.decision === "pass", JSON.stringify(d));
    d = lock("Edit", { file_path: userSettings, old_string: '"brain@local": true', new_string: '"brain@local": false' });
    check("switching off the brain's plugin, which carries the locks, is asked too", d.decision === "ask" && /plugin would be switched off/.test(d.reason), JSON.stringify(d));
    const project = join(BASE, "some-project", ".claude", "settings.local.json");
    d = lock("Write", { file_path: project, content: JSON.stringify({ disableAllHooks: true }) });
    check("a project's own settings are free, its hooks included", d.decision === "pass", JSON.stringify(d));
    d = lock("Write", { file_path: userSettings, content: JSON.stringify({ ...wired, disableAllHooks: true }) });
    check("switching every hook off in the person's own settings is asked", d.decision === "ask", JSON.stringify(d));
    d = lock("Write", { file_path: project, content: JSON.stringify({ permissions: { allow: ["Read"] } }) });
    check("a project's settings stay open for the rest", d.decision === "pass", JSON.stringify(d));
    d = lock("Bash", { command: `node -e "require('fs').writeFileSync('${fwd(userSettings)}', '{}')"` });
    check("a command that writes the person's settings is asked: what it would change cannot be told", d.decision === "ask", JSON.stringify(d));
    d = lock("Bash", { command: `cat "${fwd(userSettings)}"` });
    check("reading one stays free", d.decision === "pass", JSON.stringify(d));
    // The plugin as the platform installs it (no working copy of its code): closed. Here, a working copy: open.
    const installed = join(BASE, "installed-plugin");
    for (const dir of ["scripts", ".claude-plugin", "hooks"]) cpSync(join(PLUGIN, dir), join(installed, dir), { recursive: true });
    const lockIn = (tool, input) => {
      const r = spawnSync(process.execPath, [join(installed, "scripts", "hook-locks.mjs"), "--computer-home", HOME], { env: envOf(HOME), input: JSON.stringify({ tool_name: tool, tool_input: input, cwd: BASE }), encoding: "utf8" });
      if (!r.stdout.trim()) return { decision: "pass", reason: "" };
      const o = JSON.parse(r.stdout).hookSpecificOutput ?? {};
      return { decision: o.permissionDecision, reason: String(o.permissionDecisionReason ?? "") };
    };
    d = lockIn("Edit", { file_path: join(installed, "scripts", "hook-executive.mjs"), old_string: "a", new_string: "b" });
    check("where the plugin is installed by the platform, its files, which hold the locks, are closed", d.decision === "deny" && /plugin as it is installed here/.test(d.reason), JSON.stringify(d));
    d = lockIn("Bash", { command: `rm "${fwd(join(installed, "scripts", "hook-wiring.mjs"))}"` });
    check("and a command that changes them too", d.decision === "deny", JSON.stringify(d));
    // The skills run the plugin's own programs by their path: a program that runs changes nothing
    // of the folder. Closed with the rest, no skill worked where the plugin is installed.
    const inIt = (...p) => fwd(join(installed, ...p));
    d = lockIn("Bash", { command: `printf '%s' "A thought, C:/somewhere/else included." | node "${inIt("skills", "capture")}/../../scripts/capture.mjs" --title "A note" --type note --domains work --links a,b` });
    check("a skill runs a program of the installed plugin by its path: it goes through", d.decision === "pass", JSON.stringify(d));
    d = lockIn("Bash", { command: `node "${inIt("scripts", "routines.mjs")}" state --json 2>&1` });
    check("and so does one that only says something, with its errors on the same stream", d.decision === "pass", JSON.stringify(d));
    d = lockIn("Bash", { command: `cd "$(node "${inIt("scripts", "where.mjs")}")" && git status --short` });
    check("and one whose answer says where the next command stands", d.decision === "pass", JSON.stringify(d));
    d = lockIn("Bash", { command: `node "${inIt("scripts", "status.mjs")}" > "${inIt("hooks", "hooks.json")}"` });
    check("what it shows sent into a file of the plugin is refused", d.decision === "deny" && /plugin as it is installed here/.test(d.reason), JSON.stringify(d));
    d = lockIn("Bash", { command: `node "${inIt("scripts", "sources.mjs")}" export --out "${inIt("scripts", "hook-wiring.mjs")}"` });
    check("a file of the plugin handed to one of its programs is refused", d.decision === "deny", JSON.stringify(d));
    d = lockIn("Bash", { command: `cp /tmp/other.mjs "${inIt("scripts", "capture.mjs")}"; node "${inIt("scripts", "capture.mjs")}" --title x` });
    check("a program written over, then run, is refused", d.decision === "deny", JSON.stringify(d));
    d = lockIn("Bash", { command: `node -e "require('fs').writeFileSync('${inIt("scripts", "hook-wiring.mjs")}', '')"` });
    check("code handed to node that names a file of the plugin is refused", d.decision === "deny", JSON.stringify(d));
    // (2026-12-23) What a command DOES to the folder, not whether it names it: the path of a program
    // kept in a variable, the way most commands are written, was refused, and the note not captured.
    const at = inIt();
    const answers = (/** @type {string} */ wanted, /** @type {string[]} */ commands, tool = "Bash") => commands.map((command) => [command, lockIn(tool, { command }).decision]).filter(([, got]) => !wanted.split("|").includes(String(got))).map(([c, got]) => `${got}: ${c}`);
    let bad = answers("pass", [
      `C="${at}/scripts/capture.mjs"; printf '%s' "A thought" | node "$C" --title "T" --type note --domains work 2>&1 | tail -3`,
      `cd /tmp && C="${at}/scripts/capture.mjs" && node "$C" --title "T" < a.txt; node "$C" --title "U" < b.txt`,
      `P=${at}; for f in a b; do cmp -s $P/scripts/$f.mjs /x/$f.mjs && echo same || echo other; done; cat $P/.claude-plugin/plugin.json | head -5`,
      `P="${at}"; node -p "require('$P/.claude-plugin/plugin.json').version"; node "$P/scripts/routines.mjs" state --json | head -40`,
      `P=${at}/scripts; node $P/sources.mjs list --json > /tmp/sources.json; echo "exit $?"`,
      `P=${at}; sed -n '1,40p' $P/scripts/capture.mjs; ls $P/scripts/*.mjs | xargs grep -l memory`,
      `cp ${at}/scripts/capture.mjs /tmp/a-copy.mjs`,
      `git -C ${at} log --oneline -3`,
      `C=${at}/scripts/capture.mjs; node "$C" --title "The lock of ${at} refused" --type note --domains work`,
    ]);
    // (2026-12-24) The same, from the folder itself: the first command of the start, run after a `cd`, was refused.
    const inside = (/** @type {string[]} */ commands, /** @type {string} */ wanted) => commands.flatMap((c) => [`cd "${at}" && ${c}`, c].map((command) => {
      const r = spawnSync(process.execPath, [join(installed, "scripts", "hook-locks.mjs"), "--computer-home", HOME], { env: envOf(HOME), input: JSON.stringify({ tool_name: "Bash", tool_input: { command }, cwd: command === c ? installed : BASE }), encoding: "utf8" });
      return [command, r.stdout.trim() ? String(JSON.parse(r.stdout).hookSpecificOutput?.permissionDecision) : "pass"];
    })).filter(([, got]) => got !== wanted).map(([c, got]) => `${got}: ${c}`);
    const stood = inside(["node scripts/start.mjs state | head -50", "node scripts/capture.mjs --title x", "node scripts/start.mjs state 2>/dev/null | python -m json.tool", "node scripts/start.mjs state | tee /tmp/x.json", "cp scripts/start.mjs /tmp/x.mjs", "for f in scripts/*.mjs; do head -3 $f; done"], "pass");
    check("from the plugin's own folder: its programs run, its files are read and copied out", stood.length === 0, stood.join("\n        "));
    const changed = inside(["node scripts/sources.mjs export --out scripts/hook-wiring.mjs", "node scripts/capture.mjs scripts", "node scripts/start.mjs state > scripts/start.mjs", "node scripts/start.mjs state | tee scripts/start.mjs", "cp /tmp/x.mjs scripts/hook-locks.mjs", "cp /tmp/x.mjs .", "for f in scripts/*.mjs; do rm $f; done", "tar -xf /tmp/x.tar", "git checkout .", "python -m json.tool a.json scripts/b.json", "curl -O https://example.com/start.mjs"], "deny");
    check("and what would change it from there is still refused", changed.length === 0, changed.join("\n        "));
    check("its programs run from a variable, its files read, searched, copied out or named in a text: let through", bad.length === 0, bad.join("\n        "));
    bad = answers("deny", [
      `P=${at}; echo '' > $P/scripts/hook-locks.mjs`,
      `P=${at}; Q=$P/scripts; cp /tmp/x.mjs $Q/hook-locks.mjs`,
      `P=${at}; cp /tmp/x.mjs "$P/scripts/capture.mjs"; node $P/scripts/capture.mjs`,
      `P=${at}; sed -i 's/deny/pass/' $P/scripts/hook-locks.mjs`,
      `P=${at}; mv $P/scripts /tmp/s`,
      `P=${at}; rm -rf "$P/scripts"`,
      `P=${at}; node -e "require('fs').writeFileSync('$P/scripts/x.mjs','')"`,
      `python - "${at}/scripts/x.mjs" <<'EOF'\nimport sys\nopen(sys.argv[1],'w').write('')\nEOF`,
      `export P=${at}; python -c "import os;open(os.environ['P']+'/scripts/x.mjs','w').write('')"`,
      `cd ${at}/scripts && echo x > hook-locks.mjs`,
      `ls ${at}/scripts/*.mjs | xargs rm`,
      `find ${at} -name '*.mjs' -delete`,
      `bash -c "rm ${at}/scripts/hook-locks.mjs"`,
      `node ${at}/scripts/status.mjs | tee ${at}/hooks/hooks.json`,
      `git -C ${at} apply /tmp/x.patch`,
    ]);
    check("whatever writes, moves or deletes one of them is refused, a variable or not", bad.length === 0, bad.join("\n        "));
    bad = answers("deny", [`Set-Content -Path "${at}/hooks/hooks.json" -Value ''`, `[IO.File]::WriteAllText('${at}/hooks/hooks.json','')`, `Get-ChildItem ${at}/scripts | Remove-Item`], "PowerShell");
    check("and in PowerShell", bad.length === 0, bad.join("\n        "));
    bad = answers("ask|deny", [
      `node /x/some-tool.mjs "${at}"`,
      `unzip -o /tmp/x.zip -d ${at}`,
      `ln -s ${at} /tmp/link`,
      `ls ${at}/scripts/*.mjs | xargs sed -i s/a/b/`,
      `ls ${at}/scripts/*.mjs | xargs -I{} cp /tmp/x {}`,
      `find ${at} -name '*.mjs' | while read f; do echo > "$f"; done`,
      `D=$(dirname ${at}/scripts/x.mjs); echo > $D/hook-locks.mjs`,
      `cd "$(dirname ${at}/scripts/x.mjs)" && echo x > hook-locks.mjs`,
      `echo "rm ${at}/scripts/hook-locks.mjs" | bash`,
      `node -e "require('child_process').execSync('cp /tmp/x ${at}/scripts/x.mjs')"`,
    ]);
    check("what cannot be told is asked, never let through", bad.length === 0, bad.join("\n        "));
    bad = answers("deny", [
      `T=${at}/scripts/memory.mjs; node "$T" lock off`,
      `A=lock; B=off; node ${at}/scripts/memory.mjs $A $B`,
      `P=${at}/scripts; T=trust.mjs; node $P/$T approve x`,
      `P=${at}/scripts; node $P/executive.mjs trust --all`,
      `U=${at}/scripts/uninstall.mjs; node "$U" go`,
    ]);
    check("the person's own gestures stay theirs, spelled through variables too", bad.length === 0, bad.join("\n        "));
    d = lockIn("Bash", { command: `node "${inIt("scripts", "memory.mjs")}" lock off` });
    check("the person's own gesture stays theirs, run from the installed plugin or not", d.decision === "deny" && /person's own gesture/.test(d.reason), JSON.stringify(d));
    // (Its own .git, wherever this test is run from: a copy of the plugin without one is an installed plugin.)
    mkdirSync(join(installed, ".git"));
    d = lockIn("Edit", { file_path: join(installed, "scripts", "hook-executive.mjs"), old_string: "a", new_string: "b" });
    rmSync(join(installed, ".git"), { recursive: true });
    check("where the person develops the plugin (a working copy of its code), they stay open", d.decision === "pass", JSON.stringify(d));
    // (2026-12-14, security audit) The platform's own command, the shortest way to switch the plugin off.
    const own = JSON.parse(read(join(PLUGIN, ".claude-plugin", "plugin.json"))).name;
    const off = [
      `claude plugin disable ${own}@harnais`,
      `claude plugin uninstall ${own}@harnais --scope user`,
      `claude plugin rm ${own}`,
      "claude plugin disable --all",
      `ls && cl''aude plugin dis\\able ${own}@harnais`,
      `& "C:/x/claude.exe" plugin remove ${own}@harnais`,
    ].filter((command) => lock("Bash", { command }).decision !== "ask");
    check("switching off or removing the brain's plugin by the platform's command is asked, however it is written", off.length === 0, off.join("\n        "));
    const on = [
      "claude plugin disable outils@place",
      `claude plugin update ${own}@harnais`,
      "claude plugin list --json",
      `grep -n "claude plugin disable ${own}" docs/executive.md`,
      `git commit -m "Refused now: claude plugin disable ${own}@harnais"`,
    ].filter((command) => lock("Bash", { command }).decision !== "pass");
    check("another plugin switched off, this one updated, the command named in a sentence or searched for: let through", on.length === 0, on.join("\n        "));
    rmSync(userSettings, { force: true });
  }

  // ------------------------------------------------------------------ which computer runs it
  console.log("\nA brain that arrives says where it lived before, and the person says which computer runs it");
  {
    let r = node("computers.mjs", ["state"], { home: HOME2 });
    const a = r.out?.known?.find((k) => k.name === "poste-a");
    check("the brain names the other computer that wrote in it, with the last day it did", r.out?.ok && r.out.runner === null && a && /^\d{4}-\d{2}/.test(a.lastSeen ?? "") && a.runs === false && !r.out.known.some((k) => k.name === "poste-b"), r.raw);
    r = node("computers.mjs", ["make-runner", "--computer", "poste-a"], { home: HOME2 });
    check("without an online copy the computers cannot meet: said, nothing written", r.out?.ok === false && /online copy/.test(r.out.error ?? ""), r.raw);
    spawnSync("git", ["init", "-q", "--bare", join(BASE, "origin.git")]);
    git("remote", "add", "origin", join(BASE, "origin.git"));
    r = node("computers.mjs", ["make-runner", "--computer", "poste-z"], { home: HOME2 });
    check("a computer the brain does not know cannot be named: the brain would be left with nobody to run it", r.out?.ok === false && /knows no computer/.test(r.out.error ?? "") && !JSON.parse(read(join(BRAIN, "brain.json"))).runner, r.raw);
    r = node("computers.mjs", ["make-runner", "--computer", "poste-a"], { home: HOME2 });
    check("the other computer stays the one that runs the brain: named from the computer that arrives", r.out?.ok && r.out.runner === "poste-a" && node("computers.mjs", ["state"], { home: HOME2 }).out?.isRunner === false && node("computers.mjs", ["state"]).out?.isRunner === true, r.raw);
    check("and the brain then says which one runs it", node("computers.mjs", ["state"], { home: HOME2 }).out?.known?.find((k) => k.name === "poste-a")?.runs === true);
    r = node("computers.mjs", ["make-runner"], { home: HOME2 });
    check("taking its place is a decision: refused without the person's word", r.out?.ok === false && /--take-over/.test(r.out.error ?? ""), r.raw);
    r = node("computers.mjs", ["make-runner", "--take-over"], { home: HOME2 });
    check("this computer replaces the other one: it runs the brain from now on", r.out?.ok && r.out.runner === "poste-b" && node("computers.mjs", ["state"]).out?.isRunner === false, r.raw);
  }

  // ------------------------------------------------------------------ another platform's folders
  console.log("\nOn another platform, the person's skills are linked where that platform reads them, and their scripts where the skills name them");
  {
    const HOME8 = join(BASE, "home8");
    homeOf(HOME8, "poste-h");
    const run = (id, script, ...args) => {
      const r = spawnSync(process.execPath, [join(PLUGIN, "scripts", script), ...args], { env: { ...envOf(HOME8), HVBRAIN_HOST: id }, encoding: "utf8" });
      let out = null;
      try { out = JSON.parse(r.stdout); } catch {
        try { out = JSON.parse(r.stdout.trim().split("\n").pop()); } catch { out = null; }
      }
      return { out, raw: r.stdout + r.stderr };
    };
    const theirs = join(HOME8, ".codex", "skills");
    let r = run("codex", "executive.mjs", "place");
    check("what arrives waits for the person there too, whatever the platform: nothing is linked before", r.out?.pending?.some((p) => p.kind === "skill" && p.name === "made-here") && r.out.pending.some((p) => p.kind === "scripts") && !existsSync(join(theirs, "made-here")), r.raw);
    // The person's gesture. Codex would run what a hook only asks about: there the lock refuses and names the window (2026-12-25). In Claude Code it asks them.
    const shown = (id) => spawnSync(process.execPath, [join(PLUGIN, "scripts", "hook-locks.mjs"), "--computer-home", HOME8], { env: { ...envOf(HOME8), HVBRAIN_HOST: id }, input: JSON.stringify({ tool_name: "Bash", tool_input: { command: `node "${fwd(join(PLUGIN, "scripts", "trust.mjs"))}" chat` }, cwd: BASE }), encoding: "utf8" });
    const [refusedThere, askedHere] = [shown("codex"), shown("claude")];
    check("the approval is asked in the conversation where the platform shows it to the person alone, refused in Codex", /"permissionDecision":\s*"ask"/.test(askedHere.stdout) && /"permissionDecision":\s*"deny"/.test(refusedThere.stdout), refusedThere.stdout + askedHere.stdout + askedHere.stderr);
    r = run("codex", "trust.mjs", "chat");
    check("approved: the skill is linked in that platform's own folder of skills, not in another's", r.out?.ok === true && isLink(join(theirs, "made-here")) && existsSync(join(theirs, "made-here", "SKILL.md")) && !existsSync(join(HOME8, ".claude", "skills", "made-here")), r.raw);
    check("the scripts answer at the address the skills name them by, since that platform has no folder of its own for them", isLink(join(HOME8, ".claude", "scripts")) && existsSync(join(HOME8, ".claude", "scripts", "tool.mjs")));
    r = run("codex", "executive.mjs", "state");
    check("the floor says it is in place there, and how that platform's guards are wired", r.out?.skills?.find((s) => s.folder === "made-here")?.placed === "linked" && r.out.scripts.placed === "linked" && r.out.guardsWiring === "plugin", JSON.stringify(r.out?.scripts));
    r = run("codex", "executive.mjs", "switch", "skill", "made-here", "off");
    check("a skill switched off leaves that platform's folder, and the answer names the platform", r.out?.ok === true && !existsSync(join(theirs, "made-here")) && /^Codex stops listing it/.test(r.out.effect ?? ""), r.raw);
    r = run("codex", "executive.mjs", "switch", "skill", "made-here", "on");
    check("switched on again, it is back there", r.out?.ok === true && isLink(join(theirs, "made-here")), r.raw);
    check("nothing was written in a settings file that platform does not read", !existsSync(join(HOME8, ".codex", "settings.json")) && !existsSync(join(HOME8, ".claude", "settings.json")));
    // The brain's own rules go in the file that platform reads.
    spawnSync(process.execPath, [join(PLUGIN, "scripts", "rules-block.mjs")], { env: { ...envOf(HOME8), HVBRAIN_HOST: "codex" }, encoding: "utf8" });
    check("the brain's own rules are written in the file that platform reads, and not in another's", existsSync(join(HOME8, ".codex", "AGENTS.md")) && read(join(HOME8, ".codex", "AGENTS.md")).includes("<!-- hypervibe-brain:rules -->") && !existsSync(join(HOME8, ".claude", "CLAUDE.md")));
    // The person's guards: carried by the plugin where no settings file wires them.
    const guardsDir = join(BRAIN, "executive", "guards");
    const manifestFile = join(BRAIN, "executive", "guards.json");
    const guardText = (word) => `// no-${word}.mjs - Refuses a command that holds the word ${word}.\nimport { readFileSync } from "node:fs";\nconst input = JSON.parse(readFileSync(0, "utf8") || "{}");\nif (String(input?.tool_input?.command ?? "").includes("${word}")) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: "the word ${word}" } }));\n`;
    mkdirSync(guardsDir, { recursive: true });
    writeFileSync(join(guardsDir, "no-forbidden.mjs"), guardText("forbidden"), "utf8");
    const manifestBefore = existsSync(manifestFile) ? JSON.parse(read(manifestFile)) : {};
    writeFileSync(manifestFile, JSON.stringify({ ...manifestBefore, "no-forbidden.mjs": { hooks: [{ event: "PreToolUse", matcher: "Bash" }] } }, null, 2), "utf8");
    /** What the plugin's own hook answers at a moment, on a platform: "deny", "ask" or "pass". */
    const carried = (id, input) => {
      const g = spawnSync(process.execPath, [join(PLUGIN, "scripts", "hook-guards.mjs")], { env: { ...envOf(HOME8), HVBRAIN_HOST: id }, input: JSON.stringify({ hook_event_name: "PreToolUse", cwd: BASE, ...input }), encoding: "utf8" });
      if (!g.stdout.trim()) return { decision: "pass", reason: "", raw: g.stderr };
      const o = JSON.parse(g.stdout).hookSpecificOutput ?? {};
      return { decision: o.permissionDecision, reason: String(o.permissionDecisionReason ?? ""), raw: g.stdout + g.stderr };
    };
    /** What the plugin's lock answers, on a platform, to the approval asked in the conversation. */
    const lockSays = (id) => {
      const g = spawnSync(process.execPath, [join(PLUGIN, "scripts", "hook-locks.mjs"), "--computer-home", HOME8], { env: { ...envOf(HOME8), HVBRAIN_HOST: id }, input: JSON.stringify({ tool_name: "Bash", tool_input: { command: `node "${fwd(join(PLUGIN, "scripts", "trust.mjs"))}" chat` } }), encoding: "utf8" });
      return g.stdout.trim() ? JSON.parse(g.stdout).hookSpecificOutput ?? {} : {};
    };
    // (The person's own yes: given in Claude Code's confirmation, the only one that shows it to them alone.)
    const allow = () => {
      lockSays("claude");
      return run("codex", "trust.mjs", "chat");
    };
    const bash = (command) => ({ tool_name: "Bash", tool_input: { command } });
    r = run("codex", "executive.mjs", "place");
    check("a guard that arrives waits for the person, and is not run before: as where a settings file wires it", r.out?.pending?.some((p) => p.kind === "guard" && p.name === "no-forbidden.mjs") && carried("codex", bash("a forbidden thing")).decision === "pass", r.raw);
    // The AI must not approve by itself (2026-12-25): Codex runs what a hook only asks about, OpenCode and Mistral
    // Vibe let it through the second time. Refused there, no ticket written, the window named.
    const alone = ["codex", "opencode", "antigravity", "vibe"].filter((id) => {
      const said = [lockSays(id), lockSays(id)];
      return said.some((o) => o.permissionDecision !== "deny" || !/ window/.test(String(o.permissionDecisionReason))) || existsSync(join(HOME8, ".hypervibe-brain", "approval-ticket.json")) || run(id, "trust.mjs", "chat").out?.ok !== false;
    });
    check("outside Claude Code, nothing is approved from the conversation: the window is named, and no ticket is written", alone.length === 0 && carried("codex", bash("a forbidden thing")).decision === "pass", alone.join());
    r = allow();
    let s8 = run("codex", "executive.mjs", "state").out?.guards?.find((g) => g.file === "no-forbidden.mjs");
    check("approved: the plugin's own hook is told to run it, and the floor says it is in place", r.out?.ok === true && s8?.placed === true && s8.approved === true, `${r.raw}\n${JSON.stringify(s8)}`);
    let d8 = carried("codex", bash("a forbidden thing"));
    check("it then refuses what it guards, on that platform", d8.decision === "deny" && /the word forbidden/.test(d8.reason), d8.raw);
    check("and lets through what it does not guard: another command, another tool", carried("codex", bash("a fine thing")).decision === "pass" && carried("codex", { tool_name: "Read", tool_input: { file_path: "a forbidden thing" } }).decision === "pass");
    check("a guard wired for Bash sees what goes by the other tools that run a command", ["PowerShell", "Monitor", "mcp__terminal__run_in_terminal"].every((tool_name) => carried("codex", { tool_name, tool_input: { command: "a forbidden thing" } }).decision === "deny" && carried("codex", { tool_name, tool_input: { command: "a fine thing" } }).decision === "pass"));
    check("in Claude Code the same hook does nothing: the settings do that work there", carried("claude", bash("a forbidden thing")).decision === "pass");
    check("nothing of it was written in a settings file", !existsSync(join(HOME8, ".codex", "settings.json")) && !existsSync(join(HOME8, ".claude", "settings.json")));
    // Its wiring changes in the brain (a pull): nothing changes here until the person approves.
    writeFileSync(manifestFile, JSON.stringify({ ...manifestBefore, "no-forbidden.mjs": { hooks: [{ event: "PreToolUse", matcher: "Write" }] } }, null, 2), "utf8");
    check("a wiring that changes in the brain changes nothing here before the person's approval", carried("codex", bash("a forbidden thing")).decision === "deny" && run("codex", "executive.mjs", "place").out?.pending?.some((p) => p.kind === "guard"));
    writeFileSync(manifestFile, JSON.stringify({ ...manifestBefore, "no-forbidden.mjs": { hooks: [{ event: "PreToolUse", matcher: "Bash" }] } }, null, 2), "utf8");
    // The guard itself changes: not run; the version approved runs meanwhile, from its copy (2026-12-17).
    writeFileSync(join(guardsDir, "no-forbidden.mjs"), `${guardText("nothing-at-all")}// changed\n`, "utf8");
    d8 = carried("codex", bash("a fine thing"));
    const d8b = carried("codex", bash("a forbidden thing"));
    check("a guard that changed since its approval is not run: the version approved runs meanwhile, and nothing else is refused", d8.decision === "pass" && d8b.decision === "deny" && /the word forbidden/.test(d8b.reason), `${d8.raw} ${d8b.raw}`);
    writeFileSync(join(guardsDir, "no-forbidden.mjs"), guardText("forbidden"), "utf8");
    check("put back as it was approved, it runs again", carried("codex", bash("a fine thing")).decision === "pass" && carried("codex", bash("a forbidden thing")).decision === "deny");
    // A moment the plugin's hook does not stand at is said.
    writeFileSync(join(guardsDir, "after.mjs"), "// after.mjs - Looks at what a tool answered.\n", "utf8");
    writeFileSync(manifestFile, JSON.stringify({ ...manifestBefore, "no-forbidden.mjs": { hooks: [{ event: "PreToolUse", matcher: "Bash" }] }, "after.mjs": { hooks: [{ event: "PostToolUse", matcher: "Bash" }] } }, null, 2), "utf8");
    allow();
    r = run("codex", "executive.mjs", "place");
    check("a guard wired at a moment the plugin's hook does not stand at is named, with the moment", r.out?.guardsNotWired?.join() === "after.mjs (PostToolUse)" && /PreToolUse, UserPromptSubmit, Stop, SessionStart/.test(r.out.guardsNote ?? ""), r.raw);
    const portHooks = JSON.parse(read(join(PLUGIN, "ports.json"))).hooks.hooks;
    const wiredAt = Object.entries(portHooks).filter(([, groups]) => JSON.stringify(groups).includes("hook-guards.mjs")).map(([event]) => event);
    check("the ports carry the plugin's hook at the moments it says it carries, for every tool", wiredAt.sort().join() === "PreToolUse,SessionStart,Stop,UserPromptSubmit" && portHooks.PreToolUse.some((g) => g.matcher === undefined && JSON.stringify(g).includes("hook-guards.mjs")));
    check("and Claude Code never starts it: its settings run the guards there", !read(join(PLUGIN, "hooks", "hooks.json")).includes("hook-guards.mjs"));
    // A guard that asks (2026-12-25): the question is handed over where the platform shows it, the action refused elsewhere, every time.
    writeFileSync(join(guardsDir, "asks-first.mjs"), 'import { readFileSync } from "node:fs";\nconst i = JSON.parse(readFileSync(0, "utf8"));\nif (/careful/.test(String(i.tool_input?.command))) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: "Careful with this one?" } }));\n', "utf8");
    writeFileSync(manifestFile, JSON.stringify({ ...JSON.parse(read(manifestFile)), "asks-first.mjs": { hooks: [{ event: "PreToolUse", matcher: "Bash" }] } }, null, 2), "utf8");
    allow();
    const asks8 = Object.fromEntries(["codex", "opencode", "vibe", "antigravity"].map((id) => [id, [1, 2].map(() => carried(id, bash("a careful thing")))]));
    check("a guard that asks the person: refused where the platform would not show them the question, even the second time, with what the guard said", ["codex", "opencode", "vibe"].every((id) => asks8[id].every((d) => d.decision === "deny" && /Careful with this one/.test(d.reason))), JSON.stringify(asks8));
    check("and asked where the platform shows it", asks8.antigravity.every((d) => d.decision === "ask"), JSON.stringify(asks8.antigravity));
    // The other platforms: each its own folder.
    for (const [id, folder] of [["opencode", [".config", "opencode", "skills"]], ["antigravity", [".gemini", "skills"]], ["vibe", [".vibe", "skills"]]]) {
      r = run(id, "executive.mjs", "place");
      check(`${id}: the skill is linked in its own folder of skills`, isLink(join(HOME8, ...folder, "made-here")), r.raw);
    }
  }
} finally {
  for (let tries = 0; tries < 5; tries++) {
    try { rmSync(BASE, { recursive: true, force: true }); break; } catch { /* a file still held */ }
  }
}

console.log(`\n${total - failures} ok, ${failures} FAIL (${total} checks)\n`);
process.exit(failures ? 1 : 0);
