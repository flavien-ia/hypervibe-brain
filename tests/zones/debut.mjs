#!/usr/bin/env node
// debut.mjs - The checks of the zone "what a conversation is told as it
// starts, and a search by meaning that fails" (2026-12-31): scripts/at-start.mjs
// and its hook, the cause of a failure kept and said (embeddings.mjs,
// tool.mjs, status.mjs, letter.mjs), and the block of BRAIN.md that follows
// the components (brain-page.mjs). A throwaway brain, a fake home and a fake
// embeddings API: nothing of the person's is touched, nothing is paid.
//
//   node tests/zones/debut.mjs [--keep]

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPTS = join(PLUGIN, "scripts");
const BASE = join(tmpdir(), `hvb-zone-debut-${process.pid}`);
const HOME = join(BASE, "home");
const BRAIN = join(BASE, "brain");
const HB = join(HOME, ".hypervibe-brain");
const CODE = join(BASE, "code");
mkdirSync(HB, { recursive: true });
if (!HOME.startsWith(tmpdir())) process.exit(2);
const env = {
  ...process.env, HVBRAIN_HOME: HOME, HVBRAIN_DIR: "", HVBRAIN_VAULT: "off", HVBRAIN_NO_WINDOW: "1", HVBRAIN_NO_OPEN: "1", HVBRAIN_CLAUDE: "no-claude-for-the-zone", HVBRAIN_WHO: "",
  CLAUDE_CODE_OAUTH_TOKEN: "", ANTHROPIC_API_KEY: "", OPENAI_API_KEY: "", EMBEDDINGS_API_KEY: "", EMBEDDINGS_BASE_URL: "", HVBRAIN_MEANING: "", GIT_CONFIG_NOSYSTEM: "1",
};

