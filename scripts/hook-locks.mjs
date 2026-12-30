#!/usr/bin/env node
// hook-locks.mjs - PreToolUse: the plugin's locks in one program. The
// memory's (hook-memory.mjs: no write into Claude Code's own memory folders
// once the memory lives in the brain), the executive floor's
// (hook-executive.mjs: the AI never writes a guard), the instructions'
// (hook-instructions.mjs, 2026-12-04: once they live in the brain, the AI no
// longer writes in the global CLAUDE.md outside the plugins' blocks), the
// wiring's (hook-wiring.mjs, 2026-12-05: the AI unplugs no hook, switches no
// hook off, switches off neither this plugin nor its installed files), and since 2026-11-27 the
// two that keep the others standing (lock-paths.mjs): the plugin's own
// settings on this computer are never written by the AI (a lock is lifted
// there, a program approved there), and the gestures that lift a lock or
// approve what runs are the person's own.
//
// WHY ONE PROGRAM (2026-11-24). Claude Code starts every hook of a tool call
// as a program of its own, and waits for each a fixed time. Two locks were
// two starts of Node before each command (a third of a second each, on a
// quiet computer); on a computer busy with other work (a bench of hundreds of
// programs, the brain's background judges), one of them once took longer than
// the wait, and Claude Code said "a hook of the brain plugin didn't answer in
// time" and let the action through unchecked. One start now, the settings
// read once, the input read once.
//
// CLOSED WHEN IT CANNOT TELL (2026-11-27). A lock that fails used to let
// through: an input it could not read, an error in its own code, and the
// action went on unchecked. It is called for the tools that write or run
// something, for Read and Grep (the keys), and since 2026-12-14 for every tool
// of another server: when it cannot read what one of them is about to do, or when it
// fails, it refuses, and says so. (What it cannot do anything about: a
// program that does not start at all, or that the platform stops for being
// too slow.)

//
// THE VARIABLES ADD, THEY NEVER TAKE AWAY (2026-12-09). The locks read where
// the person's settings and brain are from HVBRAIN_HOME and HVBRAIN_DIR, which
// the test bench sets to work in a throwaway folder. Set for a whole session
// (the "env" of the platform's settings, a variable of the account), they made
// every lock look elsewhere: the memory's, the guards', the keys', all open,
// with no word said. So when one of them is set, what this program lets
// through is looked at a second time AS THE COMPUTER ITSELF: the same program,
// those variables taken away, the home folder read from the system's own list
// of accounts. A refusal of either reading stands. The bench goes on as
// before: nothing it does touches the person's own folders, so the second
// reading has nothing to refuse it.
//
// NO BRAIN, NO LOCK (2026-12-22, the person's decision). Before a brain exists
// on this computer there is nothing here to guard, and the plugin just
// installed refused ordinary commands of a person who had not started yet.
// Told from the settings alone, before anything else is loaded: a plugin
// without a brain costs one short start of Node. Settings that are there and
// cannot be read are not "no brain": the locks stand.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** The variables that say where the locks look, and which platform they guard. */
const PLACES = ["HVBRAIN_HOME", "HVBRAIN_DIR", "HVBRAIN_HOST", "HVBRAIN_COMPUTER"];
// (An argument, not a variable: a variable could be set for the session like the others.)
const AS_THE_COMPUTER = process.argv.includes("--as-the-computer");
// (The bench has no account of its own to show: it says by an argument which
// of its throwaway folders stands for the computer's own home. An argument
// too, for the same reason: the platform starts this program with none.)
const COMPUTER_HOME = process.argv.includes("--computer-home") ? String(process.argv[process.argv.indexOf("--computer-home") + 1] ?? "") : "";
const moved = !AS_THE_COMPUTER && PLACES.some((k) => process.env[k]);
if (AS_THE_COMPUTER) {
  for (const k of PLACES) delete process.env[k];
  try {
    const home = COMPUTER_HOME || userInfo().homedir;
    if (home) process.env.HVBRAIN_HOME = home;
  } catch {
    // no account to read: the home folder the system gives by itself
  }
}

// (The proof that the hooks run here, before anything else, brain or not: hooks-alive.mjs.)
if (!AS_THE_COMPUTER) {
  try {
    (await import("./hooks-alive.mjs")).hookRan();
  } catch {
    // a trace, never a reason to stop
  }
}

