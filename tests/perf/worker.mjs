#!/usr/bin/env node
// tests/perf/worker.mjs - What the bench runs INSIDE one brain: a program of
// its own for each brain, because the plugin's modules know their brain from
// the moment they are loaded (HVBRAIN_HOME, HVBRAIN_DIR, set by bench.mjs).
//
//   node tests/perf/worker.mjs catalogue <entries.json>     lays the catalogue's entries
//   node tests/perf/worker.mjs build [--text]               builds the index, timed
//   node tests/perf/worker.mjs measure <truth.json> [reps]  each step of the engine, timed apart
//   node tests/perf/worker.mjs play <truth.json> <path>     every question, by one path (baseline, next), in this process
//
// One JSON object on its last line of output.

import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";

const [command, ...rest] = process.argv.slice(2);
// PERF_SCRIPTS: another copy of the plugin's scripts to measure (bench.mjs --scripts).
const S = (name) => (process.env.PERF_SCRIPTS ? pathToFileURL(join(process.env.PERF_SCRIPTS, name)).href : new URL(`../../scripts/${name}`, import.meta.url).href);
const out = (o) => console.log(JSON.stringify(o));

/** Median, high percentile, extremes: milliseconds, rounded to a hundredth. */
export function summary(xs) {
  const s = [...xs].sort((a, b) => a - b);
  const at = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  const r = (x) => Math.round(x * 100) / 100;
  return { n: s.length, median: r(at(0.5)), p95: r(at(0.95)), min: r(s[0]), max: r(s.at(-1)) };
}
async function timed(fn, reps) {
  const xs = [];
  for (let i = 0; i < reps; i++) {
    const t = performance.now();
    await fn(i);
    xs.push(performance.now() - t);
  }
  return summary(xs);
}

