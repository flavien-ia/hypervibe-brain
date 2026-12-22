#!/usr/bin/env node
// access.mjs - The brain's folder, declared to the AI platform as one more
// folder the AI works in (2026-12-06).
//
// WHY. The person's skills and scripts live in the brain since 2026-11-23, and
// its notes always did. For the platform, the brain is a folder OUTSIDE the one
// a conversation works in: each change the AI made there by hand (a skill it
// improves, a note it corrects, a line of the person's instructions) was asked
// to the person, in every project, where the same change in the folder of the
// conversation is not. A brain is made to be written by the person's AI. So
// its folder is declared to the platform as a folder of work, for every
// conversation of this computer (Claude Code: permissions.additionalDirectories
// in the account's settings). A change there is then treated as a change in
// the folder of the conversation: asked or not as the person's own mode says,
// never more than that.
//
// WHAT IT DOES NOT OPEN. It allows nothing "always", and it does not touch the
// person's mode. The guards and their wiring stay closed to the AI by the
// plugin's lock (hook-locks.mjs), and a guard that changed is refused at its
// next run by its launcher, whatever hooks a session loaded. What runs by
// itself (a source, a script of the brain) and changed waits for the person's
// accord, as before. The approvals and the plugin's own settings are not in
// the brain (~/.hypervibe-brain): they are not declared.
//
// BY ITSELF, ONCE. Nothing is asked: the person who starts a brain wants their
// AI to write in it, and the start says it in one sentence. It is posed when a
// brain becomes this computer's (init.mjs, adopt.mjs), it follows a brain that
// moves (move.mjs), and a brain that was there before gets it once, at a start
// of the brain's server (mcp.mjs; HVBRAIN_ACCESS=off stops that). What was
// posed is kept in the settings of this computer (`access`): an entry the
// person took away by hand is not put back, `off` takes it away and keeps it
// away, `on` puts it back.
//
// ONLY THE ACTIVE BRAIN. This program takes no folder: what it declares is the
// brain of this computer, as its settings name it (a file closed to the AI).
// It never creates the platform's folder, never writes over settings it cannot
// read, and keeps a copy of the file before each change
// (~/.hypervibe-brain/backups/access/<when>/).
//
// Another platform (Codex, OpenCode, Antigravity, Mistral Vibe) has its own
// way, not known yet: nothing is done there, and it is said (`applies: false`).
//
//   node scripts/access.mjs state     whether the brain's folder is declared here
//   node scripts/access.mjs on        declares it; after an `off` or a removal by hand, from the person's own terminal only
//   node scripts/access.mjs off       takes away what this program declared, and keeps it away

