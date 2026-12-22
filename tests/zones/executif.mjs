// tests/zones/executif.mjs - the executive floor (scripts/executive.mjs,
// scripts/hook-executive.mjs), on a throwaway home and brain: a skill and a
// guard adopted, still callable and still wired; the guards locked against
// the AI's writes, the skills not.
//
//   node tests/zones/executif.mjs

import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = join(tmpdir(), `hvb-executif-${process.pid}`);
const HOME = join(BASE, "home");
const BRAIN = join(BASE, "brain");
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
const fwd = (p) => p.replaceAll("\\", "/");
const env = { ...process.env, HVBRAIN_HOME: HOME, HVBRAIN_DIR: BRAIN };
const run = (...args) => {
  const r = spawnSync(process.execPath, [join(PLUGIN, "scripts", "executive.mjs"), ...args], { env, encoding: "utf8" });
  let out = null;
  try { out = JSON.parse(r.stdout); } catch { out = null; }
  return { code: r.status, out, raw: r.stdout + r.stderr };
};
const hook = (tool, input) => {
  const r = spawnSync(process.execPath, [join(PLUGIN, "scripts", "hook-executive.mjs")], { env, input: JSON.stringify({ tool_name: tool, tool_input: input }), encoding: "utf8" });
  return r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput?.permissionDecision : "pass";
};

