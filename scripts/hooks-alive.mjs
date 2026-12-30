// hooks-alive.mjs - Whether the platform really runs this plugin's hooks here
// (2026-12-30).
//
// WHY. Claude Code can be told to run no hook of a plugin: by the settings a
// company lays on its computers (allowManagedHooksOnly), or by the person's
// own (disableAllHooks). The skills and the brain's server may work all the
// same. The memory of the AI was then closed and set aside, while nothing of
// what replaces it ran: no note suggested, no lock, no word at the start of a
// conversation of what is left to read. The brain was half there, and nobody
// was told.
//
// A FACT, NOT A SETTING READ. Those settings come from several places (a file,
// the registry, a profile, the company's server) that a program cannot all
// read. So the hook itself leaves a trace: hook-locks.mjs runs before each
// command of the AI, and the command that moves the memory is one of them.
// No trace: the hooks do not run, whatever the reason.
//
// Claude Code only. In another AI the hooks are carried by the port, each in
// its own way: nothing is said there (null), and nothing is held back.

import { mkdirSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { hostId } from "./hosts.mjs";

const TRACE = () => join(process.env.HVBRAIN_HOME || homedir(), ".hypervibe-brain", "hooks-seen");
/** Written again at most every ten minutes: the hook runs before every action. */
const FRESH = 10 * 60_000;
/** Good for an hour: the person may take a while to answer the window the AI opened for them. */
const GOOD = 60 * 60_000;

const age = () => {
  try {
    return Date.now() - statSync(TRACE()).mtimeMs;
  } catch {
    return Infinity;
  }
};

/** Said by the hook, each time it runs. Never fails, never slows it. */
export function hookRan() {
  try {
    if (age() < FRESH || hostId() !== "claude") return;
    mkdirSync(join(TRACE(), ".."), { recursive: true });
    writeFileSync(TRACE(), `${new Date().toISOString()}\n`, "utf8");
  } catch {
    // the trace is missing: the memory stays where it is, nothing is lost
  }
}

/** Whether the hooks run here: true, false, or null where it is not known (another AI). */
export const hooksRun = () => (hostId() === "claude" ? age() < GOOD : null);

/** What a command that would close the AI's memory answers when they do not. */
export const HOOKS_OFF = {
  ok: false,
  reason: "hooks-off",
  error: "the hooks of this plugin do not run on this computer, so nothing was moved nor closed: the AI keeps its own memory as it is. Without them the brain suggests nothing and guards nothing. Try once in a new conversation; if it answers the same, the settings of Claude Code keep plugins from running hooks (a computer managed by a company, or disableAllHooks)",
};
