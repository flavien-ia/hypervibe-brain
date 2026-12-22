#!/usr/bin/env node
// tests/zones/oubli.mjs - The checks of one zone of the plugin: the memory of
// the notes and the forgetting (forgetting.mjs, 2026-11-30). The arithmetic
// first, on the pure function; then a throwaway brain under the system's
// temporary folder, with a fake home (HVBRAIN_HOME): the index keeps each
// note's memory, the letter's candidates, the person's answers (archive, keep,
// eternal), the search that sets archived notes aside, and the return of a
// note used again. Nothing here touches the real brain nor a paid API.
//
//   node tests/zones/oubli.mjs [--keep]
//
// Prints one line per check (ok / FAIL), and exits 1 when one failed.

import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const PLUGIN = join(HERE, "..", "..");
const SCRIPTS = join(PLUGIN, "scripts");
const BASE = join(tmpdir(), `brain-zone-oubli-${process.pid}`);
const HOME = join(BASE, "home");
process.env.HVBRAIN_HOME = HOME;
process.env.HVBRAIN_DIR = "";
const BRAIN = join(BASE, "brain");
const DB = join(BRAIN, "index", "brain.sqlite");
rmSync(BASE, { recursive: true, force: true });
mkdirSync(HOME, { recursive: true });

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
const section = (name) => console.log(`\n${name}`);

