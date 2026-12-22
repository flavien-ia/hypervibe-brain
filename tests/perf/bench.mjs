#!/usr/bin/env node
// tests/perf/bench.mjs - The performance bench of the brain: how long an
// assistant waits for a whole and right answer, and what that answer costs.
//
//   node tests/perf/bench.mjs                              three brains of 1,000 notes (one per ontology)
//   node tests/perf/bench.mjs --sizes 100,1000,10000       other sizes (100000 is long: the text alone is built)
//   node tests/perf/bench.mjs --profiles lab-en            one ontology (brains.mjs: speaker-fr, lab-en, plain-en)
//   node tests/perf/bench.mjs --no-vectors                 brains without search by meaning
//   node tests/perf/bench.mjs --catalogue 2000 --graph dense
//   node tests/perf/bench.mjs --delay 300                  what a question's vector costs at a real API, in milliseconds
//   node tests/perf/bench.mjs --reps 15 --out <file.json> --label <name> --fresh --quick
//   node tests/perf/bench.mjs --compare <before.json> <after.json>     two runs, side by side
//
// WHAT IT MEASURES, each apart:
//   - the engine, step by step, in one program that stays up (worker.mjs measure): the look at
//     the vault, the index opened, each kind of search, a note read, ten notes read...
//   - every question of scenarios.mjs, by the path an assistant takes: how many calls, how many
//     milliseconds, how many characters to read, and what was found against what was planted;
//   - the same through a REAL MCP server spoken to over its protocol (mcp.mjs): its start, its
//     handshake, what the protocol adds to each call, the queue when several calls come at once,
//     several servers on one brain;
//   - a call in a program started for it (tool.mjs), the first call after a note changed.
//
// WHAT IT NEVER TOUCHES: the person's brain, their home, any network beyond this computer, any
// paid API. Every brain is made of syllables (brains.mjs) under the system's temporary folder,
// with a home of its own; the embeddings come from embedder.mjs. A brain already made with the
// same options is used again (--fresh makes it anew).
//
// What it prints: a table for a person. What it writes (--out): everything, as JSON.

import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { PROFILES, makeBrain, writeNotes } from "./brains.mjs";
import { BASELINE, NEXT, QUESTIONS, SAID, play } from "./scenarios.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const GENERATOR = 2; // raised when brains.mjs writes another brain for the same options

const argv = process.argv.slice(2);
const opt = (name, fallback = null) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] !== undefined && !argv[i + 1].startsWith("--") ? argv[i + 1] : fallback;
};
const flag = (name) => argv.includes(`--${name}`);
// --scripts <folder>: the scripts of another copy of the plugin (the version before, to compare on the same brains).
const SCRIPTS = opt("scripts") ? resolve(opt("scripts")) : join(HERE, "..", "..", "scripts");
const round = (x, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
const summary = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const at = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return { n: s.length, median: round(at(0.5), 2), p95: round(at(0.95), 2), min: round(s[0], 2), max: round(s.at(-1), 2) };
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------ one brain, on disk
function envOf(base, { vectors, port }) {
  return {
    ...process.env,
    HVBRAIN_HOME: join(base, "home"), HVBRAIN_DIR: join(base, "brain"), ...(opt("scripts") ? { PERF_SCRIPTS: SCRIPTS } : {}),
    HVBRAIN_VAULT: "off", HVBRAIN_WHO: "", HVBRAIN_RULES_BLOCK: "off", HVBRAIN_ACCESS: "off", HVBRAIN_NO_WINDOW: "1", HVBRAIN_NO_OPEN: "1", HVBRAIN_CLAUDE: "no-claude-for-the-bench",
    BRAIN_LIVE_PORT: "1", OPENAI_API_KEY: "", CLAUDE_CODE_OAUTH_TOKEN: "",
    HVBRAIN_MEANING: vectors ? "on" : "", EMBEDDINGS_API_KEY: vectors ? "bench" : "", EMBEDDINGS_BASE_URL: `http://127.0.0.1:${port}/v1`,
  };
}
const lastJson = (text) => {
  const lines = String(text).trim().split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    try {
      return JSON.parse(lines[i]);
    } catch {
      // not that line
    }
  }
  return null;
};
function node(file, args, env, input = "") {
  const t = performance.now();
  const r = spawnSync(process.execPath, [file, ...args], { env, input, encoding: "utf8", windowsHide: true, maxBuffer: 64 * 1024 * 1024, timeout: 60 * 60_000 });
  return { ok: r.status === 0, ms: performance.now() - t, json: lastJson(r.stdout), out: r.stdout, err: String(r.stderr ?? "").split("\n").filter((l) => l.trim() && !/ExperimentalWarning|trace-warnings/.test(l)).join("\n") };
}

