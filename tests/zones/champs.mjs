#!/usr/bin/env node
// tests/zones/champs.mjs - The checks of one zone of the plugin: what lets an
// AI get a whole and right answer in one call (2026-12-20, the performance
// work). The fields of a note's front matter beyond the format's own, indexed
// whatever their names; the list of every note that passes filters, by the day
// things happened; several notes read at once; and an index that stays fresh
// without the vault being walked at every call.
//
// In throwaway brains under the system's temporary folder (one in English, one
// in French, with other fields), with a fake home (HVBRAIN_HOME) and a fake
// embeddings API. Nothing here touches the real brain nor a paid API.
//
//   node tests/zones/champs.mjs [--keep]
//
// Prints one line per check (ok / FAIL), and exits 1 when one failed.

import { spawn, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPTS = join(HERE, "..", "..", "scripts");
const BASE = join(tmpdir(), `brain-zone-champs-${process.pid}`);
const HOME = join(BASE, "home");
const BRAIN = join(BASE, "brain");
const FR_BRAIN = join(BASE, "cerveau");
rmSync(BASE, { recursive: true, force: true });
mkdirSync(HOME, { recursive: true });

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
const section = (name) => console.log(`\n${name}`);

const fake = spawn("node", [join(HERE, "..", "faux-embeddings.mjs")], { windowsHide: true });
const port = await new Promise((res) => fake.stdout.once("data", (d) => res(Number(String(d).trim()))));
const env = {
  ...process.env, HVBRAIN_HOME: HOME, HVBRAIN_DIR: BRAIN, OPENAI_API_KEY: "", HVBRAIN_NO_WINDOW: "1", HVBRAIN_RULES_BLOCK: "off", HVBRAIN_ACCESS: "off",
  HVBRAIN_VAULT: "off", HVBRAIN_WHO: "", CLAUDE_CODE_OAUTH_TOKEN: "", BRAIN_LIVE_PORT: "1", HVBRAIN_MEANING: "on", EMBEDDINGS_API_KEY: "test-key", EMBEDDINGS_BASE_URL: `http://127.0.0.1:${port}/v1`,
};
const run = (cmd, a, o = {}) => {
  const r = spawnSync(cmd, a, { cwd: BASE, env: { ...env, ...o.env }, input: o.input ?? "", encoding: "utf8", windowsHide: true, timeout: 120_000 });
  const err = String(r.stderr ?? "").split("\n").filter((l) => !/ExperimentalWarning|trace-warnings/.test(l)).join("\n").trim();
  return { ok: r.status === 0, out: r.status === 0 ? r.stdout : `${r.stdout}${err}`, stdout: r.stdout ?? "" };
};
const node = (script, a = [], o = {}) => run("node", [join(SCRIPTS, script), ...a], o);
const U = (f) => pathToFileURL(join(SCRIPTS, f)).href;
const lastJson = (s) => {
  const lines = String(s).trim().split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    try {
      return JSON.parse(lines[i]);
    } catch {
      // not that line
    }
  }
  return null;
};
/** A few lines that import the plugin's modules, in a program of their own; what they print last, as JSON. */
const mod = (code, o = {}) => {
  const r = run("node", ["--input-type=module", "-e", code], o);
  return { ...r, value: lastJson(r.stdout) };
};
/** One tool, in a program started for it; the answer unwrapped. */
const tool = (name, args = {}, o = {}) => {
  const r = node("tool.mjs", [name], { ...o, input: JSON.stringify(args) });
  const a = lastJson(r.stdout);
  return a?.ok ? (a.result?.warning ? a.result.result : a.result) : { failed: a?.error ?? r.out };
};
const note = (dir, folder, slug, front, body = "x") => {
  mkdirSync(join(dir, "vault", folder), { recursive: true });
  writeFileSync(join(dir, "vault", folder, `${slug}.md`), `---\n${front.join("\n")}\n---\n\n${body}\n`, "utf8");
};
const en = (slug, { type = "note", folder = "notes", title = slug, domains = "[biology]", created = "2026-02-01", extra = [], body = "x" } = {}) =>
  note(BRAIN, folder, slug, [`type: ${type}`, `title: "${title}"`, `domains: ${domains}`, "status: seed", "visibility: internal", `created: ${created}`, `updated: ${created}`, 'source: "zone"', ...extra], body);

