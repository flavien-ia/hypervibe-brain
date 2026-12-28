#!/usr/bin/env node
// keys.mjs - The keys of the AI, listed in the brain, never their values
// (2026-11-28). The person keeps the keys their AI uses (an API key, a token,
// an account) in a vault; what each one is for, how it is used and which
// skills need it was written by hand in a long instructions file, loaded in
// every conversation. The brain now holds that list, as it holds the skills:
// read when it is needed, shown in the live view, carried to the person's
// other computers with the brain.
//
//   node scripts/keys.mjs sync                 reads the vault's inventory (names and fields, never a value) into the brain
//   node scripts/keys.mjs state [--name X]     the keys, what each is for, the skills that use it, and the keys skills ask for that the vault lacks
//   node scripts/keys.mjs describe <NAME> --what "<what it is for>" [--how "<how it is used>"] [--service <name>]
//   node scripts/keys.mjs forget <NAME>...      takes out of the list keys removed from the vault on purpose (gone at the last sync)
//   node scripts/keys.mjs describe --from <file.json>   several at once: { "NAME": { "what": "...", "how": "...", "service": "..." } }
//
// WHERE IT IS KEPT: <brain>/executive/keys.json, beside the skills and the
// guards. Names, fields, a description: never a value. A description that
// looks like it holds a secret (secret-scan.mjs) is refused, said by its kind.
// The file never goes to the cloud copy (cloud.mjs sends the skills alone).
//
// THE VAULT: the Hypervibe vault, the one the platform registered
// (lib.mjs hypervibeVaultScripts), asked `vault.mjs list`, which hands back
// names only. Closed, the answer says so (`locked`), and the skill opens it
// the way the Hypervibe plugin does; an older Hypervibe without `list` is
// said too (`update`). Without a vault the list is empty, and says why.
//
// Prints one JSON object. Exit 0, or 1 on a refusal, 2 when the vault is closed.

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { hostPath } from "./hosts.mjs";
import { HOME, ROOT, hypervibeVaultScripts, readJsonFile, requireBrain, writeJsonAtomic } from "./lib.mjs";
import { readFolder } from "./plugin-folder.mjs";
import { writeRulesBlock } from "./rules-block.mjs";
import { sayFindings, scanSecrets } from "./secret-scan.mjs";

export const KEYS_FILE = () => join(ROOT, "executive", "keys.json");
const NAME = /^[A-Za-z0-9_]{2,80}$/;

/** @typedef {{ name: string, secret: boolean }} Field */
/** @typedef {{ service?: string | null, what?: string, how?: string, fields?: Field[], folder?: string | null, updated?: string | null, gone?: boolean, described?: string }} Key */

/** @returns {{ synced: string | null, keys: Record<string, Key> }} */
export function readKeys() {
  const j = readJsonFile(KEYS_FILE(), null).value;
  return { synced: typeof j?.synced === "string" ? j.synced : null, keys: j && typeof j.keys === "object" && j.keys ? j.keys : {} };
}
/** @param {{ synced: string | null, keys: Record<string, Key> }} kept */
function writeKeys(kept) {
  const sorted = Object.fromEntries(Object.entries(kept.keys).sort(([a], [b]) => a.localeCompare(b)));
  writeJsonAtomic(KEYS_FILE(), { synced: kept.synced, keys: sorted });
  // The names stay in sight in the AI's instructions (the brain's block of CLAUDE.md).
  try {
    writeRulesBlock();
  } catch {
    // the instructions file cannot be written: the list in the brain is right all the same
  }
}

/** The vault's inventory, names only, or why there is none. */
function vaultList() {
  const scripts = hypervibeVaultScripts();
  if (!scripts.length) return { ok: false, why: "no-vault", say: "no Hypervibe vault on this computer: the list stays as the brain has it" };
  let last = null;
  for (const script of scripts) {
    const r = spawnSync(process.execPath, [script, "list"], { encoding: "utf8", windowsHide: true, timeout: 120_000 });
    if (r.status === 0) {
      try {
        const items = JSON.parse(r.stdout || "[]");
        if (Array.isArray(items)) return { ok: true, items };
      } catch {
        // an answer that is not the inventory: the next vault, or said below
      }
    }
    if (r.status === 2 || r.status === 3) last = { ok: false, why: "locked", say: "the vault is closed: open it (the Hypervibe plugin's unlock window), then sync again" };
    else if (/Usage: vault\.mjs/.test(r.stderr ?? "")) last ??= { ok: false, why: "update", say: "this Hypervibe plugin cannot list its vault yet: update it (with its own update skill), then sync again" };
    else last ??= { ok: false, why: "failed", say: `the vault did not answer (${String(r.stderr ?? "").trim().slice(0, 160) || `exit ${r.status}`})` };
  }
  return last ?? { ok: false, why: "failed", say: "the vault did not answer" };
}