async function startEmbedder(conceptsFile, delay) {
  const child = spawn(process.execPath, [join(HERE, "embedder.mjs"), conceptsFile, "--delay", String(delay)], { windowsHide: true, stdio: ["ignore", "pipe", "inherit"] });
  const port = await new Promise((res) => child.stdout.once("data", (d) => res(Number(String(d).trim()))));
  return { port, stop: () => child.kill(), count: async () => (await fetch(`http://127.0.0.1:${port}/count`)).json() };
}

/** Makes the brain (or finds it made), and gives what the measures need. */
async function prepare(o, say) {
  const id = `${o.profile}-${o.size}-${o.graph}-c${o.catalogue}-${o.vectors ? "vec" : "novec"}`;
  const base = join(o.root, id);
  const brainDir = join(base, "brain");
  const made = { generator: GENERATOR, profile: o.profile, size: o.size, graph: o.graph, catalogue: o.catalogue, vectors: o.vectors, seed: o.seed };
  let kept = null;
  try {
    kept = JSON.parse(readFileSync(join(base, "perf.json"), "utf8"));
  } catch {
    kept = null;
  }
  const reuse = !o.fresh && kept && JSON.stringify(kept.made) === JSON.stringify(made);
  const brain = makeBrain(o);
  const files = { concepts: join(base, "concepts.json"), truth: join(base, "truth.json"), entries: join(base, "entries.json") };
  let build = kept?.build ?? null;
  if (!reuse) {
    rmSync(base, { recursive: true, force: true });
    mkdirSync(join(base, "home"), { recursive: true });
    writeFileSync(files.concepts, JSON.stringify(brain.concepts));
    writeFileSync(files.truth, JSON.stringify(brain.truth));
    writeFileSync(files.entries, JSON.stringify(brain.entries));
  }
  const embedder = await startEmbedder(files.concepts, o.delay);
  const env = envOf(base, { vectors: o.vectors, port: embedder.port });
  try {
   if (!reuse) {
    say(`  making ${id}...`);
    const types = Object.entries(brain.P.types).map(([t, f]) => `${t}:${f}`).join(",");
    const init = node(join(SCRIPTS, "init.mjs"), ["--dir", brainDir, "--name", "Bench", "--domains", brain.P.domains.join(","), "--lang", brain.P.lang, "--types", types, "--switch", "--no-git"], env);
    if (!init.ok) throw new Error(`the brain could not be created: ${init.out}${init.err}`);
    writeNotes(brain, brainDir);
    if (brain.entries.length) {
      const c = node(join(HERE, "worker.mjs"), ["catalogue", files.entries], env);
      if (!c.ok) throw new Error(`the catalogue could not be laid: ${c.out}${c.err}`);
    }
    // The first build: every note read, written into the index, its vector asked.
    const b = node(join(HERE, "worker.mjs"), ["build", ...(o.vectors ? [] : ["--text"])], env);
    if (!b.json?.ok) throw new Error(`the index could not be built: ${b.out}${b.err}`.slice(0, 1500));
    build = { ms: b.json.ms, notes: b.json.notes, vectors: b.json.vectors, warnings: b.json.warnings?.length ?? 0 };
    writeFileSync(join(base, "perf.json"), JSON.stringify({ made, build }));
   } else {
    // A brain kept from a run before: its index is brought to the form of the scripts being measured
    // (another copy of the plugin may have written it last), so that no measure pays for it.
    const b = node(join(HERE, "worker.mjs"), ["build", ...(o.vectors ? [] : ["--text"])], env);
    if (!b.json?.ok) throw new Error(`the index could not be brought up to date: ${b.out}${b.err}`.slice(0, 1500));
   }
  } catch (e) {
    embedder.stop();
    throw e;
  }
  return { id, base, brainDir, env, embedder, truth: brain.truth, files, build, notes: brain.notes.length, reused: reuse };
}