/** Whether this reading has no brain to guard. */
function noBrainHere() {
  if (process.env.HVBRAIN_DIR) return false;
  let raw = "";
  try {
    raw = readFileSync(join(process.env.HVBRAIN_HOME || homedir(), ".hypervibe-brain", "config.json"), "utf8");
  } catch (e) {
    return /** @type {any} */ (e)?.code === "ENOENT";
  }
  try {
    const o = JSON.parse(raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw);
    return Boolean(o) && typeof o === "object" && !Array.isArray(o) && !o.brain && o.memory?.lock !== true && !o.memoryOf;
  } catch {
    return false;
  }
}
// (With a variable that says where to look, the computer's own reading is still to be made: below.)
const nothingToGuard = noBrainHere();
if (!moved && nothingToGuard) process.exit(0);

let out = "";
/** @type {any} */
let asked = null;
try {
  const { executiveRefusal, lockedBrain } = await import("./hook-executive.mjs");
  const { memoryRefusal } = await import("./hook-memory.mjs");
  const { instructionsRefusal } = await import("./hook-instructions.mjs");
  const { wiringRefusal } = await import("./hook-wiring.mjs");
  const { askPerson, chatApproval, deny, gestureRefusal, keyRefusal, readInput, readSettings, readsOnly, settingsRefusal } = await import("./lock-paths.mjs");
  try {
    const settings = readSettings();
    const brain = lockedBrain(settings);
    const input = readInput();
    asked = input;
    if (!input) out = deny("Refused: the brain plugin's lock could not read what this tool is about to do, so it let nothing through (it guards the person's memory folders, the guards of their brain and the plugin's settings). Try again; if it goes on, tell the person.");
    else if (nothingToGuard) out = ""; // (the computer's own reading decides, below)
    // APPROVING IN THE CONVERSATION (2026-11-29): the one gesture of the person
    // the AI may start, because the lock answers it with the platform's own
    // confirmation, which only the person answers (trust.mjs, chatAsk).
    else if (chatApproval(input)) {
      // (The second reading has nothing to say of it: the first one answered.)
      if (!AS_THE_COMPUTER) {
        const { chatAsk } = await import("./trust.mjs");
        out = await chatAsk(input);
      }
    } else {
      // (A tool that only reads meets the lock of the keys alone: reading stays free everywhere else.
      // Since 2026-12-14 every tool of another server comes here: lock-paths.mjs, readsOnly, says which only read.)
      const reason = readsOnly(input) ? keyRefusal(input) : gestureRefusal(input) ?? keyRefusal(input) ?? settingsRefusal(input) ?? memoryRefusal(input, settings) ?? executiveRefusal(input, brain, settings) ?? wiringRefusal(input) ?? instructionsRefusal(input, settings);
      if (typeof reason === "string") out = deny(reason);
      else if (reason) {
        const { hostId } = await import("./hosts.mjs");
        const { brainLang, osLang } = await import("./i18n.mjs");
        const speaks = () => {
          try {
            return settings.brain ? brainLang(String(settings.brain)) : osLang();
          } catch {
            return osLang();
          }
        };
        out = askPerson(input, reason, { french: speaks() === "fr", host: hostId() });
      }
    }
  } catch (e) {
    out = deny(`Refused: the brain plugin's lock failed while it looked at this action (${String(e?.message ?? e).slice(0, 160)}), so it let nothing through. Try again; if it goes on, tell the person.`);
  }
  // The second reading, as the computer itself (see the top). Closed when it cannot be made.
  if (!out && moved && asked) {
    const again = spawnSync(process.execPath, [fileURLToPath(import.meta.url), "--as-the-computer", ...(COMPUTER_HOME ? ["--computer-home", COMPUTER_HOME] : [])], { input: JSON.stringify(asked), encoding: "utf8", windowsHide: true, timeout: 15_000 });
    if (again.error || again.status !== 0) out = deny("Refused: the brain plugin's lock could not look at this action with this computer's own settings (a variable tells it to look elsewhere, and the second look failed), so it let nothing through. Try again; if it goes on, tell the person.");
    else if (String(again.stdout ?? "").trim()) out = String(again.stdout);
  }
} catch (e) {
  // Its own files cannot be loaded: said in the answer a hook gives, built by hand.
  out = JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: `Refused: the brain plugin's lock could not start (${String(e?.message ?? e).slice(0, 160)}), so it let nothing through. Tell the person: the plugin may need to be installed again.` } });
}
if (out) process.stdout.write(out);