/** Reads the vault's inventory into the brain: new keys added, fields kept up to date, a key gone from the vault marked so. */
export function sync() {
  const v = vaultList();
  if (!v.ok) return { ok: false, ...v };
  const kept = readKeys();
  const now = new Date().toISOString();
  const seen = new Set();
  let added = 0;
  for (const it of v.items) {
    if (!NAME.test(String(it?.name ?? ""))) continue;
    seen.add(it.name);
    const was = kept.keys[it.name];
    if (!was) added++;
    kept.keys[it.name] = {
      ...was,
      service: was?.service || it.service || null,
      fields: (Array.isArray(it.fields) ? it.fields : []).map((f) => ({ name: String(f.name ?? ""), secret: f.secret !== false })).filter((f) => f.name),
      folder: it.folder ?? null,
      updated: it.updated ?? null,
    };
    delete kept.keys[it.name].gone;
  }
  let gone = 0;
  for (const [name, k] of Object.entries(kept.keys)) if (!seen.has(name) && !k.gone) { k.gone = true; gone++; }
  kept.synced = now;
  writeKeys(kept);
  const undescribed = Object.entries(kept.keys).filter(([, k]) => !k.gone && !k.what).map(([n]) => n);
  return { ok: true, keys: seen.size, added, gone, undescribed };
}

/**
 * Writes what a key is for and how it is used. Refused when the text seems to
 * hold a secret, or when the key is not in the list.
 * @param {Record<string, { what?: string, how?: string, service?: string }>} given
 */
export function describe(given) {
  const kept = readKeys();
  const refused = [];
  let written = 0;
  for (const [name, d] of Object.entries(given ?? {})) {
    if (!NAME.test(name)) { refused.push({ name, why: "not a key's name" }); continue; }
    if (!kept.keys[name]) { refused.push({ name, why: "not in the list: sync first (keys.mjs sync)" }); continue; }
    const text = [d?.service, d?.what, d?.how].filter(Boolean).join("\n");
    const found = scanSecrets(text);
    if (found.length) { refused.push({ name, why: `the description seems to hold a secret (${sayFindings(found)}): never a value, only what the key is for and how to read it` }); continue; }
    const k = kept.keys[name];
    if (typeof d?.what === "string" && d.what.trim()) k.what = d.what.trim().slice(0, 1500);
    if (typeof d?.how === "string" && d.how.trim()) k.how = d.how.trim().slice(0, 6000);
    if (typeof d?.service === "string" && d.service.trim()) k.service = d.service.trim().slice(0, 80);
    k.described = new Date().toISOString();
    written++;
  }
  if (written) writeKeys(kept);
  return { ok: refused.length === 0, written, refused };
}

/**
 * Takes out of the list keys that left the vault on purpose (a dead key
 * removed): only a key the last sync found gone, never one the vault still has.
 * @param {string[]} names
 */
export function forget(names) {
  const kept = readKeys();
  const forgotten = [];
  const refused = [];
  for (const name of names) {
    const k = kept.keys[name];
    if (!k) refused.push({ name, why: "not in the list" });
    else if (!k.gone) refused.push({ name, why: "still in the vault: remove it there first, then sync" });
    else { delete kept.keys[name]; forgotten.push(name); }
  }
  if (forgotten.length) writeKeys(kept);
  return { ok: refused.length === 0, forgotten, refused };
}

// ------------------------------------------------------------------ who uses what