import { copyFileSync, existsSync, mkdirSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { host, hostPath } from "./hosts.mjs";
import { HOME, PLUGIN_ROOT, readJsonFile, setUserConfig, userConfig, withFileLock, writeFileAtomic } from "./lib.mjs";

const fwd = (p) => String(p).replaceAll("\\", "/");
const CASELESS = process.platform === "win32" || process.platform === "darwin";
const plainObject = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
/** A folder as it is compared: resolved, its last separator dropped, without regard to case where the disk has none. */
const spelled = (p) => {
  const s = fwd(resolve(String(p))).replace(/\/+$/, "");
  return CASELESS ? s.toLowerCase() : s;
};
/** Whether two entries name the same folder. An entry that is not a whole path (relative, ~) is only equal to itself. */
const same = (a, b) => (isAbsolute(String(a)) && isAbsolute(String(b)) ? spelled(a) === spelled(b) : String(a) === String(b));

/** Where this platform keeps the folders of work of the account, or null when it has no such thing we know. */
function settingsFile() {
  const h = host();
  if (h.id !== "claude") return null;
  return hostPath("guards") ?? join(HOME, ".claude", "settings.json");
}

/** The active brain of this computer, or null. (HVBRAIN_DIR and --brain do not steer it: one command must not declare another folder.) */
function activeBrain() {
  const dir = userConfig().brain;
  if (!dir) return null;
  const at = resolve(String(dir));
  return existsSync(join(at, "brain.json")) ? at : null;
}

/**
 * A FOLDER THAT HOLDS THE PERSON'S HOME IS NEVER DECLARED. A brain is a folder
 * of its own; one that would be the home itself, a folder above it or a whole
 * disk (a brain.json laid there, then adopted) would hand the platform every
 * file of the account as a folder of work, its own settings among them.
 */
function tooWide(brain) {
  const b = `${spelled(brain)}/`;
  return [HOME, join(HOME, ".hypervibe-brain"), dirname(settingsFile() ?? join(HOME, ".claude", "settings.json"))].some((p) => `${spelled(p)}/`.startsWith(b));
}

/** What is declared for a brain: its folder as the system writes it, and as the disk knows it when a link leads to it. */
function wanted(brain) {
  const list = [resolve(brain)];
  try {
    const real = realpathSync.native(brain);
    if (!same(real, brain)) list.push(real);
  } catch {
    // as it is written
  }
  return list;
}

/** The settings of the platform, read: { settings, list } or { error }. Nothing there yet is an empty file. */
function read(file) {
  const r = readJsonFile(file, {});
  if (!r.missing && !(r.ok && plainObject(r.value))) return { error: `${fwd(file)} is there and is not read as a JSON object (${r.error ?? "not an object"}): nothing was changed in it` };
  const settings = r.missing ? {} : r.value;
  const permissions = settings.permissions;
  if (permissions !== undefined && !plainObject(permissions)) return { error: `${fwd(file)}: "permissions" is not an object: nothing was changed in it` };
  const list = permissions?.additionalDirectories;
  if (list !== undefined && !(Array.isArray(list) && list.every((e) => typeof e === "string"))) return { error: `${fwd(file)}: "permissions.additionalDirectories" is not a list of folders: nothing was changed in it` };
  return { settings, list: list ?? [] };
}

/** Writes the list back (the key is dropped when it empties), after a copy of the file as it was. */
function write(file, settings, list) {
  let backup;
  if (existsSync(file)) {
    const dir = join(HOME, ".hypervibe-brain", "backups", "access", new Date().toISOString().replace(/[:.]/g, "-"));
    mkdirSync(dir, { recursive: true });
    copyFileSync(file, join(dir, "settings.json"));
    backup = fwd(dir);
  }
  const permissions = { ...(settings.permissions ?? {}) };
  if (list.length) permissions.additionalDirectories = list;
  else delete permissions.additionalDirectories;
  if (Object.keys(permissions).length) settings.permissions = permissions;
  else delete settings.permissions;
  writeFileAtomic(file, `${JSON.stringify(settings, null, 2)}\n`);
  return backup;
}

const LOCK = () => join(HOME, ".hypervibe-brain", "access.lock");
const mark = () => (plainObject(userConfig().access) ? userConfig().access : {});

/** Where things stand, read from the platform's settings. */
export function accessState() {
  const file = settingsFile();
  if (!file) return { ok: true, applies: false, why: `${host().name} has no setting this plugin knows for a folder of work: nothing is declared there` };
  const brain = activeBrain();
  if (!brain) return { ok: true, applies: false, why: "no brain is active on this computer" };
  const m = mark();
  const r = read(file);
  if (r.error) return { ok: false, applies: true, error: r.error };
  return { ok: true, applies: true, brain: fwd(brain), file: fwd(file), declared: r.list.some((e) => same(e, brain)), off: m.off === true, posed: Array.isArray(m.posed) ? m.posed.map(fwd) : [] };
}

/**
 * Declares the active brain's folder to the platform. By itself it acts once
 * for a brain (and never after an `off`); `asked` is the person's own `on`.
 * @param {{ asked?: boolean }} [options]
 */
export function grantAccess({ asked = false } = {}) {
  const file = settingsFile();
  if (!file) return { ok: true, applies: false, why: `${host().name} has no setting this plugin knows for a folder of work: nothing is declared there` };
  const brain = activeBrain();
  if (!brain) return { ok: true, applies: false, why: "no brain is active on this computer" };
  // The platform's folder is never created: a computer where it is missing does not run this platform.
  if (!existsSync(dirname(file))) return { ok: true, applies: false, why: `${fwd(dirname(file))} is not there` };
  if (tooWide(brain)) return { ok: true, applies: false, why: `${fwd(brain)} holds the person's own folder: it is not declared as a folder of work` };
  // (The person uninstalled: nothing is laid again until they come back, uninstall.mjs.)
  if (userConfig().left && !asked) return { ok: true, applies: true, changed: false, left: true };
  const before = mark();
  if (before.off === true && !asked) return { ok: true, applies: true, changed: false, off: true };
  if (!asked && before.brain && same(before.brain, brain)) return { ok: true, applies: true, changed: false };
  const done = withFileLock(LOCK(), () => {
    const r = read(file);
    if (r.error) return { ok: false, applies: true, error: r.error };
    const want = wanted(brain);
    const ours = Array.isArray(before.posed) ? before.posed : [];
    // What this program declared for a brain that has since moved or was replaced is taken away.
    const kept = r.list.filter((e) => !(ours.some((o) => same(o, e)) && !want.some((w) => same(w, e))));
    const add = want.filter((w) => !kept.some((e) => same(e, w)));
    const changed = add.length > 0 || kept.length !== r.list.length;
    const backup = changed ? write(file, r.settings, [...kept, ...add]) : undefined;
    // Only what this program added is its own: a folder the person had declared themselves is never taken away by `off`.
    const posed = [...ours.filter((o) => want.some((w) => same(w, o)) && kept.some((e) => same(e, o))), ...add];
    setUserConfig({ access: { host: host().id, brain: fwd(brain), posed, at: new Date().toISOString() } });
    return { ok: true, applies: true, changed, brain: fwd(brain), file: fwd(file), ...(backup ? { backup } : {}) };
  }, { wait: 4000, stale: 20_000, anyway: true });
  return done.value;
}

/** Takes away what this program declared, and keeps it away until the person's `on`. */
export function dropAccess() {
  const file = settingsFile();
  if (!file) return { ok: true, applies: false, why: `${host().name} has no setting this plugin knows for a folder of work: nothing is declared there` };
  const before = mark();
  const ours = Array.isArray(before.posed) ? before.posed : [];
  const done = withFileLock(LOCK(), () => {
    let changed = false;
    let backup;
    if (ours.length && existsSync(file)) {
      const r = read(file);
      if (r.error) return { ok: false, applies: true, error: r.error };
      const kept = r.list.filter((e) => !ours.some((o) => same(o, e)));
      changed = kept.length !== r.list.length;
      if (changed) backup = write(file, r.settings, kept);
    }
    setUserConfig({ access: { host: host().id, off: true, at: new Date().toISOString() } });
    return { ok: true, applies: true, changed, off: true, file: fwd(file), ...(backup ? { backup } : {}) };
  }, { wait: 4000, stale: 20_000, anyway: true });
  return done.value;
}

const isMain = process.argv[1] && process.argv[1].replaceAll("\\", "/").endsWith("/scripts/access.mjs");
if (isMain) {
  const command = process.argv[2] ?? "state";
  let result;
  try {
    if (command === "state") result = accessState();
    else if (command === "on") {
      // WHAT THE PERSON TOOK AWAY IS THEIRS TO PUT BACK. What is done by
      // itself anyway is anyone's to run; after their `off`, or once they
      // removed the entry by hand, `on` is their own gesture, at a keyboard
      // (trust.mjs, personAsks): an AI that was told no does not say yes.
      result = grantAccess();
      const now = result.ok && result.applies ? accessState() : null;
      if (now && !now.ok) result = now;
      else if (now && (now.off || !now.declared)) {
        const { WORD_NOT_TYPED, keyboardWord, personAsks } = await import("./trust.mjs");
        result = personAsks()
          ? (await keyboardWord())
            ? grantAccess({ asked: true })
            : WORD_NOT_TYPED()
          : { ok: false, error: "the person took the brain's folder away from the folders their AI works in: putting it back is their own gesture, never run for them. They run the line below in a terminal of their own", byHand: `node "${fwd(join(PLUGIN_ROOT, "scripts", "access.mjs"))}" on` };
      }
    } else if (command === "off") result = dropAccess();
    else result = { ok: false, error: `unknown command "${String(command).slice(0, 40)}" (state, on, off)` };
  } catch (e) {
    result = { ok: false, error: String(e?.message ?? e).slice(0, 300) };
  }
  console.log(JSON.stringify(result));
  process.exit(result.ok ? 0 : 1);
}