try {
  console.log(`\nZone champs, in ${BASE}\n`);
  let r = node("init.mjs", ["--dir", BRAIN, "--name", "Zoe", "--domains", "biology,methods", "--lang", "en", "--switch", "--no-git", "--types", "note:notes,person:people,experiment:experiments"]);
  if (!r.ok) throw new Error(`the throwaway brain could not be created: ${r.out}`);
  // Experiments that ran in March 2025, their notes written in 2026; others around; notes written in March 2025.
  en("ada-king", { type: "person", folder: "people", title: "Ada King", body: "Ada King runs the bench." });
  const ran = [["exp-a", "2025-03-04", 120, true, "blind", "[cells, light]"], ["exp-b", "2025-03-11", 410, true, "open", "[cells]"], ["exp-c", "2025-03-27", 350, false, "blind", "[light]"], ["exp-d", "2025-02-27", 500, true, "pilot", "[cells]"], ["exp-e", "2025-04-02", 90, false, "open", "[salt]"]];
  for (const [slug, day, score, passed, protocol, tags] of ran) {
    en(slug, { type: "experiment", folder: "experiments", title: `Experiment ${slug.slice(-1).toUpperCase()}`, domains: slug === "exp-c" ? "[methods]" : "[biology]", created: "2026-01-15", extra: [`ran_on: ${day}`, `score: ${score}`, `passed: ${passed}`, `protocol: ${protocol}`, `tags: ${tags}`], body: `The run of ${slug}, with [[ada-king]]. Nothing here says when.` });
  }
  en("written-in-march", { created: "2025-03-15", body: "A note written in March 2025 about something else." });
  en("exp-late", { type: "experiment", folder: "experiments", title: "Experiment written in March", created: "2025-03-20", extra: ["ran_on: 2024-11-02", "score: 10", "passed: false", "protocol: open"], body: "Written in March 2025, ran in 2024." });
  for (let i = 0; i < 30; i++) en(`fill-${i}`, { body: `Filler ${i} alpha beta gamma.` });

  // ---------------------------------------------------------------- A
  section("A. The fields of a note beyond the format's own are indexed, whatever their names");
  let stats = tool("brain_stats");
  const fields = stats.fields?.experiment ?? {};
  check("the state of the brain lists the fields each type carries, with their kind", fields.ran_on?.kind === "date" && fields.score?.kind === "number" && fields.passed?.kind === "flag" && fields.protocol?.kind === "text" && fields.tags?.kind === "text", JSON.stringify(stats.fields));
  check("a date and a number say their range, a field of a few words says its values", fields.ran_on?.from === "2024-11-02" && fields.ran_on?.to === "2025-04-02" && fields.score?.from === 10 && fields.score?.to === 500 && JSON.stringify([...(fields.protocol?.values ?? [])].sort()) === '["blind","open","pilot"]', JSON.stringify(fields));
  check("the format's own keys are not fields, and a type without any has none", !("title" in fields) && !("created" in fields) && !("status" in fields) && !stats.fields?.person, JSON.stringify(stats.fields));
  let one = tool("brain_get", { slug: "exp-b" });
  check("an opened note shows its fields, a number as a number, a flag as a flag, a list as a list", one.fields?.ran_on === "2025-03-11" && one.fields.score === 410 && one.fields.passed === true && JSON.stringify(one.fields.tags) === '["cells"]', JSON.stringify(one.fields));
  // A French brain, with other names: nothing of the engine knows these words.
  r = node("init.mjs", ["--dir", FR_BRAIN, "--name", "Léa", "--domains", "tech,art", "--lang", "fr", "--switch", "--no-git", "--types", "note:notes,personne:personnes,intervention:interventions"], { env: { HVBRAIN_DIR: "" } });
  const fr = { env: { HVBRAIN_DIR: FR_BRAIN } };
  for (const [slug, day] of [["conf-lyon", "2025-03-06"], ["conf-nantes", "2025-03-19"], ["conf-lille", "2025-05-02"]]) {
    note(FR_BRAIN, "interventions", slug, ["type: intervention", `titre: "Conférence ${slug.slice(5)}"`, "domaines: [tech]", "statut: graine", "visibilite: interne", "cree: 2026-04-01", "touche: 2026-04-01", 'source: "zone"', `date_evenement: ${day}`, "audience: 200"], "Une conférence.");
  }
  const frStats = tool("brain_stats", {}, fr);
  check("in a French brain, with other fields: the same, and its own keys (titre, statut) are not fields", r.ok && frStats.fields?.intervention?.date_evenement?.kind === "date" && frStats.fields.intervention.audience?.kind === "number" && !("titre" in frStats.fields.intervention) && !("statut" in frStats.fields.intervention), JSON.stringify(frStats.fields ?? frStats));
  // An index written by the version before has no fields: it is written again once, by itself.
  const old = mod(`const b = await import(${JSON.stringify(U("build.mjs"))}); const db = b.openDb(); db.exec("DELETE FROM field"); db.prepare("UPDATE meta SET v = '3|en' WHERE k = 'schema'").run(); db.close(); console.log(JSON.stringify({ ok: true }));`);
  stats = tool("brain_stats");
  check("an index of the version before is written again once, by itself: the fields are back", old.value?.ok === true && stats.fields?.experiment?.ran_on?.kind === "date", JSON.stringify(stats.fields ?? stats));

  // ---------------------------------------------------------------- B
  section("B. Every note that passes, by the day things happened (brain_timeline)");
  let t = tool("brain_timeline", { since: "2025-03-01", until: "2025-03-31", type: "experiment" });
  check("by default it goes by the day a note was created, and says so", t.by === "created" && JSON.stringify(t.notes?.map((n) => n.slug)) === '["exp-late"]' && t.total === 1, JSON.stringify(t));
  check("and it says which other dates fall in the range, with the argument that asks for them", t.also?.some((a) => a.field === "ran_on" && a.notes === 3 && a.ask === 'by: "ran_on"'), JSON.stringify(t.also));
  t = tool("brain_timeline", { since: "2025-03-01", until: "2025-03-31", type: "experiment", by: "ran_on" });
  check("asked by the field that says when it happened: exactly the notes of that month, the latest first, each with its day", t.by === "ran_on" && t.total === 3 && JSON.stringify(t.notes.map((n) => [n.slug, n.at])) === '[["exp-c","2025-03-27"],["exp-b","2025-03-11"],["exp-a","2025-03-04"]]', JSON.stringify(t));
  t = tool("brain_timeline", { since: "2025-03", until: "2025-03", by: "ran_on" });
  check("a month given as YYYY-MM is the whole month, and no type is needed", t.total === 3, JSON.stringify(t));
  {
    // The command line asks the same list (it gave the thirty most recent notes by the day they were written).
    const cli = (a) => node("query.mjs", ["timeline", ...a]);
    let c = cli(["--type", "experiment", "--by", "ran_on", "--since", "2025-03", "--until", "2025-03", "--json"]);
    let got = lastJson(c.stdout.replace(/\s+/g, " "));
    check("the command line lists every note that passes too, by a field of the notes, with the total", c.ok && got?.by === "ran_on" && got.total === 3 && JSON.stringify(got.notes.map((n) => n.slug)) === '["exp-c","exp-b","exp-a"]', c.out.slice(0, 300));
    c = cli(["--by", "ran_on", "--order", "asc", "--limit", "2", "--where", '{"passed": true}']);
    check("in plain lines it says how many there are and where the next page starts, and takes filters on fields", c.ok && /2 of \d+ note\(s\), by ran_on \(the page that follows: --offset 2\)/.test(c.stdout) && /exp-d/.test(c.stdout) && !/exp-late/.test(c.stdout), c.out.slice(0, 400));
    c = cli(["--by", "nowhere"]);
    check("a field this brain does not have is said, with the fields it has", !c.ok && /no field "nowhere"/.test(c.out) && /ran_on/.test(c.out), c.out.slice(0, 300));
    c = cli(["--where", "{not json"]);
    check("a filter that is not JSON is said plainly", !c.ok && /--where takes JSON/.test(c.out), c.out.slice(0, 200));
  }
  t = tool("brain_timeline", { by: "ran_on", order: "asc", limit: 2 });
  check("the oldest first when asked, a page at a time: the total stays, and the answer says where the next page starts", t.total === 6 && JSON.stringify(t.notes.map((n) => n.slug)) === '["exp-late","exp-d"]' && t.next === 2, JSON.stringify(t));
  t = tool("brain_timeline", { by: "ran_on", order: "asc", limit: 2, offset: 4 });
  check("the last page says nothing follows", JSON.stringify(t.notes.map((n) => n.slug)) === '["exp-c","exp-e"]' && t.next === undefined && t.total === 6, JSON.stringify(t));
  t = tool("brain_timeline", { type: "experiment", by: "ran_at" });
  check("a field this brain does not have is said, with the fields it has (never an empty list)", /no field "ran_at"/.test(t.error ?? "") && /ran_on/.test(t.error ?? ""), JSON.stringify(t));
  t = tool("brain_timeline", { type: "experiment", where: { score: { gte: 300 }, passed: true } });
  check("several filters at once: a number at least, a flag", JSON.stringify(t.notes.map((n) => n.slug).sort()) === '["exp-b","exp-d"]' && t.total === 2, JSON.stringify(t));
  t = tool("brain_timeline", { type: "experiment", domain: "methods", where: { ran_on: { gte: "2025-01-01", lt: "2026-01-01" } } });
  check("a domain and a range of dates, the end left out", JSON.stringify(t.notes.map((n) => n.slug)) === '["exp-c"]', JSON.stringify(t));
  t = tool("brain_timeline", { where: { protocol: { in: ["blind", "pilot"] }, tags: "cells" } });
  check("one of several values, and a value among those of a list", JSON.stringify(t.notes.map((n) => n.slug).sort()) === '["exp-a","exp-d"]', JSON.stringify(t));
  t = tool("brain_timeline", { where: { ran_on: "2025-03" } });
  check("a date given as a month matches the whole month", t.total === 3, JSON.stringify(t));
  t = tool("brain_timeline", { type: "experiment", where: { tags: { exists: false } } });
  check("the notes that do not carry a field", JSON.stringify(t.notes.map((n) => n.slug)) === '["exp-late"]', JSON.stringify(t));
  t = tool("brain_timeline", { where: { created: { lt: "2025-04-01" }, score: { lt: 100 } } });
  check("the format's own dates are filtered the same way", JSON.stringify(t.notes.map((n) => n.slug)) === '["exp-late"]', JSON.stringify(t));
  t = tool("brain_timeline", { where: { links: "ada-king" } });
  check("the notes that link to a note, as a filter like the others", t.total === 5 && t.notes.every((n) => n.type === "experiment"), JSON.stringify(t).slice(0, 300));
  t = tool("brain_timeline", { where: { links: "ada-king", score: { gte: 400 } }, show: "fields" });
  check("with other filters, and their fields in the same call", JSON.stringify(t.notes.map((n) => [n.slug, n.fields?.score]).sort()) === '[["exp-b",410],["exp-d",500]]', JSON.stringify(t).slice(0, 300));
  t = tool("brain_timeline", { where: { scor: 3 } });
  check("a filter on a field nobody carries is said, with the fields there are", /no field "scor"/.test(t.error ?? "") && /score/.test(t.error ?? ""), JSON.stringify(t));
  t = tool("brain_timeline", { by: "ran_on", since: "2025-03", until: "2025-03", show: "text" });
  check("asked with their text: each note comes with its text, its fields and its links, in the same call", t.notes.length === 3 && t.notes.every((n) => /with \[\[ada-king\]\]/.test(n.body ?? "") && n.fields?.score !== undefined && n.links?.some((l) => l.slug === "ada-king" && l.title === "Ada King")), JSON.stringify(t).slice(0, 600));
  t = tool("brain_timeline", { by: "ran_on", show: "fields", limit: 2 });
  check("asked with their fields only: no text", t.notes.every((n) => n.fields?.ran_on && n.body === undefined), JSON.stringify(t).slice(0, 400));
  t = tool("brain_timeline", { by: "date_evenement", since: "2025-03", until: "2025-03" }, fr);
  check("the same in the French brain, by its own field", t.total === 2 && JSON.stringify(t.notes.map((n) => n.slug)) === '["conf-nantes","conf-lyon"]' && t.notes[0].status === "graine", JSON.stringify(t));
  t = tool("brain_timeline", { limit: 3 });
  check("without a date nor a filter it is the timeline of before: the most recent notes, with how many there are", t.by === "created" && t.notes.length === 3 && t.total === 38 && t.next === 3, JSON.stringify(t).slice(0, 300));

  // ---------------------------------------------------------------- C
  section("C. Several notes read at once, and a search that brings what it found");
  let many = tool("brain_get", { slugs: ["exp-a", "exp-b", "no-such-note", "ada-king"] });
  check("several notes in one call, in the order asked, and the ones that do not exist named", JSON.stringify(many.notes?.map((n) => n.slug)) === '["exp-a","exp-b","ada-king"]' && JSON.stringify(many.missing) === '["no-such-note"]' && many.notes[0].fields?.score === 120 && many.notes[2].backlinks?.length === 5, JSON.stringify(many).slice(0, 500));
  en("long-one", { body: Array.from({ length: 400 }, (_, i) => `Sentence number ${i} of a long note.`).join(" ") });
  en("long-two", { body: Array.from({ length: 400 }, (_, i) => `Phrase number ${i} of another long note.`).join(" ") });
  many = tool("brain_get", { slugs: ["long-one", "long-two"], budget: 3000 });
  check("a budget of characters is kept: each text is cut, and says what is left", JSON.stringify(many).length < 4200 && many.notes.every((n) => n.omitted?.body?.next > 0), `${JSON.stringify(many).length} ${JSON.stringify(many.notes?.map((n) => n.omitted))}`);
  check("more notes than a call gives are refused with the bound said", /at most/.test(tool("brain_get", { slugs: Array.from({ length: 60 }, (_, i) => `fill-${i}`) }).error ?? ""));
  let s = tool("brain_search", { query: "run", where: { passed: true }, type: "experiment", words: true });
  check("a search narrowed by a field: only the notes that pass", JSON.stringify(s.map((x) => x.slug).sort()) === '["exp-a","exp-b","exp-d"]', JSON.stringify(s));
  s = tool("brain_search", { query: "the run of an experiment", where: { ran_on: "2025-03" } });
  check("by words and meaning too: the filter is part of the question", s.length === 3 && s.every((x) => ["exp-a", "exp-b", "exp-c"].includes(x.slug)), JSON.stringify(s.map((x) => x.slug)));
  s = tool("brain_search", { query: "run", words: true, type: "experiment", show: "text", limit: 2 });
  check("a note asked by its exact title comes first, before those that only speak of it", tool("brain_search", { query: "ada king", limit: 3 })[0]?.slug === "ada-king" && tool("brain_search", { query: "Experiment B", limit: 3 })[0]?.slug === "exp-b");
  check("a search asked with the text: no second call to read what it found", s.length === 2 && s.every((x) => /Nothing here says when/.test(x.body ?? "") && x.fields?.ran_on && x.links?.[0]?.slug === "ada-king"), JSON.stringify(s).slice(0, 500));
  s = tool("brain_search", { query: "zzqx vvkw" });
  check("a result found by meaning alone says how close it is, for the AI to tell the least far from an answer", s.length > 0 && s.every((x) => JSON.stringify(x.found) === '["meaning"]' && typeof x.closeness === "number"), JSON.stringify(s).slice(0, 400));
  s = tool("brain_search", { where: { passed: true } });
  check("a search without a question is sent to the list", /brain_timeline/.test(s.error ?? ""), JSON.stringify(s));

  // ---------------------------------------------------------------- D
  section("D. A server that stays up no longer walks the vault at every call");
  // (build.mjs: macOS says what moved too late for the question that follows; the vault is never watched there.)
  const WATCHED = process.platform !== "darwin";
  const stay = (lines, o = {}) =>
    mod(
      `const { answer } = await import(${JSON.stringify(U("tool.mjs"))}); const b = await import(${JSON.stringify(U("build.mjs"))}); const fs = await import("node:fs");
       // An answer that says another program is building the index (the vectors of the note changed just
       // before, computed by a program of their own) is asked again, as the answer itself tells the AI to:
       // on a loaded computer that build outlasts the next question, and the check failed side by side.
       let again = 0;
       const ask = async (name, args) => { for (;;) { const r = await answer(name, args, { resident: true }); if (!r.ok) return { failed: r.error }; const w = r.result?.warning; if (w && String(w).includes("another program") && again < 200) { again++; await new Promise((res) => setTimeout(res, 300)); continue; } return w ? r.result.result : r.result; } };
       const wait = (ms) => new Promise((res) => setTimeout(res, ms)); const V = ${JSON.stringify(join(BRAIN, "vault"))};
       const out = {}; ${lines} out.again = again; console.log(JSON.stringify(out)); process.exit(0);`,
      o,
    ).value;
  let w = stay(`
    await ask("brain_stats", {}); const first = b.looks.walks;
    for (let i = 0; i < 5; i++) { await wait(1100); await ask("brain_search", { query: "filler", words: true }); }
    out.walks = b.looks.walks - first; out.watching = b.looks.watching;
    fs.writeFileSync(V + "/notes/new-one.md", "---\\ntype: note\\ntitle: \\"New one\\"\\ndomains: [biology]\\nstatus: seed\\nvisibility: internal\\ncreated: 2026-05-01\\nupdated: 2026-05-01\\nsource: \\"zone\\"\\n---\\n\\nquetzalcoatlus\\n");
    await wait(300); out.added = (await ask("brain_search", { query: "quetzalcoatlus", words: true })).map((x) => x.slug);
    fs.appendFileSync(V + "/notes/fill-3.md", "\\npterodactylus\\n");
    await wait(300); out.edited = (await ask("brain_search", { query: "pterodactylus", words: true })).map((x) => x.slug);
    fs.mkdirSync(V + "/notes/deeper", { recursive: true }); fs.renameSync(V + "/notes/new-one.md", V + "/notes/deeper/new-one.md");
    await wait(300); out.moved = (await ask("brain_get", { slug: "new-one" })).file;
    fs.appendFileSync(V + "/notes/deeper/new-one.md", "\\narchaeopteryx\\n");
    await wait(300); out.inNewFolder = (await ask("brain_search", { query: "archaeopteryx", words: true })).map((x) => x.slug);
    fs.rmSync(V + "/notes/deeper", { recursive: true });
    await wait(300); out.removed = (await ask("brain_search", { query: "quetzalcoatlus", words: true })).length;
  `);
  check(WATCHED ? "five calls a second apart: the vault is not walked again (it is watched)" : "five calls a second apart, on a Mac: the vault is walked at each one (it is never watched there)", w?.watching === WATCHED && w.walks === (WATCHED ? 0 : 5), JSON.stringify(w));
  check("a note added, a note edited in place: found at the next call", JSON.stringify(w?.added) === '["new-one"]' && JSON.stringify(w?.edited) === '["fill-3"]', JSON.stringify(w));
  check("a note moved into a new folder, then edited there, then its folder removed: all seen", w?.moved === "vault/notes/deeper/new-one.md" && JSON.stringify(w?.inNewFolder) === '["new-one"]' && w?.removed === 0, JSON.stringify(w));
  w = stay(
    `await ask("brain_stats", {}); const first = b.looks.walks;
     for (let i = 0; i < 3; i++) { await wait(1100); await ask("brain_search", { query: "filler", words: true }); }
     out.walks = b.looks.walks - first; out.watching = b.looks.watching;
     fs.appendFileSync(V + "/notes/fill-4.md", "\\nvelociraptor\\n"); await wait(1100);
     out.edited = (await ask("brain_search", { query: "velociraptor", words: true })).map((x) => x.slug);`,
    { env: { HVBRAIN_WATCH: "off" } },
  );
  check("where the vault cannot be watched (HVBRAIN_WATCH=off), it is walked as before, and an edit is still seen", w?.watching === false && w.walks === 3 && JSON.stringify(w?.edited) === '["fill-4"]', JSON.stringify(w));
  w = stay(`
    await ask("brain_stats", {});
    fs.appendFileSync(V + "/notes/fill-5.md", "\\ntriceratops\\n");
    out.atOnce = (await ask("brain_search", { query: "triceratops", words: true })).map((x) => x.slug);
  `);
  check("an edit made the instant before a call is seen by that call", JSON.stringify(w?.atOnce) === '["fill-5"]', JSON.stringify(w));
  w = stay(
    `await ask("brain_stats", {});
     fs.appendFileSync(V + "/notes/fill-8.md", "\\nankylosaurus\\n");
     out.atOnce = (await ask("brain_search", { query: "ankylosaurus", words: true })).map((x) => x.slug);
     await wait(50); const first = b.looks.walks;
     const five = await Promise.all([1, 2, 3, 4, 5].map(() => answer("brain_search", { query: "filler", words: true }, { resident: true })));
     out.five = five.every((r) => r.ok); out.walks = b.looks.walks - first;`,
    { env: { HVBRAIN_WATCH: "off" } },
  );
  check("the same where the vault is not watched", JSON.stringify(w?.atOnce) === '["fill-8"]', JSON.stringify(w));
  check("and five questions sent together there walk the vault once", w?.five === true && w.walks === 1, JSON.stringify(w));

  // A PROGRAM STARTED FOR ONE QUESTION, IN A BRAIN WITH NO KEY. With a key, each answer that leaves a vector
  // owed starts a program that computes it: it builds the index too, and it came between a note changed here
  // and the question that follows (seen on GitHub: it held the lock, or it had already read the note).
  {
    const QUIET = join(BASE, "quiet");
    cpSync(BRAIN, QUIET, { recursive: true, filter: (p) => p !== join(BRAIN, "index") });
    const o = { env: { HVBRAIN_DIR: QUIET, EMBEDDINGS_API_KEY: "" } };
    const change = (slug, word) => {
      const f = join(QUIET, "vault", "notes", `${slug}.md`);
      const was = readFileSync(f, "utf8");
      if (!was.includes("alpha")) throw new Error(`${slug} was already changed`);
      writeFileSync(f, was.replace("alpha", word), "utf8");
    };
    const once = (query) => lastJson(node("tool.mjs", ["brain_search"], { ...o, input: JSON.stringify({ query, words: true }) }).stdout);
    once("filler"); // its index is built
    // Another program holds the build (its lock, with a number a living program has): the answer says so.
    const LOCK = join(QUIET, "index", "brain.sqlite.build.lock");
    writeFileSync(LOCK, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }), "utf8");
    change("fill-7", "diplodocus");
    const held = once("diplodocus");
    rmSync(LOCK, { force: true });
    const free = once("diplodocus");
    check("while another program builds the index, an answer that may miss a note just written says so; then the note is found, without a word", /being brought up to date/.test(held?.result?.warning ?? "") && Array.isArray(held.result.result) && Array.isArray(free?.result) && free.result[0]?.slug === "fill-7", JSON.stringify({ held, free }).slice(0, 600));
    change("fill-6", "stegosaurus");
    const looked = once("stegosaurus");
    check("a program that answers one question and leaves still looks at the vault itself", Array.isArray(looked?.result) && JSON.stringify(looked.result.map((x) => x.slug)) === '["fill-6"]', JSON.stringify(looked));
  }

  // ---------------------------------------------------------------- F
  section("F. Several questions at once, a server ready before the first one");
  {
    // An API that takes its time (a real one takes a few hundred milliseconds a question). Here it takes
    // far longer than a search takes to reach it, even on a loaded computer: with 600 ms, side by side
    // with other pieces, the third search reached the API after the first had its answer.
    // Nothing is left to compute before: a vector owed is asked for by a program of its own, and that call of
    // one text was counted as a fourth question (seen on GitHub).
    let owed = true;
    for (const until = Date.now() + 60_000; owed && Date.now() < until; ) {
      node("build.mjs", ["--quiet"]);
      owed = mod(`const b = await import(${JSON.stringify(U("build.mjs"))}); const db = b.openDb({ readonly: true }); console.log(JSON.stringify({ owed: b.vectorsOwed(db) || b.isStale(db) })); db.close();`).value?.owed !== false;
    }
    check("(nothing is left to compute before the count)", !owed);
    const slow = spawn("node", [join(HERE, "..", "perf", "embedder.mjs"), "", "--delay", "2500"], { windowsHide: true });
    const slowPort = await new Promise((res) => slow.stdout.once("data", (d) => res(Number(String(d).trim()))));
    try {
      const p = stay(
        `await ask("brain_stats", {});
         const raw = (name, args) => answer(name, args, { resident: true });
         const all = await Promise.all([raw("brain_search", { query: "membrane kinase one" }), raw("brain_search", { query: "filler", words: true }), raw("brain_search", { query: "membrane kinase two" }), raw("brain_get", { slug: "ada-king" }), raw("brain_search", { query: "membrane kinase three" })]);
         out.ok = all.every((r) => r.ok); out.by = all.map((r) => r.how?.by ?? null); out.title = all[3].result?.title;
         out.together = (await (await fetch("http://127.0.0.1:${slowPort}/count")).json()).together;`,
        { env: { EMBEDDINGS_BASE_URL: `http://127.0.0.1:${slowPort}/v1` } },
      );
      check("three searches by meaning sent at once wait for the API together, not one after the other", p?.ok === true && p.together === 3, JSON.stringify(p));
      check("each answer says how its own search went, and a note read meanwhile is the right one", JSON.stringify(p?.by) === '["both","words","both",null,"both"]' && p?.title === "Ada King", JSON.stringify(p));
    } finally {
      slow.kill();
    }

    let w2 = stay(`
      const t = await import(${JSON.stringify(U("tool.mjs"))});
      await t.warmUp(); out.afterWarm = b.looks.walks; out.watching = b.looks.watching;
      await ask("brain_search", { query: "filler", words: true }); out.afterCall = b.looks.walks;
    `);
    check(`warmed as it starts, a server has looked at the vault once, and its first question ${WATCHED ? "does not look again" : "looks again, on a Mac"}`, w2?.afterWarm === 1 && w2.afterCall === (WATCHED ? 1 : 2) && w2.watching === WATCHED, JSON.stringify(w2));

    // A vault that holds the key and takes its time to give it (a real one takes seconds).
    const HV = join(BASE, "hv-plugin");
    const LOG = join(BASE, "vault-runs.log");
    mkdirSync(join(HV, "scripts", "vault"), { recursive: true });
    mkdirSync(join(HOME, ".claude", "plugins"), { recursive: true });
    writeFileSync(join(HV, "scripts", "vault", "vault.mjs"), `import { appendFileSync } from "node:fs";\nappendFileSync(${JSON.stringify(LOG)}, "start " + Date.now() + "\\n");\nsetTimeout(() => { appendFileSync(${JSON.stringify(LOG)}, "end " + Date.now() + "\\n"); console.log("key-from-the-vault"); }, 2500);\n`, "utf8");
    writeFileSync(join(HOME, ".claude", "plugins", "installed_plugins.json"), JSON.stringify({ version: 2, plugins: { "hypervibe@a-market": [{ installPath: HV }] } }), "utf8");
    const runs = () => {
      try {
        return readFileSync(LOG, "utf8").trim().split("\n").filter(Boolean).map((l) => ({ what: l.split(" ")[0], at: Number(l.split(" ")[1]) }));
      } catch {
        return [];
      }
    };
    /** A real MCP server, spoken to as an assistant does. */
    const server = (more = {}) => {
      const child = spawn("node", [join(SCRIPTS, "mcp.mjs")], { windowsHide: true, env: { ...env, HVBRAIN_VAULT: "", EMBEDDINGS_API_KEY: "", OPENAI_API_KEY: "", ...more }, stdio: ["pipe", "pipe", "ignore"] });
      const waitingFor = new Map();
      let id = 0;
      let buffer = "";
      child.stdout.on("data", (d) => {
        buffer += d;
        let nl;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, nl);
          buffer = buffer.slice(nl + 1);
          try {
            const msg = JSON.parse(line);
            waitingFor.get(msg.id)?.({ msg, at: Date.now() });
          } catch {
            // not a message
          }
        }
      });
      const request = (method, params = {}) => new Promise((res) => (waitingFor.set(++id, res), child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n")));
      const call = async (name, args) => {
        const r = await request("tools/call", { name, arguments: args });
        let result = null;
        try {
          result = JSON.parse(r.msg.result?.content?.[0]?.text ?? "null");
        } catch {
          result = r.msg.result?.content?.[0]?.text;
        }
        return { result, at: r.at };
      };
      return { request, call, stop: () => child.kill() };
    };
    const pause = (ms) => new Promise((res) => setTimeout(res, ms));
    const until = async (cond, ms = 15_000) => {
      for (const t0 = Date.now(); Date.now() - t0 < ms; await pause(100)) if (cond()) return true;
      return false;
    };

    rmSync(LOG, { force: true });
    let s = server();
    try {
      await s.request("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "claude-code", version: "zone" } });
      const asked = await until(() => runs().some((r) => r.what === "start"));
      check("as it starts, the server asks the vault for the key of the search by meaning, before any question", asked, JSON.stringify(runs()));
      // While the vault is still answering: a note is read without waiting for it, and a search by meaning waits for that one read.
      const [got, found] = await Promise.all([s.call("brain_get", { slug: "ada-king" }), s.call("brain_search", { query: "membrane kinase signalling", limit: 3 })]);
      const end = runs().find((r) => r.what === "end")?.at ?? 0;
      check("meanwhile the server still answers: a note is read before the vault has given the key", got.result?.title === "Ada King" && end > 0 && got.at < end, JSON.stringify({ got: got.at, end }));
      check("a search by meaning sent meanwhile waits for that one reading of the vault, and is by meaning", Array.isArray(found.result) && found.result.some((x) => (x.found ?? []).includes("meaning")) && runs().filter((r) => r.what === "start").length === 1, JSON.stringify({ found: found.result, runs: runs() }).slice(0, 600));
      await s.call("brain_search", { query: "another question on receptors", limit: 3 });
      check("and the vault is not asked again by the questions that follow", runs().filter((r) => r.what === "start").length === 1, JSON.stringify(runs()));
    } finally {
      s.stop();
    }

    rmSync(LOG, { force: true });
    s = server({ HVBRAIN_WARM: "off" });
    try {
      await s.request("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "claude-code", version: "zone" } });
      await pause(1500);
      const quiet = runs().length === 0;
      const r = await s.call("brain_search", { query: "membrane kinase signalling", limit: 3 });
      check("with HVBRAIN_WARM=off nothing is asked before the first question, which still finds the key", quiet && Array.isArray(r.result) && r.result.some((x) => (x.found ?? []).includes("meaning")) && runs().filter((x) => x.what === "start").length === 1, JSON.stringify({ quiet, runs: runs() }));
    } finally {
      s.stop();
    }
    writeFileSync(join(HOME, ".claude", "plugins", "installed_plugins.json"), JSON.stringify({ version: 2, plugins: {} }), "utf8");

    // brain.json read once for one state of the file, and read again when it changes.
    const c = mod(`const l = await import(${JSON.stringify(U("lib.mjs"))}); const fs = await import("node:fs"); const f = ${JSON.stringify(join(BRAIN, "brain.json"))};
      const before = fs.readFileSync(f, "utf8"); const old = new Date(Date.now() - 60_000); fs.utimesSync(f, old, old);
      const a = l.config(); a.name = "changed in memory"; const b2 = l.config();
      let reads = 0; const t0 = performance.now(); for (let i = 0; i < 2000; i++) { l.config(); reads++; } const ms = performance.now() - t0;
      const j = JSON.parse(before); j.name = "Renamed"; fs.writeFileSync(f, JSON.stringify(j));
      const after = l.config().name; fs.writeFileSync(f, before);
      console.log(JSON.stringify({ kept: b2.name !== "changed in memory", after, back: l.config().name === JSON.parse(before).name, each: ms / reads }));`).value;
    check("the brain's settings are given whole each time (what a caller changes in its copy stays there), and read again as soon as the file changes", c?.kept === true && c.after === "Renamed" && c.back === true, JSON.stringify(c));
  }

  // ---------------------------------------------------------------- E
  section("E. What the AI is told");
  const told = mod(`const m = await import(${JSON.stringify(U("tools.mjs"))}); const s = (await import(${JSON.stringify(U("summary.mjs"))})).summary; const b = await import(${JSON.stringify(U("build.mjs"))}); const db = b.openDb({ readonly: true });
    console.log(JSON.stringify({ size: JSON.stringify(m.LOCAL_TOOLS).length, shared: JSON.stringify(m.TOOLS).length, instructions: m.instructionsFor("Zoe", "", { local: true }), summary: s(db), timeline: m.LOCAL_TOOLS.find((x) => x.name === "brain_timeline"), get: m.LOCAL_TOOLS.find((x) => x.name === "brain_get"), search: m.LOCAL_TOOLS.find((x) => x.name === "brain_search") }));`).value;
  check("the table of contents names the fields each type carries, with the dates first", /experiment: ran_on \(date\)/.test(told?.summary ?? ""), told?.summary);
  check("the instructions say which tool for which question: the closest notes, every note that passes, several notes at once", /brain_timeline/.test(told?.instructions ?? "") && /every/i.test(told.instructions) && /slugs/.test(told.instructions), told?.instructions);
  check("the tools say the new arguments", Boolean(told?.timeline?.inputSchema?.properties?.by && told.timeline.inputSchema.properties.where && told.get?.inputSchema?.properties?.slugs && told.search?.inputSchema?.properties?.where && told.search.inputSchema.properties.show));
  check("what every connection pays stays bounded: the tools of this computer under 6,600 characters, those shared with the cloud copy (which lists every note that passes too) under 5,900", told?.size < 6600 && told?.shared < 5900, `${told?.size} ${told?.shared}`);

  // ---------------------------------------------------------------- G
  section("G. The field that dates the activity around a note is the brain's to name");
  {
    // A hub cited by four experiments that ran more than ten years ago. The build read the day
    // of a note from three names written in its code: a brain that says it otherwise was not heard.
    en("old-hub", { body: "A hub of old experiments." });
    for (let i = 0; i < 4; i++) en(`old-exp-${i}`, { type: "experiment", folder: "experiments", title: `Old experiment ${i}`, extra: [`ran_on: 2014-05-0${i + 1}`], body: "See [[old-hub]]." });
    const reach = () =>
      mod(`const m = await import(${JSON.stringify(U("build.mjs"))}); await m.buildIndex({ quiet: true, full: true, vectors: false }); const db = m.openDb({ readonly: true });
        console.log(JSON.stringify(db.prepare("SELECT connections c FROM weight WHERE slug = 'old-hub'").get() ?? null)); db.close();`).value?.c;
    const cfgFile = join(BRAIN, "brain.json");
    const cfgBefore = readFileSync(cfgFile, "utf8");
    const named = mod(`const m = await import(${JSON.stringify(U("lib.mjs"))}); console.log(JSON.stringify(m.config().activityDate));`).value;
    const whole = reach();
    writeFileSync(cfgFile, `${JSON.stringify({ ...JSON.parse(cfgBefore), activityDate: "ran_on" }, null, 2)}\n`, "utf8");
    const faded = reach();
    const one = mod(`const m = await import(${JSON.stringify(U("lib.mjs"))}); console.log(JSON.stringify(m.config().activityDate));`).value;
    writeFileSync(cfgFile, cfgBefore, "utf8");
    check("a brain that names no field keeps the three names of before", JSON.stringify(named) === '["event_date","date_evenement","date"]', JSON.stringify(named));
    check("brain.json names the field that dates a note (activityDate), one name or several", JSON.stringify(one) === '["ran_on"]', JSON.stringify(one));
    check("and the weights then read it: a hub whose activity is ten years old reaches less far", whole > 0 && faded > 0 && faded < whole, `${whole} then ${faded}`);
  }
} catch (e) {
  check(`the checks ran to their end: ${e?.stack ?? e}`, false);
} finally {
  fake.kill();
  if (!process.argv.includes("--keep")) {
    for (let tries = 0; tries < 5; tries++) {
      try {
        rmSync(BASE, { recursive: true, force: true });
        break;
      } catch {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300);
      }
    }
  }
}

console.log(`\n${total - failures} ok, ${failures} FAIL (${total} checks)\n`);
process.exit(failures ? 1 : 0);
