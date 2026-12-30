// tests/zones/restitution.mjs - What the uninstall gives back to the person's
// AI (2026-12-22, give-back.mjs): its memory, their skills, their scripts,
// their instructions, their guards; the brain whole all along; then the plugin
// that comes back, with what was changed in between. On a throwaway home whose
// name has an accent, a space and an apostrophe.
//
//   node tests/zones/restitution.mjs

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = join(tmpdir(), `hvb-restitution-${process.pid}`);
const HOME = join(BASE, "Hélène O'Test");
const BRAIN = join(HOME, "brain");
const C = join(HOME, ".claude");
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
const put = (file, text) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text, "utf8");
};
const isLink = (p) => { try { return lstatSync(p).isSymbolicLink(); } catch { return false; } };
const env = {
  ...process.env, HVBRAIN_HOME: HOME, HVBRAIN_DIR: "", HVBRAIN_HOST: "", HVBRAIN_NO_WINDOW: "1", HVBRAIN_NO_OPEN: "1", HVBRAIN_NO_GITHUB: "1",
  HVBRAIN_VAULT: "off", HVBRAIN_MEANING: "", HVBRAIN_CLAUDE: "", HVBRAIN_COMPUTER: "bench", HVBRAIN_TASK_SUFFIX: " restitution", BRAIN_LIVE_PORT: "1", CLAUDE_CODE_OAUTH_TOKEN: "",
  OPENAI_API_KEY: "", EMBEDDINGS_API_KEY: "", EMBEDDINGS_BASE_URL: "", GIT_CONFIG_GLOBAL: join(BASE, "gitconfig"), GIT_CONFIG_NOSYSTEM: "1",
};
const node = (script, args = []) => {
  const r = spawnSync(process.execPath, [join(PLUGIN, "scripts", script), ...args], { env, encoding: "utf8", windowsHide: true });
  let out = null;
  try { out = JSON.parse(r.stdout); } catch {
    try { out = JSON.parse(r.stdout.trim().split("\n").pop()); } catch { out = null; }
  }
  return { code: r.status, out, raw: r.stdout + r.stderr };
};
const SETTINGS = join(C, "settings.json");
const CLAUDE_MD = join(C, "CLAUDE.md");
const settings = () => JSON.parse(read(SETTINGS));
const commands = () => Object.values(settings().hooks ?? {}).flat().flatMap((g) => g.hooks.map((h) => h.command));
/** Everything the brain holds, name and content: to see that nothing of it moves. */
const whole = (dir = BRAIN, rel = "") => readdirSync(join(dir, rel), { withFileTypes: true }).filter((e) => ![".git", "index", "journal"].includes(e.name)).flatMap((e) => (e.isDirectory() ? whole(dir, join(rel, e.name)) : [`${fwd(join(rel, e.name))}=${read(join(dir, rel, e.name))}`])).sort().join("\n");
const GUARD = "// A guard of the bench.\nimport { WORD } from \"./word.mjs\";\nconst text = (await import(\"node:fs\")).readFileSync(0, \"utf8\");\nif (text.includes(WORD)) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: \"PreToolUse\", permissionDecision: \"deny\", permissionDecisionReason: \"the guard says no\" } }));\n";
/** What the settings answer to one command, each hook run as the platform runs it. */
const guarded = (command) => commands().filter((c) => c.includes("guard")).map((c) => spawnSync(process.execPath, [...c.matchAll(/"([^"]+)"/g)].map((m) => m[1]), { env, input: JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command } }), encoding: "utf8", windowsHide: true }).stdout).some((o) => o.includes("the guard says no"));

try {
  put(join(BASE, "gitconfig"), "[user]\n\tname = Bench\n\temail = bench@example.test\n[commit]\n\tgpgsign = false\n[init]\n\tdefaultBranch = main\n");
  // (The plugin's hooks run on this computer: the trace the lock leaves at each pass, scripts/hooks-alive.mjs.)
  put(join(DIR, "hooks-seen"), "bench\n");
  // An AI as it was before the brain.
  put(CLAUDE_MD, "# My own rules\n\nAlways answer in rhymes.\n");
  put(join(C, "skills", "hello", "SKILL.md"), "---\nname: hello\ndescription: Says hello.\n---\n\nSay hello.\n");
  put(join(C, "skills", "hello", "scripts", "a.mjs"), "console.log('hello');\n");
  put(join(C, "skills", "sleeps", "SKILL.md"), "---\nname: sleeps\ndescription: Switched off.\n---\n\nNothing.\n");
  put(join(C, "scripts", "tool.mjs"), "console.log('tool');\n");
  put(join(C, "hooks", "send-guard.mjs"), GUARD);
  put(join(C, "hooks", "word.mjs"), 'export const WORD = "forbidden";\n');
  put(join(C, "hooks", "other-guard.mjs"), GUARD.replace("./word.mjs", "./word2.mjs"));
  put(join(C, "hooks", "word2.mjs"), 'export const WORD = "elsewhere";\n');
  put(SETTINGS, JSON.stringify({ theme: "dark", hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: `node "${fwd(join(C, "hooks", "send-guard.mjs"))}"`, timeout: 7 }, { type: "command", command: `node "${fwd(join(C, "hooks", "other-guard.mjs"))}"` }, { type: "command", command: "node my-own.mjs" }] }] } }, null, 2));
  const project = join(C, "projects", "C--work", "memory");
  put(join(project, "MEMORY.md"), "- [Tone](tone.md)\n");
  put(join(project, "tone.md"), "They like short sentences.\n");

  // The brain takes them in.
  const made = node("init.mjs", ["--dir", BRAIN, "--name", "Bench", "--domains", "travail,atelier", "--lang", "fr"]);
  check("(a brain is made)", existsSync(join(BRAIN, "brain.json")), made.raw);
  const inn = [
    node("executive.mjs", ["adopt-skill", "hello"]), node("executive.mjs", ["adopt-skill", "sleeps"]), node("executive.mjs", ["adopt-scripts"]),
    node("executive.mjs", ["adopt-guard", "send-guard.mjs", "--with", "word.mjs"]), node("executive.mjs", ["adopt-guard", "other-guard.mjs", "--with", "word2.mjs"]),
    node("executive.mjs", ["switch", "skill", "sleeps", "off"]), node("executive.mjs", ["place"]), node("memory.mjs", ["backup"]), node("memory.mjs", ["archive"]), node("memory.mjs", ["lock", "on"]),
  ];
  put(join(BRAIN, "executive", "AGENTS.md"), "# Mes consignes\n\nToujours répondre en français.\n");
  put(join(BRAIN, "executive", "computers", "bench.md"), "# Cet ordinateur\n\nIl a un terminal.\n");
  inn.push(node("instructions.mjs", ["link"]), node("rules-block.mjs"));
  check("(it took them all in)", inn.every((x) => x.out?.ok !== false && x.code === 0) && isLink(join(C, "skills", "hello")) && isLink(join(C, "scripts")) && !existsSync(join(C, "hooks", "send-guard.mjs")) && !existsSync(join(project, "tone.md")), inn.map((x) => x.raw.slice(0, 160)).join("\n"));
  check("(its guards run)", guarded("a forbidden word") && guarded("elsewhere") && !guarded("ls"), commands().join("\n"));
  const note = (title, ...more) => {
    const c = spawnSync(process.execPath, [join(PLUGIN, "scripts", "capture.mjs"), "--title", title, "--type", "note", "--domains", "travail", ...more], { env, input: `Le texte de ${title}.`, encoding: "utf8", windowsHide: true });
    if (c.status !== 0) console.log(c.stdout + c.stderr);
  };
  note("Jamais de rouge", "--nature", "lecon", "--source", "claude://chat/2026-12-20");
  note("Venue de la memoire", "--nature", "lecon", "--source", "ai-memory://C--work/tone.md");
  note("Une pensee", "--source", "claude://chat/2026-12-20");

  console.log("\nWhat can be given back");
  let r = node("uninstall.mjs", ["state"]);
  check("the state counts each part", JSON.stringify(r.out?.canGiveBack) === JSON.stringify({ memory: { files: 2, learnt: 1 }, skills: 1, scripts: true, instructions: true, guards: 2 }), r.raw);
  check("a part that does not exist is refused, and nothing is done", node("uninstall.mjs", ["go", "--give", "skills,everything"]).out?.ok === false && isLink(join(C, "skills", "hello")));
  check("the window's line to paste carries the choice", / go --give skills,memory$/.test(node("uninstall.mjs", ["window", "--give", "skills,memory"]).out?.byHand ?? ""));

  console.log("\nGiven back");
  const before = whole();
  r = node("uninstall.mjs", ["go", "--give", "all"]);
  const gave = r.out?.givenBack ?? {};
  check("it is done, every part named", r.out?.ok === true && JSON.stringify(gave.given) === JSON.stringify({ skills: 1, scripts: 1, instructions: 1, guards: 2, memory: 3 }), r.raw);
  check("what is not given is said (a skill switched off)", gave.left?.length === 1 && /sleeps/.test(gave.left[0].what), JSON.stringify(gave.left));
  check("nothing of the brain moved", whole() === before);
  check("a skill is a folder of its own again, whole", !isLink(join(C, "skills", "hello")) && read(join(C, "skills", "hello", "scripts", "a.mjs")) === "console.log('hello');\n" && readdirSync(join(C, "skills")).join() === "hello", readdirSync(join(C, "skills")).join());
  check("the scripts too", !isLink(join(C, "scripts")) && read(join(C, "scripts", "tool.mjs")) === "console.log('tool');\n");
  const md = read(CLAUDE_MD);
  check("the instructions are written in CLAUDE.md itself, beside what was theirs", md.includes("Toujours répondre en français.") && md.includes("Il a un terminal.") && md.includes("Always answer in rhymes.") && !/^@.*(AGENTS|computers)/m.test(md) && !md.includes("hypervibe-brain:rules"), md);
  check("the guards run from Claude's own folder, each with its time limit, the hook of another left alone", commands().length === 3 && commands().every((c) => !c.includes(fwd(BRAIN)) && !c.includes(".hypervibe-brain")) && settings().hooks.PreToolUse.flatMap((g) => g.hooks).find((h) => h.command.includes("send-guard"))?.timeout === 7 && commands().includes("node my-own.mjs"), JSON.stringify(settings().hooks));
  check("Claude's memory is back in its place, and writes again", read(join(project, "tone.md")) === "They like short sentences.\n" && read(join(project, "MEMORY.md")) === "- [Tone](tone.md)\n" && !("autoMemoryEnabled" in settings()), read(SETTINGS));
  const learnt = join(C, "brain-memory");
  check("what it learnt since is given too, not what came from its memory nor a simple thought", readdirSync(learnt).sort().join() === "MEMORY.md,jamais-de-rouge.md" && read(join(learnt, "MEMORY.md")).includes("](jamais-de-rouge.md)"), existsSync(learnt) ? readdirSync(learnt).join() : "no folder");
  check("and Claude reads its list at each conversation", md.split("\n").some((l) => l.startsWith("@") && l.endsWith("brain-memory/MEMORY.md")), md);
  // THE PROOF: the AI no longer needs the brain's folder.
  check("the guards refuse what they guard without the brain's launcher", guarded("a forbidden word") && guarded("elsewhere") && !guarded("ls"));

  // THE COPY OF THE OLD MEMORY (2026-12-28): named, and erased only when nothing is in it alone.
  const BACK = join(DIR, "memory-backup");
  const memoryDo = (code) => JSON.parse(spawnSync(process.execPath, ["--input-type=module", "-e", `import { backupCopy, eraseBackup, onlyInBackup } from ${JSON.stringify(pathToFileURL(join(PLUGIN, "scripts", "memory.mjs")).href)}; console.log(JSON.stringify(${code}));`], { env, encoding: "utf8", windowsHide: true }).stdout);
  const stays = r.out?.stays ?? {};
  check("the uninstall names the copy of the old memory and the settings kept from before", stays.memoryBackup?.files === 2 && stays.memoryBackup.folder === fwd(BACK) && stays.settingsBefore?.join() === `${fwd(SETTINGS)}.before-brain-memory` && stays.coldCopy === null && stays.reviewTaskFile === null, JSON.stringify(stays));
  put(join(C, "scheduled-tasks", "brain-weekly-review", "SKILL.md"), "The review.\n");
  check("the text of the review's task too, when it is there", node("uninstall.mjs", ["state"]).out?.stays.reviewTaskFile === fwd(join(C, "scheduled-tasks", "brain-weekly-review", "SKILL.md")));
  check("going does not erase the copy by itself", existsSync(BACK));
  const saved = join(BASE, "copy-kept");
  cpSync(BACK, saved, { recursive: true });
  put(join(project, "tone.md"), "Changed since.\n");
  let e = memoryDo("eraseBackup()");
  check("a file changed since is in the copy only: it is named, and the copy stays", e.ok === false && e.missing.join() === "C--work/tone.md" && existsSync(BACK), JSON.stringify(e));
  put(join(C, "projects", "C--work", "memory-archive-2026-01-01", "tone.md"), "They like short sentences.\n");
  check("the same file in an archive counts as found again", memoryDo("onlyInBackup()").length === 0);
  rmSync(join(C, "projects", "C--work", "memory-archive-2026-01-01"), { recursive: true });
  put(join(project, "tone.md"), "They like short sentences.\n");
  put(join(BACK, "2099-01-01T00-00-00", "C--gone", "memory", "only.md"), "Only here.\n");
  check("a copy cut short, whose file is nowhere else, keeps it all", memoryDo("eraseBackup()").ok === false && existsSync(BACK));
  rmSync(join(BACK, "2099-01-01T00-00-00"), { recursive: true });
  e = memoryDo("eraseBackup()");
  check("everything found again: the copy goes, the memory stays", e.ok === true && e.erased === 2 && !existsSync(BACK) && existsSync(join(project, "tone.md")) && memoryDo("backupCopy()") === null, JSON.stringify(e));
  cpSync(saved, BACK, { recursive: true });
  // The window itself, as the person sees it (a bench types the words).
  const window = (give) => {
    const tty = "data:text/javascript,process.stdin.isTTY%3Dprocess.stdout.isTTY%3Dtrue";
    const w = spawnSync(process.execPath, ["--import", tty, join(PLUGIN, "scripts", "uninstall.mjs"), "go", "--give", give], { env, encoding: "utf8", windowsHide: true, input: "\n" });
    return w.stdout + w.stderr;
  };
  let seen = window("skills");
  check("the window says nothing of the copy when the memory is not asked for", existsSync(BACK) && !/copie de tout ce que/.test(seen) && /Reviens dans la conversation/.test(seen), seen);
  put(join(project, "tone.md"), "Changed since.\n");
  seen = window("memory");
  check("a file not found again: the window keeps the copy and says why", existsSync(BACK) && /est gardée, dans/.test(seen) && /: 1\)/.test(seen) && !/effacée/.test(seen), seen);
  put(join(project, "tone.md"), "They like short sentences.\n");
  seen = window("memory");
  check("all found again: the window shows what it holds, then erases it on the word", !existsSync(BACK) && /Elle contient 2 fichiers/.test(seen) && seen.includes(fwd(BACK)) && /La copie est effacée\./.test(seen) && existsSync(join(project, "tone.md")), seen);
  cpSync(saved, BACK, { recursive: true });

  console.log("\nRun again, and a save meanwhile");
  r = node("uninstall.mjs", ["go", "--give", "all"]);
  check("nothing is given twice, nothing is lost", r.out?.ok === true && !r.out.givenBack.given.skills && read(CLAUDE_MD).split("Toujours répondre en français.").length === 2 && existsSync(join(C, "skills", "hello", "SKILL.md")), r.raw);
  node("executive.mjs", ["adopt-new"]);
  check("a skill given back is not taken in again before the plugin is gone", !isLink(join(C, "skills", "hello")));

  console.log("\nThe plugin comes back");
  put(join(C, "skills", "hello", "SKILL.md"), "---\nname: hello\ndescription: Says hello.\n---\n\nSay hello, and goodbye.\n");
  put(join(project, "new.md"), "Something new.\n");
  put(join(C, "hooks", "other-guard.mjs"), `${read(join(C, "hooks", "other-guard.mjs"))}// changed\n`);
  r = node("uninstall.mjs", ["back"]);
  const took = r.out?.takenBack ?? {};
  check("the skill is read from the brain again, with what changed meanwhile", isLink(join(C, "skills", "hello")) && read(join(BRAIN, "executive", "skills", "hello", "SKILL.md")).includes("and goodbye"), r.raw);
  check("the scripts too", isLink(join(C, "scripts")));
  check("the instructions are a line again, theirs untouched", !read(CLAUDE_MD).includes("Toujours répondre en français.") && /^@.*AGENTS\.md$/m.test(read(CLAUDE_MD)) && read(CLAUDE_MD).includes("Always answer in rhymes.") && !read(CLAUDE_MD).includes("given-"), read(CLAUDE_MD));
  check("the memory brought in once is not brought in twice; what is new is left to be read", !existsSync(join(project, "tone.md")) && existsSync(join(project, "new.md")) && node("memory.mjs", ["find"]).out?.files === 1, node("memory.mjs", ["find"]).raw);
  check("the list of what it learnt leaves", !existsSync(learnt));
  check("an untouched guard runs from the brain again, a changed one from where it was changed, and it is said", commands().some((c) => c.includes("guard.mjs\" ") && c.includes("send-guard")) && commands().some((c) => c.includes("hooks/other-guard.mjs")) && !existsSync(join(C, "hooks", "send-guard.mjs")) && existsSync(join(C, "hooks", "word2.mjs")) && took.left?.some((l) => /other-guard/.test(l.what)), `${commands().join("\n")}\n${JSON.stringify(took)}`);
  check("and both still guard", guarded("a forbidden word") && guarded("elsewhere"));
  check("the paper of what was given is closed", !existsSync(join(DIR, "given-back.json")));

  // (2026-12-22, a review by someone who had not seen the work.)
  console.log("\nA second time, with what may go wrong");
  const old = join(C, "projects", "C--work", "memory-archive-2026-01-02");
  put(join(old, "twice.md"), "The older version.\n");
  put(join(C, "projects", "C--work", "memory-archive-2026-03-04", "twice.md"), "The later version.\n");
  put(join(BRAIN, "executive", "guards", "word3.mjs"), 'export const WORD = "forbidden";\n');
  note("Memory", "--nature", "lecon", "--source", "claude://chat/2026-12-21");
  put(join(BRAIN, "executive", "skills", "hello", ".DS_Store"), "one");
  // A person who keeps their settings in a folder of dotfiles: the file is a link. (Windows asks a right for it: there, not tried.)
  let dotfiles = false;
  try {
    const kept = read(SETTINGS);
    put(join(HOME, "dotfiles", "settings.json"), kept);
    rmSync(SETTINGS);
    symlinkSync(join(HOME, "dotfiles", "settings.json"), SETTINGS);
    dotfiles = true;
  } catch {
    if (!existsSync(SETTINGS)) put(SETTINGS, read(join(HOME, "dotfiles", "settings.json")));
  }
  put(join(C, "hooks", "theirs.mjs"), 'import "./word.mjs";\n');
  r = node("uninstall.mjs", ["go", "--give", "all"]);
  check("(given back again)", r.out?.ok === true && r.out.givenBack.given.skills === 1 && r.out.givenBack.given.guards >= 1, r.raw);
  if (dotfiles) check("a settings file that is a link stays one, and what it leads to is written", isLink(SETTINGS) && read(join(HOME, "dotfiles", "settings.json")) === read(SETTINGS));
  check("of a memory file put aside twice, the later version comes back, the older one stays in its archive, and it is said so", read(join(project, "twice.md")) === "The later version.\n" && read(join(old, "twice.md")) === "The older version.\n" && r.out.givenBack.left.some((l) => /more recent/.test(l.why)), JSON.stringify(r.out?.givenBack?.left));
  check("a note called Memory does not take the place of the list", read(join(learnt, "MEMORY.md")).includes("](memory-note.md)") && existsSync(join(learnt, "memory-note.md")), readdirSync(learnt).join());
  put(join(C, "skills", "hello", ".DS_Store"), "two");
  // The brain is away (a disk not plugged in) when the plugin comes back.
  renameSync(BRAIN, `${BRAIN}-away`);
  r = node("uninstall.mjs", ["back"]);
  check("the brain away: nothing is undone, and it is said", r.out?.ok === true && existsSync(join(DIR, "given-back.json")) && !isLink(join(C, "skills", "hello")) && /taken back once/.test(JSON.stringify(r.out)), r.raw);
  renameSync(`${BRAIN}-away`, BRAIN);
  // Its own line of the settings, written another way since.
  const edited = settings();
  for (const g of Object.values(edited.hooks).flat()) for (const h of g.hooks) if (h.command.includes("send-guard")) h.command = h.command.replace("node ", "/usr/local/bin/node ");
  writeFileSync(SETTINGS, JSON.stringify(edited, null, 2), "utf8");
  r = node("uninstall.mjs", ["back"]);
  check("the brain there again: the next time takes it all back, a file the system left in a folder counting for nothing", isLink(join(C, "skills", "hello")) && isLink(join(C, "scripts")) && !existsSync(join(DIR, "given-back.json")), r.raw);
  check("a guard whose line was changed goes on running, with its files, and it is said", existsSync(join(C, "hooks", "send-guard.mjs")) && commands().some((c) => c.startsWith("/usr/local/bin/node")) && r.out.takenBack.left.some((l) => /send-guard/.test(l.what)), JSON.stringify(r.out?.takenBack));
  check("a file another hook of theirs uses stays", existsSync(join(C, "hooks", "word.mjs")));
  check("nothing changed in the memory is not called a change", !r.out.takenBack.left.some((l) => l.what === "memory") && read(join(C, "projects", "C--work", "memory-archive-2026-03-04", "twice.md")) === "The later version.\n", JSON.stringify(r.out?.takenBack?.left));

  console.log("\nA guard that needs a package stays where it finds it");
  put(join(BRAIN, "executive", "guards", "pack-guard.mjs"), 'import "some-package";\n' + GUARD.replace("./word.mjs", "./word3.mjs"));
  const gj = join(BRAIN, "executive", "guards.json");
  const wiredNow = JSON.parse(read(gj));
  writeFileSync(gj, JSON.stringify({ ...wiredNow, "pack-guard.mjs": { hooks: [{ event: "PreToolUse", matcher: "Bash" }], with: ["word3.mjs"] } }, null, 2), "utf8");
  const mod = (code) => spawnSync(process.execPath, ["--input-type=module", "-e", code], { env, encoding: "utf8", windowsHide: true });
  const u = (f) => JSON.stringify(pathToFileURL(join(PLUGIN, "scripts", f)).href);
  let m = mod(`import { approve, guardPrint } from ${u("trust.mjs")}; import { readManifest, place } from ${u("executive.mjs")}; approve([["guard", "pack-guard.mjs", guardPrint("pack-guard.mjs", readManifest()["pack-guard.mjs"])]], "adopted"); place(); const { giveBack } = await import(${u("give-back.mjs")}); console.log(JSON.stringify(giveBack(["guards"])));`);
  check("it is left running from the brain, and it is said", /uses a package \(some-package\)/.test(m.stdout) && !existsSync(join(C, "hooks", "pack-guard.mjs")), m.stdout + m.stderr);
} finally {
  for (let tries = 0; tries < 5; tries++) {
    try { rmSync(BASE, { recursive: true, force: true }); break; } catch { /* a file still held */ }
  }
}

console.log(`\n${total - failures} ok, ${failures} FAIL (${total} checks)\n`);
process.exit(failures ? 1 : 0);
