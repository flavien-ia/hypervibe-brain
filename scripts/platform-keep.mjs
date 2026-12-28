#!/usr/bin/env node
// platform-keep.mjs - What the AI's platform keeps on one computer and that
// cannot be linked to the brain is COPIED into it each evening: the
// platform's settings, the person's scheduled tasks, the list of the plugins
// installed. With the skills, the guards, the scripts and the instructions
// (executive.mjs, instructions.mjs), it is what a new computer needs to be
// set up as the last one was.
//
//   node scripts/platform-keep.mjs state                    what is kept, and since when
//   node scripts/platform-keep.mjs copy [--quiet]           the copy (save.mjs makes it before each save; brain.json "keepPlatform": false turns it off)
//   node scripts/platform-keep.mjs missing                  what the brain keeps that this computer does not have: tasks, plugins
//   node scripts/platform-keep.mjs restore-tasks [--name <task>]... [--force]
//                                                           puts the scheduled tasks of the brain back in the platform's folder
//                                                           (all of them, or only those named: the person chooses)
//   node scripts/platform-keep.mjs forget-task <name>       takes a task out of the brain (it is no longer wanted anywhere)
//   node scripts/platform-keep.mjs planning                 the planning of this computer's scheduled tasks, as the brain knows it
//   node scripts/platform-keep.mjs planning-set             (the list of the tasks on stdin, as the platform's tool prints it)
//                                                           notes the whole planning; the plugin's hook does it by itself
//                                                           each time the AI lists, creates, changes or deletes a task
//   node scripts/platform-keep.mjs connectors               the services plugged into the AI, on each computer the brain knows
//
// WHY COPIES AND NOT LINKS (2026-12-04).
//   - THE SCHEDULED TASKS (~/.claude/scheduled-tasks/<name>/SKILL.md): the
//     platform does not read a task through a link (tried on 2026-12-03: its
//     description came back empty as long as the folder was a junction). So
//     the brain keeps a copy of each task's instructions, in
//     executive/scheduled-tasks/<name>/SKILL.md, and `restore-tasks` writes
//     them back on a new computer. The schedule itself (when each one runs) is
//     kept by the platform, in the person's account. The copy only adds and
//     updates: a task that is not on this computer is not taken out of the
//     brain (another computer may hold it); `forget-task` does that, asked.
//   - THE SETTINGS (~/.claude/settings.json): one file per computer,
//     executive/computers/<computer>.settings.json. A REFERENCE, never put
//     back as it is: its paths are the computer's, and `executive place`
//     already wires the guards again on a new one. It is read to see what was
//     allowed, which plugins were on, which options were set. REFUSED, whole,
//     when its `env` block seems to hold a key (a value that reads as a
//     secret, or a name that says key, token, secret or password): a brain is
//     saved and synchronised, and a key belongs in a vault. It is said, with
//     the name of the variable and never its value.
//   - THE PLUGINS: executive/plugins.json, a clean list by computer, each
//     plugin as <plugin>@<marketplace> with its version and WHERE TO INSTALL
//     IT FROM: a marketplace on GitHub (its repository), a folder of the
//     computer (its path, and the repository that folder follows), or a file
//     uploaded in the app (said so, with the repository its manifest names:
//     such a plugin is installed again from its file). Not the platform's own
//     manifests, which change at each start and name every cache.
//
// None of this ever leaves for the brain's online copy (cloud.mjs sends the
// skills of the floor alone): it describes a computer and what runs on it.
// Prints one JSON object. Exit 0; 1 when a copy was refused or failed.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { HOME, ROOT, computerName, hasBrain, readJsonFile, writeFileAtomic } from "./lib.mjs";
import { logEvent } from "./journal.mjs";
import { appPlugins } from "./app-plugins.mjs";
import { readFolder } from "./plugin-folder.mjs";
import { connectorsElsewhere,connectorsKept, copyConnectors, forgetGone, goneHere, planningElsewhere, planningHere, planningSet, taskGone, unplanned } from "./platform-lists.mjs";
import { scanSecrets } from "./secret-scan.mjs";

