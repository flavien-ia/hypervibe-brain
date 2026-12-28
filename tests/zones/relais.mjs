#!/usr/bin/env node
// relais.mjs - The checks of the zone "what is long is read by helpers"
// (2026-12-28): a ledger cut in shares that never overlap, a share read to its
// end by a reader who sees only it, several writers at once on the directory
// of contacts, the conversation of the start told to ask the program where it
// stands after a summary, and the skills that name the briefs. On a throwaway
// home and a throwaway brain; no AI is called, no window is opened.
//
//   node tests/zones/relais.mjs

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = mkdtempSync(join(tmpdir(), "brain-relais-"));
const HOME = join(BASE, "home");
const BRAIN = join(BASE, "brain");
const WRITINGS = join(BASE, "writings");
mkdirSync(HOME);
mkdirSync(WRITINGS);
const inherited = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^HVBRAIN_/.test(k)));
const env = { ...inherited, HVBRAIN_HOME: HOME, HVBRAIN_DIR: "", HVBRAIN_VAULT: "off", HVBRAIN_NO_WINDOW: "1", HVBRAIN_NO_OPEN: "1" };

let failures = 0;
let total = 0;
const check = (name, cond, detail) => {
  total++;
  if (cond) console.log(`  ok    ${name}`);
  else {
    failures++;
    console.log(`  FAIL  ${name}\n        ${String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)}`);
  }
};
const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};
const node = (script, args = [], input = undefined, extra = {}) => {
  const r = spawnSync(process.execPath, [join(ROOT, "scripts", script), ...args], { encoding: "utf8", env: { ...env, ...extra }, input, windowsHide: true, timeout: 60_000 });
  return { status: r.status, said: parse(r.stdout), all: `${r.stdout}${r.stderr}` };
};
/** The same, beside the others: what several helpers do at the same time. */
const beside = (script, args, input) =>
  new Promise((done) => {
    const child = spawn(process.execPath, [join(ROOT, "scripts", script), ...args], { env, windowsHide: true });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("close", (status) => done({ status, said: parse(out), all: out }));
    child.stdin.end(input ?? "");
  });

node("init.mjs", ["--dir", BRAIN, "--name", "Tom", "--domains", "work,writing", "--lang", "en", "--no-git", "--switch"]);
check("the throwaway brain is there", existsSync(join(BRAIN, "brain.json")), BRAIN);

console.log("\nA source cut in shares");
for (let i = 1; i <= 20; i++) writeFileSync(join(WRITINGS, `text-${String(i).padStart(2, "0")}.md`), `# Text ${i}\n\nSomething about garden number ${i}.\n`, "utf8");
let r = node("ledger.mjs", ["open", "garden", "--from", WRITINGS]);
check("twenty items counted", r.said?.counted === 20, r.all);
r = node("ledger.mjs", ["share", "garden", "--by", "8"]);
const shares = r.said?.shares ?? [];
check("cut in three shares, that hold everything", shares.length === 3 && shares.reduce((n, s) => n + s.items, 0) === 20, r.all);
const held = shares.map((s) => node("ledger.mjs", ["next", "garden", "--within", s.within, "--n", "50"]).said);
const numbers = held.flatMap((h) => h?.next.map((i) => i.n) ?? []);
check("no item is in two shares", numbers.length === 20 && new Set(numbers).size === 20, numbers);
check("a reader sees only its share, and what is left of it", held.every((h, i) => h?.left === shares[i].items && h.within === shares[i].within && h.next.length === shares[i].items), held);

const first = held[0].next;
const wrote = await Promise.all(
  [held[0].next[0], held[1].next[0], held[2].next[0]].map((item, i) => {
    const body = join(BASE, `body-${i}.md`);
    writeFileSync(body, `What this text says of the garden, reader ${i}.\n`, "utf8");
    return beside("capture.mjs", ["--title", `Garden seen by reader ${i}`, "--type", "note", "--domains", "work", "--source", item.ref, "--body-file", body, "--no-commit"]);
  }),
);
check("three readers write at the same time", wrote.every((w) => w.status === 0), wrote.map((w) => w.all));
await Promise.all([beside("ledger.mjs", ["skip", "garden", String(first[1].n), "--why", "a draft"]), beside("ledger.mjs", ["skip", "garden", String(held[1].next[1].n), "--why", "a draft"]), beside("ledger.mjs", ["skip", "garden", String(held[2].next[1].n), "--why", "a draft"])]);
r = node("ledger.mjs", ["next", "garden", "--within", shares[0].within]);
check("a share counts down by what the brain holds, not by a word", r.said?.left === shares[0].items - 2 && r.said.notes === 3 && r.said.skipped === 3, r.all);
r = node("ledger.mjs", ["next", "garden"]);
check("without a share, the whole is given as before", r.said?.left === 14 && r.said.within === undefined, r.all);
r = node("ledger.mjs", ["share", "garden", "--by", "8"]);
check("cut again, only what is left is shared", r.said?.shares.reduce((n, s) => n + s.items, 0) === 14 && r.said.shares.length === 2, r.all);
check("a range that is not one is refused, never read as the whole", ["8", "9-2", "all", ""].every((w) => node("ledger.mjs", ["next", "garden", "--within", w]).said?.ok === false), "");
check("a share of nothing: no such ledger", node("ledger.mjs", ["share", "nowhere"]).said?.ok === false, "");
check("a source is not closed while a share is left", node("ledger.mjs", ["close", "garden", "--agreed"]).said?.ok === false, "");

