#!/usr/bin/env node
// run-all.mjs - Every test of the plugin, side by side.
//
//   node tests/run-all.mjs                  every piece, several at a time
//   node tests/run-all.mjs vue cles         only the pieces whose path holds one of these words
//   node tests/run-all.mjs --list           the pieces, without running any
//   node tests/run-all.mjs --at-once 4      four at a time (--at-once 1: one after the other)
//
// A PIECE is one file of the list below. It works in a temporary folder of its
// own (its throwaway brain, its fake home, its ports), so that the pieces run
// side by side and none of them reads what another one left. It is judged by
// its EXIT CODE, never by a word of what it prints. None of them touches the
// network, the real brain, the real home, a scheduler or a paid API.
//
// A piece that fails side by side is played once more alone at the end: green
// alone, it is said loudly (a timing that depends on the load, or a real race
// in the plugin: its first output is printed) and the run passes; red alone,
// the run fails.
//
// The journey of a brain (tests/banc.mjs, one story in scenes) is played by
// chapters, the files of tests/parcours/: each chapter starts from a new
// brain and plays the scenes that need one another. `node tests/banc.mjs`
// still plays the whole story in one go, scene after scene.

import { spawn, spawnSync } from "node:child_process";
import { closeSync, existsSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

// The longest first: a long piece started last would be the one everybody waits for.
const SUITES = [
  ["journey: the notes, from the first capture to a second brain adopted", join(ROOT, "tests", "parcours", "notes.mjs")],
  ["journey: the week (components, work journal, review, cold copy, map, contacts)", join(ROOT, "tests", "parcours", "weekly.mjs")],
  ["journey: the judge's token, and a brain in French", join(ROOT, "tests", "parcours", "token.mjs")],
  ["journey: the standard sources", join(ROOT, "tests", "parcours", "standard.mjs")],
  ["journey: the judges", join(ROOT, "tests", "parcours", "judging.mjs")],
  ["journey: a judge's limits, and the memory", join(ROOT, "tests", "parcours", "limits.mjs")],
  ["journey: the routines and the live view", join(ROOT, "tests", "parcours", "live.mjs")],
  ["two computers, one brain", join(ROOT, "tests", "banc-sync.mjs")],
  ["the cloud copy, without the cloud", join(ROOT, "tests", "banc-cloud.mjs")],
  ["zone: the hub and the judges", join(ROOT, "tests", "zones", "hub-juges.mjs")],
  ["zone: what is written (notes, facts, ledgers, locks)", join(ROOT, "tests", "zones", "ecritures.mjs")],
  ["zone: security (the locks, the approvals, the vault)", join(ROOT, "tests", "zones", "securite.mjs")],
  ["zone: the approvals, asked by cause", join(ROOT, "tests", "zones", "accords.mjs")],
  ["zone: the brain's folder, declared to the platform", join(ROOT, "tests", "zones", "acces.mjs")],
  ["zone: the person's own gesture, and what a program tries without it", join(ROOT, "tests", "zones", "presence.mjs")],
  ["zone: the week the letter links to, its lists and its page", join(ROOT, "tests", "zones", "week.mjs")],
  ["zone: the accord page of the live view, asked over HTTP", join(ROOT, "tests", "zones", "accord-page.mjs")],
  ["zone: the index and the search",join(ROOT, "tests", "zones", "index-recherche.mjs")],
  ["zone: what a conversation is told as it starts, and a search by meaning that fails", join(ROOT, "tests", "zones", "debut.mjs")],
  ["zone: the memory of the notes and the forgetting", join(ROOT, "tests", "zones", "oubli.mjs")],
  ["zone: HyperMic, a source of its own", join(ROOT, "tests", "zones", "hypermic.mjs")],
  ["zone: the person's mail, read the same day", join(ROOT, "tests", "zones", "courrier.mjs")],
  ["zone: a note edited by hand in the live view", join(ROOT, "tests", "zones", "editeur.mjs")],
  ["zone: the program of Claude installs itself when it is missing", join(ROOT, "tests", "zones", "programme-claude.mjs")],
  ["zone: the gestures of the person (keys, stars, two fingers, one window, the weekly review)", join(ROOT, "tests", "zones", "gestes.mjs")],
  ["zone: a long answer arrives whole", join(ROOT, "tests", "zones", "sorties.mjs")],
  ["zone: what each reading is called, and where it is set", join(ROOT, "tests", "zones", "reglages.mjs")],
  ["zone: what is long is read by helpers, and the start keeps its thread", join(ROOT, "tests", "zones", "relais.mjs")],
  ["zone: the usage and the limits", join(ROOT, "tests", "zones", "usage.mjs")],
  ["zone: the fields of the notes, the list, several notes at once, the vault watched", join(ROOT, "tests", "zones", "champs.mjs")],
  ["zone: the switches", join(ROOT, "tests", "zones", "interrupteurs.mjs")],
  ["zone: the crown of the harnesses waits for the person's answer", join(ROOT, "tests", "zones", "couronne.mjs")],
  ["zone: the titles of the notes stay readable on the map", join(ROOT, "tests", "zones", "titres.mjs")],
  ["zone: the settings show the conversations nobody reads", join(ROOT, "tests", "zones", "lecture-eteinte.mjs")],
  ["zone: the live view", join(ROOT, "tests", "zones", "vue.mjs")],
  ["the update of the plugin", join(ROOT, "tests", "banc-update.mjs")],
  ["zone: the skills and their documentation", join(ROOT, "tests", "zones", "skills-docs.mjs")],
  ["zone: the keys and the vault at the start", join(ROOT, "tests", "zones", "cles.mjs")],
  ["zone: the executive floor", join(ROOT, "tests", "zones", "executif.mjs")],
  ["zone: what one computer holds (scripts, its file, settings, tasks, plugins)", join(ROOT, "tests", "zones", "poste.mjs")],
  ["zone: what the locks let through, ask and refuse", join(ROOT, "tests", "zones", "verrous.mjs")],
  ["zone: the first steps (a new person, an accented home, the uninstall)", join(ROOT, "tests", "zones", "premiers-pas.mjs")],
  ["zone: nothing of theirs moves without their yes", join(ROOT, "tests", "zones", "consentement.mjs")],
  ["zone: the updates that install themselves", join(ROOT, "tests", "zones", "maj-auto.mjs")],
  ["zone: the memory of Codex, brought in and given back", join(ROOT, "tests", "zones", "memoire-codex.mjs")],
  ["zone: the memory of OpenCode and Antigravity, and what is not read yet", join(ROOT, "tests", "zones", "memoire-ia.mjs")],
  ["zone: what the uninstall gives back to the AI, and takes back", join(ROOT, "tests", "zones", "restitution.mjs")],
  ["zone: the MCP server and the skills", join(ROOT, "tests", "zones", "mcp-skills.mjs")],
];

const argv = process.argv.slice(2);
const valueOf = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined);
const words = argv.filter((a, i) => !a.startsWith("--") && argv[i - 1] !== "--at-once");
const rel = (file) => relative(ROOT, file).replace(/\\/g, "/");
const chosen = SUITES.filter(([, file]) => !words.length || words.some((w) => rel(file).includes(w)));
if (argv.includes("--list")) {
  for (const [label, file] of chosen) console.log(`  ${rel(file).padEnd(34)} ${label}`);
  process.exit(0);
}
if (!chosen.length) {
  console.error(`No piece holds ${words.join(" nor ")}. The pieces: node tests/run-all.mjs --list`);
  process.exit(2);
}
// More at once does not go faster on a computer that checks every program it
// starts: six is where the gain stops on a laptop, and a CI machine has four cores.
const AT_ONCE = Math.max(1, Number(valueOf("--at-once") ?? Math.min(6, Math.max(1, availableParallelism() - 1))));
const LIMIT_MS = 20 * 60_000;
const GUARD = pathToFileURL(join(ROOT, "tests", "_no-real-vault.mjs")).href;