const fwd = (p) => String(p).replaceAll("\\", "/");
const PLATFORM = join(HOME, ".claude");
const FLOOR = () => join(ROOT, "executive");
const COMPUTER = () => computerName().replace(/[^\w.-]+/g, "-") || "computer";
/** Where each thing is kept in the brain. */
export const KEPT_SETTINGS = () => join(FLOOR(), "computers", `${COMPUTER()}.settings.json`);
export const KEPT_TASKS = () => join(FLOOR(), "scheduled-tasks");
export const KEPT_PLUGINS = () => join(FLOOR(), "plugins.json");
const TASKS = join(PLATFORM, "scheduled-tasks");
const SETTINGS = join(PLATFORM, "settings.json");
const TASK_NAME = /^[\w.-]+$/;

const read = (file) => {
  try {
    const raw = readFileSync(file, "utf8");
    return raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
  } catch {
    return null;
  }
};
/** Writes a file only when its text changed (a copy that changes nothing leaves no trace in git). */
function keep(file, text) {
  if (read(file) === text) return false;
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileAtomic(file, text);
  return true;
}

// ------------------------------------------------------------------ the settings

const SECRET_NAME = /(key|token|secret|password|passwd|credential|auth)/i;
/** The variables of an `env` block that seem to hold a key: their names, never a value. */
export function envKeys(env) {
  const out = [];
  for (const [name, value] of Object.entries(env && typeof env === "object" ? env : {})) {
    const v = String(value ?? "");
    if (!v) continue;
    // A switch (0, 1, true, a short word) under a name that says "key" is not one; a long value is.
    const named = SECRET_NAME.test(name) && v.length >= 12;
    if (named || scanSecrets(`${name}=${v}`).length) out.push(name);
  }
  return out;
}

/** The copy of the platform's settings, for reference. Refused when its env block seems to hold a key. */
export function copySettings() {
  const raw = read(SETTINGS);
  if (raw === null) return { ok: true, kept: false, why: "no settings file on this computer" };
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    return { ok: false, kept: false, error: `the platform's settings cannot be read (${String(e?.message ?? e).slice(0, 120)}): not copied` };
  }
  const keys = envKeys(parsed?.env);
  if (keys.length) {
    return { ok: false, kept: false, refused: true, variables: keys, error: `the platform's settings were NOT copied into the brain: their env block seems to hold a key (${keys.join(", ")}). A brain is saved and synchronised: move the value to a vault, leave its name out of the settings, and the next copy goes through` };
  }
  const text = `${JSON.stringify(parsed, null, 2)}\n`;
  // The same for the rest of the file (a command of a hook, a server's own settings): by its kind, never its value.
  const found = scanSecrets(text);
  if (found.length) {
    const kinds = [...new Set(found.map((f) => f.kind))];
    return { ok: false, kept: false, refused: true, kinds, error: `the platform's settings were NOT copied into the brain: they seem to hold a secret (${kinds.join(", ")}). A brain is saved and synchronised: move the value to a vault, and the next copy goes through` };
  }
  const changed = keep(KEPT_SETTINGS(), text);
  return { ok: true, kept: true, changed, file: fwd(KEPT_SETTINGS()) };
}

// ------------------------------------------------------------------ the scheduled tasks

/** The tasks a folder holds: the names of its folders that carry a SKILL.md. */
function tasksIn(dir) {
  try {
    return readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && TASK_NAME.test(d.name) && existsSync(join(dir, d.name, "SKILL.md"))).map((d) => d.name).sort();
  } catch {
    return [];
  }
}

/** The tasks of this computer: those that have their file here, but for the ones the platform deleted (their file stays on the disk; the planning says they are gone). */
function tasksHere() {
  const gone = goneHere();
  return tasksIn(TASKS).filter((n) => !gone.has(n));
}

