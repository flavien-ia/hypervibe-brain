#!/usr/bin/env node
// auto-update.mjs - The updates of a plugin that install themselves, when the person chose so.
// The same file in every plugin that has it; what is proper to one is in scripts/auto-update.json.
//
// A plugin added to Claude as an archive is updated by nobody: the person has to think of it.
// This file does it for them, at the opening of a conversation, about once a day.
//
//   node scripts/auto-update.mjs start
//       The SessionStart hook. It reads one small file of this computer, says in one line what
//       there is to say, starts the look when it is due, and leaves: it never waits for the
//       network, never fails, and says nothing most of the time.
//   node scripts/auto-update.mjs run
//       The look itself, in a process of its own started by `start`: is there a newer version?
//       With the person's choice, it downloads and installs it.
//   node scripts/auto-update.mjs state
//   node scripts/auto-update.mjs set on|off|silent|ask
//       on: a new version installs itself, one sentence says so afterwards. off (and as long as
//       the person was not asked): one sentence says a version is out, nothing is installed.
//       silent: no look at all. ask: as before the question was asked.
//
// THE SENTENCE COMES AT THE NEXT CONVERSATION. The files are replaced while a conversation is
// open, which keeps the version it was opened with; the next one opens on the new version, and
// that is when "it was updated" is true. Nothing to reload, nobody waits.
//
// NOTHING NEW INSTALLS ANYTHING. The download, the fingerprint, the signature of the author and
// the swap (with its way back) are those of the plugin's own update script, called as its update
// skill calls it. This file only decides when, and what may be replaced:
//   - only an archive the person added in the Claude app, recognised by the place where the app
//     keeps it. Anything else (a marketplace, which is Claude's to update; a working copy; the
//     copies a developer keeps; a port to another assistant) is never touched: the person is
//     told, no more. A place that is not recognised is one of those.
//   - never two at once: a lock, taken over when it is older than ten minutes.
//
// What it says goes into the conversation: numbers of version checked as such, and words of this
// file. Never a text that came from the network.
//
// Kept on this computer only: ~/.hypervibe/auto-update/<plugin>.json (the choice, the last looks,
// what is to be said). It survives an update; removing the plugin leaves it, harmless.

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HOUR = 60 * 60 * 1000;
export const EVERY = 20 * HOUR; // after a look that went through
export const RETRY = 2 * HOUR; // after one that did not (no network)
const LOCK_OLD = 10 * 60 * 1000;
const VERSION = /^\d+\.\d+\.\d+$/;
const REASON = /^[a-z0-9_-]{1,40}$/;
const CHOICES = ["on", "off", "silent", "ask"];
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const readJson = (p) => {
  try {
    return JSON.parse(readFileSync(p, "utf8"));
  } catch {
    return null;
  }
};
// The person's home, or the throwaway one of the plugin's tests (`homeEnv` names their variable).
const HOME = process.env[String(readJson(join(ROOT, "scripts", "auto-update.json"))?.homeEnv ?? "")] || homedir();
const newer = (a, b) => {
  const [x, y] = [a, b].map((v) => String(v).split(".").map(Number));
  for (let i = 0; i < 3; i += 1) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};

/**
 * Where this copy lives, read in its path and in Claude's own list of marketplaces.
 * "upload" is the only one an update may replace by itself.
 * @returns {"upload"|"marketplace"|"working-copy"|"port"|"other"}
 */
