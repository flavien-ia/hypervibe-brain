// version.mjs - The version number of a harness, and the copies of it older harnesses hold.
//
// The number lives in one file only: the `version` field of .claude-plugin/plugin.json
// (decision of 2026-12-14). The changelog keeps one dated entry per version: that is its
// part. Nothing else writes the number: not the manifest, not marketplace.json, not the
// README. `readVersion` is the one reader, `writeVersion` the one writer.
//
// A harness built before holds copies of it: the "Version" row of its manifest, the
// `version` field of its entry in marketplace.json, a line of its README that only says the
// version. `findVersionCopies` lists them (the control and `status` say them),
// `removeVersionCopies` takes them away (`bump` and `refresh`).

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readJson, readText, writeJson, writeText } from "./fs.mjs";
import { inspect, MANIFEST_FILE, render } from "./manifest.mjs";

/** A version number: three numbers. */
export const VERSION_RE = /^\d+\.\d+\.\d+$/;
/** The one file that holds the version number of a harness. */
export const PLUGIN_FILE = ".claude-plugin/plugin.json";
const MARKET_FILE = ".claude-plugin/marketplace.json";
const READMES = ["README.md", "README.fr.md"];

/**
 * The version number of the harness in `dir`, read in its plugin.json:
 * { ok, version, reason, message }. `ok` is true when the number is there and has three
 * numbers. `reason` otherwise: `absent` (no plugin.json), `illisible` (not JSON),
 * `manquante` (no version field), `mal-formee` (not three numbers). `message` says it in
 * plain French. `version` is the value found, even badly formed, or null.
 */
export function readVersion(dir) {
  let plugin;
  try {
    plugin = readJson(join(dir, PLUGIN_FILE));
  } catch {
    return { ok: false, version: null, reason: "illisible", message: `${PLUGIN_FILE} n'est pas du JSON : le numéro de version, qu'il porte seul, ne se lit pas.` };
  }
  if (plugin === null || typeof plugin !== "object" || Array.isArray(plugin)) {
    return { ok: false, version: null, reason: "absent", message: `Pas de ${PLUGIN_FILE} lisible : c'est lui qui porte le numéro de version.` };
  }
  const v = plugin.version;
  if (v === undefined || v === null || v === "") {
    return { ok: false, version: null, reason: "manquante", message: `${PLUGIN_FILE} ne porte pas de numéro de version (son champ « version ») : c'est le seul endroit où il vit.` };
  }
  if (typeof v !== "string" || !VERSION_RE.test(v)) {
    return { ok: false, version: String(v), reason: "mal-formee", message: `Version « ${v} » dans ${PLUGIN_FILE} : trois nombres, par exemple 0.1.0.` };
  }
  return { ok: true, version: v, reason: null, message: null };
}

/** Writes the version number in the plugin.json of `dir`. Throws an Error with a French message when it cannot. */
export function writeVersion(dir, version) {
  if (typeof version !== "string" || !VERSION_RE.test(version)) throw new Error(`Version « ${version} » : trois nombres, par exemple 0.1.0. Rien n'est écrit.`);
  const path = join(dir, PLUGIN_FILE);
  let plugin;
  try {
    plugin = readJson(path);
  } catch {
    throw new Error(`${PLUGIN_FILE} n'est pas du JSON : rien n'est écrit.`);
  }
  if (plugin === null || typeof plugin !== "object" || Array.isArray(plugin)) throw new Error(`Pas de ${PLUGIN_FILE} lisible : le numéro de version n'a nulle part où s'écrire.`);
  plugin.version = version;
  writeJson(path, plugin);
}

// ── The copies older harnesses hold ──────────────────────────────────

/**
 * A line of a README whose whole content says the version, and nothing else: `Version: 0.2.1`,
 * `Version : 0.8.1`, `**Version 3.5.0.**`, `**Version:** 0.2.0`. Read once the marks of
 * emphasis are set aside. A sentence that speaks of a version in passing never matches.
 */