/** @type {Set<import("node:child_process").ChildProcess>} */
const running = new Set();
const stop = (child) => {
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true });
  else child.kill("SIGKILL");
};
process.on("SIGINT", () => {
  for (const child of running) stop(child);
  process.exit(130);
});

/**
 * One piece, in a temporary folder of its own that goes when the piece ends.
 * @param {string} file
 * @returns {Promise<{ ok: boolean, seconds: number, output: string }>}
 */
function play(file) {
  return new Promise((done) => {
    const work = mkdtempSync(join(tmpdir(), "hvb-test-"));
    const vaultLog = join(work, "vault.log");
    const outFile = join(work, "output.txt");
    const fd = openSync(outFile, "w");
    const started = Date.now();
    let late = false;
    const child = spawn(process.execPath, [file], {
      cwd: work, // not the plugin's folder: no piece reads anything by a relative path
      env: { ...process.env, TEMP: work, TMP: work, TMPDIR: work, NODE_OPTIONS: [process.env.NODE_OPTIONS, `--import=${GUARD}`].filter(Boolean).join(" "), HVBRAIN_TEST_VAULT_LOG: vaultLog },
      stdio: ["ignore", fd, fd],
      windowsHide: true,
    });
    running.add(child);
    const timer = setTimeout(() => {
      late = true;
      stop(child);
    }, LIMIT_MS);
    let over = false;
    const end = (code) => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      running.delete(child);
      try {
        closeSync(fd);
      } catch {
        // closed already
      }
      let output = "";
      try {
        output = readFileSync(outFile, "utf8");
      } catch {
        // nothing was written
      }
      let vault = "";
      if (existsSync(vaultLog)) {
        const who = [...new Set(readFileSync(vaultLog, "utf8").trim().split("\n").map((l) => JSON.parse(l).script))].join(", ");
        vault = `\nFAILED: this piece ran the tool of a vault (bw, op), refused without reaching anything: ${who}. A test never opens a vault: it plays a fake one.\n`;
      }
      if (late) output += `\nFAILED: stopped after ${LIMIT_MS / 60_000} minutes.\n`;
      try {
        rmSync(work, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
      } catch {
        // A folder the system still holds is left where it is: never a piece's failure.
      }
      done({ ok: code === 0 && !vault && !late, seconds: Math.round((Date.now() - started) / 100) / 10, output: `${output}${vault}` });
    };
    child.on("error", (e) => {
      end(-1);
      console.log(`  could not start ${rel(file)}: ${e.message}`);
    });
    child.on("exit", end);
  });
}