export function placeOf(root, { home = HOME } = {}) {
  if (existsSync(join(root, ".git"))) return "working-copy";
  if (existsSync(join(root, ".claude-plugin-to-codex.json"))) return "port";
  const parts = resolve(root).split(/[\\/]+/).filter(Boolean);
  const last = parts.at(-1) ?? "";
  // The Claude app: .../rpm/<account>/<organisation>/plugin_<id> (seen on Windows),
  // or .../<account>/<organisation>/rpm/plugin_<id> (seen on a Mac)
  if (/^plugin_[a-z0-9]+$/i.test(last) && [parts.at(-4), parts.at(-2)].some((p) => p?.toLowerCase() === "rpm")) return "upload";
  // Claude's plugins folder: cache/<marketplace>/<plugin>/<version>, marketplaces/<marketplace>/<plugin>
  if (parts.at(-5) === "plugins" && parts.at(-4) === "cache") return "marketplace";
  if (parts.at(-4) === "plugins" && parts.at(-3) === "marketplaces") {
    const market = parts.at(-2);
    // The folder where the app used to keep the uploaded archives.
    if (market === "local-desktop-app-uploads") return "upload";
    const known = readJson(join(home, ".claude", "plugins", "known_marketplaces.json"));
    return known?.[market] ? "marketplace" : "other";
  }
  return "other";
}

/** The plugin this copy is: its manifest, and what is proper to it (scripts/auto-update.json). */
function plugin(root = ROOT) {
  const manifest = readJson(join(root, ".claude-plugin", "plugin.json"));
  const own = readJson(join(root, "scripts", "auto-update.json"));
  if (!manifest?.name || !/^[a-z0-9-]+$/.test(manifest.name) || !VERSION.test(String(manifest.version ?? "")) || !own?.updater) return null;
  return { root, id: manifest.name, version: manifest.version, title: own.title ?? manifest.name, updater: own.updater, skill: own.skill, after: own.after ?? null };
}

const folder = () => join(HOME, ".hypervibe", "auto-update");
const stateFile = (id) => join(folder(), `${id}.json`);
/** The state of a plugin here. Who had turned off the daily look of before (update.mjs, `notices off`) stays without it. */
function readState(id) {
  const state = readJson(stateFile(id)) ?? {};
  if (!state.choice && readJson(join(HOME, ".harness-updates", id, "check.json"))?.notices === "off") state.choice = "silent";
  return state;
}
/** Written aside then renamed: two conversations opened together never leave half a file. */
function writeState(id, change) {
  const file = stateFile(id);
  const next = { ...readState(id), ...change };
  for (const k of Object.keys(next)) if (next[k] === null || next[k] === undefined) delete next[k];
  mkdirSync(folder(), { recursive: true });
  const aside = `${file}.${process.pid}`;
  writeFileSync(aside, `${JSON.stringify(next, null, 2)}\n`);
  try {
    renameSync(aside, file);
  } catch (e) {
    rmSync(aside, { force: true });
    throw e;
  }
  return next;
}
const since = (at, now) => (at && Number.isFinite(Date.parse(at)) ? now - Date.parse(at) : Infinity);

/** Whether a look is due. A date to come (a clock set back) counts as a look to make. */
export function due(state, now = Date.now()) {
  if (state.choice === "silent") return false;
  const ok = since(state.lastOkAt, now);
  const tried = since(state.lastAttemptAt, now);
  return !((ok >= 0 && ok < EVERY) || (tried >= 0 && tried < RETRY));
}

/**
 * What there is to say at the opening of a conversation: { line, change } or null.
 * `change` is what the state becomes once it is said, so that it is said once.
 */