const env = {
  ...process.env, HVBRAIN_HOME: HOME, HVBRAIN_DIR: "", OPENAI_API_KEY: "", EMBEDDINGS_API_KEY: "", EMBEDDINGS_BASE_URL: "", HVBRAIN_NO_WINDOW: "1", HVBRAIN_RULES_BLOCK: "off",
  HVBRAIN_VAULT: "off", HVBRAIN_WHO: "", CLAUDE_CODE_OAUTH_TOKEN: "", BRAIN_LIVE_PORT: "1",
};
const run = (cmd, a, o = {}) => {
  const r = spawnSync(cmd, a, { cwd: BASE, env: { ...env, ...o.env }, input: o.input ?? "", encoding: "utf8", windowsHide: true });
  const err = String(r.stderr ?? "").split("\n").filter((l) => !/ExperimentalWarning|trace-warnings/.test(l)).join("\n").trim();
  return { ok: r.status === 0, status: r.status, out: r.status === 0 ? r.stdout : `${r.stdout}${err}`, stdout: r.stdout ?? "" };
};
const node = (script, a = [], o = {}) => run("node", [join(SCRIPTS, script), ...a], o);
const json = (s) => {
  const i = s.search(/^[[{]/m);
  return JSON.parse(i >= 0 ? s.slice(i) : s);
};
const U = (f) => pathToFileURL(join(SCRIPTS, f)).href;
const build = () => {
  const r = run("node", ["--input-type=module", "-e", `const m = await import(${JSON.stringify(U("build.mjs"))}); const r = await m.buildIndex({ quiet: true, full: true, vectors: false }); console.log(JSON.stringify(r));`]);
  try {
    return json(r.stdout);
  } catch {
    return { ok: false, out: r.out };
  }
};
const sql = (query, ...params) => {
  const db = new DatabaseSync(DB, { readOnly: true });
  db.exec("PRAGMA busy_timeout = 5000"); // as the plugin opens it: another program may be writing
  try {
    return db.prepare(query).all(...params);
  } finally {
    db.close();
  }
};
const setMeta = (k, v) => {
  const db = new DatabaseSync(DB);
  db.exec("PRAGMA busy_timeout = 5000"); // as the plugin opens it: another program may be writing
  try {
    db.prepare("INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").run(k, v);
  } finally {
    db.close();
  }
};
const memory = (slug) => sql("SELECT * FROM memory WHERE slug = ?", slug)[0];
const notePath = (slug, folder = "notes") => join(BRAIN, "vault", folder, `${slug}.md`);
const writeNote = (slug, { title = slug, body = "x", type = "note", folder = "notes", status = "seed", extra = "", created = "2025-01-01" } = {}) => {
  mkdirSync(join(BRAIN, "vault", folder), { recursive: true });
  writeFileSync(notePath(slug, folder), `---\ntype: ${type}\ntitle: "${title}"\ndomains: [a]\nstatus: ${status}\nvisibility: internal\ncreated: ${created}\nupdated: ${created}\nsource: "zone"\n${extra}---\n\n${body}\n`, "utf8");
};
const front = (slug, folder = "notes") => readFileSync(notePath(slug, folder), "utf8").split("\n---")[0];
const brainJson = () => JSON.parse(readFileSync(join(BRAIN, "brain.json"), "utf8"));
const setBrainJson = (patch) => writeFileSync(join(BRAIN, "brain.json"), `${JSON.stringify({ ...brainJson(), ...patch }, null, 2)}\n`, "utf8");
const isoDay = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

try {
  console.log(`\nZone oubli, in ${BASE}\n`);
  const F = await import(U("forgetting.mjs"));

  // ---------------------------------------------------------------- the arithmetic
  section("The arithmetic of a note's memory");
  const DAY = 86_400_000;
  const since = "2025-01-01";
  const at = (days) => Date.parse(`${since}T12:00:00Z`) + days * DAY;
  const one = (note, { uses = [], connections = new Map(), days = 0 } = {}) => F.memoryOf({ notes: [{ slug: "n", type: "note", status: "seed", created: since, ...note }], connections, uses, since, now: at(days) }).get("n");
  check("a vividness of 0.9 after one durability, 0.5 after nine", Math.abs(F.vividness(17, 17) - 0.9) < 1e-9 && Math.abs(F.vividness(153, 17) - 0.5) < 1e-9);
  check("an isolated seed never used crosses the threshold after about five months, not before", one({}, { days: 150 }).r > F.THRESHOLD && one({}, { days: 160 }).r < F.THRESHOLD, `${one({}, { days: 150 }).r} ${one({}, { days: 160 }).r}`);
  const woven = one({}, { days: 160, connections: new Map([["n", 1]]) });
  check("a note woven into the others holds six times longer", woven.s === F.BASE_DAYS * (1 + F.WOVEN) && woven.r > 0.85, JSON.stringify(woven));
  check("a note the person validated holds twice as long", one({ status: "trusted" }, { days: 0 }).s === F.BASE_DAYS * F.TRUSTED);
  const late = one({}, { days: 141, uses: [{ slug: "n", at: new Date(at(140)).toISOString() }] });
  const early = one({}, { days: 3, uses: [{ slug: "n", at: new Date(at(2)).toISOString() }] });
  check("a use brings the note back, and makes it last longer when it was nearly forgotten than when it was fresh", late.r > 0.99 && late.s > early.s && early.s > F.BASE_DAYS && late.last === isoDayOf(at(140)), `${JSON.stringify(late)} ${JSON.stringify(early)}`);
  const many = one({}, { days: 3, uses: [10, 11, 12].map((h) => ({ slug: "n", at: new Date(at(2) + h * 3600_000 - 12 * 3600_000).toISOString() })) });
  check("ten openings in one day are one use", many.uses === 1 && many.s === early.s, JSON.stringify(many));
  const before = one({}, { days: 3, uses: [{ slug: "n", at: "2024-06-01T10:00:00Z" }] });
  check("a use before the day the mechanism was switched on does not count: every note starts full that day", before.uses === 0 && before.s === F.BASE_DAYS);
  const kept = one({ kept: [isoDayOf(at(140))] }, { days: 141 });
  check("\"keep it\" is a strong use: its durability doubles on top of the use", Math.abs(kept.s - late.s * 2) < 0.2 && kept.r > 0.99, `${kept.s} ${late.s}`);
  check("an eternal note never fades, and is never proposed", one({ eternal: true }, { days: 900 }).r === 1 && one({ eternal: true }, { days: 900 }).exempt === "eternal");
  check("a decision or a lesson is archived when replaced, never for disuse", one({ nature: "decision" }, { days: 900 }).exempt === "replaced, not forgotten" && one({ nature: "lesson" }, { days: 900 }).exempt === "replaced, not forgotten");
  check("a record of the past and a domain are never proposed, nor the folders kept out of search", one({ type: "intervention" }, { days: 900 }).exempt === "a record" && one({ type: "domain" }, { days: 900 }).exempt === "a record" && one({ hidden: true }, { days: 900 }).exempt === "data" && one({}, { days: 900 }).exempt === null);

  // ---------------------------------------------------------------- a brain
  let r = node("init.mjs", ["--dir", BRAIN, "--name", "Zoe", "--domains", "a,b", "--lang", "en", "--switch", "--no-git"]);
  if (!r.ok) throw new Error(`the throwaway brain could not be created: ${r.out}`);
  setBrainJson({ natures: { note: ["decision", "lesson"] } });
  writeNote("vieille-graine", { title: "Une vieille graine", body: "Le mot ornithorynque, et rien d'autre." });
  writeNote("pilier", { title: "Un pilier", body: "Une fiche dont les autres se servent." });
  for (let i = 0; i < 4; i++) writeNote(`fidele-${i}`, { title: `Fidèle ${i}`, body: `Elle s'appuie sur [[pilier]].`, created: isoDay(-10) });
  writeNote("une-decision", { title: "Une décision", extra: "nature: decision\n" });
  writeNote("une-intervention", { title: "Un événement", type: "event", folder: "events" });
  writeNote("pour-toujours", { title: "Pour toujours", extra: "eternal: true\n" });
  writeNote("gardee", { title: "Une fiche gardée", extra: "kept: [2025-06-01]\n" });
  writeNote("a-garder", { title: "Une fiche à garder" });

  section("The index keeps each note's memory");
  let b = build();
  check("the first build switches the memory on today: every note starts full, nothing is proposed", b?.ok && sql("SELECT COUNT(*) n FROM memory")[0].n >= 10 && sql("SELECT MIN(r) r FROM memory")[0].r === 1 && json(node("forgetting.mjs", ["candidates"]).out).candidates.length === 0, JSON.stringify(b)?.slice(0, 300));
  // Two years later, as far as the memory knows.
  setMeta("forgetting_since", "2025-01-01T00:00:00.000Z");
  b = build();
  let c = json(node("forgetting.mjs", ["candidates"]).out);
  const names = c.candidates.map((x) => x.slug);
  check("two years later, the notes that never served are proposed, the most faded first", names.includes("vieille-graine") && names.includes("a-garder") && c.candidates.every((x, i) => i === 0 || x.vividness >= c.candidates[i - 1].vividness), JSON.stringify(c));
  check("a note that newer notes link to is not proposed: each link was a use", !names.includes("pilier") && memory("pilier").uses === 1 && memory("pilier").r > 0.9, JSON.stringify(memory("pilier")));
  check("neither an eternal note, a decision, nor a record of the past", !names.includes("pour-toujours") && !names.includes("une-decision") && !names.includes("une-intervention") && memory("pour-toujours").exempt === "eternal" && memory("une-decision").exempt === "replaced, not forgotten" && memory("une-intervention").exempt === "a record");
  check("a note kept once is not proposed again for long", !names.includes("gardee") && memory("gardee").r > F.THRESHOLD, JSON.stringify(memory("gardee")));
  const w = sql("SELECT slug, use FROM weight WHERE slug IN ('vieille-graine', 'pilier')");
  const useOf = (s) => w.find((x) => x.slug === s)?.use;
  check("the vividness counts in the weight: a faded note weighs less than a note in use", useOf("vieille-graine") < useOf("pilier"), JSON.stringify(w));
  check("a note's state is given in plain numbers", json(node("forgetting.mjs", ["state", "--note", "pilier"]).out).uses === 1);

  section("The letter proposes, ten at most, and not twice in four weeks");
  c = json(node("forgetting.mjs", ["candidates", "--limit", "1", "--mark"]).out);
  const first = c.candidates[0]?.slug;
  const marked = JSON.parse(readFileSync(join(BRAIN, "reviews", "forgetting-proposed.json"), "utf8"));
  const again = json(node("forgetting.mjs", ["candidates"]).out).candidates.map((x) => x.slug);
  check("the proposals of a letter are remembered, and not made again before four weeks", c.candidates.length === 1 && Boolean(marked[first]) && !again.includes(first) && again.length > 0, `${JSON.stringify(c)} ${JSON.stringify(again)}`);
  check("never more than ten a week, whatever is asked", json(node("forgetting.mjs", ["candidates", "--limit", "50"]).out).candidates.length <= F.PER_WEEK);

  section("The person's answers");
  r = node("forgetting.mjs", ["archive", "--note", "vieille-graine"], { env: { HVBRAIN_WHO: "ai:jugement" } });
  check("a background Claude cannot archive, keep, nor make eternal: the machine proposes", !r.ok && /only the person/.test(r.out) && !node("forgetting.mjs", ["keep", "--note", "a-garder"], { env: { HVBRAIN_WHO: "ai:x" } }).ok && /status: seed/.test(front("vieille-graine")), r.out);
  r = node("forgetting.mjs", ["archive", "--note", "vieille-graine"]);
  check("\"forget\": the note is archived, with what it was and the day", r.ok && json(r.out).was === "seed" && /status: archived/.test(front("vieille-graine")) && /archived_from: seed/.test(front("vieille-graine")) && new RegExp(`archived_on: ${isoDay()}`).test(front("vieille-graine")), r.out);
  b = build();
  const words = (extra = []) => json(node("query.mjs", ["search", "ornithorynque", "--words", "--json", ...extra]).out).map((x) => x.slug);
  check("an archived note leaves the default search, and is found again when everything is asked", !words().includes("vieille-graine") && words(["--everything"]).includes("vieille-graine") && node("query.mjs", ["get", "vieille-graine", "--json"]).ok, `${words()} | ${words(["--everything"])}`);
  r = node("forgetting.mjs", ["keep", "--note", "a-garder"]);
  check("\"keep\": the day is written in the note, a strong use", r.ok && json(r.out).kept === 1 && !json(r.out).proposeEternal && new RegExp(`kept: \\[${isoDay()}\\]`).test(front("a-garder")), r.out);
  r = node("forgetting.mjs", ["keep", "--note", "gardee"]);
  check("kept for the second time: the answer proposes to make it eternal", r.ok && json(r.out).kept === 2 && json(r.out).proposeEternal === true, r.out);
  b = build();
  check("a note kept today is full again", memory("a-garder").r === 1 && memory("a-garder").s > 2 * F.BASE_DAYS, JSON.stringify(memory("a-garder")));
  r = node("forgetting.mjs", ["eternal", "--note", "gardee"]);
  const on = r.ok && /eternal: true/.test(front("gardee"));
  r = node("forgetting.mjs", ["eternal", "--note", "gardee", "--off"]);
  check("\"eternal\" marks the note, and --off takes the mark away", on && r.ok && !/eternal:/.test(front("gardee")), r.out);

  section("An archived note comes back the day it serves again");
  r = node("forgetting.mjs", ["revive", "--apply"]);
  check("not used since its archive: it stays archived", r.ok && json(r.out).revived.length === 0 && /status: archived/.test(front("vieille-graine")), r.out);
  mkdirSync(join(BRAIN, "index"), { recursive: true });
  writeFileSync(join(BRAIN, "index", "reads.jsonl"), `${JSON.stringify({ at: `${isoDay(1)}T09:00:00.000Z`, tool: "brain_get", slug: "vieille-graine" })}\n`, "utf8");
  r = node("forgetting.mjs", ["revive"]);
  const dry = r.ok && json(r.out).revived[0]?.to === "seed" && /status: archived/.test(front("vieille-graine"));
  r = node("forgetting.mjs", ["revive", "--apply"]);
  check("opened again after its archive: it comes back to what it was, its archive marks gone (and without --apply, only said)", dry && r.ok && /status: seed/.test(front("vieille-graine")) && !/archived_/.test(front("vieille-graine")), r.out);
  check("every answer is in the brain's journal", readFileSync(join(HOME, ".hypervibe-brain", "events.jsonl"), "utf8").split("\n").filter((l) => /"what":"(archived|kept|eternal|mortal|revived)"/.test(l)).length === 6);
} catch (e) {
  failures++;
  console.log(`  FAIL  the zone stopped: ${e?.stack ?? e}`);
} finally {
  if (!process.argv.includes("--keep")) rmSync(BASE, { recursive: true, force: true });
  else console.log(`\n(kept: ${BASE})`);
}

function isoDayOf(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

console.log(`\n${total - failures} ok, ${failures} FAIL (${total} checks)\n`);
process.exit(failures ? 1 : 0);
