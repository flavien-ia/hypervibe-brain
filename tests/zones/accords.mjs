// tests/zones/accords.mjs - what waits for the person's approval is asked BY
// CAUSE (2026-12-06): one shared file that changed made twelve sources wait,
// and twelve questions in a row. On a throwaway home and a throwaway brain:
// what waits for the same cause is shown once (the file that changed, what
// changed in it, what runs with it) and takes one yes; the person may choose
// among them; the conversation's confirmation says the same; an approval of
// before this rule (no file-by-file fingerprint) is grouped by what git knows;
// nothing a brain's text holds can drive the terminal.
//
//   node tests/zones/accords.mjs

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPTS = join(PLUGIN, "scripts");
const BASE = join(tmpdir(), `hvb-accords-${process.pid}`);
const HOME = join(BASE, "home");
const HB = join(HOME, ".hypervibe-brain");
const BRAIN = join(BASE, "brain");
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
  ...process.env, HVBRAIN_HOME: HOME, HVBRAIN_DIR: BRAIN, HVBRAIN_VAULT: "off", HVBRAIN_NO_WINDOW: "1", HVBRAIN_NO_OPEN: "1", HVBRAIN_CLAUDE: "no-claude-for-the-zone", HVBRAIN_WHO: "", HVBRAIN_RULES_BLOCK: "off",
  OPENAI_API_KEY: "", EMBEDDINGS_API_KEY: "", EMBEDDINGS_BASE_URL: "", CLAUDE_CODE_OAUTH_TOKEN: "",
};
const node = (script, a = [], o = {}) => {
  const r = spawnSync(process.execPath, [join(SCRIPTS, script), ...a], { cwd: BASE, env: { ...base, ...(o.env ?? {}) }, input: o.input ?? "", encoding: "utf8", windowsHide: true, timeout: 120_000 });
  return { ok: r.status === 0, status: r.status, signal: r.signal, out: `${r.stdout ?? ""}`, all: `${r.stdout ?? ""}${clean(r.stderr)}` };
};
const json = (s) => {
  try {
    return JSON.parse(String(s));
  } catch {
    return null;
  }
};
const readJ = (f) => json(readFileSync(f, "utf8"));
const git = (...a) => spawnSync("git", ["-C", BRAIN, "-c", "user.name=Camille", "-c", "user.email=camille@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...a], { encoding: "utf8", windowsHide: true });
const HAS_GIT = spawnSync("git", ["--version"], { encoding: "utf8", windowsHide: true }).status === 0;
const state = () => json(node("trust.mjs", ["state"]).out);
const causes = () => json(node("trust.mjs", ["state", "--causes"]).out)?.causes ?? null;
const waiting = () => (state()?.sources ?? []).map((s) => s.name).join();
/** The person's terminal, answered line by line (a bench: the throwaway home lets it through without a keyboard). */
const guide = (answers) => node("trust.mjs", ["guide"], { input: `${answers.join("\n")}\n` });
const count = (text, piece) => String(text).split(piece).length - 1;
/** The lock's answer to a command of the AI. */
const lock = (command, mode = "default") => {
  const x = spawnSync(process.execPath, [join(SCRIPTS, "hook-locks.mjs"), "--computer-home", HOME], { env: base, input: JSON.stringify({ hook_event_name: "PreToolUse", permission_mode: mode, tool_name: "Bash", tool_input: { command }, cwd: BASE }), encoding: "utf8", windowsHide: true });
  const o = x.stdout.trim() ? JSON.parse(x.stdout).hookSpecificOutput : null;
  return { decision: o?.permissionDecision ?? "pass", reason: String(o?.permissionDecisionReason ?? "") };
};
const chatLine = `node "${fwd(SCRIPTS)}/trust.mjs" chat`;
const SRC = (n) => join(BRAIN, "sources", n);
const SHARED = join(BRAIN, "scripts", "shared.mjs");
const source = (name, description, shared) => {
  mkdirSync(SRC(name), { recursive: true });
  writeFileSync(join(SRC(name), "source.json"), JSON.stringify({ name, kind: "script", every: "day", description }), "utf8");
  writeFileSync(join(SRC(name), "run.mjs"), `${shared ? 'import "../../scripts/shared.mjs";\n' : ""}console.log(${JSON.stringify(name)});\n`, "utf8");
};

try {
  let r = node("init.mjs", ["--dir", BRAIN, "--name", "Camille", "--domains", "work,writing", "--lang", "en", "--no-git"], { env: { HVBRAIN_DIR: "" } });
  check("a throwaway brain is created, under the approvals from its first day", r.ok && Boolean(readJ(join(HB, "config.json"))?.trustSince?.[fwd(BRAIN)]), r.all);
  mkdirSync(join(BRAIN, "scripts"), { recursive: true });
  writeFileSync(SHARED, "export const call = 1;\nexport const keep = true;\n", "utf8");
  source("mail", "Reads the mail of the day. And more.", true);
  source("agenda", "Reads the calendar of the week.", true);
  source("posts", "Reads the posts published.", true);
  source("alone", "Reads a folder of its own.", false);
  if (HAS_GIT) {
    git("init", "-q");
    git("add", "-A");
    git("commit", "-q", "-m", "The brain as it arrives");
  }

  // ================================================================ 1. what arrives together
  console.log("\n1. What is new on this computer is asked at once, by kind");
  {
    check("four programs wait, never approved here", waiting() === "agenda,alone,mail,posts", waiting());
    const c = causes();
    check("the state names one cause for the four: they are new on this computer", c?.length === 1 && c[0].why === "new" && c[0].things.join() === "source:agenda,source:alone,source:mail,source:posts", JSON.stringify(c));
    r = guide([]);
    check("a terminal whose answers end leaves everything waiting, and ends", r.signal === null && waiting() === "agenda,alone,mail,posts", `${r.signal} ${r.all}`);
    r = guide(["", "maybe", "yes", ""]);
    check("one yes approves the four (Enter alone and a word that is no answer are asked again)", waiting() === "" && /4 approved/.test(r.out) && count(r.out, "4 programs of your brain are new on this computer:") === 1, r.all);
    check("each is shown with what it says it does", ["mail", "agenda", "posts", "alone"].every((n) => r.out.includes(`"${n}"`)) && /What it does: Reads the mail of the day\.\r?\n/.test(r.out), r.out);
    const kept = readJ(join(HB, "config.json"))?.trusted?.[`${fwd(BRAIN)}::source::mail`];
    check("an approval keeps the fingerprint of each file, to say later which one changed", kept?.how === "person" && Object.keys(kept?.prints ?? {}).join() === "scripts/shared.mjs,sources/mail/run.mjs" && /^[0-9a-f]{64}$/.test(kept.prints["scripts/shared.mjs"]), JSON.stringify(kept));
  }

  // ================================================================ 2. one file changed, several things wait
  console.log("\n2. One shared file changed: its cause is shown once, with what changed in it");
  {
    writeFileSync(SHARED, "export const call = 2;\nexport const keep = true;\n", "utf8");
    if (HAS_GIT) {
      git("add", "-A");
      git("commit", "-q", "-m", "Rotate the vault call");
    }
    writeFileSync(join(SRC("alone"), "run.mjs"), 'console.log("alone, differently");\n', "utf8");
    check("the three that run with the shared file wait, and the one changed by itself", waiting() === "agenda,alone,mail,posts", waiting());
    const c = causes();
    const shared = c?.find((x) => x.files?.join() === "scripts/shared.mjs");
    const own = c?.find((x) => x.files?.join() === "sources/alone/run.mjs");
    check("the state names two causes: the shared file for three programs, its own file for the fourth", c?.length === 2 && shared?.why === "changed" && shared.things.join() === "source:agenda,source:mail,source:posts" && own?.things.join() === "source:alone", JSON.stringify(c));
    if (HAS_GIT) check("a cause says what changed in the file: the lines removed and added, and what its last save says", shared?.subject === "Rotate the vault call" && shared?.removed === 1 && shared?.added === 1 && shared.lines.join("|") === "- export const call = 1;|+ export const call = 2;" && own?.uncommitted === true, JSON.stringify(c));

    // The conversation's confirmation: the same grouping, in the platform's own question.
    const asked = lock(chatLine);
    check("the conversation's confirmation names the shared file once, and the three programs under it", asked.decision === "ask" && count(asked.reason, "scripts/shared.mjs") === 1 && ["mail", "agenda", "posts", "alone"].every((n) => asked.reason.includes(`"${n}"`)) && /Allow/.test(asked.reason), asked.reason);
    if (HAS_GIT) check("and what changed in it", asked.reason.includes("+ export const call = 2;") && asked.reason.includes("Rotate the vault call"), asked.reason);
    const ticket = readJ(join(HB, "approval-ticket.json"));
    check("its ticket holds the four things shown", ticket?.items?.map((i) => i.name).sort().join() === "agenda,alone,mail,posts", JSON.stringify(ticket?.items?.map((i) => i.name)));

    // The terminal: details, then choosing among the three; the fourth is asked alone.
    r = guide(["details", "choose", "yes", "no", "yes", "no", ""]);
    check("the terminal shows the cause once and asks one question for the three", count(r.out, "scripts/shared.mjs has changed") === 1 && /\(yes \/ no \/ choose \/ details\)/.test(r.out), r.out);
    if (HAS_GIT) check("with what changed in it, before any answer", r.out.indexOf("+ export const call = 2;") > 0 && r.out.indexOf("+ export const call = 2;") < r.out.indexOf("(yes / no / choose / details)"), r.out);
    check("details shows the files of each, and the question is asked again", r.out.includes("sources/mail/run.mjs") && count(r.out, "(yes / no / choose / details)") === 2, r.out);
    check("choosing approves the ones said yes to, and leaves the others stopped", waiting() === "alone,mail" && /2 approved/.test(r.out) && /2 left stopped/.test(r.out), `${waiting()}\n${r.out}`);
    r = guide(["yes", "yes", ""]);
    check("what is left is asked one by one (two different causes), and everything runs again", waiting() === "" && /2 approved/.test(r.out), `${waiting()}\n${r.out}`);
  }

  // ================================================================ 3. the conversation approves a group
  console.log("\n3. Allowed in the conversation, a group is approved whole");
  {
    writeFileSync(SHARED, "export const call = 3;\nexport const keep = true;\n", "utf8");
    const asked = lock(chatLine);
    check("the three wait again, and are asked as one cause", asked.decision === "ask" && count(asked.reason, "scripts/shared.mjs") === 1 && waiting() === "agenda,mail,posts", asked.reason);
    r = node("trust.mjs", ["chat"]);
    check("once allowed, the three are approved", json(r.out)?.ok === true && json(r.out)?.approved?.length === 3 && json(r.out)?.left === 0 && waiting() === "", r.all);
  }

  // ================================================================ 4. an approval of before
  console.log("\n4. An approval of before this rule is grouped by what git knows");
  if (HAS_GIT) {
    git("add", "-A");
    git("commit", "-q", "-m", "A third call");
    // As a computer approved them before: no fingerprint by file, and a date (now: after every save made so far).
    const file = join(HB, "config.json");
    const cfg = readJ(file);
    const before = new Date().toISOString();
    for (const n of ["mail", "agenda", "posts"]) {
      const k = `${fwd(BRAIN)}::source::${n}`;
      const { prints, ...rest } = cfg.trusted[k];
      cfg.trusted[k] = { ...rest, at: before };
    }
    writeFileSync(file, JSON.stringify(cfg, null, 2), "utf8");
    writeFileSync(SHARED, "export const call = 4;\nexport const keep = true;\n", "utf8");
    git("add", "-A");
    git("commit", "-q", "-m", "A fourth call");
    const c = causes();
    check("the three are one cause still, named by the file git says changed since their approval", c?.length === 1 && c[0].files?.join() === "scripts/shared.mjs" && c[0].things.length === 3 && c[0].subject === "A fourth call", JSON.stringify(c));
    r = guide(["yes", ""]);
    check("and one yes approves them", waiting() === "" && /3 approved/.test(r.out), r.all);
  } else console.log("  (no git on this computer: skipped)");

  // ================================================================ 5. what a brain's text may not do
  console.log("\n5. A text of the brain never drives the terminal, and the words follow the brain's language");
  {
    const ESC = String.fromCharCode(27);
    source("odd", `Clears${ESC}[2J the screen${String.fromCharCode(7)}.`, false);
    source("other", "Reads something else.", false);
    r = guide(["no", ""]);
    check("a description's control characters are not written to the terminal", !r.out.includes(ESC) && !r.out.includes(String.fromCharCode(7)) && r.out.includes("Clears[2J the screen."), JSON.stringify(r.out.slice(0, 600)));
    check("a no leaves the whole group stopped", waiting() === "odd,other", waiting());
    const brainJson = join(BRAIN, "brain.json");
    writeFileSync(brainJson, JSON.stringify({ ...readJ(brainJson), lang: "fr" }, null, 2), "utf8");
    r = guide(["choisir", "oui", "non", ""]);
    check("in a French brain the question and its answers are in French", /\(oui \/ non \/ choisir \/ détails\)/.test(r.out) && waiting() === "other" && ![0x2013, 0x2014].some((c) => r.out.includes(String.fromCharCode(c))), r.out);
    check("no file of the bench is left beside the plugin", !existsSync(join(PLUGIN, "approval-ticket.json")));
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
