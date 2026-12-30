#!/usr/bin/env node
// ecritures.mjs - The checks of the zone "writes and integrity" (the audit of
// 0.8.2, corrected on 2026-11-21): one check for each correction that keeps a
// piece of data from being lost. A throwaway brain in the system's temporary
// folder, a fake home (HVBRAIN_HOME), nothing of the person's is touched, no
// AI is called.
//
//   node tests/zones/ecritures.mjs [--keep]

import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, closeSync, existsSync, ftruncateSync, openSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPTS = join(HERE, "..", "..", "scripts");
const BASE = join(tmpdir(), `hvb-zone-ecritures-${process.pid}`);
const BRAIN = join(BASE, "brain");
const HOME = join(BASE, "home");
const HB = join(HOME, ".hypervibe-brain");
mkdirSync(HOME, { recursive: true });
const GITCONFIG = join(BASE, "gitconfig");
writeFileSync(GITCONFIG, "[user]\n\tname = zone\n\temail = zone@example.invalid\n[init]\n\tdefaultBranch = main\n[core]\n\tautocrlf = false\n", "utf8");

const env = {
  ...process.env, HVBRAIN_HOME: HOME, HVBRAIN_DIR: "", HVBRAIN_VAULT: "off", HVBRAIN_NO_WINDOW: "1", HVBRAIN_NO_OPEN: "1", HVBRAIN_CLAUDE: "no-claude-for-the-zone", HVBRAIN_WHO: "",
  CLAUDE_CODE_OAUTH_TOKEN: "", OPENAI_API_KEY: "", EMBEDDINGS_API_KEY: "", GIT_CONFIG_GLOBAL: GITCONFIG, GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "zone", GIT_AUTHOR_EMAIL: "zone@example.invalid", GIT_COMMITTER_NAME: "zone", GIT_COMMITTER_EMAIL: "zone@example.invalid",
};
// Never the real home, never the real brain.
if (!env.HVBRAIN_HOME.startsWith(tmpdir()) || env.HVBRAIN_DIR !== "") {
  console.error("the zone's checks only run on a throwaway home");
  process.exit(2);
}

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
const clean = (s) => String(s ?? "").split("\n").filter((l) => !/ExperimentalWarning|trace-warnings/.test(l)).join("\n").trim();
const run = (cmd, a, o = {}) => {
  const r = spawnSync(cmd, a, { cwd: o.cwd ?? BASE, env: { ...env, ...o.env }, input: o.input ?? "", encoding: "utf8", windowsHide: true });
  const err = clean(r.stderr);
  return { ok: r.status === 0, status: r.status, out: r.status === 0 ? r.stdout : `${r.stdout}${err}`, err };
};
const runAsync = (cmd, a, o = {}) =>
  new Promise((res) => {
    const p = spawn(cmd, a, { cwd: o.cwd ?? BASE, env: { ...env, ...o.env }, windowsHide: true });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("close", (status) => res({ ok: status === 0, status, out: status === 0 ? out : `${out}${clean(err)}`, err: clean(err) }));
    if (o.input !== undefined) p.stdin.end(o.input);
    else p.stdin.end();
  });
const node = (script, a = [], o = {}) => run("node", [join(SCRIPTS, script), ...a], o);
const nodeAsync = (script, a = [], o = {}) => runAsync("node", [join(SCRIPTS, script), ...a], o);
const url = (name) => JSON.stringify(pathToFileURL(join(SCRIPTS, name)).href);
const mod = (code, a = [], o = {}) => run("node", ["--input-type=module", "-e", code, ...a], o);
const modAsync = (code, a = [], o = {}) => runAsync("node", ["--input-type=module", "-e", code, ...a], o);
const json = (s) => {
  const i = s.search(/^[[{]/m);
  return JSON.parse(i >= 0 ? s.slice(i) : s);
};
const git = (...a) => run("git", a, { cwd: BRAIN });
const fwd = (p) => String(p).replace(/\\/g, "/");
const read = (f) => readFileSync(f, "utf8");
const readJ = (f, d = null) => {
  try {
    return JSON.parse(read(f));
  } catch {
    return d;
  }
};
const day = (ago = 0) => {
  const d = new Date(Date.now() - ago * 86400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const BOM = String.fromCharCode(0xfeff);
const KEY = fwd(BRAIN);
const EVENTS = join(HB, "events.jsonl");
const CONFIG = join(HB, "config.json");
const liveLines = () => (existsSync(EVENTS) ? read(EVENTS).split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l)) : []);
const journalLines = () => (existsSync(join(BRAIN, "journal")) ? readdirSync(join(BRAIN, "journal")).flatMap((n) => read(join(BRAIN, "journal", n)).split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l))) : []);
const times = (list, id) => list.filter((e) => e.id === id).length;
const lastWrite = (what, note) => liveLines().filter((e) => e.act === "write" && e.what === what && e.note === note).at(-1)?.id;
const capture = (title, body, extra = [], o = {}) => node("capture.mjs", ["--title", title, "--type", "note", "--domains", "work", "--no-commit", ...extra], { input: body, ...o });
const noteFile = (slug) => join(BRAIN, "vault", "notes", `${slug}.md`);
const fold = () => mod(`import { foldEvents } from ${url("journal.mjs")}; console.log(JSON.stringify(foldEvents()));`);

