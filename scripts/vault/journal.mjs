// journal.mjs - What the vault did, one line per event, and never a value.
//
// On 11/12/2026 the vault asked its person for the master password twice while its session was
// still good (five hours old, then one hour old): the check of the session had failed, and
// nothing said why. This journal says it the next time: each verdict "closed" that came from
// the vault's tool (what it answered, in how long, at which try), each opening asked for (by
// whom, and whether a window really opened), each opening and each lock.
//
//   ~/.hypervibe/vault-journal.jsonl     one JSON object per line, the newest last
//
// A line carries a moment, the event, the process and the folder it ran in, whether it ran under
// Claude, and what the event adds. NEVER a secret: no token, no password, no value of a key. What
// the vault's tool said is kept to its first line, cut short: its messages name a state ("Vault is
// locked."), never a value.
//
// Writing never fails the caller: a journal that cannot be written is a journal that is missing,
// not a vault that does not open. The file is cut to its newest half past MAX_BYTES.
import { appendFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

/** The journal's file on this computer. */
export const journalFile = (home = homedir()) => join(home, ".hypervibe", "vault-journal.jsonl");
/** Past this size the oldest half goes. */
export const MAX_BYTES = 300 * 1024;

// Recettes only: HYPERVIBE_VAULT_JOURNAL names the file of a process a recette starts (the
// launcher, in front of its stand-in), which then writes there whatever it runs in front of.
let FILE = process.env.HYPERVIBE_VAULT_JOURNAL || journalFile();
let FORCED = Boolean(process.env.HYPERVIBE_VAULT_JOURNAL);
/** Recettes only: the journal goes to this file, stand-in or not. */
export function useJournalForRecette(file) {
  FILE = file;
  FORCED = true;
}

/** The first line of a text, cut short: what a tool said, without its details. */
export function firstLine(text, max = 120) {
  const line = String(text ?? "").split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? "";
  return line.length > max ? `${line.slice(0, max)}...` : line;
}

/** Who a line is written for: the process, its folder, and whether Claude started it. */
export function context(env = process.env) {
  let cwd = "";
  try {
    cwd = process.cwd();
  } catch {
    cwd = "";
  }
  return { pid: process.pid, cwd, claude: Boolean(env.CLAUDECODE || env.CLAUDE_CODE_ENTRYPOINT) };
}

/**
 * One line. `standIn`: the caller runs in front of a stand-in (a recette), and writes nothing in
 * the person's journal unless a recette asked for a file of its own.
 * @param {Record<string, unknown>} entry  {event, ...}: names, codes and durations only
 */
export function note(entry, { standIn = false, now = Date.now } = {}) {
  if (standIn && !FORCED) return false;
  try {
    mkdirSync(dirname(FILE), { recursive: true });
    appendFileSync(FILE, `${JSON.stringify({ at: new Date(now()).toISOString(), ...context(), ...entry })}\n`, "utf8");
    if (statSync(FILE).size > MAX_BYTES) {
      const lines = readFileSync(FILE, "utf8").split("\n").filter(Boolean);
      writeFileSync(FILE, `${lines.slice(Math.floor(lines.length / 2)).join("\n")}\n`, "utf8");
    }
    return true;
  } catch {
    return false;
  }
}

/** The journal's lines, the newest last; [] when there is none or it cannot be read. */
export function read(file = FILE) {
  try {
    return readFileSync(file, "utf8").split("\n").filter(Boolean).flatMap((l) => {
      try {
        return [JSON.parse(l)];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}
