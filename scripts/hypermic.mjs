// hypermic.mjs - HyperMic on this computer, and whether this brain reads it.
//
// HyperMic (github.com/flavien-ia/hypermic) records and transcribes the
// person's online meetings and calls. Its transcriptions are plain text files:
//
//   <folder>/2026-11/2026-11-30 11h30 - <title>/transcription.md
//
// WHY A SOURCE OF ITS OWN (2026-12-27). Nothing told the plugin what that
// folder is: it was offered as one more watched folder, and read as documents.
// Read that way, a meeting came back at each change of its header (a voice
// named, a project given, the mark "processed"), a long one was cut, its
// written report and the list of the meetings were read beside it, and the
// reader did not know that it was listening to several people. So the plugin
// recognises HyperMic, offers it as a source (the standard pair "hypermic",
// templates/sources/), and keeps its folder out of the watched ones.
//
// HOW IT IS FOUND. HyperMic writes where it lives at each of its starts, in
// ~/.hypermic/emplacements.json ("transcriptions": the folder). Nothing else
// is looked for on the disk. It is only read here, never changed.

import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { HOME, ROOT, isRunner, userConfig } from "./lib.mjs";
import { addressOf } from "./roots.mjs";

/** The name of the standard source, and the id of its tool on the map. */
export const HYPERMIC = "hypermic";
const TRANSCRIPTION = "transcription.md";

const readJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  } catch {
    return null;
  }
};
const isFolder = (p) => {
  try {
    return statSync(p).isDirectory();
  } catch {
    return false;
  }
};
const foldersIn = (dir) => {
  try {
    return readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  } catch {
    return []; // gone, or offline: nothing this time
  }
};

/** The folder of the transcriptions, as HyperMic says it on this computer, or null. */
export function hyperMicFolder() {
  const said = readJson(join(HOME, ".hypermic", "emplacements.json"))?.transcriptions;
  return typeof said === "string" && said.trim() && isFolder(said) ? resolve(said).replace(/\\/g, "/") : null;
}

/** The day and hour a meeting began: from the name of its folder, else from the header of its transcription. */
function startOf(name, file) {
  const m = /^(\d{4}-\d{2}-\d{2}) (\d{2})h(\d{2})/.exec(name);
  if (m) return `${m[1]}T${m[2]}:${m[3]}:00`;
  // (A folder the person renamed in their own way.)
  let head = "";
  try {
    head = readFileSync(file, "utf8").slice(0, 40_000);
  } catch {
    return null;
  }
  const day = /^date: *"?(\d{4}-\d{2}-\d{2})/m.exec(head)?.[1];
  const hour = /^debut: *"?(\d{2})[h:](\d{2})/m.exec(head);
  return day ? `${day}T${hour ? `${hour[1]}:${hour[2]}` : "00:00"}:00` : null;
}

/**
 * The transcribed meetings of a HyperMic folder, the oldest first. `start` is
 * the local day and hour the meeting began, which nothing changes afterwards
 * (the header is completed later, and the folder may take another title).
 * @param {string} folder
 * @returns {{ path: string, title: string, start: string }[]}
 */
export function meetingsIn(folder) {
  const out = [];
  for (const month of foldersIn(folder).filter((n) => /^\d{4}-\d{2}$/.test(n))) {
    for (const name of foldersIn(join(folder, month))) {
      const path = join(folder, month, name, TRANSCRIPTION);
      if (!existsSync(path)) continue;
      const start = startOf(name, path);
      if (start) out.push({ path, title: name.replace(/^\d{4}-\d{2}-\d{2} \d{2}h\d{2}( - )?/, "") || name, start });
    }
  }
  return out.sort((a, b) => a.start.localeCompare(b.start) || a.path.localeCompare(b.path));
}

/**
 * When a meeting was transcribed, in milliseconds, or 0: the date of the raw
 * answer kept beside the transcription, written once and never touched again.
 * @param {{ path: string }} m
 */
export function transcribedAt(m) {
  try {
    return statSync(join(dirname(m.path), "brut.json")).mtimeMs;
  } catch {
    return 0;
  }
}

/**
 * The source of this brain that reads HyperMic, or null: the standard one, or
 * one of the person's own that names its tool. A source switched off counts:
 * the person already answered.
 * @returns {{ name: string, enabled: boolean } | null}
 */
export function hyperMicSource() {
  const dir = join(ROOT, "sources");
  let names = [];
  try {
    names = readdirSync(dir);
  } catch {
    return null;
  }
  const found = [];
  for (const name of names) {
    const d = readJson(join(dir, name, "source.json"));
    if (!d || typeof d !== "object") continue;
    const tools = Array.isArray(d.tools) ? d.tools.map((t) => (typeof t === "string" ? t : t?.id)) : [];
    if (name === HYPERMIC || tools.includes(HYPERMIC)) found.push({ name, enabled: d.enabled !== false });
  }
  return found.find((s) => s.enabled) ?? found[0] ?? null;
}

const spelled = (p) => {
  const s = resolve(String(p)).replace(/\\/g, "/").replace(/\/+$/, "");
  return process.platform === "linux" ? s : s.toLowerCase();
};
const real = (p) => {
  try {
    return realpathSync.native(resolve(String(p)));
  } catch {
    return p;
  }
};
/** Whether `inner` is `outer`, or lies under it (as written, or as the disk knows them). */
export const holds = (outer, inner) =>
  [[spelled(outer), spelled(inner)], [spelled(real(outer)), spelled(real(inner))]].some(([o, i]) => i === o || i.startsWith(`${o}/`));

/** HyperMic's folder when a source of this brain reads it, or null: what the watched folders then leave alone. */
export function hyperMicApart() {
  const folder = hyperMicFolder();
  return folder && hyperMicSource() ? folder : null;
}

/**
 * What to offer the person, or null: HyperMic is on this computer, which runs
 * the brain's sources, no source reads it, and they did not say no.
 * `asFolder`: its folder is among the watched ones today, read as documents.
 * @param {any} cfg brain.json
 * @returns {{ folder: string, meetings: number, lastMonth: number, first: string | null, asFolder: boolean } | null}
 */
export function hyperMicOffer(cfg) {
  if (!isRunner(cfg) || userConfig().offers?.[HYPERMIC]?.declined) return null;
  const folder = hyperMicFolder();
  if (!folder || hyperMicSource()) return null;
  const all = meetingsIn(folder);
  const month = Date.now() - 30 * 86400_000;
  return {
    folder,
    meetings: all.length,
    lastMonth: all.filter((m) => Date.parse(m.start) >= month).length,
    first: all[0]?.start.slice(0, 10) ?? null,
    asFolder: (cfg.sources?.watch ?? []).some((w) => holds(folder, w)),
  };
}

/** The reference of a meeting on the judge's pile: its address, and when it began. */
export const meetingRef = (m, roots) => {
  const address = addressOf(m.path, roots);
  return address ? `${address}#${m.start}` : null;
};
