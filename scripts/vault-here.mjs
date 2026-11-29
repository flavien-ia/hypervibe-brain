#!/usr/bin/env node
// vault-here.mjs - Which copy of the Hypervibe vault answers on this computer, and its sweep.
//
// The brain carries the vault module (scripts/vault, upstream C:/DEV/hypervibe-vault), and so does
// every Hypervibe harness. They share one state (~/.hypervibe: the session, the choice of vault),
// and the newest copy answers (lib.mjs hypervibeVaultScripts). The skills that set the vault up or
// open it (/brain:_vault) ask here which folder to use.
//
//   node scripts/vault-here.mjs where     {"dir": "<the folder of the copy that answers>", "own": true|false}
//                                         ({"dir": null} when there is none; exit 0 either way)
//   node scripts/vault-here.mjs sweep     the SessionStart hook: a vault session that is over is
//                                         locked for real, as every harness does at the start of a
//                                         session. Only when no harness is installed: a harness's
//                                         own hook does it otherwise. Says a line when it did;
//                                         always exits 0, never holds a session back.

import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { PLUGIN_ROOT, hypervibeVaultScripts } from "./lib.mjs";

const own = join(PLUGIN_ROOT, "scripts", "vault", "vault.mjs");
const same = (a, b) => (process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b);
const verb = process.argv[2];

if (verb === "where") {
  const first = hypervibeVaultScripts()[0];
  process.stdout.write(`${JSON.stringify(first ? { dir: dirname(first).replaceAll("\\", "/"), own: same(first, own) } : { dir: null })}\n`);
  process.exit(0);
}

if (verb === "sweep") {
  try {
    const copies = hypervibeVaultScripts();
    if (copies.length && copies.every((s) => same(s, own))) {
      const r = spawnSync(process.execPath, [own, "sweep"], { encoding: "utf8", windowsHide: true, timeout: 9_000 });
      if (r.stdout?.trim()) process.stdout.write(r.stdout);
    }
  } catch {
    // A comfort: a sweep never holds a session back.
  }
  process.exit(0);
}

console.error("Usage: vault-here.mjs where | sweep");
process.exit(1);