if (command === "catalogue") {
  const { upsertEntries } = await import(S("catalogue.mjs"));
  const { config } = await import(S("lib.mjs"));
  const r = upsertEntries("posts", JSON.parse(readFileSync(rest[0], "utf8")), config(), { replace: true });
  out({ ok: true, ...r });
} else if (command === "build") {
  const { buildIndex } = await import(S("build.mjs"));
  const t = performance.now();
  const r = await buildIndex({ quiet: true, vectors: !rest.includes("--text") });
  out({ ok: r.ok, ms: Math.round(performance.now() - t), notes: r.fiches, vectors: r.vectors, catalogue: r.catalogue, errors: r.errors.slice(0, 3), warnings: r.warnings.slice(0, 3) });
} else if (command === "measure") {
  const truth = JSON.parse(readFileSync(rest[0], "utf8"));
  const reps = Number(rest[1]) || 15;
  const lib = await import(S("lib.mjs"));
  const build = await import(S("build.mjs"));
  const engine = await import(S("engine.mjs"));
  const tool = await import(S("tool.mjs"));
  const cat = await import(S("catalogue.mjs"));
  const m = {};
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // What each call pays before it answers anything.
  m.config = await timed(() => lib.config(), reps * 4);
  m.vaultLook = await timed(() => build.vaultStamp(), reps);
  m.catalogueLook = await timed(() => cat.catalogueStamp(), reps);
  m.openReadWrite = await timed(() => build.openDb().close(), reps);
  m.openReadOnly = await timed(() => build.openDb({ readonly: true }).close(), reps);
  m.fresh = await timed(async () => (await engine.freshDb({ vectors: false })).db.close(), reps);
  // The server that stays up: it watches the vault (on a Mac, it looks at each call). Calls one after the other, then a second apart.
  m.freshResidentBurst = await timed(async () => (await engine.freshDb({ vectors: false, resident: true })).db.close(), reps);
  const spaced = [];
  for (let i = 0; i < 3; i++) {
    await sleep(1100);
    const t = performance.now();
    (await engine.freshDb({ vectors: false, resident: true })).db.close();
    spaced.push(performance.now() - t);
  }
  m.freshResidentSpaced = summary(spaced);

  // The engine itself, on an index already open.
  const { db } = await engine.freshDb({ vectors: false });
  const hasVectors = db.prepare("SELECT COUNT(*) n FROM vec").get().n > 0;
  const E = truth.eventsMonth;
  const typeArg = E ? { type: E.type } : {};
  m.searchWords = await timed(() => engine.search(db, truth.person.query, { by: "words" }), reps);
  m.searchWordsFiltered = await timed(() => engine.search(db, truth.exact.query, { by: "words", ...typeArg, domain: undefined }), reps);
  if (hasVectors) {
    const first = performance.now();
    await engine.search(db, truth.concept.query, {});
    m.searchBothFirst = summary([performance.now() - first]); // the vectors are read into memory here
    m.searchBothCached = await timed(() => engine.search(db, truth.concept.query, {}), reps);
    m.searchBothNewQuestion = await timed((i) => engine.search(db, `${truth.concept.query} ${i} ${Math.random()}`, {}), Math.min(reps, 8));
    m.searchMeaning = await timed(() => engine.search(db, truth.concept.query, { by: "meaning" }), reps);
    if (E) m.searchBothFiltered = await timed(() => engine.search(db, truth.concept.query, typeArg), reps);
  }
  const some = db.prepare("SELECT slug FROM fiche ORDER BY slug LIMIT 10").all().map((r) => r.slug);
  m.get = await timed((i) => engine.get(db, some[i % some.length], { full: false, maxLinks: 20 }), reps);
  m.getTen = await timed(() => some.map((s) => engine.get(db, s, { full: false, maxLinks: 20 })), reps);
  m.nextSteps = await timed(() => engine.nextSteps(db, truth.relations.hub), reps);
  m.neighbors = await timed(() => engine.neighbors(db, truth.relations.hub, { maxLinks: 20 }), reps);
  m.timeline = await timed(() => engine.timeline(db, { since: "2025-03-01", until: "2025-03-31" }), reps);
  m.timeline200 = await timed(() => engine.timeline(db, { limit: 200 }), reps);
  m.stats = await timed(() => engine.stats(db), reps);
  const big = engine.timeline(db, { limit: 200 });
  m.serialise200 = await timed(() => JSON.stringify(big), reps);
  db.close();

  // A whole call, as the server makes it (the look, the index, the answer, the journal).
  const A = (name, args) => tool.answer(name, args, { who: { client: "bench", conv: "bench" }, resident: true });
  m.callSearchWords = await timed(() => A("brain_search", { query: truth.person.query, words: true }), reps);
  if (hasVectors) m.callSearchBoth = await timed(() => A("brain_search", { query: truth.concept.query }), reps);
  m.callGet = await timed((i) => A("brain_get", { slug: some[i % some.length] }), reps);
  m.callGetHub = await timed(() => A("brain_get", { slug: truth.relations.hub }), reps);
  m.callTimeline = await timed(() => A("brain_timeline", { since: "2025-03-01", until: "2025-03-31" }), reps);
  m.callStats = await timed(() => A("brain_stats", {}), reps);

  const mem = process.memoryUsage();
  const cpu = process.cpuUsage();
  out({ ok: true, reps, hasVectors, phases: m, memoryMb: Math.round(mem.rss / 1048576), heapMb: Math.round(mem.heapUsed / 1048576), cpuMs: Math.round((cpu.user + cpu.system) / 1000) });
} else if (command === "play") {
  const truth = JSON.parse(readFileSync(rest[0], "utf8"));
  const tool = await import(S("tool.mjs"));
  const { ROOT } = await import(S("lib.mjs"));
  const sc = await import("./scenarios.mjs");
  const path = rest[1] === "next" ? sc.NEXT : sc.BASELINE;
  if (!path) throw new Error(`no path "${rest[1]}"`);
  const rawCall = async (name, args) => {
    const t = performance.now();
    const r = await tool.answer(name, args, { who: { client: "bench", conv: "bench" }, resident: true });
    const ms = performance.now() - t;
    const result = r.ok ? (r.result?.warning ? r.result.result : r.result) : { error: r.error };
    return { result, chars: JSON.stringify(r.ok ? r.result : r.error).length, ms };
  };
  // The note changed a moment ago: a word is added to its file just before its question.
  const before = {
    fresh: async (t) => {
      // A word no note holds yet, whatever was played here before.
      t.fresh = { ...t.fresh, token: `${t.fresh.token}${Date.now().toString(36)}` };
      const row = (await import(S("build.mjs"))).openDb({ readonly: true });
      const rel = row.prepare("SELECT rel FROM fiche WHERE slug = ?").get(truth.fresh.slug)?.rel;
      row.close();
      appendFileSync(join(ROOT, rel), `\n${t.fresh.token}\n`, "utf8");
    },
  };
  out({ ok: true, path: rest[1] ?? "baseline", questions: await sc.play(path, rawCall, truth, { before }) });
} else {
  console.error("usage: worker.mjs catalogue <entries.json> | build [--text] | measure <truth.json> [reps] | play <truth.json> <baseline|next>");
  process.exitCode = 2;
}