export function toSay(p, state, place, now = Date.now()) {
  if (state.choice === "silent") return null;
  const head = `[${p.title}]`;
  const tell = "Tell the person in one sentence, in their language, at the start of your reply";
  const done = state.installed;
  // Said when the copy that runs is the one that was installed, never before.
  if (done && VERSION.test(String(done.to)) && VERSION.test(String(done.from)) && done.to === p.version) {
    const more = [];
    if (done.follow && p.skill) more.push(`Some of what comes with an update waits for their agreement: offer /${p.id}:${p.skill} for it, once.`);
    if (place === "upload") more.push("If they ask: the plugins screen of the Claude app keeps showing the number of the archive they added, which is normal.");
    return {
      line: `${head} The plugin updated itself from ${done.from} to ${done.to}, as the person chose (the author's signature was checked). ${tell}. ${more.join(" ")}`.trim(),
      change: { installed: null, offered: null, failed: null },
    };
  }
  const v = state.offered;
  if (!v || !VERSION.test(String(v)) || !newer(v, p.version)) return null;
  // The same version is said again after a day, not at every conversation.
  const told = since(state.toldAt, now);
  if (state.toldVersion === v && told >= 0 && told < EVERY) return null;
  const change = { toldVersion: v, toldAt: new Date(now).toISOString() };
  const how = p.skill ? `/${p.id}:${p.skill}` : "its update skill";
  const base = `${head} Version ${v} of the plugin is out (this one is ${p.version}).`;
  if (state.choice === "on" && place === "upload") {
    // Not installed yet, and nothing failed: the next look takes care of it, nothing to say.
    if (!state.failed || state.failed.version !== v) return null;
    const reason = REASON.test(String(state.failed.reason ?? "")) ? ` (${state.failed.reason})` : "";
    return { line: `${base} It could not install itself${reason}; the version in place is untouched and keeps working. ${tell}, and offer ${how}, which says what is wrong. Never install it another way.`, change };
  }
  // Asked once, to whoever installed the plugin before the question existed.
  const ask = !state.choice && place === "upload" ? ` They may also prefer that new versions install themselves: if they say so, run: node "${join(p.root, "scripts", "auto-update.mjs").replace(/\\/g, "/")}" set on` : "";
  return { line: `${base} ${tell}, and offer ${how}. Install nothing without their yes.${ask}`, change };
}

/** Nobody reads what a run without a person says: it would be lost, and count as said. */
const attended = (env = process.env) => !/^sdk/.test(env.CLAUDE_CODE_ENTRYPOINT ?? "") && env.CLAUDE_CODE_SESSION_ATTENDED !== "0";

function start() {
  const p = plugin();
  if (!p || !attended()) return;
  const place = placeOf(p.root);
  if (place === "working-copy") return;
  const now = Date.now();
  let state = readState(p.id);
  const say = toSay(p, state, place, now);
  if (say) {
    state = writeState(p.id, say.change);
    process.stdout.write(`${say.line}\n`);
  }
  if (!due(state, now)) return;
  writeState(p.id, { lastAttemptAt: new Date(now).toISOString() });
  // On its own, and from the person's home: a process that stands in the plugin's folder would
  // keep Windows from replacing it.
  spawn(process.execPath, [fileURLToPath(import.meta.url), "run"], { cwd: homedir(), detached: true, stdio: "ignore", windowsHide: true }).unref();
}