const lastLine = (output) => output.trimEnd().split("\n").filter((l) => l.trim()).pop()?.trim().slice(0, 100) ?? "";
const line = (ok, seconds, file, more = "") => console.log(`  ${ok ? "ok  " : "FAIL"} ${String(seconds.toFixed(1)).padStart(6)} s  ${rel(file).padEnd(34)} ${more}`);

const begun = Date.now();
console.log(`\n${chosen.length} piece(s), ${Math.min(AT_ONCE, chosen.length)} at a time\n`);
/** @type {{ file: string, output: string }[]} */
const redTogether = [];
let next = 0;
const lane = async () => {
  while (next < chosen.length) {
    const [, file] = chosen[next++];
    const r = await play(file);
    line(r.ok, r.seconds, file, r.ok ? lastLine(r.output) : "(played again alone at the end)");
    if (!r.ok) redTogether.push({ file, output: r.output });
  }
};
await Promise.all(Array.from({ length: Math.min(AT_ONCE, chosen.length) }, lane));

/** @type {string[]} */
const failed = [];
/** @type {string[]} */
const aloneOnly = [];
for (const { file, output } of AT_ONCE > 1 && chosen.length > 1 ? redTogether : []) {
  const r = await play(file);
  line(r.ok, r.seconds, file, r.ok ? "GREEN ALONE ONLY" : "red alone too");
  if (r.ok) {
    aloneOnly.push(rel(file));
    console.log(`\n----- ${rel(file)}: what it said when it failed side by side\n${output.trimEnd()}\n-----\n`);
  } else {
    failed.push(rel(file));
    console.log(`\n----- ${rel(file)}\n${r.output.trimEnd()}\n-----\n`);
  }
}
if (!(AT_ONCE > 1 && chosen.length > 1)) {
  for (const { file, output } of redTogether) {
    failed.push(rel(file));
    console.log(`\n----- ${rel(file)}\n${output.trimEnd()}\n-----\n`);
  }
}

const took = Math.round((Date.now() - begun) / 1000);
if (aloneOnly.length) console.log(`\nGREEN ALONE ONLY, red side by side (a timing that depends on the load, or a real race): ${aloneOnly.join(", ")}`);
if (failed.length) {
  console.log(`\n${failed.length} of ${chosen.length} piece(s) FAILED in ${took} s: ${failed.join(", ")}\nTo play one again: node tests/run-all.mjs <a word of its name>\n`);
  process.exit(1);
}
console.log(`\nAll ${chosen.length} piece(s) pass, in ${took} s.\n`);