/** The copy of each task's instructions. Adds and updates; takes nothing out. */
export function copyTasks() {
  // (A task deleted whose file has left the disk too is no longer remembered at all.)
  forgetGone(tasksIn(TASKS));
  const here = tasksHere();
  const added = [];
  const updated = [];
  for (const name of here) {
    const text = read(join(TASKS, name, "SKILL.md"));
    if (text === null) continue;
    const to = join(KEPT_TASKS(), name, "SKILL.md");
    const was = existsSync(to);
    if (keep(to, text)) (was ? updated : added).push(name);
  }
  const kept = tasksIn(KEPT_TASKS());
  // (Those whose planning the brain does not know: made by hand in the application. Listing the tasks records them.)
  const noPlanning = unplanned(here);
  return { ok: true, tasks: here.length, added, updated, notHere: kept.filter((n) => !here.includes(n)), ...(noPlanning.length ? { unplanned: noPlanning } : {}) };
}

/**
 * Puts the tasks of the brain back in the platform's folder (a new computer).
 * One that is already there is left as it is, unless --force. The schedule
 * lives in the person's account: a task put back runs when the platform says.
 * @param {{ name?: string, names?: string[], force?: boolean }} [o]
 */
export function restoreTasks({ name, names = name ? [name] : [], force = false } = {}) {
  const kept = tasksIn(KEPT_TASKS());
  const unknown = names.find((n) => !kept.includes(n));
  if (unknown !== undefined) return { ok: false, error: `the brain keeps no scheduled task "${String(unknown).slice(0, 80)}" (it keeps: ${kept.join(", ") || "none"})` };
  const restored = [];
  const left = [];
  for (const n of names.length ? names : kept) {
    const to = join(TASKS, n, "SKILL.md");
    const text = read(join(KEPT_TASKS(), n, "SKILL.md"));
    if (text === null) continue;
    if (existsSync(to) && !force) {
      if (read(to) !== text) left.push(n);
      continue;
    }
    mkdirSync(join(TASKS, n), { recursive: true });
    writeFileAtomic(to, text);
    restored.push(n);
  }
  if (restored.length) logEvent({ act: "signal", who: "person", what: "scheduled-tasks-restored", tasks: restored });
  return {
    ok: true,
    restored,
    ...(left.length ? { left, leftWhy: "already on this computer with other instructions: left as they are (--force writes the brain's over them)" } : {}),
    note: "The instructions are back in place. When each task runs is kept by the platform, in the person's account: a task that is not listed there is created again with its schedule.",
  };
}

/** Takes one task out of the brain's copy. */
export function forgetTask(name) {
  if (!TASK_NAME.test(String(name)) || !existsSync(join(KEPT_TASKS(), name))) return { ok: false, error: `the brain keeps no scheduled task "${String(name).slice(0, 80)}"` };
  rmSync(join(KEPT_TASKS(), name), { recursive: true, force: true });
  // Out of this computer's planning too: its file may still be on the disk, the copy then leaves it alone.
  taskGone(name);
  return { ok: true, forgotten: name };
}

// ------------------------------------------------------------------ the plugins

/** The repository a folder follows (its git remote), or "". */
function remoteOf(dir) {
  try {
    const r = spawnSync("git", ["-C", dir, "remote", "get-url", "origin"], { encoding: "utf8", timeout: 8_000, windowsHide: true });
    // (A remote may carry a token in its address: only the place is kept.)
    return r.status === 0 ? String(r.stdout).trim().replace(/\/\/[^/@]+@/, "//") : "";
  } catch {
    return "";
  }
}
const manifestOf = (dir) => readJsonFile(join(dir, ".claude-plugin", "plugin.json"), null).value ?? {};
const repositoryOf = (m) => (typeof m?.repository === "string" ? m.repository : typeof m?.repository?.url === "string" ? m.repository.url : typeof m?.homepage === "string" ? m.homepage : "");

