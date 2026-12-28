// tests/zones/interrupteurs.mjs - the switches of the executive floor
// (scripts/executive.mjs switch, 2026-11-27), on a throwaway home and brain:
// one of the person's skills switched off and on again (its link removed, put
// back, never without its approval), a harness switched off by a program in
// Claude's place and by the settings, the brain's own plugin never, `place`
// keeping the switches on another computer, a guard that no switch reaches,
// and the warning for a skill that seems to hold a secret.
//
//   node tests/zones/interrupteurs.mjs

import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = join(tmpdir(), `hvb-interrupteurs-${process.pid}`);
const HOME = join(BASE, "home");
// This program too lives under the fake home (2026-11-29): a module of the
// plugin it imports itself reads its settings at the import, and without
// this it read the person's own, and the settings of their real brain.
process.env.HVBRAIN_HOME = HOME;
process.env.HVBRAIN_DIR = "";
const BRAIN = join(BASE, "brain");
const PLUGINS = join(BASE, "plugins");
const FAUX = join(PLUGIN, "tests", "faux-claude.mjs");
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
// Never the person's home, never their brain, never their Claude.
const base = { ...process.env, HVBRAIN_HOME: HOME, HVBRAIN_DIR: BRAIN, HVBRAIN_CLAUDE: "", HVBRAIN_WHO: "", FAUX_CLAUDE_LOG: "", FAUX_CLAUDE_PLUGIN: "" };
if (!HOME.startsWith(tmpdir())) {
  console.error("the zone's checks only run on a throwaway home");
  process.exit(2);
}
const script = (name, args, env = {}) => {
  const r = spawnSync(process.execPath, [join(PLUGIN, "scripts", name), ...args], { env: { ...base, ...env }, encoding: "utf8" });
  let out = null;
  try { out = JSON.parse(r.stdout); } catch { out = null; }
  return { code: r.status, out, raw: r.stdout + r.stderr };
};
const run = (args, env = {}) => script("executive.mjs", args, env);
const readJ = (file) => JSON.parse(readFileSync(file, "utf8"));
const SETTINGS = join(HOME, ".claude", "settings.json");
const SWITCHES = join(BRAIN, "executive", "switches.json");
const linkOf = (name) => join(HOME, ".claude", "skills", name);
const isLink = (name) => {
  try { return lstatSync(linkOf(name)).isSymbolicLink(); } catch { return false; }
};
const gone = (name) => {
  try { lstatSync(linkOf(name)); return false; } catch { return true; }
};
const inBrain = (name) => join(BRAIN, "executive", "skills", name);
const skill = (dir, name, body = `# ${name}\n`) => {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "SKILL.md"), `---\nname: ${name}\ndescription: Une skill d'essai (${name}).\n---\n\n${body}`, "utf8");
};
/** A plugin of the throwaway registry. @param {string} name @param {object | null} hooks */
const plugin = (name, hooks = null) => {
  const root = join(PLUGINS, name);
  skill(join(root, "skills", "faire"), "faire");
  mkdirSync(join(root, ".claude-plugin"), { recursive: true });
  writeFileSync(join(root, ".claude-plugin", "plugin.json"), JSON.stringify({ name, version: "1.2.3" }), "utf8");
  if (hooks) {
    mkdirSync(join(root, "hooks"), { recursive: true });
    mkdirSync(join(root, "scripts"), { recursive: true });
    writeFileSync(join(root, "hooks", "hooks.json"), JSON.stringify({ hooks }), "utf8");
    writeFileSync(join(root, "scripts", "avant.mjs"), "// Demande avant tout envoi d'un message.\nprocess.exit(0);\n", "utf8");
  }
  return fwd(root);
};

