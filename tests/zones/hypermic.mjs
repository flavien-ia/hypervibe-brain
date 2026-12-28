#!/usr/bin/env node
// hypermic.mjs - The checks of the zone "HyperMic, a source of its own"
// (scripts/hypermic.mjs, 2026-12-27): it is found and offered, installed as a
// pair that takes its folder out of the watched ones, each meeting is given
// once and read to its end, and the map gives it a circle and no folder. A
// throwaway brain, a fake home and a made-up HyperMic folder in the system's
// temporary folder: nothing of the person's is touched, no AI is called.
//
//   node tests/zones/hypermic.mjs [--keep]

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPTS = join(PLUGIN, "scripts");
const BASE = join(tmpdir(), `hvb-zone-hypermic-${process.pid}`);
const HOME = join(BASE, "home");
const BRAIN = join(BASE, "brain");
const HB = join(HOME, ".hypervibe-brain");
const DOCS = join(BASE, "Documents");
const MIC = join(DOCS, "HyperMic");
mkdirSync(HB, { recursive: true });
const env = {
  ...process.env, HVBRAIN_HOME: HOME, HVBRAIN_DIR: "", HVBRAIN_VAULT: "off", HVBRAIN_NO_WINDOW: "1", HVBRAIN_NO_OPEN: "1", HVBRAIN_CLAUDE: "no-claude-for-the-zone", HVBRAIN_WHO: "",
  CLAUDE_CODE_OAUTH_TOKEN: "", CLAUDE_CODE_ENTRYPOINT: "", CLAUDE_CODE_SESSION_ATTENDED: "", ANTHROPIC_API_KEY: "", OPENAI_API_KEY: "", EMBEDDINGS_API_KEY: "", GIT_CONFIG_NOSYSTEM: "1",
};
if (!HOME.startsWith(tmpdir())) process.exit(2);