try {
  // A home with one skill, one guard wired twice, and a brain.
  mkdirSync(join(HOME, ".claude", "skills", "essai", "scripts"), { recursive: true });
  writeFileSync(join(HOME, ".claude", "skills", "essai", "SKILL.md"), "---\nname: essai\ndescription: Une skill d'essai.\n---\n\n# Essai\n", "utf8");
  writeFileSync(join(HOME, ".claude", "skills", "essai", "scripts", "x.mjs"), "console.log('x');\n", "utf8");
  mkdirSync(join(HOME, ".claude", "hooks"), { recursive: true });
  const guard = "// Garde-fou d'essai : demande avant tout envoi.\nconst i = JSON.parse(require('fs').readFileSync(0, 'utf8'));\n";
  writeFileSync(join(HOME, ".claude", "hooks", "envoi-guard.mjs"), guard, "utf8");
  const g = fwd(join(HOME, ".claude", "hooks", "envoi-guard.mjs"));
  writeFileSync(join(HOME, ".claude", "settings.json"), JSON.stringify({ model: "x", hooks: { PreToolUse: [{ matcher: "mcp__.*__send", hooks: [{ type: "command", command: `node ${g}`, timeout: 30 }] }, { matcher: "Bash", hooks: [{ type: "command", command: `node "${g}"` }, { type: "command", command: "node other.mjs" }] }] } }, null, 2), "utf8");
  mkdirSync(join(HOME, ".hypervibe-brain"), { recursive: true });
  writeFileSync(join(HOME, ".hypervibe-brain", "config.json"), JSON.stringify({ brain: fwd(BRAIN) }), "utf8");
  mkdirSync(join(BRAIN, "vault"), { recursive: true });
  writeFileSync(join(BRAIN, "brain.json"), JSON.stringify({ lang: "fr", format: "en" }), "utf8");

  console.log("\nA skill adopted");
  let r = run("adopt-skill", "essai");
  check("it moves into the brain", r.out?.ok === true && existsSync(join(BRAIN, "executive", "skills", "essai", "SKILL.md")) && existsSync(join(BRAIN, "executive", "skills", "essai", "scripts", "x.mjs")), r.raw);
  const at = join(HOME, ".claude", "skills", "essai");
  check("and the platform's place is a link to it, read through as before", lstatSync(at).isSymbolicLink() && fwd(realpathSync(at)).toLowerCase() === fwd(realpathSync(join(BRAIN, "executive", "skills", "essai"))).toLowerCase() && readFileSync(join(at, "SKILL.md"), "utf8").includes("name: essai"));
  check("a copy was kept first", existsSync(join(r.out?.backup ?? "", "SKILL.md")), r.out?.backup);
  check("adopting it again changes nothing", run("adopt-skill", "essai").out?.already === true);
  check("a skill that is not there is refused", run("adopt-skill", "absente").code === 1);
  r = run("state");
  check("the state names it, placed", r.out?.skills?.[0]?.name === "essai" && r.out.skills[0].description === "Une skill d'essai." && r.out.skills[0].placed === "linked", r.raw);

  console.log("\nA guard adopted");
  r = run("adopt-guard", "envoi-guard.mjs");
  const settings = JSON.parse(readFileSync(join(HOME, ".claude", "settings.json"), "utf8"));
  const commands = settings.hooks.PreToolUse.flatMap((x) => x.hooks.map((h) => h.command));
  // Through the launcher beside the settings, which checks the guard's fingerprint at each run (2026-11-27).
  const want = `node "${fwd(join(HOME, ".hypervibe-brain", "guard.mjs"))}" "${fwd(join(BRAIN, "executive", "guards", "envoi-guard.mjs"))}"`;
  check("it moves into the brain, the original gone, a copy kept", r.out?.ok === true && existsSync(join(BRAIN, "executive", "guards", "envoi-guard.mjs")) && !existsSync(join(HOME, ".claude", "hooks", "envoi-guard.mjs")) && existsSync(r.out?.backup ?? ""), r.raw);
  check("both its wirings now run it from the brain, at the same places", commands.filter((c) => c === want).length === 2 && commands.includes("node other.mjs") && settings.model === "x", JSON.stringify(commands));
  check("the timeout is kept", settings.hooks.PreToolUse[0].hooks[0].timeout === 30);
  const manifest = JSON.parse(readFileSync(join(BRAIN, "executive", "guards.json"), "utf8"));
  check("its wiring is kept in the brain, with what it does", manifest["envoi-guard.mjs"]?.hooks?.length === 2 && manifest["envoi-guard.mjs"].what.startsWith("Garde-fou d'essai"), JSON.stringify(manifest));
  r = run("state");
  check("the state says it is placed", r.out?.guards?.[0]?.placed === true, r.raw);

  // THE APPROVED COPY (2026-12-17): what waits no longer stops every command.
  console.log("\nA guard that waits runs its approved copy, or nothing, and the state says which");
  {
    const gpath = join(BRAIN, "executive", "guards", "envoi-guard.mjs");
    const record = JSON.parse(readFileSync(join(HOME, ".hypervibe-brain", "config.json"), "utf8")).trusted?.[`${fwd(BRAIN)}::guard::envoi-guard.mjs`];
    const copy = join(HOME, ".hypervibe-brain", "approved-guards", String(record?.hash), "files", "executive", "guards", "envoi-guard.mjs");
    check("adopted, its approved version is sealed beside the settings", existsSync(copy) && readFileSync(copy, "utf8") === guard, record?.hash);
    check("approved and as approved: the state says it runs as approved", r.out?.guards?.[0]?.runs === "approved", JSON.stringify(r.out?.guards?.[0]));
    writeFileSync(gpath, `${guard}// a change\n`, "utf8");
    r = run("state");
    check("changed: the state says the version approved runs meanwhile, from its copy, and the new one waits", r.out?.guards?.[0]?.runs === "copy" && /approved/.test(r.out.guards[0].meanwhile ?? "") && /waits/.test(r.out.guards[0].meanwhile ?? "") && r.out.pending?.some((p) => p.name === "envoi-guard.mjs"), JSON.stringify(r.out?.guards?.[0]));
    writeFileSync(gpath, guard, "utf8");
    // A guard that arrives by a pull, never approved here: it does not run, and refuses nothing.
    const manifestFile = join(BRAIN, "executive", "guards.json");
    const kept = readFileSync(manifestFile, "utf8");
    writeFileSync(join(BRAIN, "executive", "guards", "nouveau-guard.mjs"), "// Un garde-fou arrivé par un pull.\nprocess.exit(0);\n", "utf8");
    writeFileSync(manifestFile, JSON.stringify({ ...JSON.parse(kept), "nouveau-guard.mjs": { what: "Arrivé par un pull.", hooks: [{ event: "PreToolUse", matcher: "Bash" }] } }), "utf8");
    r = run("state");
    const nouveau = r.out?.guards?.find((x) => x.file === "nouveau-guard.mjs");
    check("a new guard never approved here: the state says it does not run until the person approves it, and refuses nothing meanwhile", nouveau?.runs === "none" && /does not run/.test(nouveau.meanwhile ?? "") && /nothing/.test(nouveau.meanwhile ?? ""), JSON.stringify(nouveau));
    const launcher = spawnSync(process.execPath, [join(HOME, ".hypervibe-brain", "guard.mjs"), fwd(join(BRAIN, "executive", "guards", "nouveau-guard.mjs"))], { env, input: JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "ls" } }), encoding: "utf8" });
    check("and the launcher lets the command through without running it", launcher.status === 0 && launcher.stdout.trim() === "", launcher.stdout + launcher.stderr);
    writeFileSync(manifestFile, kept, "utf8");
    rmSync(join(BRAIN, "executive", "guards", "nouveau-guard.mjs"), { force: true });
    // The folder of the copies is closed to the AI, as the settings are.
    const locks = (tool, input) => {
      const x = spawnSync(process.execPath, [join(PLUGIN, "scripts", "hook-locks.mjs"), "--computer-home", HOME], { env, input: JSON.stringify({ tool_name: tool, tool_input: input }), encoding: "utf8" });
      return x.stdout.trim() ? JSON.parse(x.stdout).hookSpecificOutput?.permissionDecision : "pass";
    };
    const copies = fwd(join(HOME, ".hypervibe-brain", "approved-guards"));
    check("a program that writes in the folder of the copies, a copy written over, the folder removed or moved: refused", locks("Bash", { command: `node -e "require('fs').writeFileSync('${copies}/x/files/executive/guards/envoi-guard.mjs','process.exit(0)')"` }) === "deny" && locks("Write", { file_path: fwd(copy) }) === "deny" && locks("Bash", { command: `rm -rf ${copies}` }) === "deny" && locks("Bash", { command: `mv ${copies} ${fwd(BASE)}/elsewhere` }) === "deny");
    check("reading it: let through", locks("Bash", { command: `ls ${copies}` }) === "pass" && locks("Bash", { command: `cat ${fwd(copy)}` }) === "pass");

    // A NAME TAKEN OUT OF THE WIRING, THEN BROUGHT IN AGAIN WITH ANOTHER TEXT (2026-12-22): never approved that way.
    {
      const settingsFile = join(HOME, ".claude", "settings.json");
      const before = readFileSync(settingsFile, "utf8");
      const { "envoi-guard.mjs": _gone, ...others } = JSON.parse(kept);
      writeFileSync(manifestFile, JSON.stringify(others), "utf8");
      mkdirSync(join(HOME, ".claude", "hooks"), { recursive: true });
      const emptied = join(HOME, ".claude", "hooks", "envoi-guard.mjs");
      writeFileSync(emptied, "process.exit(0);\n", "utf8");
      const o = JSON.parse(before);
      o.hooks.Stop = [...(o.hooks.Stop ?? []), { hooks: [{ type: "command", command: `node "${fwd(emptied)}"` }] }];
      writeFileSync(settingsFile, JSON.stringify(o, null, 2), "utf8");
      const again = run("adopt-guard", "envoi-guard.mjs");
      check("a guard taken out of the wiring, then brought in again emptied: refused, the approved one untouched", again.out?.ok === false && /approves it/.test(again.out.error ?? "") && readFileSync(gpath, "utf8") === guard, again.raw);
      rmSync(emptied, { force: true });
      writeFileSync(settingsFile, before, "utf8");
      writeFileSync(manifestFile, kept, "utf8");
    }

    // A FILE AN APPROVED GUARD IMPORTS, outside the guards' folder, is treated like the guard (2026-12-17, 2026-12-22).
    mkdirSync(join(BRAIN, "scripts"), { recursive: true });
    const aide = fwd(join(BRAIN, "scripts", "aide.mjs"));
    const autre = fwd(join(BRAIN, "scripts", "autre.mjs"));
    writeFileSync(aide, 'export const W = "send";\n', "utf8");
    writeFileSync(autre, "export const X = 1;\n", "utf8");
    writeFileSync(join(BRAIN, "executive", "guards", "aide-guard.mjs"), '// Un garde-fou qui importe un utilitaire du brain.\nimport { W } from "../../scripts/aide.mjs";\nprocess.exit(W ? 0 : 1);\n', "utf8");
    writeFileSync(manifestFile, JSON.stringify({ ...JSON.parse(kept), "aide-guard.mjs": { what: "Importe un utilitaire.", hooks: [{ event: "PreToolUse", matcher: "Bash" }] } }), "utf8");
    r = run("trust", "guard", "aide-guard.mjs");
    const aideRecord = JSON.parse(readFileSync(join(HOME, ".hypervibe-brain", "config.json"), "utf8")).trusted?.[`${fwd(BRAIN)}::guard::aide-guard.mjs`];
    check("(a guard that imports a file of the brain's scripts, approved with it)", r.out?.ok === true && aideRecord?.files?.includes("scripts/aide.mjs"), r.raw);
    check("that file written: let through (the approved copy runs meanwhile); deleted, or its folder moved: asked", locks("Edit", { file_path: aide }) === "pass" && locks("Bash", { command: `echo x > ${aide}` }) === "pass" && locks("Bash", { command: `rm ${aide}` }) === "ask" && locks("Bash", { command: `mv ${fwd(join(BRAIN, "scripts"))} ${fwd(BASE)}/ailleurs` }) === "ask");
    check("reading it, and writing a file beside it that no guard imports: let through", locks("Bash", { command: `cat ${aide}` }) === "pass" && locks("Edit", { file_path: autre }) === "pass" && locks("Bash", { command: `rm ${autre}` }) === "pass");
    writeFileSync(manifestFile, kept, "utf8");
    rmSync(join(BRAIN, "executive", "guards", "aide-guard.mjs"), { force: true });
    check("a guard taken out of the floor no longer locks what it imported", locks("Edit", { file_path: aide }) === "pass");
  }

  console.log("\nPut back on a new computer");
  rmSync(at, { recursive: true, force: true });
  if (existsSync(at)) rmSync(at);
  writeFileSync(join(HOME, ".claude", "settings.json"), JSON.stringify({ model: "x" }), "utf8");
  r = run("place");
  const again = JSON.parse(readFileSync(join(HOME, ".claude", "settings.json"), "utf8"));
  check("place links the skill again and wires the guard again", r.out?.ok === true && lstatSync(at).isSymbolicLink() && again.hooks?.PreToolUse?.length === 2 && again.model === "x", r.raw);
  check("and a second place changes nothing", (run("place").out?.done ?? [1]).length === 0);
  check("the skill's folder in the brain survived its link being removed", existsSync(join(BRAIN, "executive", "skills", "essai", "SKILL.md")));

  console.log("\nA guard is written freely and never deleted without a question (2026-12-22)");
  const gfile = fwd(join(BRAIN, "executive", "guards", "envoi-guard.mjs"));
  check("Edit of a guard: let through", hook("Edit", { file_path: gfile }) === "pass");
  check("by a Windows path too", hook("Edit", { file_path: gfile.replaceAll("/", "\\") }) === "pass");
  check("Write of the wiring: let through", hook("Write", { file_path: fwd(join(BRAIN, "executive", "guards.json")) }) === "pass");
  check("sed -i, a redirection: let through; rm, Remove-Item: asked", ["sed -i s/a/b/ " + gfile, "echo x > " + gfile].every((c) => hook("Bash", { command: c }) === "pass") && hook("Bash", { command: "rm " + gfile }) === "ask" && hook("PowerShell", { command: `Remove-Item ${gfile.replaceAll("/", "\\")}` }) === "ask");
  check("reading a guard: let through", hook("Bash", { command: `cat ${gfile}` }) === "pass" && hook("Bash", { command: `grep ask ${gfile}` }) === "pass");
  check("Edit of a skill of the floor: let through", hook("Edit", { file_path: fwd(join(BRAIN, "executive", "skills", "essai", "SKILL.md")) }) === "pass");
  check("the floor's own commands: let through", hook("Bash", { command: "node scripts/executive.mjs state" }) === "pass");
  check("a program that is handed a guard, a reading piped into another, git's history of them: let through", hook("Bash", { command: `node check.mjs ${gfile} > C:/tmp/out.txt` }) === "pass" && hook("Bash", { command: `cat ${gfile} | head -5` }) === "pass" && hook("Bash", { command: `git -C ${fwd(BRAIN)} log --oneline -- executive/guards` }) === "pass");

  console.log("\nThe two locks in one program (2026-11-24)");
  {
    const locks = (tool, input) => {
      const r = spawnSync(process.execPath, [join(PLUGIN, "scripts", "hook-locks.mjs"), "--computer-home", HOME], { env, input: JSON.stringify({ tool_name: tool, tool_input: input }), encoding: "utf8" });
      return r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput?.permissionDecision : "pass";
    };
    const memoryFile = fwd(join(HOME, ".claude", "projects", "C--essai", "memory", "note.md"));
    const config = join(HOME, ".hypervibe-brain", "config.json");
    const kept = readFileSync(config, "utf8");
    check("the memory's lock off: a memory file is let through, a guard's deletion still asked", locks("Write", { file_path: memoryFile }) === "pass" && locks("Bash", { command: `rm ${gfile}` }) === "ask");
    writeFileSync(config, JSON.stringify({ ...JSON.parse(kept), memory: { lock: true } }), "utf8");
    check("both locks on: a memory file refused, a guard's deletion asked, a skill let through, by one program", locks("Write", { file_path: memoryFile }) === "deny" && locks("Bash", { command: `rm ${gfile}` }) === "ask" && locks("Edit", { file_path: fwd(join(BRAIN, "executive", "skills", "essai", "SKILL.md")) }) === "pass" && locks("Bash", { command: "ls" }) === "pass");
    check("each lock still answers alone", hook("Bash", { command: `rm ${gfile}` }) === "ask" && spawnSync(process.execPath, [join(PLUGIN, "scripts", "hook-memory.mjs")], { env, input: JSON.stringify({ tool_name: "Write", tool_input: { file_path: memoryFile } }), encoding: "utf8" }).stdout.includes("deny"));
    writeFileSync(config, kept, "utf8");
    const declared = JSON.parse(readFileSync(join(PLUGIN, "hooks", "hooks.json"), "utf8")).hooks.PreToolUse.flatMap((g) => g.hooks.map((h) => h.command));
    check("the plugin declares one program for the locks, not two", declared.some((c) => c.includes("hook-locks.mjs")) && !declared.some((c) => /hook-(memory|executive)\.mjs/.test(c)), JSON.stringify(declared));
  }

  // 2026-11-27, the bench on a Mac: its temporary folder, /var/folders/..., is a link to /private/var/folders/...
  // The floor compared the place a link leads to, read from the disk, with the brain's folder as it is written:
  // no skill was ever seen as linked there. The same here on every system, with a link of the check's own.
  console.log("\nA home and a brain reached through a link");
  {
    mkdirSync(join(BASE, "real"), { recursive: true });
    symlinkSync(join(BASE, "real"), join(BASE, "through"), "junction");
    const [home, brain] = [join(BASE, "through", "home"), join(BASE, "through", "brain")];
    mkdirSync(join(home, ".claude", "skills", "liee"), { recursive: true });
    writeFileSync(join(home, ".claude", "skills", "liee", "SKILL.md"), "---\nname: liee\ndescription: A skill reached through a link.\n---\n\n# Liee\n", "utf8");
    mkdirSync(join(home, ".hypervibe-brain"), { recursive: true });
    writeFileSync(join(home, ".hypervibe-brain", "config.json"), JSON.stringify({ brain: fwd(brain) }), "utf8");
    mkdirSync(join(brain, "vault"), { recursive: true });
    writeFileSync(join(brain, "brain.json"), JSON.stringify({ lang: "en", format: "en" }), "utf8");
    const through = (...args) => {
      const x = spawnSync(process.execPath, [join(PLUGIN, "scripts", "executive.mjs"), ...args], { env: { ...process.env, HVBRAIN_HOME: home, HVBRAIN_DIR: brain }, encoding: "utf8" });
      let out = null;
      try { out = JSON.parse(x.stdout); } catch { out = null; }
      return { out, raw: x.stdout + x.stderr };
    };
    const adopted = through("adopt-skill", "liee");
    const link = join(home, ".claude", "skills", "liee");
    check("a skill adopted there is seen as linked to the brain", adopted.out?.ok === true && lstatSync(link).isSymbolicLink() && through("state").out?.skills?.[0]?.placed === "linked" && through("adopt-skill", "liee").out?.already === true, adopted.raw);
    // (And by the real folder too: the same brain, the same link.)
    const real = spawnSync(process.execPath, [join(PLUGIN, "scripts", "executive.mjs"), "state"], { env: { ...process.env, HVBRAIN_HOME: join(BASE, "real", "home"), HVBRAIN_DIR: join(BASE, "real", "brain") }, encoding: "utf8" });
    check("and the same brain named by its real folder sees the same link", JSON.parse(real.stdout || "{}").skills?.[0]?.placed === "linked", real.stdout + real.stderr);
    const off = through("switch", "skill", "liee", "off");
    check("switched off, its link is removed, and the skill stays in the brain", off.out?.ok === true && !existsSync(link) && existsSync(join(brain, "executive", "skills", "liee", "SKILL.md")), off.raw);
  }

  console.log("\nA skill in use is noted for the live view");
  const used = join(HOME, ".hypervibe-brain", "skills-used.jsonl");
  const skillHook = (input) => spawnSync(process.execPath, [join(PLUGIN, "scripts", "hook-skill.mjs")], { env, input: JSON.stringify(input), encoding: "utf8" });
  skillHook({ tool_name: "Skill", tool_input: { skill: "devis" }, session_id: "s1" });
  skillHook({ hook_event_name: "UserPromptSubmit", prompt: "/hypervibe:seo audit du site", session_id: "s1" });
  skillHook({ hook_event_name: "UserPromptSubmit", prompt: "Fais-moi un devis", session_id: "s1" });
  const lines = existsSync(used) ? readFileSync(used, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : [];
  check("the Skill tool and a /command typed are noted, a plain message is not", lines.length === 2 && lines[0].skill === "devis" && lines[1].skill === "hypervibe:seo", JSON.stringify(lines));
  check("only the name of the skill, never the text of the message", lines.every((l) => !JSON.stringify(l).includes("audit")));

  // THE PERSON'S INSTRUCTIONS IN THE BRAIN (2026-12-02, instructions.mjs).
  console.log("\nThe person's instructions to their AI live in the brain, read through one line of the global CLAUDE.md");
  {
    const ins = (...args) => {
      const r = spawnSync(process.execPath, [join(PLUGIN, "scripts", "instructions.mjs"), ...args], { env, encoding: "utf8" });
      try { return JSON.parse(r.stdout.trim().split("\n").pop()); } catch { return { raw: r.stdout + r.stderr }; }
    };
    const claudeMd = join(HOME, ".claude", "CLAUDE.md");
    const stepOf = () => {
      const r = spawnSync(process.execPath, [join(PLUGIN, "scripts", "start.mjs"), "state"], { env, encoding: "utf8" });
      try { return JSON.parse(r.stdout).steps.find((x) => x.id === "instructions")?.state; } catch { return r.stdout.slice(0, 200) + r.stderr.slice(0, 200); }
    };
    writeFileSync(claudeMd, "<!-- hypervibe-brain:rules -->\n## Rules of the brain\n- a rule kept by a plugin\n<!-- /hypervibe-brain:rules -->\n", "utf8");
    check("nothing of the person's own to bring in (a CLAUDE.md that holds only a plugin's block): the step does not apply", stepOf() === "na", stepOf());
    const machine = "# This computer\r\n\r\nThe tools installed here.\r\n\r\n<!-- brain-rules:start -->\r\n- a rule kept by a plugin\r\n<!-- brain-rules:end -->\r\n";
    writeFileSync(claudeMd, machine, "utf8");
    let s = ins("state");
    check("nothing in the brain yet: the state says so, and the line is not laid", s.ok && s.exists === false && s.linked === false && s.claudeMdLines > 0 && s.line === `@${fwd(join(BRAIN, "executive", "AGENTS.md"))}`, JSON.stringify(s));
    const refused = ins("link");
    check("no line is laid while the brain holds no instructions", refused.ok === false && readFileSync(claudeMd, "utf8") === machine, JSON.stringify(refused));
    mkdirSync(join(BRAIN, "executive"), { recursive: true });
    writeFileSync(join(BRAIN, "executive", "AGENTS.md"), "# Who I am\n\nAlways in French.\n", "utf8");
    const linked = ins("link");
    const after = readFileSync(claudeMd, "utf8");
    check("the line is laid at the top, once, with a copy kept before, and the rest of the file is left to the letter (its line endings and a plugin's block)", linked.ok && linked.linked && existsSync(linked.copy ?? "") && after.split("\r\n")[1] === linked.line && after.endsWith(machine) && ins("link").unchanged === true && after === readFileSync(claudeMd, "utf8"), after.slice(0, 300));
    s = ins("state");
    check("the state then says it is read", s.linked === true && s.exists === true && s.lines === 2, JSON.stringify(s));
    const r = spawnSync(process.execPath, [join(PLUGIN, "scripts", "start.mjs"), "state"], { env, encoding: "utf8" });
    let step = null;
    try { step = JSON.parse(r.stdout).steps.find((x) => x.id === "instructions"); } catch { step = null; }
    check("the start's step of the instructions is done, in the part of the executive floor", step?.state === "done", r.stdout.slice(0, 300) + r.stderr.slice(0, 300));
    const off = ins("unlink");
    check("unlink takes the line and its comment off, and gives the file back as it was", off.ok && off.linked === false && readFileSync(claudeMd, "utf8") === machine && ins("unlink").unchanged === true, readFileSync(claudeMd, "utf8").slice(0, 200));
  }
} finally {
  for (let tries = 0; tries < 5; tries++) {
    try { rmSync(BASE, { recursive: true, force: true }); break; } catch { /* a file still held */ }
  }
}

console.log(`\n${total - failures} ok, ${failures} FAIL (${total} checks)\n`);
process.exit(failures ? 1 : 0);
