#!/usr/bin/env node
// home.mjs - The vault at ONE address on the person's computer, whatever AI
// platform they use: ~/.hypervibe/vault.
//
// WHY (2026-12-05). A harness carries the vault in its own folder
// (scripts/vault), and that folder is inside one AI platform's plugins. A skill
// or a script of the person's that reads a key had to name it: it named one
// platform's folder, and stopped working with another AI, or the day the
// plugin moved. The vault's state was already in one neutral place
// (~/.hypervibe: the session, the choice of the vault); its code now is too.
//
// WHAT IS LAID. This copy of the module, whole, in ~/.hypervibe/vault, and
// beside it (in ~/.hypervibe) the few files the vault asks its host for: the
// reduced selector of the stack and three small helpers (seam/, the same files
// a plugin without a stack receives). The vault there is the vault alone: it
// reads, lists, unlocks, adds and deletes keys; what belongs to a harness
// (sending a key to a project, an organisation's vault) stays in that harness.
//
// WHO LAYS IT. Every harness, at the start of each session (vault.mjs sweep),
// in a few milliseconds when there is nothing to do. THE NEWEST COPY WINS:
// never an older module over a newer one, whichever harness carries it. The
// version is written last, so a copy cut short is done again at the next start.
//
//   node home.mjs install [--quiet]   lays this copy when none is there, or an older one
//   node home.mjs where               the address, and the version that is there
//
// The address to name from a skill or a script, on every platform:
//   node "$HOME/.hypervibe/vault/vault.mjs" get <ITEM> <field>
//   node "$HOME/.hypervibe/vault/launch.mjs" unlock

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const RECORD = "MODULE.json";
/** The family's folder on this computer (the same one the stack's manifest lives in). */
export const familyHome = (env = process.env) => join(env.HYPERVIBE_STACK_HOME ?? homedir(), ".hypervibe");
/** The vault's one address. */
export const vaultHome = (env = process.env) => join(familyHome(env), "vault");

const readJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
};
/** 1.2.10 against 1.10.0, by its numbers. */
function newer(a, b) {
  const n = (v) => String(v ?? "").split(".").map((x) => Number.parseInt(x, 10) || 0);
  const [x, y] = [n(a), n(b)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}
/** Every file under a folder, as forward-slash paths relative to it. */
function filesOf(dir) {
  const out = [];
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else out.push(relative(dir, p).split(sep).join("/"));
    }
  };
  if (existsSync(dir)) walk(dir);
  return out.sort();
}

/**
 * Lays this copy of the module at the vault's address when none is there, or an
 * older one. Never throws: a start of session must not fail for it.
 * @returns {{ ok: boolean, installed?: boolean, already?: boolean, version?: string, was?: string | null, at?: string, why?: string }}
 */
export function installHome({ from = HERE, env = process.env } = {}) {
  try {
    const to = vaultHome(env);
    if (from.replaceAll("\\", "/").toLowerCase() === to.replaceAll("\\", "/").toLowerCase()) return { ok: true, already: true, at: to, why: "this is the copy at the vault's address" };
    const mine = readJson(join(from, RECORD));
    // (A copy no tool laid, the module's own repository for instance, has no record: it is never installed from.)
    if (!mine?.version) return { ok: false, why: "this copy of the vault has no MODULE.json: only a copy laid in a harness installs itself" };
    const seam = join(from, "seam", "scripts");
    if (!existsSync(seam)) return { ok: false, why: "this copy of the vault carries no reduced selector (seam/)" };
    const there = readJson(join(to, RECORD));
    const whole = there?.version && existsSync(join(to, "vault.mjs")) && existsSync(join(familyHome(env), "stack", "resolve.mjs"));
    if (whole && !newer(mine.version, there.version)) return { ok: true, already: true, version: there.version, at: to };
    // The record leaves first: until the new one is written, the copy is not whole and is done again.
    rmSync(join(to, RECORD), { force: true });
    // The module's own files only (the record lists them): what a harness keeps beside them in its folder is its own, and stays there.
    const listed = Object.keys(mine.files && typeof mine.files === "object" ? mine.files : {});
    const files = (listed.length ? listed : filesOf(from)).filter((rel) => rel !== RECORD && existsSync(join(from, rel)));
    for (const rel of files) {
      mkdirSync(dirname(join(to, rel)), { recursive: true });
      copyFileSync(join(from, rel), join(to, rel));
    }
    // What an earlier version had and this one dropped.
    for (const rel of filesOf(to)) if (rel !== RECORD && !files.includes(rel)) rmSync(join(to, rel), { force: true });
    // What the vault asks its host for, beside it: the reduced selector and the helpers.
    for (const rel of filesOf(seam)) {
      mkdirSync(dirname(join(familyHome(env), rel)), { recursive: true });
      copyFileSync(join(seam, rel), join(familyHome(env), rel));
    }
    writeFileSync(join(to, RECORD), `${JSON.stringify({ ...mine, laidFrom: from.replaceAll("\\", "/"), laidAt: new Date().toISOString() }, null, 2)}\n`, "utf8");
    return { ok: true, installed: true, version: mine.version, was: there?.version ?? null, at: to };
  } catch (e) {
    return { ok: false, why: String(e?.message ?? e).slice(0, 200) };
  }
}

/** The address, and what is there. */
export function whereHome({ env = process.env } = {}) {
  const to = vaultHome(env);
  const there = readJson(join(to, RECORD));
  return { ok: true, at: to.replaceAll("\\", "/"), version: there?.version ?? null, present: Boolean(there?.version && existsSync(join(to, "vault.mjs"))) };
}

// ─── Launched as a script, or imported ────────────────────────────────────────
// Node gives a module its real path and keeps in argv[1] the path as it was typed. Compared as
// they come, the two differ as soon as the plugin is reached through a symbolic link (macOS's
// temporary folder, a ~/.claude kept by a configuration repository): the script then did
// nothing and exited 0, "I could not" read as "nothing to report" (3.3.9).
// Both are read to their real path. The same block in every script, held by
// scripts/tests/test-entry-point.mjs.
import { realpathSync as realPathOf } from "node:fs";
import { fileURLToPath as pathOfUrl } from "node:url";
function launchedDirectly() {
  try {
    if (!process.argv[1]) return false;
    const self = realPathOf(pathOfUrl(import.meta.url));
    const launched = realPathOf(process.argv[1]);
    return process.platform === "win32" ? self.toLowerCase() === launched.toLowerCase() : self === launched;
  } catch {
    return false;
  }
}

if (launchedDirectly()) {
  const [cmd] = process.argv.slice(2);
  const quiet = process.argv.includes("--quiet");
  if (cmd === "install") {
    const r = installHome();
    if (!quiet || !r.ok) console.log(JSON.stringify(r));
    process.exitCode = r.ok ? 0 : 1;
  } else if (cmd === "where") console.log(JSON.stringify(whereHome()));
  else {
    console.log("usage: home.mjs install [--quiet] | where");
    process.exitCode = 1;
  }
}