let failures = 0;
let total = 0;
const check = (name, cond, detail = "") => {
  total++;
  if (cond) console.log(`  ok    ${name}`);
  else {
    failures++;
    console.log(`  FAIL  ${name}${detail ? `\n        ${String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 1200)}` : ""}`);
  }
};
const clean = (s) => String(s ?? "").split("\n").filter((l) => !/ExperimentalWarning|trace-warnings/.test(l)).join("\n").trim();
const run = (a, o = {}) => {
  const r = spawnSync(process.execPath, a, { cwd: BASE, env: { ...env, ...o.env }, input: o.input ?? "", encoding: "utf8", windowsHide: true, timeout: 60_000 });
  return { ok: r.status === 0, out: r.status === 0 ? r.stdout : `${r.stdout}${clean(r.stderr)}` };
};
const node = (script, a = [], o = {}) => run([join(SCRIPTS, script), ...a], o);
const mod = (code, a = [], o = {}) => run(["--input-type=module", "-e", code, ...a], o);
const url = (...p) => JSON.stringify(pathToFileURL(join(PLUGIN, ...p)).href);
const readJ = (f, d = null) => {
  try {
    return JSON.parse(readFileSync(f, "utf8"));
  } catch {
    return d;
  }
};
const json = (r) => {
  const t = r.out;
  try {
    return JSON.parse(t.slice(t.search(/^[[{]/m)));
  } catch {
    return { unread: t };
  }
};
const fwd = (p) => p.replace(/\\/g, "/");
const pile = (n) => readJ(join(HB, "judge", `${n}.json`), { items: [] }).items;
const cfg = () => readJ(join(BRAIN, "brain.json"), {});
const old = new Date(Date.now() - 3600_000);
const ago = (hours) => new Date(Date.now() - hours * 3600_000).toISOString();
const pad = (n) => String(n).padStart(2, "0");
/** A meeting as HyperMic writes it, `days` ago at 14:30, last changed an hour ago. */
const meeting = (title, days, { lines = 5, fresh = false, hour = "14h30" } = {}) => {
  const d = new Date(Date.now() - days * 86400_000);
  const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const dir = join(MIC, day.slice(0, 7), `${day} ${hour} - ${title}`);
  mkdirSync(dir, { recursive: true });
  const f = join(dir, "transcription.md");
  writeFileSync(f, `---\ndate: ${day}\ndebut: "${hour.replace("h", ":")}"\nvoix: ["Voix 1"]\nprojet: ""\n---\n\n# ${title}\n\n${Array.from({ length: lines }, (_, i) => `**Voix 1** : ligne ${i + 1}, on parle du planning.`).join("\n")}\nDERNIER MOT\n`, "utf8");
  writeFileSync(join(dir, "compte-rendu.md"), "# Compte rendu\n", "utf8");
  if (!fresh) for (const x of ["transcription.md", "compte-rendu.md"]) utimesSync(join(dir, x), old, old);
  return { dir, f, day };
};
const watch = (more = {}) => json(mod(`import { watchMeetings } from ${url("scripts", "watch.mjs")}; import { readFileSync } from "node:fs"; console.log(JSON.stringify(watchMeetings({ ...JSON.parse(readFileSync(process.argv[1], "utf8")), ...JSON.parse(process.argv[2]) })));`, [join(BRAIN, "sources", "hypermic-watch", "source.json"), JSON.stringify(more)]));
const start = (e = {}) => node("hook-memory-left.mjs", [], { input: "{}", env: e }).out;

try {
  let r = node("init.mjs", ["--dir", BRAIN, "--name", "Camille", "--domains", "work,home", "--lang", "fr", "--no-git"]);
  check("a throwaway brain is made", existsSync(join(BRAIN, "brain.json")), r.out);

  console.log("\nIt is found, and offered");
  check("without HyperMic, nothing is offered, and the install refuses", json(node("sources.mjs", ["install", "--list"])).standard?.find((s) => s.name === "hypermic")?.offer === null && !node("sources.mjs", ["install", "hypermic"]).ok);
  mkdirSync(join(HOME, ".hypermic"), { recursive: true });
  meeting("Point avec Marc", 1);
  meeting("Lancement", 1, { hour: "09h00" });
  const long = meeting("Atelier long", 0.2, { lines: 2000, hour: "00h05" });
  meeting("Ancienne", 40);
  writeFileSync(join(MIC, "SOMMAIRE.md"), "# Sommaire\n", "utf8");
  writeFileSync(join(DOCS, "note.md"), "une note\n", "utf8");
  // Watched as a plain folder, as before the plugin knew it.
  const c0 = cfg();
  writeFileSync(join(BRAIN, "brain.json"), JSON.stringify({ ...c0, sources: { ...(c0.sources ?? {}), watch: [fwd(MIC)] } }, null, 2), "utf8");
  writeFileSync(join(HOME, ".hypermic", "emplacements.json"), JSON.stringify({ projet: "x", python: "y", transcriptions: MIC, sommaire: join(MIC, "SOMMAIRE.md") }), "utf8");
  let offer = json(node("sources.mjs", ["install", "--list"])).standard?.find((s) => s.name === "hypermic")?.offer;
  check("with HyperMic, it is offered, with its number of meetings, and that its folder is watched as plain documents", offer?.meetings === 4 && offer.lastMonth === 3 && offer.asFolder === true, offer);
  check("the status says it too", json(node("status.mjs", ["--json"])).hyperMic?.meetings === 4, node("status.mjs", ["--json"]).out);
  check("a run without a person is told nothing", !start({ CLAUDE_CODE_ENTRYPOINT: "sdk-cli" }).includes("HyperMic"));
  const told = start();
  check("a conversation that starts is told to offer it, in the brain's language, once", /HyperMic est installé/.test(told) && !start().includes("HyperMic"), told);
  r = node("components.mjs", ["watch", "add", MIC]);
  check("its folder cannot be watched: the command says to offer the source", !r.ok && /install hypermic/.test(r.out), r.out);

  console.log("\nIt is installed, and is no longer a folder");
  node("sources.mjs", ["install", "documents"]);
  mod(`import { approveWatch } from ${url("scripts", "trust.mjs")}; approveWatch(null, "watched");`);
  // (Its first pass sends nothing, on purpose: a pass two hours ago is written.)
  const passed = () => writeFileSync(join(BRAIN, "sources", "documents-watch", "state.json"), JSON.stringify({ lastRun: ago(2), lastSuccess: ago(2) }), "utf8");
  passed();
  node("sources.mjs", ["run", "documents-watch"]);
  const before = pile("documents").length;
  r = node("sources.mjs", ["install", "hypermic"]);
  const done = json(r);
  const judge = readJ(join(BRAIN, "sources", "hypermic", "source.json"), {});
  check("the pair is installed in French, with its logo and its place", done.installed?.join() === "hypermic,hypermic-watch" && /^Le juge/.test(judge.description) && /^Les réunions/.test(judge.tools?.[0]?.role) && existsSync(join(BRAIN, "sources", "hypermic", "logo-hypermic.png")) && /^[a-z0-9-]+:\/\//.test(judge.place ?? "") && !("folders" in judge), [done, judge]);
  check("the last two days are put on its pile, not what is older", done.meetings?.put === 3 && pile("hypermic").length === 3, [done, pile("hypermic")]);
  check("its folder leaves the watched ones, and what waited as documents is taken off", !(cfg().sources?.watch ?? []).length && before > 0 && done.meetings?.offDocumentsPile === before && pile("documents").length === 0, [before, done, pile("documents")]);
  check("both parts are approved: nothing waits for the person", json(node("trust.mjs", ["state"])).count === 0, node("trust.mjs", ["state"]).out);
  check("nothing is offered any more, and it is not installed twice", json(node("sources.mjs", ["install", "--list"])).standard?.find((s) => s.name === "hypermic")?.offer === null && !node("sources.mjs", ["install", "hypermic"]).ok);
  r = node("sources.mjs", ["run", "hypermic-watch"]);
  check("its step runs by the plugin", /0 new/.test(r.out) || r.ok, r.out);

  console.log("\nA wider watched folder reads nothing twice");
  r = node("components.mjs", ["watch", "add", DOCS]);
  check("the folder that holds it is accepted, and the answer names HyperMic", r.ok && /hyperMic/.test(r.out), r.out);
  utimesSync(join(DOCS, "note.md"), old, old);
  passed();
  node("sources.mjs", ["run", "documents-watch"]);
  check("its other documents are read, not the meetings", pile("documents").some((i) => /note\.md/.test(i.ref)) && !pile("documents").some((i) => /HyperMic/.test(i.ref)), pile("documents"));

  console.log("\nA meeting is given once");
  const ref = pile("hypermic").find((i) => /Atelier/.test(decodeURIComponent(i.ref)))?.ref ?? "";
  utimesSync(long.f, new Date(Date.now() - 1800_000), new Date(Date.now() - 1800_000));
  check("a header completed later does not bring it back", watch().fresh === 0 && pile("hypermic").length === 3);
  const moved = join(dirname(long.dir), `${long.day} 00h05 - Atelier produit`);
  renameSync(long.dir, moved);
  watch();
  let refs = pile("hypermic").map((i) => decodeURIComponent(i.ref));
  check("renamed while it waits: its new address takes the place of the old one", refs.length === 3 && refs.some((x) => /Atelier produit/.test(x)) && !refs.some((x) => /Atelier long/.test(x)), refs);
  // Everything is read, then another one is renamed.
  mod(`import { pileOf, setAside } from ${url("scripts", "judge.mjs")}; setAside("hypermic", pileOf("hypermic").map((i) => i.ref));`);
  const again = join(dirname(moved), `${long.day} 00h05 - Atelier final`);
  renameSync(moved, again);
  check("renamed once read: it is not read again", watch().fresh === 0 && pile("hypermic").length === 0, pile("hypermic"));
  const now = meeting("Tout juste finie", 0.1, { fresh: true, hour: "00h20" });
  check("a transcription still being written waits", watch().fresh === 0);
  utimesSync(now.f, old, old);
  check("left alone, it is given", watch().fresh === 1 && pile("hypermic").length === 1, pile("hypermic"));

  const late = meeting("Vieil enregistrement", 60);
  writeFileSync(join(late.dir, "brut.json"), "{}", "utf8");
  utimesSync(join(late.dir, "brut.json"), new Date(Date.now() - 50 * 86400_000), new Date(Date.now() - 50 * 86400_000));
  const kept = watch().fresh;
  utimesSync(join(late.dir, "brut.json"), old, old);
  check("an old recording transcribed since the install is new, one transcribed before is not", kept === 0 && watch().fresh === 1);
  console.log("\nIt is read to its end");
  const page = (n) => node("readers/document.mjs", [n === 1 ? ref.replace(/Atelier(%20| )long/, (_, s) => `Atelier${s}final`) : ref.replace(/Atelier(%20| )long/, (_, s) => `Atelier${s}final`), ...(n === 1 ? [] : ["--page", String(n)])]).out;
  const first = page(1);
  const pages = Number(/^PAGE 1\/(\d+)/m.exec(first)?.[1]);
  check("a long meeting comes in pages, and says to go on", pages >= 2 && /read page 2 next/.test(first) && !first.includes("DERNIER MOT"), first.slice(0, 300));
  const all = Array.from({ length: pages }, (_, i) => page(i + 1));
  check("its last page holds its last words, and no line is lost", all.at(-1)?.includes("DERNIER MOT") && /the last one/.test(all.at(-1)) && Array.from({ length: 2000 }, (_, i) => `ligne ${i + 1},`).every((l) => all.some((p) => p.includes(l))));
  check("another document is read as before", !/PAGE 1/.test(node("readers/document.mjs", [join(DOCS, "note.md")]).out));

  console.log("\nOn the map, a circle of its own");
  const ring = json(mod(`import { connectedTools } from ${url("live", "tools.mjs")}; const x = connectedTools(process.argv[1], { fresh: true }); console.log(JSON.stringify({ tools: x.tools, families: x.families, by: Object.fromEntries(x.bySource) }));`, [BRAIN]));
  const circle = ring.tools?.find((t) => t.id === "hypermic");
  check("HyperMic has its circle, its logo and its folder behind it", circle?.name === "HyperMic" && circle.paths?.length === 1 && ring.by?.hypermic?.includes("hypermic") && ring.by?.["hypermic-watch"]?.includes("hypermic"), ring);
  check("and it is no folder of the Folders circle", !ring.tools?.some((t) => t.id !== "hypermic" && /hypermic/i.test(`${t.id} ${t.name}`)), ring.tools?.map((t) => [t.id, t.name, t.parent]));

  console.log("\nThe person's answer is kept");
  const HOME2 = join(BASE, "home2");
  const BRAIN2 = join(BASE, "brain2");
  mkdirSync(join(HOME2, ".hypermic"), { recursive: true });
  const e2 = { env: { HVBRAIN_HOME: HOME2 } };
  node("init.mjs", ["--dir", BRAIN2, "--name", "C", "--domains", "work,home", "--lang", "en", "--no-git"], e2);
  writeFileSync(join(HOME2, ".hypermic", "emplacements.json"), JSON.stringify({ transcriptions: MIC }), "utf8");
  const offer2 = () => json(node("sources.mjs", ["install", "--list"], e2)).standard?.find((s) => s.name === "hypermic")?.offer;
  check("offered in another brain", offer2()?.asFolder === false, offer2());
  mkdirSync(join(BRAIN2, "sources", "my-meetings"), { recursive: true });
  const own = join(BRAIN2, "sources", "my-meetings", "source.json");
  writeFileSync(own, JSON.stringify({ name: "my-meetings", kind: "step", every: "day", tools: [{ id: "hypermic", name: "HyperMic" }] }), "utf8");
  check("a source of the person's own that reads HyperMic counts: nothing is offered", offer2() === null && /my-meetings/.test(node("sources.mjs", ["install", "hypermic"], e2).out));
  rmSync(own);
  node("sources.mjs", ["decline", "hypermic"], e2);
  check("they said no: it is not offered again, and can still be asked for", offer2() === null && !start({ HVBRAIN_HOME: HOME2 }).includes("HyperMic") && json(node("sources.mjs", ["install", "hypermic", "--days", "400"], e2)).meetings?.put === 6);
  check("HyperMic's own files are never changed", readdirSync(again).sort().join() === "compte-rendu.md,transcription.md" && existsSync(join(MIC, "SOMMAIRE.md")));
} catch (e) {
  failures++;
  console.log(`  FAIL  the checks stopped: ${e.stack ?? e}`);
} finally {
  if (!process.argv.includes("--keep")) {
    try {
      rmSync(BASE, { recursive: true, force: true });
    } catch {
      // a file still held for an instant on Windows
    }
  }
}
console.log(`\n${total - failures} ok, ${failures} FAIL (of ${total})${process.argv.includes("--keep") ? `, kept in ${BASE}` : ""}\n`);
process.exit(failures ? 1 : 0);