const README_VERSION_LINE = /^\s*version\s*:?\s*v?(\d+\.\d+\.\d+)\s*\.?\s*$/i;
const FENCE = /^\s*(?:```|~~~)/;

/** The lines of a text that only say the version, outside a block of code: [{ index, version }]. */
function readmeVersionLines(lines) {
  const out = [];
  let fenced = false;
  lines.forEach((line, index) => {
    if (FENCE.test(line)) {
      fenced = !fenced;
      return;
    }
    if (fenced) return;
    const m = README_VERSION_LINE.exec(line.replace(/[*_]/g, ""));
    if (m) out.push({ index, version: m[1] });
  });
  return out;
}

/** The identifier the entry of marketplace.json bears: the one given, else the name in plugin.json. */
function idOf(dir, id) {
  if (id) return id;
  try {
    return readJson(join(dir, PLUGIN_FILE))?.name ?? null;
  } catch {
    return null;
  }
}

/**
 * The copies of the version number a harness holds outside plugin.json:
 * [{ file, version, where, line? }]. `where` says which copy, in French.
 * `id`: the identifier of the harness (its entry in marketplace.json); plugin.json's name by default.
 */
export function findVersionCopies(dir, { id = null } = {}) {
  const out = [];
  const mtext = readText(join(dir, MANIFEST_FILE));
  if (mtext !== null) {
    const r = inspect(mtext);
    if (r.model && r.legacyVersion !== null) out.push({ file: MANIFEST_FILE, version: r.legacyVersion, where: "la ligne « Version » de son identité" });
  }
  let market = null;
  try {
    market = readJson(join(dir, MARKET_FILE));
  } catch {
    market = null;
  }
  const name = idOf(dir, id);
  if (name && Array.isArray(market?.plugins)) {
    for (const p of market.plugins) {
      if (p?.name === name && p.version !== undefined) out.push({ file: MARKET_FILE, version: String(p.version), where: "le champ « version » de l'entrée du plugin" });
    }
  }
  for (const readme of READMES) {
    const t = readText(join(dir, readme));
    if (t === null) continue;
    for (const l of readmeVersionLines(t.split("\n"))) out.push({ file: readme, version: l.version, where: "une ligne qui dit la version", line: l.index + 1 });
  }
  return out;
}

/**
 * Takes away every copy of the version number `findVersionCopies` finds: the manifest is
 * written again without its "Version" row, the field leaves the entry of marketplace.json, a
 * README loses the line and the empty line after it (its own line endings are kept). Returns
 * what was taken away: [{ file, version, where }].
 */
export function removeVersionCopies(dir, { id = null } = {}) {
  const removed = [];
  const mpath = join(dir, MANIFEST_FILE);
  const mtext = readText(mpath);
  if (mtext !== null) {
    const r = inspect(mtext);
    if (r.model && r.legacyVersion !== null) {
      writeText(mpath, render(r.model));
      removed.push({ file: MANIFEST_FILE, version: r.legacyVersion, where: "la ligne « Version » de son identité" });
    }
  }
  const kpath = join(dir, MARKET_FILE);
  let market = null;
  try {
    market = readJson(kpath);
  } catch {
    market = null;
  }
  const name = idOf(dir, id);
  if (name && Array.isArray(market?.plugins)) {
    let changed = false;
    for (const p of market.plugins) {
      if (p?.name === name && p.version !== undefined) {
        removed.push({ file: MARKET_FILE, version: String(p.version), where: "le champ « version » de l'entrée du plugin" });
        delete p.version;
        changed = true;
      }
    }
    if (changed) writeJson(kpath, market);
  }
  for (const readme of READMES) {
    const path = join(dir, readme);
    if (readText(path) === null) continue;
    const raw = readFileSync(path, "utf8");
    const eol = raw.includes("\r\n") ? "\r\n" : "\n";
    const lines = raw.split(/\r?\n/);
    const found = readmeVersionLines(lines);
    if (!found.length) continue;
    const drop = new Set();
    for (const l of found) {
      drop.add(l.index);
      // The empty line that follows it goes with it, so that the text keeps one empty line where there were two.
      // At the end of the text (the last element is what follows the final line break), the one before it goes.
      if (l.index + 1 < lines.length - 1 && lines[l.index + 1].trim() === "") drop.add(l.index + 1);
      else if (l.index > 0 && lines[l.index - 1].trim() === "") drop.add(l.index - 1);
      removed.push({ file: readme, version: l.version, where: "une ligne qui dit la version" });
    }
    writeFileSync(path, lines.filter((_, k) => !drop.has(k)).join(eol), "utf8");
  }
  return removed;
}
