#!/usr/bin/env node
// after-update.mjs - What goes with an update and needs nobody's agreement, when the update
// installed itself (scripts/auto-update.mjs). The same gestures as the end of /brain:update-brain,
// run from the new version:
//   - the background program hands over to the new version, when it is on;
//   - the evening save is armed again at the same time, when it is armed: its launcher may point to
//     the old copy;
//   - the live view follows, when the person has it.
// Nothing the person does not have is turned on here.
//
//   node scripts/after-update.mjs
//
// One line of JSON: { ok, done, problems, follow }. `follow`: something is left to do with the
// person (the server of their online copy, or a step that did not go through), and
// /brain:update-brain does it.

import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** A program of the plugin: its JSON answer, or null. */
function ask(name, args) {
  const r = spawnSync(process.execPath, [join(HERE, name), ...args], { encoding: "utf8", windowsHide: true, timeout: 45_000 });
  const text = String(r.stdout ?? "").trim();
  for (const t of [text, text.split("\n").at(-1) ?? ""]) {
    try {
      return JSON.parse(t);
    } catch {}
  }
  return null;
}

const done = [];
const problems = [];
const step = (name, answer) => (answer && answer.ok !== false ? done : problems).push(name);

const hub = ask("routines.mjs", ["hub", "state"]);
if (!hub) problems.push("backgroundProgram");
else if (hub.on) step("backgroundProgram", ask("routines.mjs", ["hub", "on"]));

const save = ask("routines.mjs", ["state", "--json"]);
if (!save) problems.push("eveningSave");
else if (save.armed) {
  if (TIME.test(String(save.time ?? ""))) step("eveningSave", ask("routines.mjs", ["arm", "--time", save.time]));
  else problems.push("eveningSave");
}

const view = ask("live.mjs", ["state"]);
if (!view) problems.push("liveView");
else if (view.installed && !view.standalone && (!view.running || view.current === false)) step("liveView", ask("live.mjs", ["on"]));

const cloud = ask("cloud.mjs", ["state"]);
console.log(JSON.stringify({ ok: problems.length === 0, done, problems, follow: problems.length > 0 || cloud?.serverBehind === true }));
