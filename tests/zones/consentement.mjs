// tests/zones/consentement.mjs - the executive floor is optional (2026-12-25),
// on throwaway homes and throwaway brains: nothing of the person's own skills
// moves into the brain before they agreed to it, what they chose to leave
// where it is stays there evening after evening, and their yes still brings
// in, by themselves, the skills made afterwards.
//
//   node tests/zones/consentement.mjs

import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = join(tmpdir(), `hvb-consentement-${process.pid}`);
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
const isLink = (p) => {
  try { return lstatSync(p).isSymbolicLink(); } catch { return false; }
};

/** A computer and a brain of its own, with the skills named already in Claude Code's folder. */
function world(name, skills) {
  const home = join(BASE, name, "home");
  const brain = join(BASE, name, "brain");
  mkdirSync(join(home, ".claude", "skills"), { recursive: true });
  mkdirSync(join(home, ".hypervibe-brain"), { recursive: true });
  mkdirSync(join(brain, "vault"), { recursive: true });
  writeFileSync(join(home, ".hypervibe-brain", "config.json"), JSON.stringify({ brain: fwd(brain), computer: name }), "utf8");
  writeFileSync(join(brain, "brain.json"), JSON.stringify({ lang: "en", format: "en" }), "utf8");
  // The floor's folder is there for another reason than the skills: their instructions, the list of their keys.
  mkdirSync(join(brain, "executive"), { recursive: true });
  writeFileSync(join(brain, "executive", "AGENTS.md"), "# Mine\n", "utf8");
  const node = (script, ...args) => {
    const r = spawnSync(process.execPath, [join(PLUGIN, "scripts", script), ...args], { env: { ...process.env, HVBRAIN_HOME: home, HVBRAIN_DIR: brain, HVBRAIN_NO_WINDOW: "1" }, encoding: "utf8" });
    let out = null;
    try { out = JSON.parse(r.stdout); } catch { out = null; }
    return { code: r.status, out, raw: r.stdout + r.stderr };
  };
  const at = (skill) => join(home, ".claude", "skills", skill);
  const make = (skill) => {
    mkdirSync(at(skill), { recursive: true });
    const file = join(at(skill), "SKILL.md");
    writeFileSync(file, `---\nname: ${skill}\ndescription: A skill of theirs.\n---\n\n# ${skill}\n`, "utf8");
    const when = new Date(Date.now() - 20 * 60_000);
    utimesSync(file, when, when);
  };
  for (const s of skills) make(s);
  return {
    node,
    make,
    stays: (skill) => !isLink(at(skill)) && existsSync(join(at(skill), "SKILL.md")) && !existsSync(join(brain, "executive", "skills", skill)),
    isIn: (skill) => isLink(at(skill)) && existsSync(join(brain, "executive", "skills", skill, "SKILL.md")),
    evening: () => node("executive.mjs", "adopt-new"),
    step: (id) => node("start.mjs", "state").out?.steps?.find((s) => s.id === id)?.state,
    config: () => JSON.parse(readFileSync(join(home, ".hypervibe-brain", "config.json"), "utf8")),
  };
}

console.log("\nNobody was asked yet");
{
  const w = world("not-asked", ["mine"]);
  const r = w.evening();
  check("a floor that holds only their instructions takes no skill in by itself", r.out?.ok === true && w.stays("mine"), r.raw);
  check("and the start still has it to ask", w.step("executive") === "todo");
}

console.log("\nThey said no");
{
  const w = world("no", ["mine"]);
  const m = w.node("start.mjs", "mark", "executive", "declined");
  check("the start takes a no", m.out?.ok === true && w.step("executive") === "declined", m.raw);
  w.evening();
  check("the evening save leaves their skills where they are", w.stays("mine"));
  w.make("made-after");
  w.evening();
  check("and the skills made afterwards too", w.stays("made-after"));
  const a = w.node("executive.mjs", "adopt-skill", "mine");
  check("one they ask for later still comes in", a.out?.ok === true && w.isIn("mine"), a.raw);
  w.evening();
  check("that one skill is not a yes for the others", w.stays("made-after"));
}

console.log("\nThey will decide another day");
{
  const w = world("later", ["mine"]);
  w.node("start.mjs", "mark", "executive", "later");
  w.evening();
  check("nothing moves meanwhile", w.stays("mine"));
}

console.log("\nThey chose some of them");
{
  const w = world("some", ["taken", "kept-out"]);
  w.node("start.mjs", "mark", "executive", "later");
  w.node("executive.mjs", "adopt-skill", "taken");
  w.evening();
  check("a choice under way: a skill not chosen yet does not move", w.isIn("taken") && w.stays("kept-out"));
  w.node("start.mjs", "mark", "executive", "done");
  check("what they leave where it is is written down", JSON.stringify(w.config().start?.steps?.executive?.leftOut) === JSON.stringify(["kept-out"]), JSON.stringify(w.config().start));
  w.make("made-after");
  const r = w.evening();
  check("what they left out stays out, evening after evening", w.stays("kept-out"), r.raw);
  check("a skill made after their yes comes in by itself", w.isIn("made-after"), r.raw);
  w.node("executive.mjs", "adopt-skill", "kept-out");
  check("and the one left out comes in the day they ask", w.isIn("kept-out"));
}

console.log("\nA brain whose floor was agreed to before this was asked");
{
  const w = world("before", ["first"]);
  w.node("executive.mjs", "adopt-skill", "first");
  w.make("made-after");
  w.evening();
  check("goes on as before: a skill made since comes in", w.isIn("made-after"));
}

rmSync(BASE, { recursive: true, force: true });
console.log(`\n${total - failures} checks passed out of ${total}`);
process.exitCode = failures ? 1 : 0;
