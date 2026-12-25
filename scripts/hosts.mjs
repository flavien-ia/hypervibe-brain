// hosts.mjs - The AI platform (host) this copy of the plugin runs in, and what
// that platform calls its own (2026-12-05).
//
// WHY. The brain was built inside Claude Code and its programs named Claude
// Code's folders (~/.claude: the skills, the instructions, the settings that
// wire the guards) and its program (`claude`). The person's AI may be another
// one: the plugin is ported to Codex, OpenCode, Antigravity and Mistral Vibe by
// the porting engine (claude-plugin-port), which rewrites the plugin's
// packaging but cannot know what its programs do. So what differs from one
// platform to the next is written once, in scripts/hosts.json, and the
// programs ask here: "where does this platform read the person's
// instructions?", never "~/.claude/CLAUDE.md".
//
// WHICH HOST. The porting engine leaves a small file at the root of a plugin it
// ported (.claude-plugin-to-codex.json, whatever the target, with `target`):
// read once. Without it, the plugin is the original: Claude Code.
// HVBRAIN_HOST names the host for a test.
//
// A convention this file does not know (null in hosts.json) is NEVER guessed:
// `hostPath` answers null, and the caller says what it cannot do there.
//
//   node scripts/hosts.mjs            the host this copy runs in, and its conventions
//   node scripts/hosts.mjs --all      every host the plugin knows

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// (Its own reading of the home, as lib.mjs has it: a lock imports this file and must start fast.)
const HOME = process.env.HVBRAIN_HOME || homedir();

const HERE = dirname(fileURLToPath(import.meta.url));
const PLUGIN = join(HERE, "..");
/** The file the porting engine leaves at the root of a plugin it ported. */
export const PORT_MARK = ".claude-plugin-to-codex.json";

/** @type {Record<string, any> | null} */
let table = null;
/** Every host the plugin knows, by its id. */
export function hosts() {
  table ??= JSON.parse(readFileSync(join(HERE, "hosts.json"), "utf8")).hosts;
  return /** @type {Record<string, any>} */ (table);
}

let found = "";
/** The id of the host this copy of the plugin runs in ("claude" for the original). */
export function hostId() {
  const asked = String(process.env.HVBRAIN_HOST ?? "").trim().toLowerCase();
  if (asked && hosts()[asked]) return asked;
  if (found) return found;
  let target = "";
  try {
    target = String(JSON.parse(readFileSync(join(PLUGIN, PORT_MARK), "utf8")).target ?? "").toLowerCase();
  } catch {
    target = "";
  }
  found = hosts()[target] ? target : "claude";
  return found;
}

/** What this host calls its own (hosts.json), with its id. @param {string} [id] */
export function host(id = hostId()) {
  const h = hosts()[id];
  if (!h) throw new Error(`the plugin knows no AI platform "${String(id).slice(0, 40)}" (it knows: ${Object.keys(hosts()).join(", ")})`);
  return { id, ...h };
}

/**
 * A place of the host on this computer, from the person's home, or null when
 * the host has no such thing (or it is not known yet).
 * @param {"home" | "skills" | "scripts" | "instructions" | "guards" | "tasks" | "servers" | "plugins" | "conversations"} what
 * @param {string} [id]
 */
export function hostPath(what, id = hostId()) {
  const h = host(id);
  const v = what === "instructions" ? h.instructions?.file : what === "guards" ? h.guards?.file : what === "tasks" ? h.tasks?.folder : what === "servers" ? h.servers?.file : what === "plugins" ? h.plugins?.list : h[what];
  return Array.isArray(v) && v.length ? join(HOME, ...v) : null;
}

/**
 * What this computer's settings say of the memory of one AI (memory.mjs): its
 * lock, and its own setting as it was before. Claude Code's stands where it
 * always did ("memory"), another AI's beside it ("memoryOf"): two AI of one
 * computer may share a brain, and each is locked on its own.
 * @param {any} settings @param {string} [id]
 */
export const memoryOf = (settings, id = hostId()) => (id === "claude" ? settings?.memory : settings?.memoryOf?.[id]) ?? {};

/** The program that starts this host with nobody in front of it, or null. @param {string} [id] */
export function headless(id = hostId()) {
  const h = host(id).headless;
  return h?.command ? { command: String(h.command), args: (h.args ?? []).map(String) } : null;
}

if (process.argv[1] && process.argv[1].replaceAll("\\", "/").endsWith("/scripts/hosts.mjs")) {
  const all = process.argv.includes("--all");
  const one = (id) => ({ ...host(id), places: Object.fromEntries(["home", "instructions", "skills", "scripts", "guards", "tasks", "servers", "plugins", "conversations"].map((w) => [w, hostPath(/** @type {any} */ (w), id)?.replaceAll("\\", "/") ?? null])) });
  console.log(JSON.stringify(all ? { ok: true, here: hostId(), hosts: Object.keys(hosts()).map(one) } : { ok: true, here: hostId(), host: one(hostId()) }, null, 2));
}