const TEXT = /\.(md|mjs|js|cjs|ts|json|ps1|sh|py|txt|toml|ya?ml)$/i;
/** The text files of a folder, deep (a skill's folder is small), with a bound. */
function textFiles(dir, out = [], depth = 0) {
  if (depth > 4 || out.length > 4000) return out;
  let names = [];
  try { names = readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const d of names) {
    if (d.name === "node_modules" || d.name.startsWith(".")) continue;
    const p = join(dir, d.name);
    if (d.isDirectory()) textFiles(p, out, depth + 1);
    else if (TEXT.test(d.name)) {
      try { if (statSync(p).size < 400_000) out.push(p); } catch { /* gone */ }
    }
  }
  return out;
}
/** The skills to look into: the brain's own, the person's still in the platform's folder, and the installed plugins'. */
function skillFolders() {
  /** @type {{ skill: string, dir: string }[]} */
  const out = [];
  const floor = join(ROOT, "executive", "skills");
  const own = hostPath("skills") ?? join(HOME, ".claude", "skills");
  for (const [base, prefix] of [[floor, ""], [own, ""]]) {
    let names = [];
    try { names = readdirSync(base); } catch { names = []; }
    for (const n of names) if (!out.some((x) => x.skill === `${prefix}${n}`)) out.push({ skill: `${prefix}${n}`, dir: join(base, n) });
  }
  const plugins = join(HOME, ".claude", "plugins");
  const listed = readJsonFile(join(plugins, "installed_plugins.json"), {}).value ?? {};
  for (const [key, installs] of Object.entries(listed.plugins ?? listed)) {
    const plugin = key.split("@")[0];
    if (plugin === "brain") continue;
    for (const install of [].concat(installs ?? []).slice(0, 1)) {
      // The folder the platform reads the plugin from, which is not always the one its registry names (plugin-folder.mjs).
      const root = readFolder(plugins, key, install);
      const skills = root ? join(root, "skills") : "";
      let names = [];
      try { names = skills ? readdirSync(skills) : []; } catch { names = []; }
      for (const n of names) out.push({ skill: `${plugin}:${n}`, dir: join(skills, n) });
      // A plugin's scripts read keys too: counted under the plugin itself.
      const scripts = root ? join(root, "scripts") : "";
      if (scripts && existsSync(scripts)) out.push({ skill: `${plugin} (scripts)`, dir: scripts });
    }
  }
  return out;
}
const ASKED = /(?:bw-get|vault\.mjs["']?\s+get|--from-vault|hypervibeVault\(\s*["'])\s*["']?([A-Z][A-Z0-9_]{2,79})\b/g;

/** The keys, what each is for, the skills that name it, and the keys skills ask for that the list lacks. */
export function state({ name } = {}) {
  const kept = readKeys();
  const names = Object.keys(kept.keys);
  /** @type {Map<string, Set<string>>} */
  const usedBy = new Map(names.map((n) => [n, new Set()]));
  /** @type {Map<string, Set<string>>} */
  const asked = new Map();
  const words = names.length ? new RegExp(`\\b(${names.map((n) => n.replace(/[^A-Za-z0-9_]/g, "")).sort((a, b) => b.length - a.length).join("|")})\\b`, "g") : null;
  for (const { skill, dir } of skillFolders()) {
    for (const file of textFiles(dir)) {
      // (The vault's own code lists keys, it uses none.)
      if (/[\\/]scripts[\\/]vault[\\/]/.test(file)) continue;
      let text = "";
      try { text = readFileSync(file, "utf8"); } catch { continue; }
      if (words) for (const m of text.matchAll(words)) usedBy.get(m[1])?.add(skill);
      for (const m of text.matchAll(ASKED)) {
        if (kept.keys[m[1]]) continue;
        if (!asked.has(m[1])) asked.set(m[1], new Set());
        asked.get(m[1])?.add(skill);
      }
    }
  }
  const keys = names
    .filter((n) => !name || n === name)
    .map((n) => ({ name: n, ...kept.keys[n], usedBy: [...(usedBy.get(n) ?? [])].sort() }));
  return {
    ok: true,
    synced: kept.synced,
    count: names.filter((n) => !kept.keys[n].gone).length,
    keys,
    unused: keys.filter((k) => !k.gone && !k.usedBy.length).map((k) => k.name),
    undescribed: keys.filter((k) => !k.gone && !k.what).map((k) => k.name),
    missing: [...asked].map(([n, s]) => ({ name: n, askedBy: [...s].sort() })).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

// ------------------------------------------------------------------ command line

if (process.argv[1] && process.argv[1].replaceAll("\\", "/").endsWith("/scripts/keys.mjs")) {
  const [cmd, ...rest] = process.argv.slice(2);
  const opt = (f) => {
    const i = rest.indexOf(f);
    return i >= 0 ? rest[i + 1] : undefined;
  };
  requireBrain();
  let out;
  if (cmd === "sync") out = sync();
  else if (cmd === "state") out = state({ name: opt("--name") });
  else if (cmd === "forget") out = rest.length ? forget(rest.filter((x) => !x.startsWith("--"))) : { ok: false, error: "forget <NAME> [<NAME>...]" };
  else if (cmd === "describe") {
    const from = opt("--from");
    if (from) {
      let given = null;
      try { given = JSON.parse(readFileSync(from, "utf8")); } catch (e) { out = { ok: false, error: `cannot read ${from}: ${String(e?.message ?? e).slice(0, 120)}` }; }
      if (given) out = describe(given);
    } else {
      const n = rest[0];
      out = n && !n.startsWith("--") ? describe({ [n]: { what: opt("--what"), how: opt("--how"), service: opt("--service") } }) : { ok: false, error: "describe <NAME> --what \"...\" [--how \"...\"], or describe --from <file.json>" };
    }
  } else out = { ok: false, error: "keys.mjs sync | state [--name X] | forget <NAME>... | describe <NAME> --what ... [--how ...] | describe --from <file.json>" };
  process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
  process.exitCode = out.ok ? 0 : out.why === "locked" ? 2 : 1; // never process.exit() here: it cuts a long answer on a Mac (readers/leave.mjs)
}