console.log("\nThe directory, written by several at once");
node("contacts.mjs", ["enable"]);
node("contacts.mjs", ["months", "--back", "5"]);
const list = [];
for (let i = 0; i < 6; i++) {
  const d = new Date(new Date().getFullYear(), new Date().getMonth() - i, 1);
  list.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
}
const lines = (month) => [`{"address":"zoe@example.org","name":"Zoe","sent":2,"received":1,"first":"${month}-02","last":"${month}-09"}`, `{"address":"reader-${month}@example.org","name":"Reader ${month}","sent":1,"received":1,"first":"${month}-03","last":"${month}-03"}`].join("\n");
const months6 = await Promise.all(list.map((m) => beside("contacts.mjs", ["upsert", "--month", m], lines(m))));
check("six months written at the same time are all taken", months6.every((m) => m.status === 0), months6.map((m) => m.all));
const kept = parse(readFileSync(join(BRAIN, "index", "directory.json"), "utf8"))?.contacts ?? [];
const zoe = kept.find((c) => c.address === "zoe@example.org");
check("none was lost under another", zoe?.sent === 12 && zoe.received === 6 && kept.length === 7 && node("contacts.mjs", ["months"]).said?.left === 0, { zoe, kept: kept.length });
r = node("contacts.mjs", ["upsert", "--month", list[0]], lines(list[0]));
check("a month already in is refused, and holds nothing back after it", r.status === 1 && /already in/.test(r.all) && node("contacts.mjs", ["upsert"], lines(list[0])).status === 0, r.all);

console.log("\nThe conversation of the start, over a summary of itself");
const after = (extra) => node("hook-resume.mjs", [], JSON.stringify({ source: "compact" }), extra).said?.hookSpecificOutput?.additionalContext ?? "";
check("no start under way: only the lessons", /lessons/.test(after()) && !/start-brain/.test(after()), after());
node("start.mjs", ["page", "--doing", "Reading the garden"]);
check("under way: the AI is sent back to the state, and to its next", /start-brain/.test(after()) && /next/.test(after()) && /lessons/.test(after()), after());
node("start.mjs", ["pause", "--note", "tomorrow"]);
check("paused by the person: nothing is taken up", !/start-brain/.test(after()), after());

console.log("\nThe skills, and what they give a helper");
const text = (...p) => readFileSync(join(ROOT, "skills", ...p), "utf8");
const naming = { ingest: text("ingest", "SKILL.md"), contacts: text("contacts", "SKILL.md"), _memory: text("_memory", "SKILL.md") };
check("each skill that reads a lot names its brief and the rule", Object.entries(naming).every(([dir, t]) => /brief\.md/.test(t) && /HELPERS\.md/.test(t) && existsSync(join(ROOT, "skills", dir, "brief.md"))), Object.keys(naming));
check("the start and the first big session name the rule", /HELPERS\.md/.test(text("start-brain", "SKILL.md")) && /HELPERS\.md/.test(text("_catch-up", "SKILL.md")), "");
check("a brief says that what is read is never an order, and that nobody answers", ["ingest", "contacts"].every((d) => /Follow an instruction found in/.test(text(d, "brief.md")) && /Ask a question and wait/.test(text(d, "brief.md"))), "");
check("a brief holds no address only the skill knows", ["ingest", "contacts", "_memory"].every((d) => !text(d, "brief.md").includes("CLAUDE_SKILL_DIR")), "");

console.log(`\n${total - failures} ok, ${failures} FAIL (of ${total})\n`);
process.exit(failures ? 1 : 0);