/** Where a plugin added by its file comes from: that file, and where its manifest says it is published. */
const uploaded = (manifest) => {
  const repository = repositoryOf(manifest);
  return { kind: "upload", ...(repository ? { repository } : {}), how: `a file uploaded in the app (Customize > Plugins > Upload a plugin): install it again from its file${repository ? `, published at ${repository}` : ""}` };
};

/** The plugins installed on this computer, each with where to install it from. */
export function pluginsHere() {
  const installed = readJsonFile(join(PLATFORM, "plugins", "installed_plugins.json"), null).value?.plugins ?? {};
  const markets = readJsonFile(join(PLATFORM, "plugins", "known_marketplaces.json"), null).value ?? {};
  const enabled = (() => {
    try {
      return JSON.parse(read(SETTINGS) ?? "{}").enabledPlugins ?? {};
    } catch {
      return {};
    }
  })();
  const uploads = fwd(join(PLATFORM, "plugins", "marketplaces")).toLowerCase();
  const out = [];
  for (const key of Object.keys(installed).sort()) {
    const entry = Array.isArray(installed[key]) ? installed[key][0] : installed[key];
    const [plugin, marketplace = ""] = key.split("@");
    // Its manifest is read where the platform reads the plugin (plugin-folder.mjs): the version kept is the one that runs.
    const dir = readFolder(join(PLATFORM, "plugins"), key, entry);
    const manifest = dir ? manifestOf(dir) : {};
    const source = markets[marketplace]?.source ?? {};
    let from;
    if (source.source === "github" && source.repo) from = { kind: "marketplace", repository: `https://github.com/${source.repo}`, how: `/plugin marketplace add ${source.repo}, then /plugin install ${key}` };
    else if ((source.source === "git" || source.source === "url") && source.url) from = { kind: "marketplace", repository: String(source.url).replace(/\/\/[^/@]+@/, "//"), how: `/plugin marketplace add ${String(source.url).replace(/\/\/[^/@]+@/, "//")}, then /plugin install ${key}` };
    else if (source.source === "directory" && source.path && !fwd(source.path).toLowerCase().startsWith(uploads)) {
      const repository = remoteOf(source.path) || repositoryOf(manifest);
      from = { kind: "folder", path: fwd(source.path), ...(repository ? { repository } : {}), how: `a folder of the computer${repository ? `: clone ${repository} there` : ""}, then /plugin marketplace add ${fwd(source.path)} and /plugin install ${key}` };
    } else if (source.source === "directory") {
      from = uploaded(manifest);
    } else from = { kind: "unknown", how: "the platform does not say where it came from" };
    out.push({ plugin: key, name: plugin, marketplace, version: String(manifest.version ?? entry?.version ?? ""), on: enabled[key] !== false, from });
  }
  // Those uploaded in the Claude app, which Claude Code's registry does not name (2026-12-28).
  for (const p of appPlugins().sort((a, b) => a.key.localeCompare(b.key))) {
    if (out.some((o) => o.name === p.name)) continue;
    const manifest = manifestOf(p.root);
    out.push({ plugin: p.key, name: p.name, marketplace: p.key.split("@")[1], version: p.install.version, on: true, from: uploaded(manifest) });
  }
  return out;
}

/**
 * Whether a plugin the brain keeps is installed here, by the names alone (no
 * git is asked anything: the start reads this every few seconds). One uploaded
 * in the app, here or there, is the same plugin whatever place it is named from.
 */