let r;
try {
  r = node("init.mjs", ["--dir", BRAIN, "--name", "Camille", "--domains", "work,writing", "--lang", "en", "--switch"]);
  if (!r.ok) throw new Error(`the throwaway brain could not be created: ${r.out}`);

  // ------------------------------------------------------------------ settings
  console.log("\nThe settings of the computer (audit 2)");
  {
    const kept = read(CONFIG);
    writeFileSync(CONFIG, BOM + kept, "utf8");
    r = mod(`import { userConfig, userConfigProblem } from ${url("lib.mjs")}; console.log(JSON.stringify({ brain: userConfig().brain ?? null, problem: userConfigProblem() }));`);
    check("settings that start with a byte order mark are read as they are", r.ok && json(r.out).brain === KEY && json(r.out).problem === null, r.out);
    const broken = kept.replace(/\}\s*$/, ",\n}\n");
    writeFileSync(CONFIG, broken, "utf8");
    r = node("start.mjs", ["page", "--doing", "Looking at this computer"]);
    check(
      "settings that are there and cannot be read are never written over: the write stops with the reason, and a copy is kept beside",
      !r.ok && /cannot be read/.test(r.out) && read(CONFIG) === broken && existsSync(`${CONFIG}.bad`) && read(`${CONFIG}.bad`) === broken,
      r.out,
    );
    r = node("start.mjs", ["state"]);
    check("the state of the start says the settings cannot be read, not that there is no brain yet", !r.ok && json(r.out).ok === false && /cannot be read/.test(json(r.out).error) && read(CONFIG) === broken, r.out);
    r = node("fact.mjs", ["--note", "x", "--text", "A fact that will not be written anywhere.", "--from", "test://x"]);
    check("a script that needs the brain says the settings cannot be read, not that there is no brain", !r.ok && /cannot be read/.test(r.out) && !/no brain set up/.test(r.out), r.out);
    r = mod(`import { userConfig, userConfigProblem } from ${url("lib.mjs")}; console.log(JSON.stringify({ empty: Object.keys(userConfig()).length === 0, problem: Boolean(userConfigProblem()) }));`);
    check("they still read as {}, with the problem said", r.ok && json(r.out).empty && json(r.out).problem, r.out);
    writeFileSync(CONFIG, kept, "utf8");
    rmSync(`${CONFIG}.bad`, { force: true });
    const eight = await Promise.all([...Array(8).keys()].map((i) => modAsync(`import { setUserConfig } from ${url("lib.mjs")}; setUserConfig({ zone${i}: ${i} });`)));
    const after = readJ(CONFIG, {});
    check("eight programs that each keep a setting at the same moment lose none", eight.every((x) => x.ok) && [...Array(8).keys()].every((i) => after[`zone${i}`] === i) && after.brain === KEY, JSON.stringify(after) + eight.map((x) => x.err).join(""));
    const folders = [...Array(6).keys()].map((i) => join(BASE, "roots", `folder-${i}`));
    for (const f of folders) mkdirSync(f, { recursive: true });
    const six = await Promise.all(folders.map((f) => modAsync(`import { ensureRoot } from ${url("roots.mjs")}; console.log(JSON.stringify(ensureRoot(process.argv[1])));`, [f])));
    const roots = readJ(CONFIG, {}).sourceRoots ?? {};
    check("six folders given a root at the same moment all keep theirs", six.every((x) => x.ok) && folders.every((f) => Object.values(roots).includes(fwd(f))), JSON.stringify(roots) + six.map((x) => x.err).join(""));
    const one = join(BASE, "roots", "the-same-folder");
    mkdirSync(one, { recursive: true });
    const same = await Promise.all([...Array(5).keys()].map(() => modAsync(`import { ensureRoot } from ${url("roots.mjs")}; console.log(JSON.stringify(ensureRoot(process.argv[1])));`, [one])));
    const named = Object.entries(readJ(CONFIG, {}).sourceRoots ?? {}).filter(([, p]) => p === fwd(one));
    check("the same folder given its root by five programs at once gets one root", same.every((x) => x.ok) && named.length === 1 && same.every((x) => json(x.out).scheme === named[0][0]), JSON.stringify(named) + same.map((x) => x.out).join(""));
    r = mod(`import { rmSync } from "node:fs"; import { CONFIG_FILE, userConfig, setUserConfig } from ${url("lib.mjs")}; rmSync(CONFIG_FILE, { force: true }); const empty = Object.keys(userConfig()).length; const made = setUserConfig({ a: 1 }); console.log(JSON.stringify({ empty, made }));`, [], { env: { HVBRAIN_HOME: join(BASE, "home-empty") } });
    check("no settings yet still reads as {}, and the first setting is kept", r.ok && json(r.out).empty === 0 && json(r.out).made.a === 1, r.out);
  }

  // ------------------------------------------------------------------- journal
  console.log("\nThe fold of the journal (audit 1 and 15)");
  {
    const other = join(BASE, "another-brain");
    mkdirSync(other, { recursive: true });
    writeFileSync(join(other, "brain.json"), "{}", "utf8");
    const old = new Date(Date.now() - 45 * 86400_000).toISOString();
    // An old line of another brain of this computer, not folded yet, at the head: it must stay.
    writeFileSync(EVENTS, `${JSON.stringify({ at: old, id: "otherbrain1", computer: "zone", brain: fwd(other), act: "write", who: "ai:x", note: "n", what: "fact" })}\n${existsSync(EVENTS) ? read(EVENTS) : ""}`, "utf8");
    const WRITERS = 4;
    const EACH = 60;
    const writer = (tag) => modAsync(`import { logEvent } from ${url("journal.mjs")}; const ids = []; for (let i = 0; i < ${EACH}; i++) { ids.push(logEvent({ act: "write", who: "ai:zone", note: "n", what: "fact", mark: "writer-${tag}" })); await new Promise((r) => setTimeout(r, Math.random() * 12)); } console.log(JSON.stringify(ids));`);
    const noise = modAsync(`import { appendFileSync } from "node:fs"; for (let i = 0; i < 150; i++) { appendFileSync(process.argv[1], JSON.stringify({ at: process.argv[2], id: "noise" + i, computer: "zone", brain: process.argv[3], act: "signal", who: "source:x", what: "running" }) + "\\n"); await new Promise((r) => setTimeout(r, 6)); }`, [EVENTS, old, KEY]);
    // (The mark of the daily tidying is removed before each fold, so that each one tidies. Three programs remove the
    // same file at the same moment: on Windows the second is refused for an instant, EPERM, and that is the check's
    // own doing, not the journal's: tried again, and a removal that still fails only means another one did it.)
    const folder = () => modAsync(`import { rmSync } from "node:fs"; import { foldEvents } from ${url("journal.mjs")}; let n = 0; for (let i = 0; i < 25; i++) { try { rmSync(process.argv[1], { force: true, maxRetries: 10, retryDelay: 10 }); } catch {} n += foldEvents(); await new Promise((r) => setTimeout(r, 15)); } console.log(n);`, [join(HB, "events-pruned")]);
    const done = await Promise.all([...[...Array(WRITERS).keys()].map((i) => writer(i)), noise, folder(), folder(), folder()]);
    rmSync(join(HB, "events-pruned"), { force: true });
    const last = fold();
    const ids = done.slice(0, WRITERS).flatMap((x) => (x.ok ? json(x.out) : []));
    const live = liveLines();
    const inBrain = journalLines();
    check("every program ended well", done.every((x) => x.ok) && last.ok && ids.length === WRITERS * EACH && ids.every(Boolean), done.map((x) => x.err).join("") + last.out);
    check("an event written while the live file is being tidied is never lost: each is in the live file, once", ids.every((id) => times(live, id) === 1), `${ids.filter((id) => times(live, id) !== 1).length} of ${ids.length} are not there exactly once`);
    check("and never counted twice: each one joined the brain's journal, once, with three folds at the same moment", ids.every((id) => times(inBrain, id) === 1), `${ids.filter((id) => times(inBrain, id) !== 1).length} of ${ids.length} are not there exactly once`);
    check("the lines older than thirty days left the live file, and nothing was left beside it", !live.some((e) => String(e.id).startsWith("noise")) && !readdirSync(HB).some((n) => n.startsWith("events.jsonl.")), readdirSync(HB).join(" "));
    check("an old line of another brain of this computer, not folded yet, is kept for it", times(live, "otherbrain1") === 1);
    r = mod(`import { readEvents } from ${url("journal.mjs")}; const all = readEvents({ act: "write" }).filter((e) => String(e.mark ?? "").startsWith("writer-")); console.log(JSON.stringify({ n: all.length, unique: new Set(all.map((e) => e.id)).size }));`);
    check("read back, each event is there once", r.ok && json(r.out).n === ids.length && json(r.out).unique === ids.length, r.out);

    // The live file replaced under the same number while a program still holds what it read of it (2026-11-27).
    // On Linux a new file is often given the number of one just removed: a fold that had read the live file, then
    // found "the same file, grown" after two other folds had replaced it, read on from where it had stopped, in a
    // file where everything had moved. Written again in place here, which keeps its number on every system: one
    // line of the middle leaves, new ones are added until the file is no smaller, its first line is unchanged.
    r = mod(
      `import { readFileSync, writeFileSync } from "node:fs"; import { logEvent, readEvents } from ${url("journal.mjs")};
      const live = process.argv[1];
      const mine = (mark) => readEvents({ act: "write" }).filter((e) => e.mark === mark).map((e) => e.id);
      const first = [1, 2, 3].map(() => logEvent({ act: "write", who: "ai:zone", note: "n", what: "fact", mark: "same-number" }));
      const before = mine("same-number").length;
      const size = readFileSync(live).length;
      const lines = readFileSync(live, "utf8").split("\\n").filter(Boolean);
      const model = JSON.parse(lines.at(-1));
      const added = [];
      let text = "";
      do {
        added.push("samenumber" + added.length);
        text = [lines[0], ...lines.slice(2), ...added.map((id) => JSON.stringify({ ...model, id, mark: "same-number-after" }))].join("\\n") + "\\n";
      } while (Buffer.byteLength(text) < size);
      writeFileSync(live, text, "utf8");
      const after = mine("same-number-after");
      console.log(JSON.stringify({ before, added: added.length, after: after.length, all: added.every((id) => after.includes(id)), kept: first.every((id) => mine("same-number").includes(id)) }));`,
      [EVENTS],
    );
    check("a live file replaced under the same number is read whole again, not from where the reading had stopped", r.ok && json(r.out).before === 3 && json(r.out).after === json(r.out).added && json(r.out).all && json(r.out).kept, r.out);

    // A fold cut short between the journal and its mark.
    const log = (mark) => json(mod(`import { logEvent } from ${url("journal.mjs")}; console.log(JSON.stringify([1, 2, 3].map(() => logEvent({ act: "write", who: "ai:zone", note: "n", what: "fact", mark: process.argv[1] }))));`, [mark]).out);
    const markFile = join(HB, "events-folded.json");
    let before = read(markFile);
    let three = log("cut-short");
    fold();
    writeFileSync(markFile, before, "utf8");
    writeFileSync(join(HB, "events-folding.json"), JSON.stringify({ [KEY]: readJ(markFile)[KEY] }), "utf8");
    rmSync(join(HB, "events-folded-recent.json"), { force: true });
    r = fold();
    check("a fold cut short before its mark adds no line twice at the next one", r.ok && three.every((id) => times(journalLines(), id) === 1) && !existsSync(join(HB, "events-folding.json")), r.out);
    three = log("mark-unreadable");
    fold();
    writeFileSync(markFile, "{ this is not JSON", "utf8");
    r = fold();
    check("a mark that cannot be read does not fold everything again", r.ok && three.every((id) => times(journalLines(), id) === 1) && ids.every((id) => times(journalLines(), id) === 1), r.out);
    three = log("mark-gone");
    fold();
    rmSync(markFile, { force: true });
    r = fold();
    check("nor does a mark that is gone", r.ok && three.every((id) => times(journalLines(), id) === 1) && typeof readJ(markFile, {})[KEY] === "string", r.out);

    // A line stamped before the mark, written after the fold that set it.
    const top = readJ(markFile)[KEY];
    const lateAt = new Date(Date.parse(top.slice(0, top.indexOf("|"))) - 1500).toISOString();
    appendFileSync(EVENTS, `${JSON.stringify({ at: lateAt, id: "latecomer1", computer: "zone", brain: KEY, act: "write", who: "ai:zone", note: "n", what: "fact" })}\n`, "utf8");
    r = mod(`import { pendingEvents } from ${url("journal.mjs")}; console.log(JSON.stringify(pendingEvents().map((e) => e.id)));`);
    const seen = r.ok && json(r.out).includes("latecomer1");
    fold();
    log("after-the-latecomer");
    fold();
    check("a line stamped just before the mark and written just after is still folded, once", seen && times(journalLines(), "latecomer1") === 1, r.out);

    // A live file set aside by a fold that never put it back.
    const linesBefore = liveLines().length;
    renameSync(EVENTS, `${EVENTS}.4242-zz.0.away`);
    const [fresh] = log("after-the-cut");
    r = fold();
    const back = liveLines();
    check("a live file set aside by a fold cut short is joined again, each line once", r.ok && back.length === linesBefore + 3 && new Set(back.map((e) => e.id)).size === back.length && times(back, fresh) === 1 && !readdirSync(HB).some((n) => n.endsWith(".away")), `${back.length} lines for ${linesBefore + 3}`);

    // A line already twice in the brain's journal (two saves at the same moment, before the lock).
    const file = readdirSync(join(BRAIN, "journal")).map((n) => join(BRAIN, "journal", n))[0];
    appendFileSync(file, `${read(file).split("\n").find((l) => l.includes(ids[0]))}\n`, "utf8");
    r = mod(`import { readEvents } from ${url("journal.mjs")}; console.log(JSON.stringify(readEvents({ act: "write" }).filter((e) => e.id === process.argv[1]).length));`, [ids[0]]);
    check("a line that is twice in the brain's journal is read once", r.ok && json(r.out) === 1 && times(journalLines(), ids[0]) === 2, r.out);
  }

  // --------------------------------------------------------------------- notes
  console.log("\nCreating and undoing a note (audit 3, 10, 11)");
  {
    const same = await Promise.all([...Array(6).keys()].map((i) => nodeAsync("capture.mjs", ["--title", "The same news twice", "--type", "note", "--domains", "work", "--no-commit"], { input: `The body written by the capture number ${i}, whole.` })));
    const text = existsSync(noteFile("the-same-news-twice")) ? read(noteFile("the-same-news-twice")) : "";
    check(
      "six captures of the same title at the same moment: one note is created, the five others are refused, and the note is the winner's, whole",
      same.filter((x) => x.ok).length === 1 && same.filter((x) => !x.ok).every((x) => /already exists/.test(x.out)) && (text.match(/The body written by the capture number \d, whole\./g) ?? []).length === 1 && liveLines().filter((e) => e.what === "created" && e.note === "the-same-news-twice").length === 1,
      same.map((x) => x.out.trim()).join(" | "),
    );
    if (process.platform === "win32" || process.platform === "darwin") {
      writeFileSync(join(BRAIN, "vault", "notes", "README.md"), "The folder's own page: keep me.\n", "utf8");
      r = capture("Readme", "A note whose name is the folder's page on a disk that ignores case.");
      check("a note never takes the place of a file its list of names does not know (README.md, on a disk that ignores case)", !r.ok && /already exists/.test(r.out) && read(join(BRAIN, "vault", "notes", "README.md")) === "The folder's own page: keep me.\n", r.out);
      rmSync(join(BRAIN, "vault", "notes", "README.md"), { force: true });
    }

    // An undo of a rewrite, after a fact added another day.
    capture("Undo across days", "The first paragraph, as it was.\n\nThe second paragraph, which does not move.\n\nThe third paragraph, which does not move either.");
    const slug = "undo-across-days";
    const bodyFile = join(BASE, "body.md");
    writeFileSync(bodyFile, "The first paragraph, rewritten by the review.\n\nThe second paragraph, which does not move.\n\nThe third paragraph, which does not move either.\n", "utf8");
    r = node("rewrite.mjs", ["--note", slug, "--file", bodyFile, "--why", "agreed in the zone"]);
    const rewriteId = json(r.out).event;
    // The rewrite was three days ago, the note before it five days ago.
    const keptFile = join(HB, "undo", `${rewriteId}.json`);
    const kept = readJ(keptFile);
    writeFileSync(keptFile, JSON.stringify({ ...kept, before: kept.before.replace(/^updated: .*$/m, `updated: ${day(5)}`), after: kept.after.replace(/^updated: .*$/m, `updated: ${day(3)}`) }), "utf8");
    writeFileSync(noteFile(slug), read(noteFile(slug)).replace(/^updated: .*$/m, `updated: ${day(3)}`), "utf8");
    const fact = node("fact.mjs", ["--note", slug, "--text", "A fact that came two days after the rewrite, from the mail of the eighth.", "--from", "test://mail/8"]);
    r = node("undo.mjs", [rewriteId]);
    let now = read(noteFile(slug));
    check(
      "a rewrite is undone although a fact was added to the note another day: the first paragraph is back, the fact stays, the date is today's",
      fact.ok && r.ok && now.includes("The first paragraph, as it was.") && !now.includes("rewritten by the review") && now.includes("A fact that came two days after") && new RegExp(`^updated: ${day()}$`, "m").test(now),
      r.out + now,
    );

    // A judge's seed, never saved, undone.
    r = capture("A seed nobody saved", "What a judge wrote a minute ago, and no save has seen.", [], { env: { HVBRAIN_WHO: "ai:zone" } });
    const seedId = lastWrite("created", "a-seed-nobody-saved");
    r = node("undo.mjs", [seedId]);
    const undone = r.ok ? json(r.out) : {};
    check("undoing the creation of a note git never saw keeps its text on this computer", r.ok && !existsSync(noteFile("a-seed-nobody-saved")) && existsSync(undone.kept ?? "") && readJ(undone.kept).text.includes("What a judge wrote a minute ago"), r.out);
    capture("A seed retouched by hand", "What a judge wrote, before the person retouched it.", [], { env: { HVBRAIN_WHO: "ai:zone" } });
    const touchedId = lastWrite("created", "a-seed-retouched-by-hand");
    writeFileSync(noteFile("a-seed-retouched-by-hand"), `${read(noteFile("a-seed-retouched-by-hand"))}\nA line the person added by hand, not saved yet.\n`, "utf8");
    r = node("undo.mjs", [touchedId]);
    check("a note retouched by hand since its creation is not removed, even when no save has seen the retouch", !r.ok && /edited by hand/.test(r.out) && existsSync(noteFile("a-seed-retouched-by-hand")), r.out);
    r = node("undo.mjs", [touchedId, "--force"]);
    check("asked plainly it is removed, and the retouch is in what was kept", r.ok && !existsSync(noteFile("a-seed-retouched-by-hand")) && readJ(json(r.out).kept).text.includes("A line the person added by hand"), r.out);
  }

  // ------------------------------------------------------------------- rewrite
  console.log("\nRewriting a note (audit 12)");
  {
    capture("A note with a zone in the middle", "The text above the zone, long enough to be a body.\n\n<!-- figures:auto -->\n12 readers\n<!-- /figures:auto -->\n\nThe text under the zone, which must stay under it.");
    const slug = "a-note-with-a-zone-in-the-middle";
    const under = (x) => x.replace(/\r\n/g, "\n").split("\n---\n").slice(1).join("\n---\n");
    const before = read(noteFile(slug));
    r = node("rewrite.mjs", ["--note", slug, "--title", "A zone in its place", "--why", "a better title"]);
    check("a title alone moves nothing under the front matter: the machine zone stays where it was", r.ok && under(read(noteFile(slug))) === under(before) && /^title: "A zone in its place"$/m.test(read(noteFile(slug))), r.out + read(noteFile(slug)));
    const own = join(BASE, "with-front-matter.md");
    writeFileSync(own, "---\ntitle: \"Another title\"\nstatus: trusted\n---\n\nA body that came with a front matter of its own, long enough to pass.\n", "utf8");
    const held = read(noteFile(slug));
    r = node("rewrite.mjs", ["--note", slug, "--file", own, "--why", "a body with its own front matter"]);
    check("a body that opens with a front matter of its own is refused, and the note is left as it is", !r.ok && /front matter of its own/.test(r.out) && read(noteFile(slug)) === held, r.out);
    // A byte order mark, a closing line followed by a space, and a rule in the body.
    capture("A note written by hand", "The old text that stood before the rule.\n\n---\n\nThe old text that stood after the rule.");
    const hand = "a-note-written-by-hand";
    writeFileSync(noteFile(hand), BOM + read(noteFile(hand)).replace(/\n---\n\nThe old text that stood before/, "\n--- \n\nThe old text that stood before"), "utf8");
    const body = join(BASE, "new-body.md");
    writeFileSync(body, "The new body, which replaces everything the note said before it.\n", "utf8");
    r = node("rewrite.mjs", ["--note", hand, "--file", body, "--why", "rewritten whole"]);
    const now = read(noteFile(hand));
    check("a note with a byte order mark and a closing line followed by a space is rewritten whole: nothing of the old text stays in front", r.ok && now.includes("The new body, which replaces") && !now.includes("The old text that stood") && now.startsWith(BOM), r.out + now);
    r = mod(`import { parseFiche } from ${url("lib.mjs")}; console.log(JSON.stringify(parseFiche(process.argv[1]).fm.title));`, [noteFile(hand)]);
    check("and it is still a note the brain reads", r.ok && json(r.out) === "A note written by hand", r.out);
  }

  // ------------------------------------------------------------------- promote
  console.log("\nValidating a note (promote.mjs)");
  {
    capture("A seed to validate", "What the machine wrote, for the person to validate.\n\nA second paragraph.");
    const slug = "a-seed-to-validate";
    writeFileSync(noteFile(slug), read(noteFile(slug)).replace(/\r?\n/g, "\r\n").replace(/^updated: .*$/m, `updated: ${day(4)}`), "utf8");
    const before = read(noteFile(slug));
    r = node("promote.mjs", ["--note", slug, "--who", "ai"]);
    check("an AI is refused: only the person validates a note", !r.ok && r.status === 1 && json(r.out).ok === false && /only the person/.test(json(r.out).error) && read(noteFile(slug)) === before, r.out);
    r = node("promote.mjs", ["--note", slug], { env: { HVBRAIN_WHO: "ai:documents" } });
    check("a background Claude of the brain is an AI even when it does not say so", !r.ok && /only the person/.test(r.out) && read(noteFile(slug)) === before, r.out);
    r = node("promote.mjs", ["--note", slug]);
    const done = r.ok ? json(r.out) : {};
    const after = read(noteFile(slug));
    const changed = before.split("\r\n").map((l, i) => [l, after.split("\r\n")[i]]).filter(([a, b]) => a !== b);
    check(
      "the person validates a note: one line of JSON, only the status and the date change, the line endings stay",
      r.ok && r.out.trim().split("\n").length === 1 && done.ok === true && done.note === slug && done.status === "trusted" && Boolean(done.event) && changed.length === 2 && changed.some(([, b]) => b === "status: trusted") && changed.some(([, b]) => b === `updated: ${day()}`) && !/[^\r]\n/.test(after),
      r.out + JSON.stringify(changed),
    );
    const event = liveLines().find((e) => e.id === done.event) ?? {};
    check("the validation is in the brain's journal, with who made it", event.act === "write" && event.what === "validated" && event.who === "person" && event.note === slug, JSON.stringify(event));
    r = node("promote.mjs", ["--note", slug, "--to", "trusted"]);
    check("already validated: said, nothing written", r.ok && json(r.out).unchanged === true && json(r.out).status === "trusted" && read(noteFile(slug)) === after, r.out);
    r = node("undo.mjs", [done.event]);
    check("a validation is taken back like any other write: the note is a seed again, as it was", r.ok && read(noteFile(slug)) === before, r.out + read(noteFile(slug)));
    node("promote.mjs", ["--note", slug]);
    r = node("promote.mjs", ["--note", slug, "--to", "seed", "--who", "ai"]);
    check("a note is sent back to seed, by the person or by an AI", r.ok && json(r.out).status === "seed" && /^status: seed\r$/m.test(read(noteFile(slug))) && liveLines().at(-1).what === "unvalidated", r.out);
    r = node("promote.mjs", ["--note", "a-note-that-does-not-exist"]);
    check("a note that does not exist is an error said in JSON, with the exit code 1", !r.ok && r.status === 1 && json(r.out).ok === false && /no note named/.test(json(r.out).error), r.out);
    writeFileSync(noteFile(slug), read(noteFile(slug)).replace(/^status: seed(?=\r?$)/m, "status: archived"), "utf8");
    r = node("promote.mjs", ["--note", slug]);
    check("an archived note is not validated here", !r.ok && /archived/.test(json(r.out).error), r.out);
    r = node("promote.mjs", ["--note", slug, "--to", "published"]);
    check("a state that is not one is refused", !r.ok && json(r.out).ok === false, r.out);
    // Several notes at once: each its own write in the journal, undone alone.
    capture("A second seed", "Another text the machine wrote, for the person to validate.");
    capture("A third seed", "A third text the machine wrote, for the person to validate.");
    node("promote.mjs", ["--note", "a-third-seed"]);
    const second = read(noteFile("a-second-seed"));
    r = node("promote.mjs", ["--notes", "a-second-seed,a-third-seed,a-note-that-does-not-exist,a-seed-to-validate"]);
    const batch = r.ok ? json(r.out) : {};
    check(
      "several notes at once: one line of JSON, what was done, what was already so, what was refused and why",
      r.ok && r.out.trim().split("\n").length === 1 && batch.ok === true && JSON.stringify(batch.done?.map((d) => d.note)) === JSON.stringify(["a-second-seed"]) && JSON.stringify(batch.unchanged) === JSON.stringify(["a-third-seed"]) && batch.refused?.length === 2 && batch.refused.every((x) => x.note && x.error),
      r.out,
    );
    r = node("undo.mjs", [batch.done?.[0]?.event ?? "none"]);
    check("each note of a batch is a write of its own, undone alone", r.ok && read(noteFile("a-second-seed")) === second && /^status: trusted$/m.test(read(noteFile("a-third-seed"))), r.out);
    r = node("promote.mjs", ["--notes", "a-second-seed", "--who", "ai"]);
    check("a batch is refused to an AI as a whole", !r.ok && json(r.out).ok === false && /only the person/.test(json(r.out).error) && read(noteFile("a-second-seed")) === second, r.out);
    // (The archived note is set back, so that the saves further on are not stopped by it.)
    writeFileSync(noteFile(slug), read(noteFile(slug)).replace(/^status: archived/m, "status: seed"), "utf8");
  }

  // --------------------------------------------------------------- taking a note out
  console.log("\nTaking a note out of the brain (reject.mjs)");
  {
    const slug = "an-idea-nobody-wanted";
    const title = "An idea nobody wanted";
    capture(title, "What a machine wrote, and the person does not want.", ["--source", "claude://session/none"]);
    capture("A note that links to it", "It speaks of [[an-idea-nobody-wanted]], long enough to be a body.", ["--links", slug]);
    const before = read(noteFile(slug));
    r = node("reject.mjs", ["--note", slug, "--who", "ai"]);
    const asAi = node("reject.mjs", ["--note", slug], { env: { HVBRAIN_WHO: "ai:documents" } });
    check("no AI takes a note out, even one that does not say so", !r.ok && !asAi.ok && /only the person/.test(r.out + asAi.out) && read(noteFile(slug)) === before, r.out + asAi.out);
    r = node("reject.mjs", ["--note", slug]);
    const done = r.ok ? json(r.out) : {};
    check("the person takes a note out: one line of JSON, the file is gone, the notes that link to it are counted", r.ok && r.out.trim().split("\n").length === 1 && done.note === slug && done.title === title && done.linked === 1 && !existsSync(noteFile(slug)), r.out);
    const event = liveLines().find((e) => e.id === done.event) ?? {};
    check("the journal says what left, its title and its source", event.act === "write" && event.what === "rejected" && event.who === "person" && event.title === title && event.source === "claude://session/none", JSON.stringify(event));
    r = capture(title, "Written again by a judge, in other words.", [], { env: { HVBRAIN_WHO: "ai:documents" } });
    const forced = capture(title, "Written again by a judge, in other words.", ["--again"], { env: { HVBRAIN_WHO: "ai:documents" } });
    check("a judge does not write it again, even by asking to", !r.ok && !forced.ok && /took this note out/.test(r.out) && !existsSync(noteFile(slug)), r.out + forced.out);
    r = capture(title, "Written again in a conversation.");
    check("nor a conversation that does not know, which is told how when the person asks", !r.ok && /--again/.test(r.out) && !existsSync(noteFile(slug)), r.out);
    r = node("undo.mjs", [done.event]);
    check("taken back, the note is there as it was", r.ok && read(noteFile(slug)) === before, r.out);
    r = node("undo.mjs", [done.event]);
    check("a removal is taken back once", !r.ok && read(noteFile(slug)) === before, r.out);
    r = node("reject.mjs", ["list"]);
    check("and it is no longer one of those taken out", r.ok && json(r.out).notes.length === 0, r.out);
    const second = json(node("reject.mjs", ["--note", slug]).out);
    r = capture(title, "The person wants it after all.", ["--again"]);
    const listed = json(node("reject.mjs", ["list"]).out).notes;
    check("on the person's word it is written again, and wanted from then on", r.ok && existsSync(noteFile(slug)) && listed.length === 0, r.out + JSON.stringify(listed));
    r = node("undo.mjs", [second.event]);
    check("an old removal is not put back over a note that is there", !r.ok && /there again/.test(r.out) && read(noteFile(slug)).includes("after all"), r.out);

    // The text no longer kept on this computer: the save gives it back.
    git("add", "vault"); git("commit", "-q", "-m", "zone: before the removal");
    const saved = read(noteFile(slug));
    const third = json(node("reject.mjs", ["--note", slug]).out);
    for (const f of readdirSync(join(HB, "undo")).filter((f) => f.endsWith("-removed.json"))) rmSync(join(HB, "undo", f));
    git("add", "-u", "vault"); git("commit", "-q", "-m", "zone: the removal");
    r = node("undo.mjs", [third.event]);
    check("without the text kept on this computer, the last save that held the note gives it back", r.ok && read(noteFile(slug)).replace(/\r\n/g, "\n") === saved.replace(/\r\n/g, "\n"), r.out);

    writeFileSync(noteFile("a-domain-of-the-zone"), read(noteFile(slug)).replace(/^type: .*$/m, "type: domain"), "utf8");
    r = node("reject.mjs", ["--note", "a-domain-of-the-zone"]);
    rmSync(noteFile("a-domain-of-the-zone"));
    check("the note of a domain is not taken out", !r.ok && /domain/.test(r.out), r.out);
    r = node("reject.mjs", ["--note", "a-note-that-does-not-exist"]);
    check("a note that does not exist is an error said in JSON", !r.ok && json(r.out).ok === false && /no note named/.test(r.out), r.out);

    // A source that had only recognised the note, and one that wrote it.
    node("sources.mjs", ["add", "shelf", "--kind", "script", "--type", "note", "--domains", "work"]);
    const shelf = join(BRAIN, "sources", "shelf");
    writeFileSync(join(shelf, "run.mjs"), 'import { readFileSync } from "node:fs";\nfor (const x of JSON.parse(readFileSync("data.json", "utf8"))) console.log(JSON.stringify(x));\n', "utf8");
    writeFileSync(join(shelf, "data.json"), JSON.stringify([{ id: "one", title: "A book of the shelf", body: "What the source says of the first book." }]), "utf8");
    node("sources.mjs", ["trust", "shelf"]);
    const go = () => json(node("sources.mjs", ["run", "shelf"]).out).runs[0];
    const made = go();
    node("reject.mjs", ["--note", "a-book-of-the-shelf"]);
    rmSync(join(shelf, "seen.json"), { force: true });
    writeFileSync(join(shelf, "data.json"), JSON.stringify([
      { id: "one", title: "A book of the shelf, second edition", body: "What the source says of the first book." },
      { id: "two", title: "Another book", body: "It cites the first one, long enough.", links: ["a-book-of-the-shelf"] },
    ]), "utf8");
    const again = go();
    check("a source does not bring back what was taken out, even without its memory and under a new title, and its other notes are still written", made.created === 1 && again.created === 1 && again.refused.length === 0 && !existsSync(noteFile("a-book-of-the-shelf")) && !existsSync(noteFile("a-book-of-the-shelf-second-edition")) && existsSync(noteFile("another-book")), JSON.stringify([made, again]));

    // The ledger of a folder.
    const folder = join(BASE, "writings-of-the-zone");
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "a.md"), "A text of the folder.", "utf8");
    node("ledger.mjs", ["open", "zone-writings", "--from", folder]);
    const item = json(node("ledger.mjs", ["next", "zone-writings"]).out).next[0];
    capture("A text of the folder", "The text, taken in by the brain.", ["--source", item.ref]);
    const taken = json(node("ledger.mjs", ["next", "zone-writings"]).out);
    node("reject.mjs", ["--note", "a-text-of-the-folder"]);
    r = node("ledger.mjs", ["next", "zone-writings"]);
    const after = json(r.out);
    check("a ledger sets the item of a note taken out aside, instead of asking for it again", taken.notes === 1 && after.left === 0 && after.reasons?.["taken out of the brain by the person"] === 1, r.out);

    r = mod(`import { rejectedLines } from ${url("rejected.mjs")}; const now = Date.now(); const one = (title, days) => ({ id: "x", at: new Date(now - days * 86400000).toISOString(), note: "n", title, source: "" }); console.log(JSON.stringify({ told: rejectedLines(false, [one("Recent  one", 2), one("Old one", 400)], now), none: rejectedLines(false, [], now), many: rejectedLines(true, Array.from({ length: 90 }, (_, i) => one("T" + i, 1)), now).filter((l) => l.startsWith("- ")).length }));`);
    const said = r.ok ? json(r.out) : {};
    check("a judge is told the recent titles, one line each, forty at most, and nothing when there is none", said.told?.includes("- Recent one") && !said.told.some((l) => l.includes("Old one")) && said.none?.length === 0 && said.many === 40, r.out);
  }

  // --------------------------------------------------------------- notes, units
  console.log("\nWhat a note may hold (audit 7 and the notes at the end)");
  {
    const brainJson = join(BRAIN, "brain.json");
    const keptBrain = read(brainJson);
    writeFileSync(brainJson, JSON.stringify({ ...JSON.parse(keptBrain), neverWrite: ["§"], data: { tool: {} } }, null, 2), "utf8");
    capture("A note for a zone", "A note a source keeps a figure in, long enough to be a body.");
    r = mod(`import { config } from ${url("lib.mjs")}; import { createNote, writeZone } from ${url("notes.mjs")}; const out = {}; try { writeZone("a-note-for-a-zone", "figures", "A title with the sign § in it", config()); out.zone = "written"; } catch (e) { out.zone = e.message; } try { createNote({ title: "A record with a field", type: "note", domains: ["work"], body: "A record a source wrote.", fields: { headline: "A headline with the sign § in it" } }, config()); out.field = "written"; } catch (e) { out.field = e.message; } try { const c = createNote({ title: "A record with a clean field", type: "note", domains: ["work"], body: "A record a source wrote.", source: "files://a/name with § in it.docx", fields: { headline: "A clean headline" } }, config()); out.clean = c.slug; } catch (e) { out.clean = "refused: " + e.message; } console.log(JSON.stringify(out));`);
    const said = r.ok ? json(r.out) : {};
    check("what a brain never writes is refused in a machine zone and in a field a source adds", /never writes/.test(said.zone ?? "") && /never writes/.test(said.field ?? "") && !read(noteFile("a-note-for-a-zone")).includes("§"), r.out);
    check("but not in an address: a source is named as it is named where it lives", said.clean === "a-record-with-a-clean-field", r.out);
    r = mod(`import { config, parseFiche } from ${url("lib.mjs")}; import { createNote } from ${url("notes.mjs")}; const c = createNote({ title: "A note that routes to data", type: "note", domains: ["work"], body: "A note that says where its data lives.", data: ["tool://clients/o'brien,ltd", "tool://clients/plain"] }, config()); console.log(JSON.stringify(parseFiche(process.argv[1] + "/" + c.rel).fm.data));`, [BRAIN]);
    check("two addresses of data, one with a comma and an apostrophe, are read back as two", r.ok && JSON.stringify(json(r.out)) === JSON.stringify(["tool://clients/o'brien,ltd", "tool://clients/plain"]), r.out);
    writeFileSync(brainJson, keptBrain, "utf8");
    r = mod(`import { nearTwin } from ${url("notes.mjs")}; const note = "---\\ntitle: x\\n---\\n\\nThe shop opens again next Monday morning.\\n"; console.log(JSON.stringify({ longer: nearTwin("The shop opens again next Monday morning, and the client signed the contract for three years with a first payment in January.", note), same: nearTwin("Next Monday morning the shop opens again.", note) }));`);
    check("a longer fact that takes up a short paragraph and brings something new is not refused as its twin; the same fact said again still is", r.ok && json(r.out).longer === null && typeof json(r.out).same === "string", r.out);
    capture("A note with a twin", "The shop opens again next Monday morning after the works.");
    r = node("fact.mjs", ["--note", "a-note-with-a-twin", "--text", "After the works the shop opens again next Monday morning.", "--from", "test://mail/9"]);
    const refusal = liveLines().filter((e) => e.what === "refused").at(-1) ?? {};
    check("a fact refused as a near twin keeps its text in the journal", !r.ok && /nearly the same/.test(r.out) && refusal.text === "After the works the shop opens again next Monday morning.", r.out + JSON.stringify(refusal));
  }

  // -------------------------------------------------------------------- ledger
  console.log("\nThe ledgers (audit 6)");
  {
    const folder = join(BASE, "chapters");
    mkdirSync(folder, { recursive: true });
    for (const n of [1, 2, 3]) writeFileSync(join(folder, `Chapitre #${n}.txt`), `The text of chapter ${n}.`, "utf8");
    r = node("ledger.mjs", ["open", "chapters", "--from", folder]);
    const opened = json(r.out);
    const items = json(node("ledger.mjs", ["next", "chapters"]).out).next;
    capture("The first chapter", "What the first chapter says.", ["--source", items[0].ref]);
    let l = json(node("ledger.mjs", ["next", "chapters"]).out);
    check("files whose names differ after a # are different items: a note that names the first one leaves the two others to do", opened.counted === 3 && l.notes === 1 && l.left === 2 && l.next.map((i) => i.n).join() === "2,3", JSON.stringify(l));
    r = node("ledger.mjs", ["done", "chapters", items[2].ref, "--note", "the-first-chapter"]);
    const kept = readJ(join(BRAIN, "sources", "_ingest", "chapters.json"));
    check("an item named by its reference is the one marked, not the first that looks like it", r.ok && kept.items[2].state === "note" && kept.items[1].state === "todo", JSON.stringify(kept.items));
    writeFileSync(join(folder, "Chapitre #4.txt"), "The text of chapter 4.", "utf8");
    r = node("ledger.mjs", ["open", "chapters", "--from", folder]);
    check("and a new one is added when the source is taken up again", r.ok && json(r.out).added === 1 && json(r.out).counted === 4, r.out);
    const list = join(BASE, "list.txt");
    writeFileSync(list, [...Array(8).keys()].map((i) => `https://example.invalid/article-${i}#top`).join("\n"), "utf8");
    node("ledger.mjs", ["open", "articles", "--list", list]);
    const eight = await Promise.all([...Array(8).keys()].map((i) => nodeAsync("ledger.mjs", ["skip", "articles", String(i + 1), "--why", `reason number ${i}`])));
    l = json(node("ledger.mjs", ["next", "articles"]).out);
    check("eight readers that each set an item aside at the same moment: the eight are kept", eight.every((x) => x.ok) && l.skipped === 8 && l.left === 0, JSON.stringify(l) + eight.map((x) => x.err).join(""));
    capture("An article by its address", "What the article says.", ["--source", "https://example.invalid/article-3"]);
    node("ledger.mjs", ["open", "web", "--list", list]);
    l = json(node("ledger.mjs", ["next", "web"]).out);
    check("the fragment of a web address still names the same page", l.notes === 1 && l.left === 7, JSON.stringify(l));
    const file = join(BRAIN, "sources", "_ingest", "web.json");
    writeFileSync(file, "{ a ledger cut in the middle", "utf8");
    r = node("ledger.mjs", ["open", "web", "--list", list]);
    check("a ledger that is there and cannot be read is not started again over itself", !r.ok && /cannot be read/.test(r.out) && read(file) === "{ a ledger cut in the middle", r.out);
    rmSync(file, { force: true });
    // A note that cannot be read for a moment does not send its item back to do.
    const chapter = noteFile("the-first-chapter");
    const good = read(chapter);
    writeFileSync(chapter, good.replace("---\n", "---\nthis line is not front matter\n"), "utf8");
    l = json(node("ledger.mjs", ["next", "chapters"]).out);
    writeFileSync(chapter, good, "utf8");
    check("a note that cannot be read for a moment keeps its items", l.notes === 2 && readJ(join(BRAIN, "sources", "_ingest", "chapters.json")).items[2].note === "the-first-chapter", JSON.stringify(l));
  }

  // -------------------------------------------------------------------- memory
  console.log("\nThe memory of the AI (audit 4, 5 and the notes at the end)");
  {
    const mem = (...a) => node("memory.mjs", a);
    const projects = join(HOME, ".claude", "projects");
    const settings = join(HOME, ".claude", "settings.json");
    const put = (rel, text) => {
      mkdirSync(dirname(join(projects, rel)), { recursive: true });
      writeFileSync(join(projects, rel), text, "utf8");
    };
    const memoryBlock = () => json(node("start.mjs", ["state"]).out).session.blocks.find((b) => b.id === "memory") ?? {};
    put("p1/memory/MEMORY.md", "- [A](a.md)\n- [B](b.md)\n");
    put("p1/memory/a.md", "The first thing the AI learnt.\n");
    put("p1/memory/b.md", "The second thing the AI learnt.\n");
    put("p2/memory/c.md", "A third thing, in another project.\n");
    // THE HOOKS DO NOT RUN HERE (a managed computer, hooks switched off): the memory stays the AI's.
    const trace = join(HB, "hooks-seen");
    const kept = () => existsSync(join(projects, "p1", "memory", "a.md")) && !(existsSync(settings) && /autoMemoryEnabled/.test(read(settings))) && readJ(CONFIG).memory?.lock !== true;
    rmSync(trace, { force: true });
    check("without the plugin's hooks, the count says so", json(mem("find").out).hooksOff === true && json(mem("state").out).hooksOff === true);
    mem("backup");
    const refusals = [mem("archive"), mem("lock", "on"), mem("bring")];
    check("and nothing is moved nor closed: archive, lock and bring refuse, with the reason", refusals.every((x) => !x.ok && json(x.out).reason === "hooks-off") && kept(), refusals.map((x) => x.out).join(" "));
    check("the start keeps the memory for later instead of coming back to it at each step", memoryBlock().state === "later" && memoryBlock().hooksOff === true, JSON.stringify(memoryBlock()));
    check("the status says it", json(node("status.mjs", ["--json"]).out).hooksOff === true);
    const pass = (env = {}) => run("node", [join(SCRIPTS, "hook-locks.mjs"), "--computer-home", HOME], { input: JSON.stringify({ tool_name: "Bash", tool_input: { command: "ls" } }), env });
    pass({ HVBRAIN_HOST: "codex" });
    check("the hooks of another AI are no proof for this one", !existsSync(trace));
    pass();
    check("one pass of the lock is the proof: the memory is to do again", existsSync(trace) && !json(mem("find").out).hooksOff && memoryBlock().state === "todo", JSON.stringify(memoryBlock()));
    const old = new Date(Date.now() - 2 * 3600_000);
    utimesSync(trace, old, old);
    check("a proof two hours old is none", json(mem("archive").out).reason === "hooks-off" && kept());
    pass();
    mem("backup");
    // A run cut short after two moves: the plan was written, two files moved, no ledger opened.
    const today = day();
    const plan = { day: today, at: new Date().toISOString(), files: ["p1/memory/MEMORY.md", "p1/memory/a.md", "p1/memory/b.md", "p2/memory/c.md"].map((rel) => ({ project: rel.split("/")[0], from: join(projects, rel), to: join(projects, rel.replace("/memory/", `/memory-archive-${today}/`)), bytes: 30 })) };
    writeFileSync(join(HB, "memory-archive-plan.json"), JSON.stringify(plan), "utf8");
    for (const f of plan.files.slice(1, 3)) {
      mkdirSync(dirname(f.to), { recursive: true });
      renameSync(f.from, f.to);
    }
    check("a run of the archive that was cut short is seen: the state says so, and the block of the start is to do, never done", json(mem("state").out).pending === true && memoryBlock().state === "todo" && memoryBlock().pending === true, JSON.stringify(memoryBlock()));
    r = mem("archive");
    const archived = json(r.out);
    const inLedgers = json(node("ledger.mjs", ["state"]).out).ledgers.filter((x) => x.name.startsWith("memory-"));
    const refs = inLedgers.flatMap((x) => json(node("ledger.mjs", ["next", x.name, "--n", "20"]).out).next.map((i) => fwd(i.path)));
    check(
      "run again, it finishes: the files moved before the cut are in a ledger with the others, and nothing is listed twice",
      r.ok && archived.resumed === true && plan.files.every((f) => refs.filter((p) => p === fwd(f.to)).length === 1) && refs.length === 4 && !existsSync(join(HB, "memory-archive-plan.json")) && json(mem("state").out).pending === undefined,
      r.out + JSON.stringify(refs),
    );
    // The page the plugin left, with a line the AI added under it.
    const page = join(projects, "p1", "memory", "MEMORY.md");
    const pure = read(page);
    check("the page the plugin leaves is not a memory", pure.includes("hypervibe-brain:memory") && json(mem("find").out).files === 0);
    writeFileSync(page, `${pure}\n- The person prefers short answers (learnt today).\n`, "utf8");
    check("with a line the AI added under it, it is a file of the memory again: counted, so backed up and brought in", json(mem("find").out).files === 1 && memoryBlock().state === "todo", JSON.stringify(memoryBlock()));
    writeFileSync(page, pure, "utf8");
    // A second pass on one new file, then the archives are lost.
    put("p1/memory/d.md", "A fourth thing, learnt after the first pass.\n");
    mem("backup");
    r = mem("archive");
    for (const p of ["p1", "p2"]) for (const n of readdirSync(join(projects, p)).filter((x) => x.startsWith("memory-archive-"))) rmSync(join(projects, p, n), { recursive: true, force: true });
    r = mem("restore", "--backup");
    const back = json(r.out);
    check(
      "restored from the backups, every file comes back, not only those of the last backup",
      r.ok && back.restored === 5 && read(join(projects, "p1", "memory", "a.md")).includes("first thing") && read(join(projects, "p2", "memory", "c.md")).includes("third thing") && read(join(projects, "p1", "memory", "d.md")).includes("fourth thing") && read(page).includes("[A](a.md)"),
      r.out,
    );
    // Lifting the lock when Claude Code's settings cannot be read.
    writeFileSync(settings, JSON.stringify({ theme: "dark" }, null, 2), "utf8");
    r = mem("lock", "on");
    const locked = r.ok && readJ(settings).autoMemoryEnabled === false && readJ(CONFIG).memory.lock === true;
    writeFileSync(settings, "{ \"theme\": \"dark\", ", "utf8");
    r = mem("restore");
    const lifted = json(r.out);
    const hook = run("node", [join(SCRIPTS, "hook-memory.mjs")], { input: JSON.stringify({ tool_name: "Write", tool_input: { file_path: join(projects, "p1", "memory", "new.md") } }) });
    check(
      "a restore that could not give Claude Code's setting back says so, and still lifts the plugin's own guard",
      locked && !r.ok && lifted.ok === false && lifted.lock === false && /autoMemoryEnabled/.test(lifted.error) && readJ(CONFIG).memory.lock === false && hook.out.trim() === "" && read(settings) === "{ \"theme\": \"dark\", ",
      r.out + hook.out,
    );
    writeFileSync(settings, JSON.stringify({ theme: "dark", autoMemoryEnabled: false }, null, 2), "utf8");
    r = mem("lock", "off");
    check("the settings repaired, lifting again gives the setting back as it was", r.ok && !Object.hasOwn(readJ(settings), "autoMemoryEnabled") && readJ(settings).theme === "dark" && readJ(CONFIG).memory.autoMemoryOwed === undefined, r.out + read(settings));
  }

  // --------------------------------------------------------------- rules block
  console.log("\nThe block of rules in the global instructions (a note at the end of the audit)");
  {
    const file = join(BASE, "CLAUDE-of-the-zone.md");
    writeFileSync(file, "# My own rules\n\nRule A, written by the person.\n", "utf8");
    const block = () => node("rules-block.mjs", ["--file", file, "--lang", "en"]);
    block();
    writeFileSync(file, `${read(file)}\n## Written after the block\n\nRule B, written by the person.\n`, "utf8");
    writeFileSync(file, read(file).replace("<!-- /hypervibe-brain:rules -->\n", ""), "utf8");
    block();
    r = block();
    const text = read(file);
    check(
      "a block whose closing mark is gone never takes the person's own rules with it",
      r.ok && text.includes("Rule A, written by the person.") && text.includes("Rule B, written by the person.") && text.split("<!-- hypervibe-brain:rules -->").length === 2 && text.split("<!-- /hypervibe-brain:rules -->").length === 2 && text.split("## The brain's rules").length === 2,
      text,
    );
  }

  // ---------------------------------------------------------------------- save
  console.log("\nThe save (audit 8 and 13)");
  {
    node("save.mjs", ["--now"]);
    node("capture.mjs", ["--title", "A note in conflict", "--type", "note", "--domains", "work"], { input: "The line both sides will change.\n\nA line nobody changes." });
    const slug = "a-note-in-conflict";
    const rel = `vault/notes/${slug}.md`;
    const change = (to) => writeFileSync(noteFile(slug), read(noteFile(slug)).replace(/^The line .*$/m, to), "utf8");
    node("save.mjs", ["--now"]);
    git("checkout", "-q", "-b", "other");
    change("The line as the other side wrote it.");
    git("commit", "-q", "-m", "the other side", "--", rel);
    git("checkout", "-q", "main");
    change("The line as this side wrote it.");
    git("commit", "-q", "-m", "this side", "--", rel);
    const merged = git("merge", "other");
    const head = git("rev-parse", "HEAD").out.trim();
    r = node("save.mjs", ["--now"]);
    check(
      "a merge left half done: the save stands aside and says so, and no conflict marker is committed",
      !merged.ok && read(noteFile(slug)).includes("<<<<<<<") && !r.ok && /half done/.test(r.out) && git("rev-parse", "HEAD").out.trim() === head && git("ls-files", "-u").out.trim() !== "",
      r.out,
    );
    git("merge", "--abort");
    // A stash given back by hand that met a change: unmerged, without a merge in progress.
    change("The line as a session was writing it.");
    git("stash", "push", "-q", "--", rel);
    change("The line as a save committed it meanwhile.");
    git("commit", "-q", "-m", "committed meanwhile", "--", rel);
    const popped = git("stash", "pop");
    r = node("save.mjs", ["--now"]);
    check(
      "a file left unmerged by a stash given back by hand is never saved as it is, and is not marked as solved",
      !popped.ok && read(noteFile(slug)).includes("<<<<<<<") && !r.ok && /in conflict/.test(r.out) && git("ls-files", "-u").out.trim() !== "" && !git("show", `HEAD:${rel}`).out.includes("<<<<<<<"),
      r.out,
    );
    git("checkout", "-q", "--theirs", "--", rel);
    git("add", "--", rel);
    git("stash", "drop", "-q");
    // Files whose names read as patterns.
    mkdirSync(join(BRAIN, "sources", "zone"), { recursive: true });
    writeFileSync(join(BRAIN, "sources", "zone", "a[1].txt"), "named with brackets\n", "utf8");
    writeFileSync(join(BRAIN, "sources", "zone", "a1.txt"), "named without\n", "utf8");
    r = node("save.mjs", ["--now"]);
    check("a file whose name reads as a pattern is saved as the file it is", r.ok && git("status", "--porcelain", "--", "sources/zone").out.trim() === "" && git("ls-files", "sources/zone").out.includes("a[1].txt"), r.out + git("status", "--porcelain").out);
    // A file being written beside its place by another program.
    writeFileSync(join(BRAIN, "sources", "zone", "state.json.4242.tmp"), "half", "utf8");
    writeFileSync(join(BRAIN, "sources", "zone", "state.json"), "{}\n", "utf8");
    r = node("save.mjs", ["--now"]);
    check("a file being written beside its place is not taken for a file to save", r.ok && !git("ls-files", "sources/zone").out.includes(".tmp") && git("ls-files", "sources/zone").out.includes("state.json"), r.out);
    rmSync(join(BRAIN, "sources", "zone", "state.json.4242.tmp"), { force: true });
    // A note deleted is saved as deleted (the paths are names, not patterns).
    rmSync(noteFile("the-same-news-twice"), { force: true });
    r = node("save.mjs", ["--now"]);
    check("a note removed is saved as removed", r.ok && !git("ls-files", "vault/notes").out.includes("the-same-news-twice"), r.out);

    // What this brain never writes, in a note, and a commit hook of its own that refuses it.
    const brainJson = join(BRAIN, "brain.json");
    const keptBrain = read(brainJson);
    writeFileSync(brainJson, JSON.stringify({ ...JSON.parse(keptBrain), neverWrite: ["§"] }, null, 2), "utf8");
    const hookFile = join(BRAIN, ".git", "hooks", "pre-commit");
    writeFileSync(hookFile, "#!/bin/sh\nif git diff --cached --name-only -z -- vault | xargs -0 grep -l '§' -- 2>/dev/null | grep -q .; then echo 'refused: a forbidden sign'; exit 1; fi\nexit 0\n", { encoding: "utf8", mode: 0o755 });
    capture("A note the hook lets pass", "A text this brain can write.");
    capture("A note the hook refuses", "A text this brain can write, for now.");
    writeFileSync(noteFile("a-note-the-hook-refuses"), `${read(noteFile("a-note-the-hook-refuses"))}\nA line added by hand with the sign § in it.\n`, "utf8");
    r = node("save.mjs", ["--now"]);
    const tracked = git("ls-tree", "-r", "--name-only", "HEAD", "--", "vault/notes").out;
    check(
      "a note that holds what the brain never writes no longer stops every save: it is set aside and named, the rest is saved",
      !r.ok && /never writes/.test(r.out) && /a-note-the-hook-refuses/.test(r.out) && /saved: /.test(r.out) && tracked.includes("a-note-the-hook-lets-pass") && !tracked.includes("a-note-the-hook-refuses"),
      r.out,
    );
    rmSync(noteFile("a-note-the-hook-refuses"), { force: true });
    writeFileSync(brainJson, keptBrain, "utf8");
    // A REFUSAL HOLDS BACK WHAT IT NAMES, NOTHING ELSE (2026-12-24). A brain's own hook, for a
    // reason the plugin does not know, naming a note by its path in the vault, one at a time.
    writeFileSync(hookFile, "#!/bin/sh\nfor f in $(git diff --cached --name-only --no-renames --diff-filter=AM -- vault sources); do if grep -q 'NOT-HERE' \"$f\"; then echo \"[own] refused:\" >&2; echo \"  ${f#vault/} : a source of its own reasons\" >&2; exit 1; fi; done\nexit 0\n", { encoding: "utf8", mode: 0o755 });
    capture("Held one", "NOT-HERE, says the hook of this brain.");
    capture("Held two", "NOT-HERE either, says the hook of this brain.");
    capture("Held one and a half", "Its name starts like another's, and nobody refuses it.");
    writeFileSync(join(BRAIN, "sources", "zone", "state.json"), '{ "saved": "with the rest" }\n', "utf8");
    rmSync(noteFile("a-note-the-hook-lets-pass"), { force: true });
    r = node("save.mjs", ["--now"]);
    let kept = git("ls-tree", "-r", "--name-only", "HEAD").out;
    const staged = git("diff", "--cached", "--name-only").out.trim();
    check(
      "notes a brain's own hook refuses, one at a time, are set aside with its words, and the rest is saved: a new note, a removal, what programs write",
      !r.ok && /NOT saved, refused by the check before a commit \(notes\/held-one\.md : a source of its own reasons\): vault\/notes\/held-one\.md/.test(r.out) && /: vault\/notes\/held-two\.md/.test(r.out) && /saved: /.test(r.out)
        && kept.includes("held-one-and-a-half.md") && !/held-one\.md|held-two\.md/.test(kept) && !kept.includes("a-note-the-hook-lets-pass") && git("show", "HEAD:sources/zone/state.json").out.includes("with the rest"),
      r.out + kept.split("\n").filter((l) => /held|lets-pass/.test(l)).join(" "),
    );
    check("what was refused is not left staged for the next commit of another session", staged === "", staged);
    // A refusal that names no file is the refusal of the whole save.
    writeFileSync(hookFile, "#!/bin/sh\necho 'the scanner is missing' >&2\nexit 1\n", { encoding: "utf8", mode: 0o755 });
    rmSync(noteFile("held-one"), { force: true });
    rmSync(noteFile("held-two"), { force: true });
    rmSync(noteFile("held-one-and-a-half"), { force: true });
    capture("Written while the hook refuses all", "A text like any other.");
    r = node("save.mjs", ["--now"]);
    check("a refusal that names no file stays the refusal of the whole save, with its reason, and leaves nothing staged", !r.ok && /NOT saved: the scanner is missing/.test(r.out) && !/^saved/m.test(r.out) && git("diff", "--cached", "--name-only").out.trim() === "", r.out + git("status", "--porcelain").out);
    // THE SAVE AFTER A FAILED ONE. What an older version left staged (a removal, a new file gone since) stopped every save.
    rmSync(hookFile, { force: true });
    writeFileSync(join(BRAIN, "sources", "zone", "gone-since.json"), "{}\n", "utf8");
    git("add", "-A");
    rmSync(join(BRAIN, "sources", "zone", "gone-since.json"), { force: true });
    const left = git("diff", "--cached", "--no-renames", "--name-status").out;
    r = node("save.mjs", ["--now"]);
    kept = git("ls-tree", "-r", "--name-only", "HEAD").out;
    check(
      "a save goes through what a failed one left staged: a removal already staged, a new file gone since",
      /^D\tvault\/notes\/held-one-and-a-half\.md/m.test(left) && /^A\tsources\/zone\/gone-since\.json/m.test(left) && r.ok && /^saved: /m.test(r.out) && !kept.includes("held-one-and-a-half") && kept.includes("written-while-the-hook-refuses-all") && git("status", "--porcelain").out.trim() === "",
      left + r.out + git("status", "--porcelain").out,
    );
    // GITLEAKS REFUSES WITHOUT NAMING (2026-12-29): a stand-in that reads the index it is given, and .gitleaksignore, as it does.
    const fakeLeaks = join(BASE, "gitleaks.mjs");
    writeFileSync(fakeLeaks, `import { execFileSync } from "node:child_process"; import { existsSync, readFileSync, writeFileSync } from "node:fs";
const ok = existsSync(".gitleaksignore") ? readFileSync(".gitleaksignore", "utf8").split(/\\r?\\n/) : [];
const found = []; let file = ""; let n = 0;
for (const l of execFileSync("git", ["-c", "core.quotepath=off", "diff", "--cached", "-U0", "--no-renames"], { encoding: "utf8" }).split("\\n")) {
  if (l.startsWith("+++ ")) file = l.slice(6).trim(); else if (l.startsWith("@@")) n = Number(/\\+(\\d+)/.exec(l)[1]);
  else if (l.startsWith("+")) { if (l.includes("LOOKS-LIKE-A-KEY")) found.push({ File: file, StartLine: n, RuleID: "generic-api-key", Fingerprint: file + ":generic-api-key:" + n, Match: "the value itself" }); n++; }
}
const left = found.filter((f) => !ok.includes(f.Fingerprint)); const at = process.argv.indexOf("--report-path");
if (at > 0) writeFileSync(process.argv[at + 1], JSON.stringify(left));
if (left.length) { console.error("leaks found: " + left.length); process.exit(1); }
`, "utf8");
    writeFileSync(hookFile, `#!/bin/sh\nnode "${fwd(fakeLeaks)}" git --staged || { echo "[gitleaks] Commit BLOCKED - a secret was detected in your staged changes." >&2; exit 1; }\n`, { encoding: "utf8", mode: 0o755 });
    const asGitleaks = { env: { HVBRAIN_GITLEAKS: fakeLeaks } };
    const journalFile = `journal/${readdirSync(join(BRAIN, "journal")).filter((f) => f.endsWith(".jsonl")).at(-1)}`;
    capture("A title with LOOKS-LIKE-A-KEY in it", "What a person wrote about their keys.");
    const titled = "a-title-with-looks-like-a-key-in-it";
    capture("Saved beside the refused ones", "A text like any other.");
    writeFileSync(join(BRAIN, "sources", "zone", "of-a-session.txt"), "staged by another session\n", "utf8");
    git("add", "--", "sources/zone/of-a-session.txt");
    mod(`import { logEvent } from ${url("journal.mjs")}; logEvent({ act: "signal", who: "zone", title: "LOOKS-LIKE-A-KEY" });`);
    r = node("save.mjs", ["--now"], asGitleaks);
    kept = git("ls-tree", "-r", "--name-only", "HEAD").out;
    check(
      "what Gitleaks refuses without naming it is found and set aside, a note and the journal, with its line and never its value; the rest is saved",
      !r.ok && /^Gitleaks sees a secret in 2 file\(s\): not saved, the rest is\./m.test(r.out) && new RegExp(`NOT saved \\(generic-api-key, line \\d+\\): vault/notes/${titled}\\.md`).test(r.out.replace(/\\/g, "/")) && r.out.includes(`): ${journalFile}`) && /^saved: /m.test(r.out) && !r.out.includes("the value itself")
        && kept.includes("saved-beside-the-refused-ones") && !kept.includes(titled) && !git("show", `HEAD:${journalFile}`).out.includes("LOOKS-LIKE-A-KEY"),
      r.out,
    );
    r = node("save-secrets.mjs", ["check"], asGitleaks);
    check("what Gitleaks would refuse is said before a save too", r.ok && json(r.out).held.filter((h) => h.by === "gitleaks").length === 2, r.out);
    r = node("save-secrets.mjs", ["allow", journalFile], { env: { ...asGitleaks.env, HVBRAIN_WHO: "ai:judge" } });
    check("a background Claude does not answer for the person there either", !r.ok && !existsSync(join(BRAIN, ".gitleaksignore")), r.out);
    r = node("save-secrets.mjs", ["allow", journalFile], asGitleaks);
    const alone = node("save.mjs", ["--now"], asGitleaks);
    check("the person says one file holds none: it is saved, the other is still refused", r.ok && json(r.out).allowed >= 1 && !alone.ok && git("show", `HEAD:${journalFile}`).out.includes("LOOKS-LIKE-A-KEY") && !git("ls-tree", "-r", "--name-only", "HEAD").out.includes(titled), r.out + alone.out);
    node("save-secrets.mjs", ["allow", `vault/notes/${titled}.md`], asGitleaks);
    r = node("save.mjs", ["--now"], asGitleaks);
    check("both allowed, everything is saved and the save ends well", r.ok && /^saved: /m.test(r.out) && git("ls-tree", "-r", "--name-only", "HEAD").out.includes(titled), r.out);
    capture("Another LOOKS-LIKE-A-KEY title", "The person said nothing of this one.");
    r = node("save.mjs", ["--now"], { env: { HVBRAIN_GITLEAKS: join(BASE, "not-there.mjs") } });
    check("when Gitleaks cannot be asked, nothing leaves, and the reason is said in plain words", !r.ok && /NOT saved: Gitleaks, which looks for keys/.test(r.out) && !/^saved: /m.test(r.out), r.out);
    rmSync(noteFile("another-looks-like-a-key-title"), { force: true });
    rmSync(hookFile, { force: true });
    node("save.mjs", ["--now"]);
    // What another session staged before a commit that fails stays staged.
    writeFileSync(join(BRAIN, "sources", "zone", "of-another.txt"), "staged by another session\n", "utf8");
    git("add", "--", "sources/zone/of-another.txt");
    writeFileSync(hookFile, "#!/bin/sh\nexit 1\n", { encoding: "utf8", mode: 0o755 });
    r = node("capture.mjs", ["--title", "Refused alone", "--type", "note", "--domains", "work"], { input: "A capture the hook refuses." });
    check("a commit that fails takes back only what it had staged itself", /not committed/.test(r.out) && !/line endings|LF will be/.test(r.out) && git("diff", "--cached", "--name-only").out.trim() === "sources/zone/of-another.txt", r.out + git("status", "--porcelain").out);
    rmSync(hookFile, { force: true });
    node("save.mjs", ["--now"]);

    // THE WHOLE BRAIN (2026-12-04): everything the .gitignore lets through, the executive floor included.
    {
      const put = (rel, text) => {
        mkdirSync(join(BRAIN, rel, ".."), { recursive: true });
        writeFileSync(join(BRAIN, rel), text, "utf8");
      };
      const inGit = () => git("ls-tree", "-r", "--name-only", "HEAD").out;
      put("executive/skills/essai/SKILL.md", "---\nname: essai\ndescription: A skill of the person.\n---\n\n# Essai\n");
      put("executive/AGENTS.md", "# Who I am\n\nAlways in French.\n");
      put("executive/scripts/own.mjs", "console.log('a script of the person');\n");
      put("a-file-at-the-root.md", "Anything the person keeps in their brain.\n");
      r = node("save.mjs", ["--now"]);
      check("the save takes the whole brain: the person's skills, instructions and scripts, and a file anywhere in it", r.ok && ["executive/skills/essai/SKILL.md", "executive/AGENTS.md", "executive/scripts/own.mjs", "a-file-at-the-root.md"].every((f) => inGit().includes(f)) && git("status", "--porcelain").out.trim() === "", r.out + git("status", "--porcelain").out);
      // Whatever the .gitignore says (a brain created long ago has an older one).
      const ignoreFile = join(BRAIN, ".gitignore");
      const keptIgnore = read(ignoreFile);
      writeFileSync(ignoreFile, "", "utf8");
      put(".env", "A_NAME=a-value\n");
      put("executive/skills/essai/.env.local", "A_NAME=a-value\n");
      put("index/brain.sqlite-wal", "x");
      put("vault/danger-zone/never.md", "never leaves\n");
      put("executive/skills/essai/node_modules/x/index.js", "x\n");
      r = node("save.mjs", ["--now"]);
      check("never, whatever the .gitignore says: a secrets file, the index, what never leaves the computer, installed packages", r.ok && ![".env", "brain.sqlite", "danger-zone", "node_modules"].some((f) => inGit().includes(f)), r.out + inGit().split("\n").filter((l) => /env|sqlite|danger|node_modules/.test(l)).join(" "));
      writeFileSync(ignoreFile, keptIgnore, "utf8");
      for (const gone of [".env", "executive/skills/essai/.env.local", "index/brain.sqlite-wal", "vault/danger-zone", "executive/skills/essai/node_modules"]) rmSync(join(BRAIN, gone), { recursive: true, force: true });
      node("save.mjs", ["--now"]);

      // NO SECRET LEAVES WITH A SAVE (save-secrets.mjs). (The suspect line: an SSH account at an address of the documentation range.)
      const suspect = "ssh deploy@203.0.113.7";
      put("executive/skills/essai/deploy.md", `# How it is deployed\n\nIt goes there:\n${suspect}\n`);
      put("executive/skills/essai/notes.md", "A file with nothing to hide.\n");
      r = node("save.mjs", ["--now"]);
      check(
        "a new file that seems to hold a secret stays out of the commit, said by its line and its kind and never by its value; the rest is saved, and the save ends in failure",
        !r.ok && /seems to hold a secret \(a server's address with its SSH account, line 4\): executive\/skills\/essai\/deploy\.md/.test(r.out) && !r.out.includes("203.0.113.7") && !inGit().includes("deploy.md") && inGit().includes("executive/skills/essai/notes.md") && /saved: /.test(r.out),
        r.out,
      );
      const chk = JSON.parse(node("save-secrets.mjs", ["check"]).out.trim().split("\n").pop());
      check("what the next save would hold back is asked without saving anything", chk.ok && chk.held.length === 1 && chk.held[0].path === "executive/skills/essai/deploy.md" && chk.held[0].found[0].line === 4 && !JSON.stringify(chk).includes("203.0.113.7"), JSON.stringify(chk));
      r = node("save-secrets.mjs", ["allow", "executive/skills/essai/deploy.md"], { env: { HVBRAIN_WHO: "ai:judge" } });
      check("a background Claude cannot say that a line is no secret", !r.ok && /only the person/.test(r.out), r.out);
      r = node("save-secrets.mjs", ["allow", "executive/skills/essai/deploy.md"]);
      const allowed = JSON.parse(read(brainJson)).save?.allowed?.["executive/skills/essai/deploy.md"] ?? [];
      const after = node("save.mjs", ["--now"]);
      check("the person allows the line: the save takes the file, and keeps the line's fingerprint, not the line", r.ok && allowed.length === 1 && !read(brainJson).includes("203.0.113.7") && after.ok && inGit().includes("deploy.md"), r.out + after.out);
      // Only what a change ADDS is read: a line already in git does not hold the file back, another suspect line does.
      writeFileSync(join(BRAIN, "executive/skills/essai/deploy.md"), `${read(join(BRAIN, "executive/skills/essai/deploy.md"))}\nA line added later, with nothing to hide.\n`, "utf8");
      r = node("save.mjs", ["--now"]);
      const plain = r.ok && git("status", "--porcelain").out.trim() === "";
      const plainSaid = `${r.out} [${git("status", "--porcelain").out.trim()}]`;
      writeFileSync(join(BRAIN, "executive/skills/essai/deploy.md"), `${read(join(BRAIN, "executive/skills/essai/deploy.md"))}\nAnd the other one: ssh root@198.51.100.9\n`, "utf8");
      r = node("save.mjs", ["--now"]);
      check("only what a change adds is read: the file goes with a harmless change, and is held back when the change adds another suspect line", plain && !r.ok && /line 8/.test(r.out) && !git("show", "HEAD:executive/skills/essai/deploy.md").out.includes("198.51.100.9"), `${plainSaid} | ${r.out}`);
      rmSync(join(BRAIN, "executive/skills/essai/deploy.md"), { force: true });
      // What programs write as data is not read: an address with its parameters in the catalogue is no key.
      put("catalogue/posts.jsonl", `${JSON.stringify({ address: "post://1", title: "A post", url: "sftp://deploy@203.0.113.9/watch" })}\n`);
      r = node("save.mjs", ["--now"]);
      check("the data programs write (the catalogue, the index, the journals) is not read by the scan", r.ok && inGit().includes("catalogue/posts.jsonl"), r.out);
      // A file too large for a host.
      const fd = openSync(join(BRAIN, "executive/skills/essai/film.bin"), "w");
      ftruncateSync(fd, 51 * 1024 * 1024);
      closeSync(fd);
      r = node("save.mjs", ["--now"]);
      check("a file too large for a host stays out, and is said", !r.ok && /too large/.test(r.out) && !inGit().includes("film.bin"), r.out);
      rmSync(join(BRAIN, "executive/skills/essai/film.bin"), { force: true });
      // What a hand writes outside the notes rests thirty minutes first, new or modified; what the brain's programs write goes at once.
      put("executive/skills/essai/being-written.md", "A file a session is still writing.\n");
      put("sources/zone/state.json", '{ "written": "by a program" }\n');
      r = node("save.mjs");
      const waits = !inGit().includes("being-written.md") && /still being edited/.test(r.out) && !git("status", "--porcelain", "--", "sources/zone").out.trim();
      const old = new Date(Date.now() - 31 * 60_000);
      utimesSync(join(BRAIN, "executive/skills/essai/being-written.md"), old, old);
      r = node("save.mjs");
      check("a skill or a script just written waits thirty minutes like a note being edited, while what the brain's programs write goes at once", waits && r.ok && inGit().includes("being-written.md"), r.out);
      // (The scenes that follow start from a brain without an executive floor.)
      rmSync(join(BRAIN, "executive"), { recursive: true, force: true });
      rmSync(join(BRAIN, "a-file-at-the-root.md"), { force: true });
      rmSync(join(BRAIN, "catalogue", "posts.jsonl"), { force: true });
      writeFileSync(brainJson, keptBrain, "utf8");
      node("save.mjs", ["--now"]);
    }

    // A brain that is not a repository, and a git that cannot answer.
    const home2 = join(BASE, "home-no-git");
    const brain2 = join(BASE, "brain-no-git");
    const two = { env: { HVBRAIN_HOME: home2 } };
    node("init.mjs", ["--dir", brain2, "--name", "Other", "--domains", "work,writing", "--lang", "en", "--no-git", "--switch"], two);
    r = node("save.mjs", ["--now"], two);
    check("a brain that is not a git repository has nothing to save, and that is not a failure", r.ok && /not a git repository/.test(r.out), r.out);
    writeFileSync(join(brain2, ".git"), "this is not what git expects here\n", "utf8");
    r = node("save.mjs", ["--now"], two);
    check("a git that cannot answer is a save that failed, said, not \"nothing to save\"", !r.ok && /git could not be run/.test(r.out), r.out);
    r = node("capture.mjs", ["--title", "A note while git fails", "--type", "note", "--domains", "work"], { input: "A note written while git cannot answer.", ...two });
    check("and a capture says the note was not committed", r.ok && /not committed \(git could not be run/.test(r.out) && existsSync(join(brain2, "vault", "notes", "a-note-while-git-fails.md")), r.out);
  }

  // ---------------------------------------------------------------------- sync
  console.log("\nThe lock of the synchronisation (audit 14)");
  {
    mod(`import { setUserConfig } from ${url("lib.mjs")}; setUserConfig({ sync: true });`);
    const lock = join(BRAIN, "index", "sync.lock");
    mkdirSync(dirname(lock), { recursive: true });
    const sync = () => json(node("sync.mjs", ["--json"]).out);
    writeFileSync(lock, String(process.pid), "utf8");
    let s = sync();
    check("a synchronisation that is running makes the next one wait", s.result === "busy" && existsSync(lock), JSON.stringify(s));
    const longAgo = new Date(Date.now() - 45 * 60_000);
    utimesSync(lock, longAgo, longAgo);
    s = sync();
    check("a lock older than any pass can last is taken over, whoever bears its number now", s.result !== "busy" && !existsSync(lock), JSON.stringify(s));
    writeFileSync(lock, "", "utf8");
    s = sync();
    check("a lock that holds no number is taken over too", s.result !== "busy" && !existsSync(lock), JSON.stringify(s));
    // Busy at every pass for a day: said once.
    const stateFile = readdirSync(HB).find((n) => /^sync-[0-9a-f]+\.json$/.test(n));
    const kept = readJ(join(HB, stateFile ?? "none"), {});
    writeFileSync(join(HB, stateFile ?? "sync-none.json"), JSON.stringify({ ...kept, busySince: new Date(Date.now() - 26 * 3600_000).toISOString() }), "utf8");
    writeFileSync(lock, String(process.pid), "utf8");
    const first = sync();
    const second = sync();
    rmSync(lock, { force: true });
    check("a synchronisation busy at every pass for a day says so, once a day", Boolean(stateFile) && first.result === "busy" && first.alerts.some((x) => /has not run for a day/.test(x)) && second.result === "busy" && !second.alerts.some((x) => /has not run for a day/.test(x)), JSON.stringify([first, second]));
    mod(`import { setUserConfig } from ${url("lib.mjs")}; setUserConfig({ sync: false });`);
  }

  // ----------------------------------------------------------------- cold copy
  console.log("\nThe cold copy (audit 9)");
  {
    const brainJson = join(BRAIN, "brain.json");
    const keptBrain = read(brainJson);
    const cold = join(BASE, "cold");
    mkdirSync(cold, { recursive: true });
    const others = [...Array(9).keys()].map((i) => `brain-camille-entreprise-2026-01-0${i + 1}.bundle`);
    for (const n of others) writeFileSync(join(cold, n), "another brain's archive", "utf8");
    const setDir = (d) => writeFileSync(brainJson, JSON.stringify({ ...JSON.parse(keptBrain), components: { ...(JSON.parse(keptBrain).components ?? {}), coldCopy: { dir: d } } }, null, 2), "utf8");
    setDir(fwd(cold));
    r = node("cold-copy.mjs");
    const made = r.ok ? json(r.out) : {};
    check(
      "two brains whose names start alike share a folder: this one's archive is kept, and the other one's are neither counted nor removed",
      r.ok && made.ok === true && made.removed === 0 && existsSync(made.archive ?? "") && others.every((n) => existsSync(join(cold, n))),
      r.out,
    );
    // Another brain of the same name.
    const cold2 = join(BASE, "cold-same-name");
    const stranger = join(BASE, "stranger");
    mkdirSync(cold2, { recursive: true });
    mkdirSync(stranger, { recursive: true });
    run("git", ["init", "-q"], { cwd: stranger });
    writeFileSync(join(stranger, "x.txt"), "another brain\n", "utf8");
    run("git", ["add", "x.txt"], { cwd: stranger });
    run("git", ["commit", "-q", "-m", "another brain"], { cwd: stranger });
    run("git", ["bundle", "create", join(cold2, `brain-camille-${day()}.bundle`), "--all"], { cwd: stranger });
    setDir(fwd(cold2));
    r = node("cold-copy.mjs");
    check("the archive of another brain of the same name is not taken for this one's: the copy stops, and says so", !r.ok && /another brain/.test(r.out) && readdirSync(cold2).length === 1, r.out);
    writeFileSync(brainJson, keptBrain, "utf8");
  }

  // --------------------------------------------------------------------- start
  console.log("\nThe start (audit of the skills, 14, 15 and 18)");
  {
    const brainJson = join(BRAIN, "brain.json");
    const keptBrain = read(brainJson);
    const start = (...a) => node("start.mjs", a);
    const st = () => json(start("state").out);
    const step = (s, id) => s.steps.find((x) => x.id === id) ?? {};
    const block = (s, id) => s.session.blocks.find((x) => x.id === id) ?? {};
    const setBrain = (patch) => writeFileSync(brainJson, `${JSON.stringify({ ...JSON.parse(keptBrain), stage: 6, ...patch }, null, 2)}\n`, "utf8");
    setBrain({});
    // (2026-11-23) The live view comes with the brain, in the part before the tools.
    start("mark", "view", "done");
    r = node("sources.mjs", ["install", "conversations"]);
    let s = st();
    check("with a judge installed and no token, the token is the step to do, in the part of the tools", r.ok && step(s, "token").state === "todo" && s.next === "token" && s.part === "tools", r.out + JSON.stringify(s.steps));
    r = start("mark", "token", "done");
    check("the token cannot be SAID done: it is read from the facts", !r.ok && /read from the facts/.test(r.out) && st().next === "token", r.out);
    r = start("mark", "token", "later", "--note", "the person creates it tomorrow");
    s = st();
    check("kept for later, the token no longer holds the start back", r.ok && step(s, "token").state === "later" && step(s, "token").note === "the person creates it tomorrow" && s.next !== "token" && s.part !== "tools", JSON.stringify(s.steps));
    start("mark", "cap", "done");
    start("mark", "alert", "declined");
    r = start("mark", "routines", "later");
    start("mark", "view", "declined");
    s = st();
    check("the routines can be kept for later too, and phase 1 ends with nothing left to do", r.ok && step(s, "routines").state === "later" && s.phase === 2 && !s.steps.some((x) => x.state === "todo"), JSON.stringify(s.steps));
    for (const b of ["writings", "conversations", "contacts"]) start("mark", b, b === "writings" ? "done" : "never");
    // (2026-12-25) The memory of their AI is not an option: closed here, as a start does, once what an earlier scene left of it (on this throwaway home) is in.
    rmSync(join(HOME, ".claude", "projects"), { recursive: true, force: true });
    for (const l of json(node("ledger.mjs", ["state"]).out).ledgers.filter((x) => x.name.startsWith("memory-") && !x.closed)) {
      for (const i of json(node("ledger.mjs", ["next", l.name, "--n", "50"]).out).next) node("ledger.mjs", ["skip", l.name, String(i.n), "--why", "bench"]);
      node("ledger.mjs", ["close", l.name, "--agreed"]);
    }
    node("memory.mjs", ["lock", "on"]);
    s = st();
    check("once no block is left, a step kept for later comes back: the start is not said done while it waits", s.phase === 2 && s.next === "token" && s.session.finished === true, JSON.stringify({ phase: s.phase, next: s.next, blocks: s.session.blocks.map((b) => `${b.id}:${b.state}`) }));
    start("page");
    check("the page shows a step kept for later as the one to do now, and does not count its part as done", /class="now-row"/.test(read(join(HB, "start.html"))) && read(join(HB, "start.html")).includes("5 of 7"), read(join(HB, "start.html")).slice(0, 300));
    start("mark", "token", "declined");
    r = start("mark", "routines", "declined");
    s = st();
    check("declined, both let the start end", r.ok && step(s, "token").state === "declined" && step(s, "routines").state === "declined" && s.phase === "done" && s.next === null, JSON.stringify({ phase: s.phase, next: s.next }));
    // A computer that does not run the brain.
    for (const id of ["token", "cap", "routines", "conversations", "contacts"]) start("mark", id, "todo");
    setBrain({ runner: "another-computer" });
    s = st();
    check(
      "on a computer that does not run the brain, what only the runner does does not apply: the token, the cap, the blocks a judge reads",
      s.runner === false && step(s, "token").state === "na" && step(s, "cap").state === "na" && block(s, "conversations").state === "na" && block(s, "contacts").state === "na" && s.next === "routines" && step(s, "live").state === "done",
      JSON.stringify(s),
    );
    mod(`import { setUserConfig, userConfig } from ${url("lib.mjs")}; setUserConfig({ routines: { ...(userConfig().routines ?? {}), save: { time: "21:00", task: "zone", armed: new Date().toISOString() } } });`);
    s = st();
    check("and its evening save is the whole of its routines: the background program is the runner's", step(s, "routines").state === "done" && step(s, "routines").hub === false && s.phase !== 1, JSON.stringify(s.steps));
    writeFileSync(brainJson, keptBrain, "utf8");
  }

  console.log("\nA lock left behind is taken over by one program at a time (2026-11-28)");
  {
    const lockDir = join(BASE, "locks");
    mkdirSync(lockDir, { recursive: true });
    const lock = join(lockDir, "race.lock");
    const log = join(lockDir, "race.log");
    let overlaps = 0;
    let rounds = 0;
    for (; rounds < 4; rounds++) {
      // A lock whose program is gone, found at the same instant by eight others.
      writeFileSync(lock, "999999", "utf8");
      writeFileSync(log, "", "utf8");
      const code = `import { appendFileSync } from "node:fs"; import { withFileLock } from ${url("lib.mjs")};
        const r = withFileLock(${JSON.stringify(lock)}, () => { appendFileSync(${JSON.stringify(log)}, "in\\n"); const t = Date.now() + 40; while (Date.now() < t); appendFileSync(${JSON.stringify(log)}, "out\\n"); }, { wait: 8000 });
        console.log(r.held ? "held" : "not");`;
      const all = await Promise.all(Array.from({ length: 8 }, () => modAsync(code)));
      const lines = read(log).trim().split("\n");
      for (let i = 0; i + 1 < lines.length; i += 2) if (lines[i] !== "in" || lines[i + 1] !== "out") { overlaps++; break; }
      if (!all.every((x) => x.out.trim() === "held") || lines.length !== 16) overlaps++;
    }
    check("eight programs that find the same dead lock take it one after the other, never two at once", overlaps === 0, `${overlaps} of ${rounds} rounds went wrong`);
    const kept = mod(`import { readFileSync, writeFileSync } from "node:fs"; import { withFileLock } from ${url("lib.mjs")};
      withFileLock(${JSON.stringify(lock)}, () => writeFileSync(${JSON.stringify(lock)}, "4242:someone-else", "utf8"));
      console.log(readFileSync(${JSON.stringify(lock)}, "utf8"));`);
    check("a lock that is no longer the program's own when it ends is left in place", kept.out.trim() === "4242:someone-else", kept.out);
    rmSync(lock, { force: true });
    // IN USE, NOT LEFT BEHIND (2026-11-29). A program that had read the lock of
    // one that then ended judged it dead a few instants late, and moved aside
    // the fresh lock of a third: two held it, and one write in twenty was lost
    // (seen when the checks first ran side by side). Sixty short programs,
    // eight at a time, each adding one to a count under the lock.
    const count = join(lockDir, "count.txt");
    writeFileSync(count, "0", "utf8");
    const add = `import { readFileSync, writeFileSync } from "node:fs"; import { withFileLock } from ${url("lib.mjs")};
      const r = withFileLock(${JSON.stringify(lock)}, () => { const n = Number(readFileSync(${JSON.stringify(count)}, "utf8")); const t = Date.now() + 30; while (Date.now() < t); writeFileSync(${JSON.stringify(count)}, String(n + 1), "utf8"); }, { wait: 120000 });
      console.log(r.held ? "held" : "not");`;
    const adders = [];
    let begun = 0;
    const lane = async () => {
      while (begun < 60) {
        begun++;
        adders.push(await modAsync(add));
      }
    };
    await Promise.all(Array.from({ length: 8 }, lane));
    check("sixty programs that each add one under the same lock, eight at a time: each held it and none of the sixty is lost", adders.every((x) => x.out.trim() === "held") && read(count).trim() === "60", `${read(count)} of 60, ${adders.filter((x) => x.out.trim() !== "held").length} without the lock`);
  }
} catch (e) {
  failures++;
  console.log(`  FAIL  the checks stopped: ${e.stack ?? e}`);
} finally {
  if (!process.argv.includes("--keep")) rmSync(BASE, { recursive: true, force: true });
}

console.log(`\n${total - failures} ok, ${failures} FAIL (of ${total})${process.argv.includes("--keep") ? `, kept in ${BASE}` : ""}\n`);
process.exit(failures ? 1 : 0);