/** A command of the plugin's update script, as its skill runs it: its JSON, or null. */
function updater(p, args, timeout) {
  const r = spawnSync(process.execPath, [join(p.root, p.updater), ...args], { cwd: homedir(), encoding: "utf8", timeout, windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
  try {
    return JSON.parse(r.stdout);
  } catch {
    return null;
  }
}

function lock(id) {
  mkdirSync(folder(), { recursive: true });
  const file = join(folder(), `${id}.lock`);
  for (let i = 0; i < 2; i += 1) {
    try {
      writeFileSync(file, String(process.pid), { flag: "wx" });
      return () => rmSync(file, { force: true });
    } catch {
      try {
        if (Date.now() - statSync(file).mtimeMs < LOCK_OLD) return null;
        rmSync(file, { force: true });
      } catch {}
    }
  }
  return null;
}

function look(p) {
  const c = updater(p, ["check"], 60_000);
  const latest = c?.publishedVersion ?? c?.latest;
  if (!c?.ok || !VERSION.test(String(latest ?? ""))) return { ok: false, reason: "no-answer" };
  const seen = { lastOkAt: new Date().toISOString() };
  if (!newer(latest, p.version)) {
    writeState(p.id, { ...seen, offered: null, failed: null });
    return { ok: true, upToDate: true, version: p.version };
  }
  const place = placeOf(p.root);
  if (readState(p.id).choice !== "on" || place !== "upload") {
    writeState(p.id, { ...seen, offered: latest });
    return { ok: true, offered: latest, place };
  }
  const failed = (step, answer) => {
    // No network in the middle: tried again in two hours, nothing to tell the person.
    if (answer?.offline) return { ok: false, reason: "offline" };
    const reason = REASON.test(String(answer?.reason ?? "")) ? answer.reason : step;
    writeState(p.id, { ...seen, offered: latest, failed: { version: latest, reason } });
    return { ok: false, reason, version: latest };
  };
  const d = updater(p, ["download"], 5 * 60_000);
  if (!d?.ok || !d.file) return failed("download", d);
  // Nobody is there to judge: a version whose author did not sign it is never installed this way.
  if (d.signatureVerified !== true && d.signed !== true) return failed("not-signed", null);
  const i = updater(p, ["install", "--zip", d.file, ...(d.sha256 ? ["--sha256", d.sha256] : [])], 3 * 60_000);
  if (!i?.ok) return failed("install", i);
  // From here, the files of the folder are those of the new version.
  const now = plugin(p.root);
  if (!now || now.version === p.version) return failed("install", null);
  writeState(p.id, { ...seen, offered: null, failed: null, toldVersion: null, toldAt: null, installed: { from: p.version, to: now.version } });
  // What goes with an update and needs nobody's agreement; `follow` when something does.
  if (now.after && existsSync(join(now.root, now.after))) {
    const r = spawnSync(process.execPath, [join(now.root, now.after)], { cwd: homedir(), encoding: "utf8", timeout: 3 * 60_000, windowsHide: true });
    let follow = true; // a step that broke is one to look at with the person
    try {
      follow = JSON.parse(r.stdout).follow === true;
    } catch {}
    if (follow) writeState(p.id, { installed: { from: p.version, to: now.version, follow: true } });
  }
  return { ok: true, installed: now.version, from: p.version };
}

const out = (o, code = 0) => {
  process.stdout.write(`${JSON.stringify(o)}\n`);
  process.exitCode = code;
};
const describe = (p) => {
  const place = placeOf(p.root);
  const state = readState(p.id);
  return { ok: true, id: p.id, version: p.version, choice: state.choice ?? null, place, canInstall: place === "upload" };
};

function main() {
  const [command, value] = process.argv.slice(2);
  if (command === "start") {
    // The opening of a conversation is never the place to fail.
    try {
      start();
    } catch {}
    return;
  }
  const p = plugin();
  if (!p) return out({ ok: false, reason: "plugin-unreadable" }, 1);
  if (command === "state") return out(describe(p));
  if (command === "set" && CHOICES.includes(value)) {
    // The choice counts from the next conversation on, without waiting for tomorrow.
    writeState(p.id, { choice: value === "ask" ? null : value, lastOkAt: null, lastAttemptAt: null, failed: null, toldVersion: null, toldAt: null });
    return out(describe(p));
  }
  if (command === "run") {
    const free = lock(p.id);
    if (!free) return out({ ok: false, reason: "already-running" });
    try {
      return out(look(p));
    } finally {
      free();
    }
  }
  return out({ ok: false, message: "usage: auto-update.mjs start | run | state | set on|off|silent|ask" }, 2);
}

// ─── Launched as a script, or imported ────────────────────────────────────────
// Node gives a module its real path and keeps in argv[1] the path as it was typed. Compared as
// they come, the two differ as soon as the plugin is reached through a symbolic link (macOS's
// temporary folder, a ~/.claude kept by a configuration repository): the script then did
// nothing and exited 0, "I could not" read as "nothing to report" (3.3.9).
// Both are read to their real path. The same block in every script, held by
// tests/test-entry-point.mjs.
import { realpathSync as realPathOf } from "node:fs";
import { fileURLToPath as pathOfUrl } from "node:url";
function launchedDirectly() {
  try {
    if (!process.argv[1]) return false;
    const self = realPathOf(pathOfUrl(import.meta.url));
    const launched = realPathOf(process.argv[1]);
    return process.platform === "win32" ? self.toLowerCase() === launched.toLowerCase() : self === launched;
  } catch {
    return false;
  }
}

if (launchedDirectly()) main();