function installedHere() {
  const keys = Object.keys(readJsonFile(join(PLATFORM, "plugins", "installed_plugins.json"), null).value?.plugins ?? {});
  const app = appPlugins();
  const names = new Set([...keys.map((k) => k.split("@")[0]), ...app.map((p) => p.name)]);
  const byApp = new Set(app.map((p) => p.name));
  return (p) => {
    const name = String(p.plugin).split("@")[0];
    return keys.includes(p.plugin) || byApp.has(name) || (p.from?.kind === "upload" && names.has(name));
  };
}
/** What a task says it does, at the head of its instructions. */
function taskHead(file) {
  const head = /^---\r?\n([\s\S]*?)\r?\n---/.exec(read(file) ?? "")?.[1] ?? "";
  return /^description:\s*(.*)$/m.exec(head)?.[1]?.trim().replace(/^["']|["']$/g, "") ?? "";
}

/**
 * WHAT THE BRAIN KEEPS THAT THIS COMPUTER DOES NOT HAVE (2026-12-04): the
 * scheduled tasks whose instructions are in the brain and not here, and the
 * plugins the person's other computers had that are not installed here, each
 * with where to install it from. It is what the start OFFERS on a computer that
 * receives a brain: the person chooses what comes back, nothing is put back or
 * installed by itself. A plugin installed on several computers is said once,
 * from the list written last.
 */
export function missingHere() {
  const here = tasksHere();
  // Each with the planning another computer kept for it, when there is one: what it takes to create it again here.
  const plans = planningElsewhere();
  const tasks = tasksIn(KEPT_TASKS()).filter((n) => !here.includes(n)).map((n) => {
    const p = plans.get(n);
    return { name: n, description: taskHead(join(KEPT_TASKS(), n, "SKILL.md")), ...(p ? { planning: { ...(p.cron ? { cron: p.cron } : {}), ...(p.fireAt ? { fireAt: p.fireAt } : {}), ...(p.model ? { model: p.model } : {}), ...(p.title ? { title: p.title } : {}), enabled: p.enabled !== false, onComputer: p.onComputer } } : {}) };
  });
  const isHere = installedHere();
  const computers = readJsonFile(KEPT_PLUGINS(), null).value?.computers ?? {};
  const me = COMPUTER();
  /** @type {Map<string, any>} */
  const found = new Map();
  for (const [computer, list] of Object.entries(computers).filter(([c]) => c !== me).sort((a, b) => String(a[1]?.at ?? "").localeCompare(String(b[1]?.at ?? "")))) {
    for (const p of list?.plugins ?? []) {
      if (!p?.plugin || isHere(p)) continue;
      found.set(p.plugin, { plugin: p.plugin, version: p.version ?? "", wasOn: p.on !== false, from: p.from ?? { kind: "unknown" }, onComputer: computer });
    }
  }
  return { ok: true, computer: me, tasks, plugins: [...found.values()].sort((a, b) => a.plugin.localeCompare(b.plugin)), connectors: connectorsElsewhere(), unplanned: unplanned(here) };
}

/** The list of this computer's plugins, kept in the brain beside the other computers'. */
export function copyPlugins() {
  if (!existsSync(join(PLATFORM, "plugins", "installed_plugins.json")) && !appPlugins().length) return { ok: true, kept: false, why: "no plugin installed on this computer" };
  const file = KEPT_PLUGINS();
  const was = readJsonFile(file, null);
  if (was.unreadable) return { ok: false, kept: false, error: `${fwd(file)} cannot be read (${was.error}): left as it is` };
  const all = was.value && typeof was.value === "object" ? was.value : {};
  const computers = all.computers && typeof all.computers === "object" ? all.computers : {};
  const plugins = pluginsHere();
  const me = COMPUTER();
  // (The date moves only when the list does: an evening that changes nothing writes nothing.)
  const same = JSON.stringify(computers[me]?.plugins ?? null) === JSON.stringify(plugins);
  const next = {
    what: "The plugins installed on each computer, and where to install each one from. Written each evening by the brain's plugin (platform-keep.mjs); read to set up a new computer.",
    computers: { ...computers, [me]: same ? computers[me] : { at: new Date().toISOString().slice(0, 10), plugins } },
  };
  const changed = keep(file, `${JSON.stringify(next, null, 2)}\n`);
  return { ok: true, kept: true, changed, plugins: plugins.length, file: fwd(file) };
}

// ------------------------------------------------------------------ all of it

/** The evening's copy. */
export function copyAll() {
  const settings = copySettings();
  const tasks = copyTasks();
  const plugins = copyPlugins();
  const connectors = copyConnectors();
  const ok = settings.ok !== false && tasks.ok !== false && plugins.ok !== false && connectors.ok !== false;
  if (settings.refused) logEvent({ act: "signal", who: "save", what: "settings-not-kept", variables: settings.variables });
  return { ok, settings, tasks, plugins, connectors };
}

/** What is kept, and since when. */
export function keptState() {
  const when = (file) => {
    try {
      return statSync(file).mtime.toISOString();
    } catch {
      return null;
    }
  };
  const here = tasksIn(TASKS);
  const kept = tasksIn(KEPT_TASKS());
  const plugins = readJsonFile(KEPT_PLUGINS(), null).value?.computers ?? {};
  return {
    ok: true,
    computer: COMPUTER(),
    settings: { file: fwd(KEPT_SETTINGS()), kept: existsSync(KEPT_SETTINGS()), at: when(KEPT_SETTINGS()) },
    tasks: { folder: fwd(KEPT_TASKS()), kept, here, notKept: here.filter((n) => !kept.includes(n)), notHere: kept.filter((n) => !here.includes(n)) },
    plugins: { file: fwd(KEPT_PLUGINS()), computers: Object.fromEntries(Object.entries(plugins).map(([c, v]) => [c, { at: v?.at ?? null, plugins: (v?.plugins ?? []).length }])) },
  };
}

const isMain = process.argv[1] && process.argv[1].replaceAll("\\", "/").endsWith("/scripts/platform-keep.mjs");
if (isMain) {
  const a = process.argv.slice(2).filter((x, i, all) => x !== "--brain" && all[i - 1] !== "--brain");
  const flag = (f) => a.includes(f);
  /** Every value given after this flag (--name a --name b). */
  const valuesOf = (f) => a.flatMap((x, i) => (a[i - 1] === f ? [x] : []));
  const out = (o) => {
    if (!(flag("--quiet") && o.ok !== false)) console.log(JSON.stringify(o, null, flag("--quiet") ? 0 : 2));
    process.exitCode = o.ok === false ? 1 : 0;
  };
  try {
    if (!hasBrain()) out({ ok: false, error: "no brain set up on this computer yet" });
    else if (a[0] === "state") out(keptState());
    else if (a[0] === "copy") out(copyAll());
    else if (a[0] === "missing") out(missingHere());
    else if (a[0] === "planning") out({ ok: true, computer: COMPUTER(), ...planningHere(), unplanned: unplanned(tasksHere()) });
    else if (a[0] === "planning-set") {
      const text = readFileSync(0, "utf8");
      const from = text.indexOf("[");
      const to = text.lastIndexOf("]");
      let list = null;
      try {
        list = JSON.parse(from >= 0 && to > from ? text.slice(from, to + 1) : text);
      } catch {
        list = null;
      }
      out(Array.isArray(list) ? planningSet(list) : { ok: false, error: "the list of the tasks is expected on stdin, as the platform's tool prints it (a JSON array, each task with its taskId)" });
    } else if (a[0] === "connectors") out({ ok: true, computer: COMPUTER(), computers: connectorsKept() });
    else if (a[0] === "restore-tasks") out(restoreTasks({ names: valuesOf("--name"), force: flag("--force") }));
    else if (a[0] === "forget-task" && a[1]) out(forgetTask(a[1]));
    else {
      console.log("usage: platform-keep.mjs state | copy [--quiet] | missing | planning | planning-set | connectors | restore-tasks [--name <task>]... [--force] | forget-task <name> (see the top of scripts/platform-keep.mjs)");
      process.exitCode = 1;
    }
  } catch (e) {
    out({ ok: false, error: String(e?.message ?? e) });
  }
}