// ------------------------------------------------------------ a real MCP server
class Mcp {
  constructor(env) {
    this.started = performance.now();
    this.child = spawn(process.execPath, [join(SCRIPTS, "mcp.mjs")], { env, windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
    this.waiting = new Map();
    this.id = 0;
    createInterface({ input: this.child.stdout, crlfDelay: Infinity }).on("line", (line) => {
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        return;
      }
      const w = this.waiting.get(msg.id);
      if (!w) return;
      this.waiting.delete(msg.id);
      w({ msg, chars: line.length });
    });
  }
  request(method, params = {}) {
    const id = ++this.id;
    const t = performance.now();
    return new Promise((res) => {
      this.waiting.set(id, (x) => res({ ...x, ms: performance.now() - t }));
      this.child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    });
  }
  async open() {
    const r = await this.request("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "claude-code", version: "bench" } });
    this.startMs = performance.now() - this.started;
    this.instructions = String(r.msg.result?.instructions ?? "").length;
    const tools = await this.request("tools/list");
    this.tools = (tools.msg.result?.tools ?? []).map((t) => t.name);
    this.toolsChars = JSON.stringify(tools.msg.result?.tools ?? []).length;
    return this;
  }
  /** One tool call: what the tool answered (parsed), what the client waited, how much it has to read. */
  async call(name, args) {
    const r = await this.request("tools/call", { name, arguments: args });
    const text = r.msg.result?.content?.[0]?.text ?? "";
    let result = null;
    try {
      result = JSON.parse(text);
    } catch {
      result = { error: text };
    }
    return { result: result?.warning && result.result !== undefined ? result.result : result, chars: text.length, clientMs: r.ms };
  }
  close() {
    this.child.stdin.end();
    this.child.kill();
  }
}
const usageLines = (env) => {
  try {
    return readFileSync(join(env.HVBRAIN_HOME, ".hypervibe-brain", "usage.jsonl"), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
  } catch {
    return [];
  }
};

async function throughMcp(b, o, paths) {
  const out = {};
  const mcp = await new Mcp(b.env).open();
  out.start = { ms: round(mcp.startMs), instructionsChars: mcp.instructions, toolsChars: mcp.toolsChars, fixedTokens: Math.round((mcp.instructions + mcp.toolsChars) / 3.5), tools: mcp.tools };
  // What the protocol adds to a call: the same small call, timed by the client and by the server.
  await mcp.call("brain_stats", {});
  const before = usageLines(b.env).length;
  const client = [];
  for (let i = 0; i < o.reps; i++) client.push((await mcp.call("brain_stats", {})).clientMs);
  await sleep(50);
  const server = usageLines(b.env).slice(before).filter((l) => l.tool === "brain_stats").map((l) => l.ms);
  out.transport = { client: summary(client), server: summary(server.length ? server : [0]), added: round(summary(client).median - summary(server.length ? server : [0]).median, 2) };
  // Calls two seconds apart: each one looks at the vault again.
  const spaced = [];
  for (let i = 0; i < 3; i++) {
    await sleep(1200);
    spaced.push((await mcp.call("brain_search", { query: b.truth.person.query, words: true })).clientMs);
  }
  out.spacedSearch = summary(spaced);
  // Five calls sent at once: the server answers them one after the other.
  const t0 = performance.now();
  const burst = await Promise.all(Array.from({ length: 5 }, () => mcp.call("brain_search", { query: b.truth.person.query, words: true })));
  out.burstOfFive = { total: round(performance.now() - t0), each: summary(burst.map((x) => x.clientMs)) };
  // The questions, by each path, through the protocol.
  for (const [name, path] of Object.entries(paths)) {
    // (The path before changed a note, and a build of its vectors may still run behind its answer:
    // it is left to finish, so that each path starts from a settled index.)
    node(join(HERE, "worker.mjs"), ["build", ...(o.vectors ? [] : ["--text"])], b.env);
    const rawCall = async (tool, args) => {
      const r = await mcp.call(tool, args);
      return { result: r.result, chars: r.chars };
    };
    const beforeQ = {
      fresh: async (t) => {
        t.fresh = { ...t.fresh, token: `${t.fresh.token}${Date.now().toString(36)}` };
        const n = await mcp.call("brain_get", { slug: t.fresh.slug });
        // More than a second after the last call: what a person's edit looks like to the server.
        await sleep(1100);
        if (n.result?.file) appendFileSync(join(b.brainDir, n.result.file), `\n${t.fresh.token}\n`, "utf8");
      },
    };
    out[name] = await play(path, rawCall, structuredClone(b.truth), { before: beforeQ });
  }
  mcp.close();
  // Three servers on the same brain (three conversations), each asking at the same moment.
  const three = await Promise.all([0, 1, 2].map(() => new Mcp(b.env).open()));
  const each = [];
  for (let i = 0; i < 4; i++) each.push(...(await Promise.all(three.map((m) => m.call("brain_search", { query: b.truth.person.query, words: true })))).map((x) => x.clientMs));
  out.threeServers = summary(each);
  for (const m of three) m.close();
  return out;
}

// ------------------------------------------------------------ a whole brain measured
async function measure(o, say) {
  const b = await prepare(o, say);
  const paths = { baseline: BASELINE, ...(NEXT ? { next: NEXT } : {}) };
  const res = { id: b.id, options: { profile: o.profile, size: o.size, graph: o.graph, catalogue: o.catalogue, vectors: o.vectors, delay: o.delay }, notes: b.notes, build: b.build, reused: b.reused };
  try {
    say(`  measuring ${b.id}...`);
    const m = node(join(HERE, "worker.mjs"), ["measure", b.files.truth, String(o.reps)], b.env);
    if (!m.json?.ok) throw new Error(`the engine could not be measured: ${m.out.slice(-600)}${m.err.slice(-900)}`);
    res.engine = m.json;
    res.inProcess = {};
    for (const name of Object.keys(paths)) {
      node(join(HERE, "worker.mjs"), ["build", ...(o.vectors ? [] : ["--text"])], b.env);
      const p = node(join(HERE, "worker.mjs"), ["play", b.files.truth, name], b.env);
      if (!p.json?.ok) throw new Error(`the questions could not be played (${name}): ${p.out.slice(-600)}${p.err.slice(-900)}`);
      res.inProcess[name] = p.json.questions;
    }
    // A call in a program started for it (what a brain created during the conversation gets). The
    // questions above changed a note: the index is settled first (its vectors too), so that no
    // build started behind an answer runs beside what is timed here.
    node(join(HERE, "worker.mjs"), ["build", ...(o.vectors ? [] : ["--text"])], b.env);
    const cold = [];
    for (let i = 0; i < 5; i++) cold.push(node(join(SCRIPTS, "tool.mjs"), ["brain_search"], b.env, JSON.stringify({ query: b.truth.person.query, words: true })).ms);
    res.coldCall = summary(cold);
    if (!o.quick) res.mcp = await throughMcp(b, o, paths);
    res.embedder = await b.embedder.count();
  } finally {
    b.embedder.stop();
  }
  return res;
}

// ------------------------------------------------------------ what a person reads
const pad = (s, n) => String(s).padEnd(n);
const lpad = (s, n) => String(s).padStart(n);
function table(run) {
  const lines = [];
  for (const b of run.brains) {
    const e = b.engine.phases;
    lines.push(`\n${b.id}  (${b.notes} notes, ${b.options.vectors ? "with" : "without"} vectors, first build ${b.build?.ms ?? "?"} ms)`);
    lines.push("  the engine, warm (median / p95, ms)");
    const row = (label, k) => (e[k] ? `    ${pad(label, 46)} ${lpad(e[k].median, 9)} ${lpad(e[k].p95, 9)}` : null);
    lines.push(
      ...[
        row("the look at the vault", "vaultLook"), row("the index checked and opened (one call)", "fresh"), row("the same, calls one after the other", "freshResidentBurst"), row("the same, calls a second apart", "freshResidentSpaced"),
        row("search by words", "searchWords"), row("search by words and meaning, question known", "searchBothCached"), row("the same, a new question (the API asked)", "searchBothNewQuestion"), row("the same, the very first (vectors read)", "searchBothFirst"),
        row("one note read", "get"), row("ten notes read", "getTen"), row("where to go next from a hub", "nextSteps"), row("the neighbours of a hub", "neighbors"), row("the timeline of a month", "timeline"), row("the state of the brain", "stats"),
        row("a whole call: search by words", "callSearchWords"), row("a whole call: search by words and meaning", "callSearchBoth"), row("a whole call: one note", "callGet"), row("a whole call: a hub", "callGetHub"),
      ].filter(Boolean),
    );
    lines.push(`    memory ${b.engine.memoryMb} MB, a call in a program started for it ${b.coldCall.median} ms`);
    if (b.mcp) {
      const m = b.mcp;
      lines.push(`  the MCP server: starts in ${m.start.ms} ms, ${m.start.fixedTokens} tokens at each connection, the protocol adds ${m.transport.added} ms a call`);
      lines.push(`    a search a second after the one before: ${m.spacedSearch.median} ms; five sent at once: ${m.burstOfFive.total} ms; three servers at once: ${m.threeServers.median} ms (p95 ${m.threeServers.p95})`);
    }
    for (const name of Object.keys(b.inProcess)) {
      const via = b.mcp?.[name] ?? b.inProcess[name];
      lines.push(`  the questions, path "${name}"${b.mcp ? " (through the MCP server)" : ""}:   calls      ms  tokens  recall  precision`);
      for (const q of QUESTIONS) {
        const r = via[q];
        if (!r) continue;
        lines.push(`    ${pad(SAID[q], 58)} ${lpad(r.calls, 5)} ${lpad(r.ms, 7)} ${lpad(r.tokens, 7)} ${lpad(r.impossible ? "n/a" : round(r.recall, 2), 7)} ${lpad(r.impossible ? "n/a" : round(r.precision, 2), 10)}${r.impossible ? "  impossible" : ""}${r.error ? `  ERROR ${r.error}` : ""}`);
      }
    }
  }
  return lines.join("\n");
}

function compare(a, b) {
  const lines = [`\n${a.label ?? "before"}  ->  ${b.label ?? "after"}`];
  for (const x of a.brains) {
    const y = b.brains.find((z) => z.id === x.id);
    if (!y) continue;
    lines.push(`\n${x.id}`);
    lines.push(`  ${pad("", 58)} ${lpad("before", 9)} ${lpad("after", 9)}`);
    for (const k of Object.keys(x.engine.phases)) {
      const p = x.engine.phases[k];
      const q = y.engine.phases[k];
      if (q) lines.push(`  ${pad(k, 58)} ${lpad(p.median, 9)} ${lpad(q.median, 9)}`);
    }
    const before = x.mcp?.baseline ?? x.inProcess.baseline;
    const after = y.mcp?.next ?? y.inProcess.next ?? y.mcp?.baseline ?? y.inProcess.baseline;
    lines.push(`  ${pad("the questions (calls / ms / tokens / recall)", 58)}`);
    for (const q of QUESTIONS) {
      if (!before[q] || !after[q]) continue;
      const f = (r) => `${r.calls} / ${r.ms} / ${r.tokens} / ${r.impossible ? "n/a" : round(r.recall, 2)}`;
      lines.push(`  ${pad(SAID[q], 58)} ${lpad(f(before[q]), 28)}   ${lpad(f(after[q]), 28)}`);
    }
  }
  return lines.join("\n");
}

// ------------------------------------------------------------ the run
if (flag("compare")) {
  const i = argv.indexOf("--compare");
  console.log(compare(JSON.parse(readFileSync(argv[i + 1], "utf8")), JSON.parse(readFileSync(argv[i + 2], "utf8"))));
} else {
  const sizes = String(opt("sizes", "1000")).split(",").map(Number).filter((n) => n >= 100);
  const profiles = String(opt("profiles", Object.keys(PROFILES).join(","))).split(",").filter((p) => PROFILES[p]);
  const root = opt("root", join(tmpdir(), "hvb-perf"));
  mkdirSync(root, { recursive: true });
  const say = flag("json") ? () => {} : (l) => console.error(l);
  const run = { label: opt("label", "run"), at: new Date().toISOString(), node: process.version, platform: process.platform, brains: [] };
  for (const size of sizes) {
    for (const profile of profiles) {
      // A hundred thousand notes: the text alone (their vectors would weigh hundreds of megabytes).
      const vectors = !flag("no-vectors") && size < 100_000;
      const one = await measure({ root, profile, size, seed: Number(opt("seed", 1)), graph: opt("graph", "sparse"), catalogue: Number(opt("catalogue", 0)), vectors, delay: Number(opt("delay", 0)), reps: Number(opt("reps", 15)), fresh: flag("fresh"), quick: flag("quick") }, say);
      run.brains.push(one);
      // Written as it goes: a long run that stops keeps what it measured.
      if (opt("out")) {
        mkdirSync(dirname(opt("out")), { recursive: true });
        writeFileSync(opt("out"), `${JSON.stringify(run, null, 1)}\n`, "utf8");
      }
    }
  }
  const outFile = opt("out");
  if (outFile) {
    mkdirSync(dirname(outFile), { recursive: true });
    writeFileSync(outFile, `${JSON.stringify(run, null, 1)}\n`, "utf8");
  }
  console.log(flag("json") ? JSON.stringify(run) : table(run));
  if (outFile && !flag("json")) console.log(`\nwritten: ${outFile}`);
  if (existsSync(root) && flag("clean")) rmSync(root, { recursive: true, force: true });
}
