#!/usr/bin/env node
// sorties.mjs - The checks of the zone "a long answer arrives whole" (2026-12-28).
// On a Mac and on Linux, what a program says to another one leaves in two
// times: 64 KB at once, the rest a moment later. A program that closes right
// after speaking loses that rest. Windows waits, and never shows it: the way
// of a Mac is imitated here, in the programs under test, by a small module
// loaded before them. On a throwaway home and brain; no AI, no window.
//
//   node tests/zones/sorties.mjs            (--plugin <folder>: another copy of the plugin)

import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const at = process.argv.indexOf("--plugin");
const ROOT = at > 0 ? process.argv[at + 1] : join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = mkdtempSync(join(tmpdir(), "brain-sorties-"));
const HOME = join(BASE, "home");
const BRAIN = join(BASE, "brain");
const PROJECT = join(HOME, ".claude", "projects", "work");
const MEETING = join(BASE, "meetings", "2026-12", "one");
for (const d of [PROJECT, MEETING, join(BRAIN, "executive"), join(BRAIN, "vault"), join(BRAIN, "sources")]) mkdirSync(d, { recursive: true });
let failures = 0;
let total = 0;
const check = (name, cond, detail = "") => {
  total++;
  if (!cond) failures++;
  console.log(cond ? `  ok    ${name}` : `  FAIL  ${name}\n        ${JSON.stringify(detail).slice(0, 500)}`);
};

// The way of a Mac: the first 64 KB go at once, the rest a moment later.
const MAC = join(BASE, "as-on-a-mac.mjs");
writeFileSync(
  MAC,
  `const write = process.stdout.write.bind(process.stdout);
process.stdout.write = (said, encoding, done) => {
  const then = typeof encoding === "function" ? encoding : done;
  const all = Buffer.from(said);
  if (all.length <= 65536) return write(all, then);
  write(all.subarray(0, 65536));
  setTimeout(() => write(all.subarray(65536), then), 60);
  return false;
};
`,
);
writeFileSync(join(BRAIN, "brain.json"), JSON.stringify({ name: "Tom", lang: "en", types: {}, domains: {} }));
const env = { ...process.env, HVBRAIN_HOME: HOME, HVBRAIN_DIR: BRAIN, HVBRAIN_NO_WINDOW: "1" };
const run = (script, args) => spawnSync(process.execPath, ["--import", pathToFileURL(MAC).href, join(ROOT, "scripts", ...script.split("/")), ...args], { env, encoding: "utf8", windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
const read = (r) => {
  try {
    return JSON.parse(r.stdout);
  } catch {
    return null;
  }
};
const told = (r) => ({ status: r.status, bytes: Buffer.byteLength(r.stdout ?? ""), err: (r.stderr ?? "").slice(0, 300) });

const MANY = 800;
const ids = Array.from({ length: MANY }, (_, i) => `${String(i).padStart(8, "0")}-1111-4222-8333-444444444444`);
for (const [i, id] of ids.entries()) {
  const lines = [1, 2, 3].map((n) => JSON.stringify({ type: "user", cwd: join(BASE, "work"), entrypoint: "cli", sessionId: id, timestamp: `2026-11-0${n}T10:00:00.000Z`, message: { role: "user", content: `Message ${n} of the conversation ${i}, about the garden` } }));
  const file = join(PROJECT, `${id}.jsonl`);
  writeFileSync(file, `${lines.join("\n")}\n`);
  const quiet = new Date(Date.now() - 2 * 3600_000); // over for two hours
  utimesSync(file, quiet, quiet);
}

console.log("\nA long answer arrives whole, sent as a Mac sends it");
const proof = spawnSync(process.execPath, ["--import", pathToFileURL(MAC).href, "-e", 'console.log("x".repeat(200000)); process.exit(0)'], { encoding: "utf8", windowsHide: true });
check("(the imitation does cut a program that closes right after speaking)", proof.stdout.length === 65536, proof.stdout.length);
let r = run("readers/conversation.mjs", ["--list"]);
check(`the list of ${MANY} conversations`, r.status === 0 && read(r)?.length === MANY && Buffer.byteLength(r.stdout) > 65536, told(r));
r = run("readers/conversation.mjs", ["--where", ...ids.slice(0, 600)]);
check("where 600 of them were held", r.status === 0 && read(r)?.length === 600 && Buffer.byteLength(r.stdout) > 65536, told(r));
writeFileSync(join(MEETING, "transcription.md"), `${"Привет, это длинная встреча о саде и доме.\n".repeat(3000)}`);
r = run("readers/document.mjs", [join(MEETING, "transcription.md")]);
check("a page of a meeting held in an alphabet of two bytes a letter", r.status === 0 && Buffer.byteLength(r.stdout) > 65536 && r.stdout.trimEnd().endsWith("доме."), { ...told(r), end: r.stdout.slice(-60) });
writeFileSync(join(BRAIN, "executive", "keys.json"), JSON.stringify({ keys: Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`SERVICE_${i}`, { service: `Service ${i}`, fields: ["api_key"], what: "What this key is for, in a sentence or two. ".repeat(4), how: "How to call it, with the header to send. ".repeat(4) }])) }));
r = run("keys.mjs", ["state"]);
check("the list of a great many keys", r.status === 0 && read(r) !== null && Buffer.byteLength(r.stdout) > 65536, told(r));
const list = join(BASE, "writings.txt");
writeFileSync(list, Array.from({ length: 900 }, (_, i) => `https://example.com/articles/${i}/${"a-long-title-".repeat(8)}`).join("\n"));
const opened = run("ledger.mjs", ["open", "writings", "--list", list]);
r = run("ledger.mjs", ["next", "writings", "--n", "900"]);
check("the next items of a long reading", r.status === 0 && read(r) !== null && Buffer.byteLength(r.stdout) > 65536, { opened: told(opened), said: opened.stdout.slice(0, 200), ...told(r) });

console.log(`\n${total - failures} ok, ${failures} FAIL (of ${total})\n`);
process.exit(failures ? 1 : 0);