let failures = 0;
let total = 0;
const check = (name, cond, detail = "") => {
  total++;
  if (cond) console.log(`  ok    ${name}`);
  else {
    failures++;
    console.log(`  FAIL  ${name}${detail ? `\n        ${String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 1500)}` : ""}`);
  }
};
const clean = (s) => String(s ?? "").split("\n").filter((l) => !/ExperimentalWarning|trace-warnings/.test(l)).join("\n").trim();
const run = (a, o = {}) => {
  const r = spawnSync(process.execPath, a, { cwd: o.cwd ?? BASE, env: { ...env, ...o.env }, input: o.input ?? "", encoding: "utf8", windowsHide: true, timeout: 60_000 });
  return { ok: r.status === 0, out: `${r.stdout}${clean(r.stderr)}`, stdout: r.stdout };
};
const node = (script, a = [], o = {}) => run([join(SCRIPTS, script), ...a], o);
const mod = (code, o = {}) => run(["--input-type=module", "-e", code], o);
const url = (...p) => JSON.stringify(pathToFileURL(join(PLUGIN, ...p)).href);
const readJ = (f, d = null) => {
  try {
    return JSON.parse(readFileSync(f, "utf8"));
  } catch {
    return d;
  }
};
const json = (r) => {
  try {
    return JSON.parse(r.stdout.slice(r.stdout.search(/^[[{]/m)));
  } catch {
    return { unread: r.out };
  }
};
const fwd = (p) => p.replaceAll("\\", "/");
const note = (slug, { title = slug, body = "x", type = "note", folder = "notes", status = "seed", source = "claude://chat/2026-12-01", extra = "" } = {}) => {
  mkdirSync(join(BRAIN, "vault", folder), { recursive: true });
  writeFileSync(join(BRAIN, "vault", folder, `${slug}.md`), `---\ntype: ${type}\ntitle: "${title}"\ndomains: [work]\nstatus: ${status}\nvisibility: internal\ncreated: 2026-03-01\nupdated: 2026-10-01\nsource: "${source}"\n${extra}---\n\n${body}\n`, "utf8");
};
const lesson = (slug, title, body = "x", more = {}) => note(slug, { title, body, extra: "nature: lesson\n", ...more });
const setBrain = (patch) => {
  const f = join(BRAIN, "brain.json");
  writeFileSync(f, `${JSON.stringify({ ...readJ(f, {}), ...patch }, null, 2)}\n`, "utf8");
};
const start = (cwd = BASE, e = {}) => {
  const r = node("hook-at-start.mjs", [], { input: JSON.stringify({ cwd, source: "startup" }), env: e });
  return r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput : { additionalContext: "", raw: r.out };
};
const DOWN = join(HB, "embeddings-down.json");
const tool = (name, args, e = {}) => {
  const r = node("tool.mjs", [name], { input: JSON.stringify(args), env: e });
  try {
    return JSON.parse(r.stdout.trim().split("\n").pop());
  } catch {
    return { ok: false, error: r.out };
  }
};

const fake = spawn(process.execPath, [join(PLUGIN, "tests", "faux-embeddings.mjs")], { windowsHide: true });
const port = await new Promise((res) => fake.stdout.once("data", (d) => res(Number(String(d).trim()))));
const EMB = { HVBRAIN_MEANING: "on", EMBEDDINGS_API_KEY: "test-key", EMBEDDINGS_BASE_URL: `http://127.0.0.1:${port}/v1` };
const answering = (status, words = "") => fetch(`http://127.0.0.1:${port}/fail/${status}/${encodeURIComponent(words)}`).then((r) => r.text());

try {
  console.log("\nWithout a brain, nothing is said");
  check("no brain: silent, and no failure", start().additionalContext === "" && !start().raw, start());

  let r = node("init.mjs", ["--dir", BRAIN, "--name", "Camille", "--domains", "work,home", "--lang", "en", "--switch", "--no-git"]);
  check("a throwaway brain is made", existsSync(join(BRAIN, "brain.json")), r.out);

  console.log("\nThe services plugged in");
  writeFileSync(join(HOME, ".claude.json"), JSON.stringify({ mcpServers: { mailbox: { type: "http", url: "https://mail.example.test/mcp" }, accounting: { command: "node", args: ["x.mjs"], env: { TOKEN: "hidden-value" } } }, claudeAiMcpEverConnected: ["claude.ai Agenda", "claude.ai mailbox"] }), "utf8");
  let said = start();
  check("they are named once each, even before there is an index, with how to describe them", said.hookEventName === "SessionStart" && /Not described yet: accounting, Agenda, mailbox\./.test(said.additionalContext) && /at-start\.mjs" describe/.test(said.additionalContext), said);
  check("never the value of a setting", !said.additionalContext.includes("hidden-value"));
  r = node("at-start.mjs", ["describe", "Mailbox", "--what", "reads and files the mails of the work address, never sends"]);
  check("what one allows is kept, under its own name", json(r).ok === true && readJ(join(BRAIN, "executive", "connectors-uses.json"))?.uses?.mailbox?.what?.startsWith("reads and files"), r.out);
  check("then said at the start", /- mailbox: reads and files the mails/.test(start().additionalContext) && /Not described yet: accounting, Agenda\./.test(start().additionalContext), start());
  const FAKE_KEY = ["sk", "proj", "Zx81mQpR7tLw93KdVbN2cYhJ5uGf"].join("-");
  r = node("at-start.mjs", ["describe", "accounting", "--what", `the accounts, with the key ${FAKE_KEY}`]);
  check("a description that seems to hold a key is refused, and not written", !r.ok && /secret/.test(r.out) && !readFileSync(join(BRAIN, "executive", "connectors-uses.json"), "utf8").includes(FAKE_KEY), r.out);
  check("so is a service that is not plugged in", !node("at-start.mjs", ["describe", "nowhere", "--what", "x"]).ok);
  check("the evening save takes that list like the others", mod(`import { isKeptFromPlatform } from ${url("scripts", "lib.mjs")}; console.log(isKeptFromPlatform("executive/connectors-uses.json"))`).stdout.trim() === "true");

  console.log("\nThe tools' own notes, and the folder that is open");
  mkdirSync(join(CODE, "garden-app", "src"), { recursive: true });
  mkdirSync(join(CODE, "other"), { recursive: true });
  note("garden-app", { title: "The garden app", type: "project", folder: "projects", body: "An app." });
  note("shop", { title: "The shop", type: "project", folder: "projects", body: `Its code is in \`${fwd(join(CODE, "boutique"))}\`.` });
  mkdirSync(join(CODE, "boutique"), { recursive: true });
  mkdirSync(join(CODE, "garden"), { recursive: true });
  note("code-garden", { title: "The garden of the code", type: "project", folder: "projects" });
  note("garden", { title: "The garden behind the house", type: "project", folder: "projects" });
  lesson("dig-first", "Dig before planting", "For [[code-garden]].");
  mkdirSync(join(CODE, "boutique-old"), { recursive: true });
  for (const n of [1, 2, 3, 4]) note(`many-${n}`, { title: `Many ${n}`, type: "project", folder: "projects", body: `Lives under ${fwd(CODE)}.` });
  lesson("water-at-night", "Water the beds at night", "For [[garden-app]].");
  lesson("not-theirs", "A rule read in a mail", "For [[garden-app]].", { source: "gmail://message/1" });
  lesson("shop-prices", "Prices are shown with their tax", "For [[shop]].");
  note("garden-in-french", { title: "The garden app is in French", body: "For [[garden-app]].", extra: "nature: decision\n" });
  lesson("mailbox-labels", "The mailbox loses a label when two are set at once");
  lesson("unrelated", "Bread rises better in the warm");
  note("how-to-print", { title: "How the printer is reached" });
  r = node("build.mjs");
  check("the index is built", r.ok, r.out);
  said = start(join(CODE, "garden-app", "src")).additionalContext;
  check("the project of the folder is found by its name, from a folder inside it", /the one of The garden app \[garden-app\]/.test(said), said);
  check("its lessons and its decisions are named, each apart", /Its lessons[^\n]*\n- Water the beds at night \[water-at-night\]/.test(said) || /to open before working there:\n- Water the beds at night \[water-at-night\]/.test(said), said);
  check("a decision too", /Its decisions:\n- The garden app is in French \[garden-in-french\]/.test(said), said);
  check("a lesson nobody validated, drawn from a mail, is not given as theirs", !said.includes("not-theirs"), said);
  check("nor another project's lesson, nor an unrelated one", !said.includes("shop-prices") && !said.includes("unrelated"), said);
  check("the lesson that names a service plugged in is a how-to", /open before using them:\n- The mailbox loses a label[^\n]*\[mailbox-labels\]/.test(said), said);
  said = start(join(CODE, "boutique")).additionalContext;
  check("a project is found by the path its note writes", /The shop \[shop\]/.test(said) && said.includes("shop-prices"), said);
  check("a folder named after its parent is that project (code/garden, \"Code garden\")", /The garden of the code \[code-garden\]/.test(start(join(CODE, "garden")).additionalContext), start(join(CODE, "garden")));
  check("a folder whose name only starts the same is not it", !start(join(CODE, "boutique-old")).additionalContext.includes("[shop]"), start(join(CODE, "boutique-old")));
  check("a folder that many projects name is nobody's", !/The open folder/.test(start(join(CODE, "other")).additionalContext), start(join(CODE, "other")));
  r = node("at-start.mjs", ["pin", "how-to-print"]);
  check("a note can be pinned", json(r).notes?.join() === "how-to-print" && start().additionalContext.includes("How the printer is reached [how-to-print]"), r.out);
  check("not one that does not exist", !node("at-start.mjs", ["pin", "no-such-note"]).ok && readJ(join(BRAIN, "brain.json")).atStart.notes.length === 1);
  check("and unpinned", json(node("at-start.mjs", ["unpin", "how-to-print"])).notes?.length === 0 && !start().additionalContext.includes("how-to-print"));

  console.log("\nShort, whatever the brain holds");
  for (let i = 0; i < 150; i++) lesson(`long-${i}`, `The mailbox and the garden, lesson number ${i}, ${"with a title that goes on and on ".repeat(5)}`, "For [[garden-app]].");
  node("build.mjs");
  said = start(join(CODE, "garden-app")).additionalContext;
  check("150 lessons more: under 6,500 characters, and what is left out is counted", said.length < 6500 && /\(and \d+ more: brain_search/.test(said), `${said.length} ${said.slice(-300)}`);
  const t0 = Date.now();
  start(join(CODE, "garden-app"));
  check("said in under three seconds", Date.now() - t0 < 3500, `${Date.now() - t0} ms`);
  check("a background reader is told nothing", start(BASE, { HVBRAIN_WHO: "ai:documents" }).additionalContext === "");
  setBrain({ atStart: false });
  check("and nobody, once turned off", start(join(CODE, "garden-app")).additionalContext === "");
  setBrain({ atStart: { notes: [] }, lang: "fr" });
  said = start(join(CODE, "garden-app")).additionalContext;
  check("in French for a brain in French", /^CE QUE TU AS SOUS LA MAIN/.test(said) && /Le dossier ouvert est celui de The garden app/.test(said) && !/[\u2013\u2014]/.test(said), said);
  setBrain({ lang: "en" });

  console.log("\nA search by meaning that fails says so, and why");
  node("build.mjs", [], { env: EMB });
  check("it works first: no failure kept", !existsSync(DOWN) && Array.isArray(tool("brain_search", { query: "what grows outside" }, EMB).result), readJ(DOWN));
  await answering(429, "You exceeded your current quota, please check your plan and billing details");
  let t = tool("brain_search", { query: "the mailbox in winter" }, EMB);
  check("a limit reached: the answer comes by words, and says why", t.ok && Array.isArray(t.result?.result) && t.result.result.length > 0 && /by words alone/.test(t.result.warning) && /spending limit or credit/.test(t.result.warning), JSON.stringify(t).slice(0, 700));
  check("the failure is kept with its cause and since when", readJ(DOWN)?.kind === "cap" && Boolean(readJ(DOWN)?.since), readJ(DOWN));
  t = tool("brain_search", { query: "the mailbox in summer" }, EMB);
  check("the search after it, left alone for a minute, gives the same cause", /spending limit or credit/.test(t.result?.warning ?? ""), JSON.stringify(t).slice(0, 500));
  const status = json(node("status.mjs", ["--json"], { env: EMB }));
  check("the status says it is on, and failing", status.searchByMeaning === true && status.meaningDown?.kind === "cap" && Boolean(status.meaningDown.since), status.meaningDown ?? status);
  check("a conversation that starts is told", /Search by meaning has been failing since \d{4}-\d\d-\d\d: the account's spending limit/.test(start(BASE, EMB).additionalContext), start(BASE, EMB));
  const alert = (...more) => node("letter.mjs", ["alert", ...more], { env: EMB, input: '{"failed":[]}' }).out;
  check("the evening's alert waits for it to last", !/Search by meaning/.test(alert()), alert());
  writeFileSync(DOWN, JSON.stringify({ kind: "cap", since: new Date(Date.now() - 30 * 3600_000).toISOString(), last: new Date().toISOString() }), "utf8");
  alert("--dry");
  check("a dry run marks nothing as told", !readJ(DOWN)?.told, readJ(DOWN));
  setBrain({ letter: { channel: "brevo", to: "camille@example.test", from: "camille@example.test" } });
  alert();
  check("nor does a mail that could not leave", !readJ(DOWN)?.told, [readJ(DOWN), alert()]);
  setBrain({ letter: { channel: "none" } });
  const first = alert();
  check("after a day it is told, with its cause", /Search by meaning has not worked since/.test(first) && /spending limit/.test(first), first);
  check("once", !/Search by meaning has not worked/.test(alert()), alert());
  await answering(200);
  t = tool("brain_search", { query: "the mailbox in autumn" }, EMB);
  check("the first call that works takes it away", t.ok && Array.isArray(t.result) && !existsSync(DOWN), JSON.stringify(t).slice(0, 300));
  for (const [status2, words, kind] of [[401, "Incorrect API key provided", "key"], [429, "Rate limit reached for requests", "busy"], [429, "Rate limit reached. Visit https://example.test/account/billing to add a payment method", "busy"], [400, "Billing hard limit has been reached", "cap"], [404, "The model does not exist", "model"], [500, "oops", "service"]]) {
    rmSync(DOWN, { force: true });
    await answering(status2, words);
    tool("brain_search", { query: `question ${kind} ${status2}` }, EMB);
    check(`an answer ${status2} "${words}" is kept as "${kind}"`, readJ(DOWN)?.kind === kind, readJ(DOWN));
  }
  await answering(200);
  rmSync(DOWN, { force: true });
  tool("brain_search", { query: "question network" }, { ...EMB, EMBEDDINGS_BASE_URL: "http://127.0.0.1:9/v1" });
  check("a service that cannot be reached: network", readJ(DOWN)?.kind === "network", readJ(DOWN));
  rmSync(DOWN, { force: true });
  setBrain({ components: { ...(readJ(join(BRAIN, "brain.json")).components ?? {}), meaning: true } });
  t = tool("brain_search", { query: "the mailbox without a key" });
  check("turned on, and no key to be read: said too", /no key could be read/.test(t.result?.warning ?? ""), JSON.stringify(t).slice(0, 400));
  setBrain({ components: { ...readJ(join(BRAIN, "brain.json")).components, meaning: false } });
  t = tool("brain_search", { query: "the mailbox never turned on" });
  check("never turned on: nothing is missing, nothing is said", t.ok && Array.isArray(t.result), JSON.stringify(t).slice(0, 300));

  console.log("\nA changed .env is followed by a program that stays up");
  r = mod(`import { writeFileSync } from "node:fs"; import { loadEnv } from ${url("scripts", "lib.mjs")};
    const f = ${JSON.stringify(join(BRAIN, ".env"))}; const said = [];
    for (const v of ["https://one.test/v1", "https://two.test/v1", null]) { writeFileSync(f, v ? "EMBEDDINGS_BASE_URL=" + v + "\\n" : "\\n"); loadEnv(); said.push(process.env.EMBEDDINGS_BASE_URL ?? "none"); }
    process.env.EMBEDDINGS_BASE_URL = "https://mine.test/v1"; writeFileSync(f, "EMBEDDINGS_BASE_URL=https://file.test/v1\\n"); loadEnv(); said.push(process.env.EMBEDDINGS_BASE_URL); console.log(said.join(" "));`);
  check("the new address, then none, and never over the environment's own", r.stdout.trim().split("\n").pop() === "https://one.test/v1 https://two.test/v1 none https://mine.test/v1", r.out);
  rmSync(join(BRAIN, ".env"), { force: true });

  console.log("\nBRAIN.md follows the components");
  const PAGE = join(BRAIN, "BRAIN.md");
  const page = "# The brain of Camille\n\n## The chosen components\n\nSearch by meaning: off for now.\n\nMy own words here.\n\n## Privacy\n\nx\n\n## Decision log\n\n- 2026-01-02: the brain is created.\n";
  writeFileSync(PAGE, page, "utf8");
  setBrain({ components: { ...readJ(join(BRAIN, "brain.json")).components, meaning: false } });
  r = node("components.mjs", ["set", "meaning", "on"]);
  let now = readFileSync(PAGE, "utf8");
  check("a component switched on is in the page, at the head of its section", /## The chosen components\n\n<!-- hypervibe-brain:components -->[^]*- Search by meaning: on\n<!-- \/hypervibe-brain:components -->/.test(now), now);
  check("the person's text stays word for word", now.includes("Search by meaning: off for now.\n\nMy own words here.\n\n## Privacy"), now);
  check("and the AI is given the line that says otherwise", json(r).page?.check?.some((c) => /off for now/.test(c.text)), r.out);
  check("the log of decisions has its dated line", /- 2026-01-02: the brain is created\.\n- \d{4}-\d\d-\d\d: search by meaning, set up\.\n/.test(now), now);
  node("components.mjs", ["set", "meaning", "on"]);
  check("said twice, written once", (readFileSync(PAGE, "utf8").match(/set up\./g) ?? []).length === 1 && (readFileSync(PAGE, "utf8").match(/<!-- hypervibe-brain:components -->/g) ?? []).length === 1, readFileSync(PAGE, "utf8"));
  node("components.mjs", ["set", "meaning", "off"]);
  now = readFileSync(PAGE, "utf8");
  check("switched off: the block follows, in its place", /- Search by meaning: off\n/.test(now) && !/- Search by meaning: on\n/.test(now) && /search by meaning, taken out\./.test(now), now);
  writeFileSync(PAGE, page.replace("## The chosen components", "## Other"), "utf8");
  node("components.mjs", ["set", "meaning", "on"]);
  check("a page without that section is left alone", readFileSync(PAGE, "utf8") === page.replace("## The chosen components", "## Other"));
} finally {
  fake.kill();
  if (!process.argv.includes("--keep")) for (let tries = 0; tries < 5; tries++) {
    try { rmSync(BASE, { recursive: true, force: true }); break; } catch { /* a file still held */ }
  }
}

console.log(`\n${total - failures} ok, ${failures} FAIL (${total} checks)\n`);
process.exit(failures ? 1 : 0);