try {
  // A home with two skills and a guard, four plugins in its registry (one
  // plain, one that checks before an action, the brain's own, and a plugin of
  // another name whose hooks run the brain's locks), and a brain.
  skill(linkOf("essai"), "essai");
  mkdirSync(join(linkOf("essai"), "scripts"), { recursive: true });
  writeFileSync(join(linkOf("essai"), "scripts", "x.mjs"), "console.log('x');\n", "utf8");
  skill(linkOf("autre"), "autre");
  mkdirSync(join(HOME, ".claude", "hooks"), { recursive: true });
  writeFileSync(join(HOME, ".claude", "hooks", "envoi-guard.mjs"), "// Garde-fou d'essai : demande avant tout envoi.\nprocess.exit(0);\n", "utf8");
  const before = { hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: `node ${fwd(join(HOME, ".claude", "hooks", "envoi-guard.mjs"))}` }] }] } };
  const pre = (command) => ({ PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command }] }] });
  const registry = {
    version: 2,
    plugins: {
      "outils@place": [{ scope: "user", installPath: plugin("outils"), version: "1.2.3" }],
      "veille@place": [{ scope: "user", installPath: plugin("veille", pre('node "${CLAUDE_PLUGIN_ROOT}/scripts/avant.mjs"')), version: "1.2.3" }],
      "brain@hypervibe-brain": [{ scope: "user", installPath: fwd(PLUGIN), version: "0" }],
      "sosie@ailleurs": [{ scope: "user", installPath: plugin("sosie", pre('node "${CLAUDE_PLUGIN_ROOT}/scripts/hook-locks.mjs"')), version: "1.2.3" }],
    },
  };
  mkdirSync(join(HOME, ".claude", "plugins"), { recursive: true });
  writeFileSync(join(HOME, ".claude", "plugins", "installed_plugins.json"), JSON.stringify(registry, null, 2), "utf8");
  writeFileSync(SETTINGS, JSON.stringify({ model: "x", ...before, enabledPlugins: { "outils@place": true, "veille@place": true, "brain@hypervibe-brain": true, "sosie@ailleurs": true } }, null, 2), "utf8");
  mkdirSync(join(HOME, ".hypervibe-brain"), { recursive: true });
  writeFileSync(join(HOME, ".hypervibe-brain", "config.json"), JSON.stringify({ brain: fwd(BRAIN) }), "utf8");
  mkdirSync(join(BRAIN, "vault"), { recursive: true });
  writeFileSync(join(BRAIN, "brain.json"), JSON.stringify({ lang: "fr", format: "en" }), "utf8");
  let r = run(["adopt-skill", "essai"]);
  check("the skill is in the brain, linked and approved here", r.out?.ok === true && isLink("essai") && !r.out.secrets, r.raw);
  run(["adopt-skill", "autre"]);
  r = run(["adopt-guard", "envoi-guard.mjs"]);
  check("the guard is in the brain and wired", r.out?.ok === true, r.raw);
  const guardWired = () => JSON.stringify(readJ(SETTINGS).hooks ?? {}).includes("envoi-guard.mjs");

  console.log("\nA skill of the person's, switched off");
  r = run(["state"]);
  check("with no switch, the state says every skill and every harness is on", r.out?.skills?.every((s) => s.on === true) && r.out.harnesses.every((h) => h.on === true && h.enabledHere === true) && JSON.stringify(r.out.switches) === '{"skills":[],"harnesses":[]}' && !existsSync(SWITCHES), r.raw);
  r = run(["switch", "skill", "essai", "off"]);
  check("its link in the platform's folder is removed", r.out?.ok === true && r.out.here === "unlinked" && gone("essai"), r.raw);
  check("the skill stays in the brain, untouched", readFileSync(join(inBrain("essai"), "SKILL.md"), "utf8").includes("name: essai") && existsSync(join(inBrain("essai"), "scripts", "x.mjs")));
  check("the switch is written in the brain", readJ(SWITCHES).skills.essai === "off" && JSON.stringify(readJ(SWITCHES).harnesses) === "{}", readFileSync(SWITCHES, "utf8"));
  check("the answer says when it takes effect", /session under way/.test(r.out?.effect ?? ""), r.raw);
  r = run(["state"]);
  const essai = () => r.out?.skills?.find((s) => s.folder === "essai");
  check("the state says it is off, and that it waits for nothing", essai()?.on === false && essai().placed === "missing" && essai().pending === null && !r.out.pending.some((p) => p.name === "essai") && JSON.stringify(r.out.switches.skills) === '["essai"]', r.raw);
  check("the other skill is untouched", r.out?.skills?.find((s) => s.folder === "autre")?.on === true && isLink("autre"));
  r = run(["place"]);
  check("place does not put its link back", r.out?.ok === true && r.out.done.length === 0 && gone("essai") && JSON.stringify(r.out.skillsOff) === '["essai"]', r.raw);
  check("switching it off again changes nothing", run(["switch", "skill", "essai", "off"]).out?.ok === true && gone("essai"));
  {
    // The start of the brain (start.mjs) counts what is not in place: a skill that is off is not that.
    const start = script("start.mjs", ["state"]);
    const step = start.out?.steps?.find((s) => s.id === "executive");
    check("the start does not take a skill that is off for one that is not in place", step?.skills === 2 && !("unplaced" in step) && step.state === "done", JSON.stringify(step ?? start.raw.slice(0, 300)));
  }
  {
    const { listSkills } = await import(pathToFileURL(join(PLUGIN, "scripts", "skills-mcp.mjs")).href);
    check("another AI is no longer served it (the list every server starts from)", listSkills(BRAIN).map((s) => s.folder).join() === "autre", JSON.stringify(listSkills(BRAIN)));
  }

  console.log("\nSwitched on again");
  r = run(["switch", "skill", "essai", "on"]);
  check("its link is put back, since it is approved on this computer", r.out?.ok === true && r.out.here === "linked" && isLink("essai") && readFileSync(join(linkOf("essai"), "SKILL.md"), "utf8").includes("name: essai"), r.raw);
  check("and the brain no longer keeps it off", JSON.stringify(readJ(SWITCHES).skills) === "{}", readFileSync(SWITCHES, "utf8"));
  check("called by its name with a slash, or by its folder", run(["switch", "skill", "/essai", "off"]).out?.ok === true && gone("essai") && run(["switch", "skill", "ESSAI", "on"]).out?.here === "linked" && isLink("essai"));

  console.log("\nNever linked without its approval");
  run(["switch", "skill", "essai", "off"]);
  // It changes while it is off, as a synchronisation would bring it.
  writeFileSync(join(inBrain("essai"), "SKILL.md"), "---\nname: essai\ndescription: Une skill d'essai (essai).\n---\n\n# Essai\n\nUne ligne arrivée d'ailleurs.\n", "utf8");
  r = run(["switch", "skill", "essai", "on"]);
  check("a skill that changed while it was off is not linked: it waits for the person", r.out?.ok === true && r.out.here === "pending" && r.out.pending?.why === "changed since its approval" && /trust\.mjs" window$/.test(r.out.approve ?? "") && gone("essai"), r.raw);
  r = run(["state"]);
  check("the state lists it as waiting, on in the brain", essai()?.on === true && essai().placed === "missing" && r.out.pending.some((p) => p.kind === "skill" && p.name === "essai"), r.raw);
  check("place does not link it either", run(["place"]).out?.pending?.some((p) => p.name === "essai") && gone("essai"));
  r = run(["trust", "skill", "essai"]);
  check("once the person approved it (in the bench's own home), it is linked", r.out?.ok === true && isLink("essai"), r.raw);
  // A skill that arrived with the brain and was never approved here.
  skill(inBrain("arrivee"), "arrivee");
  check("a skill that arrived, switched off then on, still waits for its first approval", run(["switch", "skill", "arrivee", "off"]).out?.ok === true && run(["switch", "skill", "arrivee", "on"]).out?.pending?.why === "never approved on this computer" && gone("arrivee"));
  rmSync(inBrain("arrivee"), { recursive: true, force: true });
  // A skill improved while it was linked is the one the AI was shown: it comes back as it stood.
  writeFileSync(join(inBrain("essai"), "SKILL.md"), "---\nname: essai\ndescription: Une skill d'essai (essai).\n---\n\n# Essai\n\nAméliorée pendant qu'elle était reliée.\n", "utf8");
  run(["switch", "skill", "essai", "off"]);
  r = run(["switch", "skill", "essai", "on"]);
  const kept = Object.entries(readJ(join(HOME, ".hypervibe-brain", "config.json")).trusted ?? {}).find(([k]) => k.endsWith("::skill::essai"))?.[1];
  check("a skill improved while it was linked comes back at once, as it stood when it was switched off", r.out?.here === "linked" && isLink("essai") && kept?.how === "switched-off", JSON.stringify([r.out, kept]));

  console.log("\nWhat has no switch of its own");
  r = run(["switch", "skill", "faire", "off"]);
  check("a skill of a plugin is refused, and its harness is named", r.code === 1 && r.out?.ok === false && r.out.harness === "outils@place" && /follows its harness/.test(r.out.error), r.raw);
  check("called as plugin:skill too", run(["switch", "skill", "veille:faire", "off"]).out?.harness === "veille@place");
  mkdirSync(inBrain("_partage"), { recursive: true });
  writeFileSync(join(inBrain("_partage"), "modele.md"), "un modèle\n", "utf8");
  check("a folder other skills use is refused", /not a skill/.test(run(["switch", "skill", "_partage", "off"]).out?.error ?? ""));
  check("an unknown skill is refused with the list", run(["switch", "skill", "inconnue", "off"]).out?.skills?.includes("essai"));
  check("nothing of all that was written in the switches", JSON.stringify(readJ(SWITCHES)) === '{"skills":{},"harnesses":{}}', readFileSync(SWITCHES, "utf8"));

  console.log("\nA harness switched off by a program in Claude's place");
  const log = join(BASE, "faux-claude.log");
  const withClaude = { HVBRAIN_CLAUDE: FAUX, FAUX_CLAUDE_LOG: log };
  r = run(["switch", "harness", "outils@place", "off"], withClaude);
  const asked = () => readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l).args);
  check("the platform's own command is run", r.out?.ok === true && r.out.how === "claude plugin disable" && JSON.stringify(asked().at(-1)) === '["plugin","disable","outils@place","--scope","user"]', r.raw);
  check("the plugin is disabled in the platform's settings, the rest of them untouched", readJ(SETTINGS).enabledPlugins["outils@place"] === false && readJ(SETTINGS).enabledPlugins["veille@place"] === true && readJ(SETTINGS).model === "x" && guardWired());
  check("the switch is written in the brain, and the answer says when it takes effect", readJ(SWITCHES).harnesses["outils@place"] === "off" && /next session/.test(r.out.effect) && /reload-plugins/.test(r.out.effect), r.raw);
  r = run(["state"]);
  const harness = (key) => r.out?.harnesses?.find((h) => h.key === key);
  check("the state says it is off, here and in the brain, and the others on", harness("outils@place")?.on === false && harness("outils@place").enabledHere === false && harness("veille@place").on === true && harness("veille@place").protects === 1 && harness("outils@place").protects === 0 && JSON.stringify(r.out.switches.harnesses) === '["outils@place"]', r.raw);
  check("it stays listed, with its skills", harness("outils@place")?.skills?.length === 1 && harness("outils@place").name === "outils");
  const calls = asked().length;
  check("switching it off again runs nothing more", run(["switch", "harness", "outils@place", "off"], withClaude).out?.how === "already" && asked().length === calls);
  r = run(["switch", "harness", "outils", "on"], withClaude);
  check("on again by its name alone: enabled by the command, and on in the brain", r.out?.ok === true && r.out.how === "claude plugin enable" && readJ(SETTINGS).enabledPlugins["outils@place"] === true && JSON.stringify(readJ(SWITCHES).harnesses) === "{}", r.raw);

  console.log("\nA harness switched off by the settings");
  r = run(["switch", "harness", "outils@place", "off"], { ...withClaude, FAUX_CLAUDE_PLUGIN: "absent" });
  check("a Claude without that command: the settings are written instead", r.out?.ok === true && r.out.how === "settings" && readJ(SETTINGS).enabledPlugins["outils@place"] === false && readJ(SETTINGS).model === "x" && guardWired(), r.raw);
  check("a copy of the settings was kept first, as they were", existsSync(r.out?.backup ?? "") && readJ(r.out.backup).enabledPlugins["outils@place"] === true, String(r.out?.backup));
  run(["switch", "harness", "outils@place", "on"], { ...withClaude, FAUX_CLAUDE_PLUGIN: "absent" });
  const callsNow = asked().length;
  r = run(["switch", "harness", "outils@place", "off"]);
  check("on a throwaway home with no program in Claude's place, the real command is never run", r.out?.ok === true && r.out.how === "settings" && asked().length === callsNow && readJ(SETTINGS).enabledPlugins["outils@place"] === false, r.raw);
  check("nor a real program named in its place", run(["switch", "harness", "outils@place", "on"], { HVBRAIN_CLAUDE: "claude" }).out?.how === "settings");

  console.log("\nThe brain's own plugin, and a harness that protects");
  const settingsBefore = readFileSync(SETTINGS, "utf8");
  const switchesBefore = readFileSync(SWITCHES, "utf8");
  r = run(["switch", "harness", "brain@hypervibe-brain", "off", "--confirmed"], withClaude);
  check("the brain's own plugin is refused, in clear words", r.code === 1 && r.out?.ok === false && r.out.own === true && /never switched off/.test(r.out.error) && /locks/.test(r.out.error), r.raw);
  r = run(["switch", "harness", "sosie@ailleurs", "off", "--confirmed"], withClaude);
  check("so is a plugin of another name whose hooks run the brain's locks", r.out?.ok === false && r.out.own === true, r.raw);
  r = run(["switch", "harness", "veille@place", "off"], withClaude);
  check("a harness that checks before an action is not switched off without the person's word", r.code === 1 && r.out?.ok === false && r.out.confirm === true && r.out.protects?.length === 1 && r.out.protects[0].event === "PreToolUse" && r.out.protects[0].script === "avant.mjs" && /Demande avant tout envoi/.test(r.out.protects[0].what ?? "") && /--confirmed only on their yes/.test(r.out.error), r.raw);
  check("nothing changed meanwhile, in the settings nor in the brain", readFileSync(SETTINGS, "utf8") === settingsBefore && readFileSync(SWITCHES, "utf8") === switchesBefore);
  r = run(["state"]);
  check("the state marks the brain's own plugin, and how many hooks each harness runs before an action", harness("brain@hypervibe-brain")?.own === true && harness("sosie@ailleurs").own === true && harness("veille@place").own === false && harness("veille@place").protects === 1, r.raw);
  r = run(["switch", "harness", "veille@place", "off", "--confirmed"], withClaude);
  check("with their word, it is switched off, and the answer names the protection that goes", r.out?.ok === true && r.out.protectionRemoved?.[0]?.script === "avant.mjs" && readJ(SETTINGS).enabledPlugins["veille@place"] === false && readJ(SWITCHES).harnesses["veille@place"] === "off", r.raw);
  check("switching it on again asks for nothing", run(["switch", "harness", "veille@place", "on"], withClaude).out?.ok === true && readJ(SETTINGS).enabledPlugins["veille@place"] === true);
  check("a harness that is not installed is refused", run(["switch", "harness", "absent@place", "off"]).out?.ok === false && run(["switch", "harness", "rien du tout", "off"]).out?.ok === false);
  check("a switch that is neither on nor off is refused", run(["switch", "harness", "outils@place", "peut-etre"]).code === 1 && run(["switch", "skill", "essai"]).code === 1);

  console.log("\nAnother computer: place keeps the switches");
  // The switches arrive with the brain (a synchronisation): a skill off that
  // this computer still links, a harness off that is installed and on here.
  writeFileSync(SWITCHES, JSON.stringify({ skills: { autre: "off" }, harnesses: { "outils@place": "off", "ailleurs@place": "off" } }), "utf8");
  check("before place, the state says the skill is off in the brain and still linked here", run(["state"]).out?.skills?.find((s) => s.folder === "autre")?.on === false && isLink("autre"));
  const st = script("status.mjs", ["--json"]);
  check("the status says so, with what is off", st.out?.executive?.skillsOff?.join() === "autre" && st.out.executive.offButLinkedHere?.join() === "autre" && st.out.executive.harnessesOff.join() === "ailleurs@place,outils@place", st.raw.slice(0, 600));
  r = run(["place"]);
  check("place takes the link of the skill away, and keeps the one of a skill that is on", r.out?.ok === true && r.out.done.includes("skill autre: off") && gone("autre") && isLink("essai") && existsSync(join(inBrain("autre"), "SKILL.md")), r.raw);
  check("it names the harness that is off in the brain and on here, with the command that switches it off", r.out?.harnessesToOffer?.length === 1 && r.out.harnessesToOffer[0].harness === "outils@place" && /switch harness outils@place off$/.test(r.out.harnessesToOffer[0].switchOff) && /that computer's choice/.test(r.out.offer), r.raw);
  check("and switches nothing off by itself", readJ(SETTINGS).enabledPlugins["outils@place"] === true);
  check("a second place changes nothing", run(["place"]).out?.done?.length === 0);
  check("a harness that is not installed here can still be switched on again in the brain", run(["switch", "harness", "ailleurs@place", "on"]).out?.here === "not installed" && !("ailleurs@place" in readJ(SWITCHES).harnesses));
  run(["switch", "harness", "outils@place", "on"]);
  run(["switch", "skill", "autre", "on"]);
  check("everything on again", isLink("autre") && JSON.stringify(readJ(SWITCHES)) === '{"skills":{},"harnesses":{}}', readFileSync(SWITCHES, "utf8"));

  console.log("\nA guard has no switch");
  r = run(["switch", "guard", "envoi-guard.mjs", "off"]);
  check("the command refuses, whoever asks", r.code === 1 && r.out?.ok === false && /a guard has no switch/.test(r.out.error) && guardWired(), r.raw);
  check("with the person's word claimed too", run(["switch", "guard", "envoi-guard.mjs", "off", "--confirmed"]).out?.ok === false && guardWired());
  // A switch written by hand for a guard is not read: the guard stays wired, and place wires it again.
  writeFileSync(SWITCHES, JSON.stringify({ skills: {}, harnesses: {}, guards: { "envoi-guard.mjs": "off" } }), "utf8");
  r = run(["state"]);
  check("a switch written by hand for a guard switches nothing off", r.out?.guards?.[0]?.placed === true && r.out.guards[0].approved === true && guardWired() && !JSON.stringify(r.out.switches).includes("guard"), r.raw);
  writeFileSync(SETTINGS, JSON.stringify({ model: "x" }), "utf8");
  check("and place wires the guard again", run(["place"]).out?.done?.some((d) => d.startsWith("guard envoi-guard.mjs")) && guardWired());
  check("a guard named as a skill or as a harness is not one", run(["switch", "skill", "envoi-guard.mjs", "off"]).out?.ok === false && run(["switch", "harness", "envoi-guard.mjs", "off"]).out?.ok === false && guardWired());
  {
    // A guard written changes nothing before the person approves it; taken away, it is asked.
    const lock = (tool, input) => {
      const l = spawnSync(process.execPath, [join(PLUGIN, "scripts", "hook-locks.mjs"), "--computer-home", HOME], { env: base, input: JSON.stringify({ tool_name: tool, tool_input: input }), encoding: "utf8" });
      return l.stdout.trim() ? JSON.parse(l.stdout).hookSpecificOutput?.permissionDecision : "pass";
    };
    check("the AI writes the guard freely, and is asked before it deletes it", lock("Edit", { file_path: fwd(join(BRAIN, "executive", "guards", "envoi-guard.mjs")) }) === "pass" && lock("Bash", { command: `rm "${fwd(join(BRAIN, "executive", "guards", "envoi-guard.mjs"))}"` }) === "ask");
    check("the switches of the skills and the harnesses are the AI's to ask for", lock("Bash", { command: `node "${fwd(join(PLUGIN, "scripts", "executive.mjs"))}" switch skill essai off` }) === "pass");
    // WHY THE LIVE VIEW HAS NO BUTTON THAT PAUSES A GUARD (docs/executive.md).
    // Such a button would be worth what the view's token is worth against the
    // AI. Since 2026-11-28 a lock refuses the AI's tools and commands that name
    // the token's file; but the token is still a file of the person's account
    // that a program of theirs reads (the plugin's own suggestion hook does),
    // and a program written to find it is not a command that names it. Still
    // no button: the lock slows, it does not keep.
    const tokenFile = fwd(join(HOME, ".hypervibe-brain", "live-token.json"));
    check("the view's token is refused to the AI's tools and commands that name it (a lock that slows: the view still pauses no guard)", lock("Bash", { command: `cat ${tokenFile}` }) === "deny" && lock("Read", { file_path: tokenFile }) === "deny");
  }
  run(["switch", "skill", "essai", "on"]);
  check("the script writes only its own keys in the switches", JSON.stringify(readJ(SWITCHES)) === '{"skills":{},"harnesses":{}}', readFileSync(SWITCHES, "utf8"));
  writeFileSync(SWITCHES, "{ not json", "utf8");
  r = run(["state"]);
  check("switches that cannot be read switch nothing off, and it is said", r.out?.ok === true && r.out.skills.every((s) => s.on) && /cannot be read/.test(r.out.switchesError ?? ""), r.raw);
  check("and they are never written over", run(["switch", "skill", "essai", "off"]).code === 1 && readFileSync(SWITCHES, "utf8") === "{ not json" && isLink("essai"));
  r = run(["place"]);
  check("place still puts everything back, and says the switches could not be read", r.out?.ok === true && /cannot be read/.test(r.out.switchesError ?? "") && isLink("essai") && guardWired(), r.raw);
  rmSync(SWITCHES);

  console.log("\nA skill that seems to hold a secret");
  // (Written in pieces: nothing here is a secret, and no scan of this file should think so.)
  const word = ["Tr0ub4dor", "!x"].join("");
  const key = ["sk", "live", "a1B2c3D4e5F6g7H8"].join("_");
  skill(linkOf("serveur"), "serveur", ["# Serveur\n\nLe mot de passe", ` : ${word}\n`].join(""));
  mkdirSync(join(linkOf("serveur"), "scripts"), { recursive: true });
  writeFileSync(join(linkOf("serveur"), "scripts", "appel.mjs"), `// Appelle le service.\nconst k = "${key}";\nconsole.log(k.length);\n`, "utf8");
  r = run(["adopt-skill", "serveur"]);
  check("adopting it warns, with the file, the line and the kind", r.out?.ok === true && r.out.secrets?.count === 2 && r.out.secrets.lines.some((l) => l.file === "SKILL.md" && l.line === 8 && l.kind === "a password") && r.out.secrets.lines.some((l) => l.file === "scripts/appel.mjs" && l.line === 2 && l.kind === "a payment key") && /SKILL\.md line 8: a password/.test(r.out.warning), r.raw);
  check("never with the value", !r.raw.includes(word) && !r.raw.includes(key));
  check("it is only a warning: the skill is in the brain and linked", isLink("serveur") && existsSync(join(inBrain("serveur"), "SKILL.md")));
  r = run(["state"]);
  const serveur = r.out?.skills?.find((s) => s.folder === "serveur");
  check("the state carries, for each skill, how many and which lines", serveur?.secrets?.count === 2 && serveur.secrets.lines.length === 2 && essai()?.secrets?.count === 0 && !r.raw.includes(word) && !r.raw.includes(key), JSON.stringify(serveur));
  const status = script("status.mjs", ["--json"]);
  check("the status says it", status.out?.executive?.skillSecrets?.length === 1 && status.out.executive.skillSecrets[0].skill === "serveur" && status.out.executive.skillSecrets[0].count === 2 && !status.raw.includes(word), status.raw.slice(0, 600));
  const plain = spawnSync(process.execPath, [join(PLUGIN, "scripts", "status.mjs")], { env: base, encoding: "utf8" }).stdout;
  check("in its plain words too", /A SKILL SEEMS TO HOLD A SECRET.*serveur \(SKILL\.md line 8: a password/.test(plain) && !plain.includes(word), plain.slice(0, 600));
  check("the start asks the floor without that reading", (() => {
    const quick = spawnSync(process.execPath, ["--input-type=module", "-e", `const m = await import(${JSON.stringify(pathToFileURL(join(PLUGIN, "scripts", "executive.mjs")).href)}); console.log(JSON.stringify(m.state({ harnesses: false }).skills.map((s) => "secrets" in s)));`], { env: base, encoding: "utf8" });
    return quick.stdout.trim() === JSON.stringify(readdirSync(join(BRAIN, "executive", "skills"), { withFileTypes: true }).filter((d) => existsSync(join(BRAIN, "executive", "skills", d.name, "SKILL.md"))).map(() => false));
  })());

  console.log("\nThe journal of the brain");
  {
    const journal = join(HOME, ".hypervibe-brain", "events.jsonl");
    const lines = existsSync(journal) ? readFileSync(journal, "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((e) => e.what === "switched") : [];
    check("each switch is noted, with who asked", lines.some((e) => e.kind === "skill" && e.name === "essai" && e.to === "off" && e.who === "ai") && lines.some((e) => e.kind === "harness" && e.name === "veille@place" && e.to === "off" && e.confirmed === true), JSON.stringify(lines.slice(0, 4)));
  }
  // (Kept for the eye: a link made by hand to something else is never removed.)
  run(["switch", "skill", "autre", "off"]);
  mkdirSync(join(BASE, "ailleurs"), { recursive: true });
  symlinkSync(join(BASE, "ailleurs"), linkOf("autre"), "junction");
  r = run(["switch", "skill", "autre", "off"]);
  check("a link that leads elsewhere than the brain holds the place: it is left, and said", r.out?.here === "left" && /left as it is/.test(r.out.left ?? "") && isLink("autre") && existsSync(join(BASE, "ailleurs")), r.raw);

  console.log("\nThe scan sees a password behind a few words, and an address that works as a key (2026-11-27)");
  {
    // (Written in pieces: nothing here is a secret.)
    const { scanSecrets } = await import(pathToFileURL(join(PLUGIN, "scripts", "secret-scan.mjs")).href);
    const kinds = (t) => scanSecrets(t).map((f) => f.kind).join("|");
    const value = ["Ab3x", "Y9zQ", "!"].join("");
    check("a password with words between its name and its value", kinds(`Mot de pa${"sse"} de dev : \`${value}\`.`) === "a password" && kinds(`pass${"word"} for the admin: ${value}`) === "a password");
    check("a deposit address whose name ends with a random part", kinds(`- purchases: acme-shop-${"y9k2" + "m4p7q1"}@suppliers.example.com`) === "an email address that works as a key");
    check("a sentence about passwords, plain addresses and a year in an address are left alone", !kinds("Le mot de passe se saisit dans la fenêtre : jamais dans le chat.") && !kinds("marie.durand@example.com, jean-pierre@example.com") && !kinds("contact-2026@example.com, team-support@example.com"));
  }

  console.log("\nA plugin switched while a conversation is open: its next message says to type /reload-plugins (2026-11-28)");
  {
    const talk = join(BASE, "talks");
    mkdirSync(talk, { recursive: true });
    const before = join(talk, "before.jsonl");
    writeFileSync(before, "", "utf8");
    await new Promise((r) => setTimeout(r, 60));
    const note = spawnSync(process.execPath, ["--input-type=module", "-e", `import { noteSwitch } from ${JSON.stringify(pathToFileURL(join(PLUGIN, "scripts", "reload-reminder.mjs")).href)}; noteSwitch("demo-plugin@a-market", "off");`], { env: base, encoding: "utf8" });
    await new Promise((r) => setTimeout(r, 60));
    const after = join(talk, "after.jsonl");
    writeFileSync(after, "", "utf8");
    const said = (session, transcript) => {
      const r = spawnSync(process.execPath, [join(PLUGIN, "scripts", "hook-suggest.mjs")], { env: { ...base, HVBRAIN_SUGGEST: "off" }, input: JSON.stringify({ prompt: "Where were we?", session_id: session, transcript_path: transcript }), encoding: "utf8" });
      try { return String(JSON.parse(r.stdout).hookSpecificOutput.additionalContext); } catch { return ""; }
    };
    const first = said("talk-1", before);
    check("a conversation open before the switch is told, with the plugin's name", note.status === 0 && /\/reload-plugins/.test(first) && /demo-plugin switched off/.test(first), `${note.stderr} ${first}`);
    check("told once: its next message says nothing more", said("talk-1", before) === "");
    if (statSync(after).birthtimeMs > 0) check("a conversation that started after the switch has it already: it is not told", said("talk-2", after) === "");
    else console.log("  (this disk gives no birth time to a file: a conversation started later is told too, which does no harm)");
    // (2026-12-01) The very first message of a conversation comes before its transcript exists.
    check("the very first message of a new conversation, before its transcript is written, is not told", said("talk-3", join(talk, "not-yet.jsonl")) === "");
    // Switched off then on again: for a conversation open before both, nothing changed.
    const before2 = join(talk, "before-2.jsonl");
    writeFileSync(before2, "", "utf8");
    await new Promise((r) => setTimeout(r, 60));
    const flip = (to) => spawnSync(process.execPath, ["--input-type=module", "-e", `import { noteSwitch } from ${JSON.stringify(pathToFileURL(join(PLUGIN, "scripts", "reload-reminder.mjs")).href)}; noteSwitch("other-plugin@a-market", "${to}");`], { env: base, encoding: "utf8" });
    flip("off");
    await new Promise((r) => setTimeout(r, 20));
    flip("on");
    check("a plugin switched off then on again is no change for a conversation open before: it is not told", said("talk-4", before2) === "");
    await new Promise((r) => setTimeout(r, 20));
    flip("off");
    check("switched off once more, it is a change again: told", /other-plugin switched off/.test(said("talk-4", before2)));
  }

  console.log("\nA harness the Claude app installed by itself (it is not in Claude Code's registry)");
  {
    // The app's own registry, in its data folder: rpm/<account>/<organisation>/, a manifest beside one folder per plugin.
    const rpm = join(HOME, "AppData", "Local", "Claude-Data", "profil", "rpm");
    const appPlugin = (organisation, id, name, version) => {
      const root = join(organisation, id);
      skill(join(root, "skills", "faire"), "faire");
      mkdirSync(join(root, ".claude-plugin"), { recursive: true });
      writeFileSync(join(root, ".claude-plugin", "plugin.json"), JSON.stringify({ name, version }), "utf8");
      return root;
    };
    const now = join(rpm, "compte-b", "org-b");
    const before3 = join(rpm, "compte-a", "org-a");
    const root = appPlugin(now, "plugin_01AbcDEF", "atelier", "3.5.0");
    appPlugin(now, "plugin_02NotNamed", "oublie", "1.0.0");
    appPlugin(before3, "plugin_03Ancien", "ancien", "0.4.0");
    appPlugin(now, "plugin_04Maison", "gestion", "0.2.2");
    writeFileSync(join(now, "manifest.json"), JSON.stringify({ lastUpdated: 2000, plugins: [{ id: "plugin_01AbcDEF", name: "atelier", marketplaceName: "My Uploads" }, { id: "../../ailleurs", name: "dehors", marketplaceName: "My Uploads" }, { id: "plugin_09Absent", name: "absent", marketplaceName: "My Uploads" }, { id: "plugin_04Maison", name: "gestion", marketplaceName: "knowledge-work-plugins", marketplaceKind: "anthropic_catalog" }] }), "utf8");
    writeFileSync(join(before3, "manifest.json"), JSON.stringify({ lastUpdated: 1000, plugins: [{ id: "plugin_03Ancien", name: "ancien", marketplaceName: "My Uploads" }] }), "utf8");
    const listed = () => run(["state"]).out?.harnesses ?? [];
    const app = listed().find((h) => h.key === "atelier@my-uploads");
    check("it is on the floor, with its version, its skills, and the word that the app installed it", app?.byApp === true && app.version === "3.5.0" && app.skills.length === 1 && app.on === true && app.enabledHere === true && app.own === false, JSON.stringify(listed().map((h) => [h.key, h.byApp ?? false])));
    check("only what the manifest of the account in use names is listed: not a folder it does not name, a name that leaves the folder, a plugin that is gone, nor an account of before", !listed().some((h) => /oublie|dehors|absent|ancien/.test(h.key)), JSON.stringify(listed().map((h) => h.key)));
    check("what comes from the catalogue of the app's maker is the app's own, not a harness of the person", !listed().some((h) => h.name === "gestion"), JSON.stringify(listed().map((h) => h.key)));
    check("those of Claude Code's registry are still there", listed().some((h) => h.key === "veille@place") && listed().some((h) => h.key === "brain@hypervibe-brain"));
    const settingsBefore = readFileSync(SETTINGS, "utf8");
    const switchesBefore = readFileSync(SWITCHES, "utf8");
    r = run(["switch", "harness", "atelier@my-uploads", "off"]);
    check("the brain has no switch for it: refused, with where it is switched", r.code === 1 && r.out?.ok === false && r.out.byApp === true && /Claude app/.test(r.out.error) && /Customize > Plugins/.test(r.out.error), r.raw);
    check("called by its name alone too, and on as well as off", run(["switch", "harness", "atelier", "off"]).out?.byApp === true && run(["switch", "harness", "atelier@my-uploads", "on"]).out?.byApp === true);
    check("nothing was written: neither the platform's settings nor the brain's switches", readFileSync(SETTINGS, "utf8") === settingsBefore && readFileSync(SWITCHES, "utf8") === switchesBefore);
    // The Mac's place for that registry: <account>/<organisation>/rpm/ under the sessions' folder.
    const mac = join(HOME, "Library", "Application Support", "Claude", "local-agent-mode-sessions", "compte-m", "org-m", "rpm");
    appPlugin(mac, "plugin_05Mac", "couture-mac", "4.0.0");
    writeFileSync(join(mac, "manifest.json"), JSON.stringify({ lastUpdated: 3000, plugins: [{ id: "plugin_05Mac", name: "couture-mac", marketplaceName: "My Uploads", marketplaceKind: "account_uploads" }] }), "utf8");
    check("the registry is found where the app keeps it on a Mac too", listed().find((h) => h.key === "couture-mac@my-uploads")?.byApp === true && !listed().some((h) => h.name === "atelier"), JSON.stringify(listed().map((h) => h.key)));
    writeFileSync(join(mac, "manifest.json"), JSON.stringify({ lastUpdated: 1, plugins: [] }), "utf8");
    // The same plugin named by both registries is shown once, as Claude Code's own.
    const registry2 = readJ(join(HOME, ".claude", "plugins", "installed_plugins.json"));
    registry2.plugins["atelier@place"] = [{ scope: "user", installPath: fwd(root), version: "3.5.0" }];
    writeFileSync(join(HOME, ".claude", "plugins", "installed_plugins.json"), JSON.stringify(registry2, null, 2), "utf8");
    check("a plugin both registries name is listed once, with its switch", listed().filter((h) => h.name === "atelier").length === 1 && listed().find((h) => h.name === "atelier")?.key === "atelier@place" && !listed().find((h) => h.name === "atelier")?.byApp, JSON.stringify(listed().filter((h) => h.name === "atelier")));
  }

  console.log("\nA harness of a marketplace added from a folder: read where the platform reads it");
  {
    // The platform reads such a plugin in place, in the marketplace's folder, at every session; its
    // registry still names the copy it made in its cache on the day of the installation
    // (scripts/plugin-folder.mjs). Here the cache holds the version of that day (one skill), and the
    // folder the version that runs (another skill, a hook).
    const registryFile = join(HOME, ".claude", "plugins", "installed_plugins.json");
    const marketsFile = join(HOME, ".claude", "plugins", "known_marketplaces.json");
    const market = join(BASE, "harnais");
    const stale = join(PLUGINS, "cache", "harnais", "croquis", "0.1.0");
    const live = join(market, "croquis", "plugin");
    for (const [root, name, version] of [[stale, "ancienne", "0.1.0"], [live, "nouvelle", "0.3.0"]]) {
      skill(join(root, "skills", name), name);
      mkdirSync(join(root, ".claude-plugin"), { recursive: true });
      writeFileSync(join(root, ".claude-plugin", "plugin.json"), JSON.stringify({ name: "croquis", version }), "utf8");
    }
    mkdirSync(join(market, ".claude-plugin"), { recursive: true });
    const marketplace = (entry, metadata) => writeFileSync(join(market, ".claude-plugin", "marketplace.json"), JSON.stringify({ name: "harnais", ...(metadata ? { metadata } : {}), plugins: [{ name: "croquis", ...entry }] }), "utf8");
    const markets = (source) => writeFileSync(marketsFile, JSON.stringify({ harnais: { source }, place: { source: { source: "github", repo: "acme/place" } } }), "utf8");
    marketplace({ source: "./croquis/plugin" });
    markets({ source: "directory", path: market });
    const registry3 = readJ(registryFile);
    registry3.plugins["croquis@harnais"] = [{ scope: "user", installPath: fwd(stale), version: "0.1.0" }];
    writeFileSync(registryFile, JSON.stringify(registry3, null, 2), "utf8");
    const croquis = () => run(["state"]).out?.harnesses?.find((h) => h.key === "croquis@harnais");
    const seen = () => `${croquis()?.version} ${croquis()?.skills.map((s) => s.folder).join()}`;
    check("its skills and its version are those of the folder, not of the copy the registry names", seen() === "0.3.0 nouvelle" && croquis().skills[0].file === fwd(join(live, "skills", "nouvelle", "SKILL.md")), JSON.stringify(croquis()));
    check("the other harnesses, of a marketplace that is not a folder, are read where the registry says", run(["state"]).out?.harnesses?.some((h) => h.key === "veille@place" && h.skills.length === 1 && h.protects === 1));

    // The rule itself, case by case: the registry's path holds whenever the platform does not read in place.
    const { readFolder } = await import(pathToFileURL(join(PLUGIN, "scripts", "plugin-folder.mjs")).href);
    const at = (key = "croquis@harnais") => fwd(readFolder(join(HOME, ".claude", "plugins"), key, { installPath: fwd(stale) }));
    check("the folder read is the plugin's path in the marketplace's folder", at() === fwd(live), at());
    marketplace({ source: "croquis/plugin" });
    check("a path written without its leading ./ is the same path", at() === fwd(live), at());
    marketplace({ source: "plugin" }, { pluginRoot: "./croquis" });
    check("the base the marketplace names for all its plugins comes first", at() === fwd(live), at());
    marketplace({ source: { source: "github", repo: "acme/croquis" } });
    check("a plugin the marketplace fetches from elsewhere is a copy: the registry's path", at() === fwd(stale), at());
    for (const [source, why] of [["../harnais/croquis/plugin", "a path that leaves the marketplace's folder"], [fwd(live), "a path written whole"], [".\\croquis\\plugin", "a path with backslashes"], ["./croquis/absent", "a folder that is not there"]]) {
      marketplace({ source });
      check(`${why} is not followed: the registry's path`, at() === fwd(stale), `${source} -> ${at()}`);
    }
    marketplace({ source: "./croquis/plugin" });
    check("a plugin the marketplace does not name: the registry's path", at("autre@harnais") === fwd(stale), at("autre@harnais"));
    markets({ source: "github", repo: "acme/harnais" });
    check("a marketplace that is not a folder of the computer: the registry's path", at() === fwd(stale) && seen() === "0.1.0 ancienne", `${at()} ${seen()}`);
    rmSync(marketsFile, { force: true });
    check("no list of marketplaces, or a key without one: the registry's path", at() === fwd(stale) && at("croquis") === fwd(stale) && readFolder(join(HOME, ".claude", "plugins"), "croquis@harnais", {}) === "");
  }
} finally {
  for (let tries = 0; tries < 5; tries++) {
    try { rmSync(BASE, { recursive: true, force: true }); break; } catch { /* a file still held */ }
  }
}

console.log(`\n${total - failures} ok, ${failures} FAIL (${total} checks)\n`);
process.exit(failures ? 1 : 0);
