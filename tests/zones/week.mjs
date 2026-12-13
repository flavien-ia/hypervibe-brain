// tests/zones/week.mjs - the lists of the week the letter links to (2026-12-13,
// scripts/week.mjs). On a throwaway home and a throwaway brain:
//   - the review keeps its three lists, numbered, every write of them;
//   - a second review the same day loses neither a promotion nor what was added;
//   - the letter's section gives the figures, and the link only where the
//     live view is kept.
// The page that shows them, and its route, are checked with the live view's
// own (tests/zones/vue.mjs).
//
//   node tests/zones/week.mjs

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPTS = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "scripts");
const BASE = join(tmpdir(), `hvb-week-${process.pid}`);
const HOME = join(BASE, "home");
const BRAIN = join(BASE, "brain");
rmSync(BASE, { recursive: true, force: true });
mkdirSync(HOME, { recursive: true });
const env = { ...process.env, HVBRAIN_HOME: HOME, HVBRAIN_DIR: "", HVBRAIN_HOST: "", HVBRAIN_ACCESS: "off", HVBRAIN_VAULT: "off", HVBRAIN_NO_WINDOW: "1", HVBRAIN_NO_OPEN: "1", HVBRAIN_OPEN: "off", HVBRAIN_CLAUDE: "no-claude-for-the-zone", HVBRAIN_WHO: "", HVBRAIN_RULES_BLOCK: "off", HVBRAIN_SUGGEST: "off", OPENAI_API_KEY: "", EMBEDDINGS_API_KEY: "", EMBEDDINGS_BASE_URL: "", BRAIN_LIVE_PORT: "" };

let failures = 0;
let total = 0;
const check = (name, cond, detail = "") => {
  total++;
  if (cond) console.log(`  ok    ${name}`);
  else {
    failures++;
    console.log(`  FAIL  ${name}${detail ? `\n        ${String(detail).slice(0, 1200)}` : ""}`);
  }
};
const node = (script, args = [], input = "") => {
  const r = spawnSync(process.execPath, [join(SCRIPTS, script), ...args], { cwd: BASE, env, input, encoding: "utf8", windowsHide: true, timeout: 120_000 });
  return { ok: r.status === 0, out: String(r.stdout ?? ""), all: `${r.stdout ?? ""}${r.stderr ?? ""}` };
};
const json = (s) => {
  try {
    return JSON.parse(String(s));
  } catch {
    return null;
  }
};
const d = new Date();
const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const file = join(BRAIN, "reviews", `${day}-week.json`);
const weekNow = () => json(readFileSync(file, "utf8"));

try {
  let r = node("init.mjs", ["--dir", BRAIN, "--name", "Camille", "--domains", "work,writing", "--lang", "en"]);
  check("a throwaway brain is created", r.ok && existsSync(join(BRAIN, "brain.json")), r.all);
  node("capture.mjs", ["--title", "The garden in winter", "--type", "note", "--domains", "work"], "What the garden keeps when nothing grows.");
  node("capture.mjs", ["--title", "Letters stay short", "--type", "note", "--domains", "work", "--nature", "decision"], "A letter says one thing.");
  r = node("fact.mjs", ["--note", "the-garden-in-winter", "--text", "The hedge was cut in December, says the gardener's mail.", "--from", "gmail:abc"]);
  const fact = json(r.out)?.event;
  check("a fact is added", r.ok && Boolean(fact), r.all);

  console.log("\nThe review keeps its lists");
  r = node("week.mjs", ["summary"]);
  check("before any review, it says so", !r.ok && /no lists for/.test(r.out), r.all);
  r = node("review.mjs", ["--apply"]);
  let week = weekNow();
  check("the seeds, the writes and the promotions are kept, numbered from 1", r.ok && week?.day === day && week.seeds.length >= 2 && week.writes.length >= 3 && Array.isArray(week.promotions) && [week.seeds, week.writes].every((l) => l.every((x, i) => x.n === i + 1)), r.all + JSON.stringify(week));
  const numbers = json(readFileSync(join(BRAIN, "reviews", `${day}-writes.json`), "utf8"));
  check("a write has the number undo.mjs knows it by", week.writes.every((w) => numbers[String(w.n)] === w.id) && week.writes.some((w) => w.id === fact && /hedge/.test(w.text)), JSON.stringify(numbers));
  check("a decision is told from the others", week.seeds.some((s) => s.nature === "decision"));
  r = node("week.mjs", ["add"], JSON.stringify([{ kind: "collision", text: "Both say less is more.", notes: ["the-garden-in-winter", "letters-stay-short"] }]));
  check("the collision is added, numbered after the promotions", r.ok && json(r.out).numbers[0] === week.promotions.length + 1, r.all);
  check("an entry of another kind is refused, and the one before stays", !node("week.mjs", ["add"], '[{"kind":"other","text":"x"}]').ok && weekNow().extras.length === 1);
  writeFileSync(file, JSON.stringify({ ...weekNow(), promotions: [{ n: 1, note: "old-seed", type: "note", title: "An old seed", reads: 3 }] }), "utf8");
  node("review.mjs", ["--apply"]);
  week = weekNow();
  check("a second review the same day keeps the promotions and the collision", week.promotions.some((p) => p.note === "old-seed") && week.extras.length === 1, JSON.stringify(week));

  console.log("\nThe letter's section");
  r = node("week.mjs", ["summary"]);
  check("without the live view: the figures, where the detail is, no link", r.ok && /## Done without you/.test(r.out) && /new seeds/.test(r.out) && /1 collision/.test(r.out) && !/http:/.test(r.out) && r.out.includes(`reviews/${day}.md`), r.all);
  const settings = join(HOME, ".hypervibe-brain", "config.json");
  writeFileSync(settings, JSON.stringify({ ...json(readFileSync(settings, "utf8")), routines: { live: { on: d.toISOString(), port: 47999 } } }), "utf8");
  r = node("week.mjs", ["summary"]);
  check("with it: a link to the page of that day", r.ok && r.out.includes(`(http://127.0.0.1:47999/week.html#${day})`), r.all);
} finally {
  for (let tries = 0; tries < 10; tries++) {
    try {
      rmSync(BASE, { recursive: true, force: true });
      break;
    } catch {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300);
    }
  }
}

console.log(`\n${total - failures} ok, ${failures} FAIL (${total} checks)\n`);
process.exit(failures ? 1 : 0);
