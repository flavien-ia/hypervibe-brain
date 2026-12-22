#!/usr/bin/env node
// vault-here.mjs - Which copy of the Hypervibe vault answers on this computer, and its sweep.
//
// The brain carries the vault module (scripts/vault, upstream C:/DEV/HYPERVIBE/vault), and so does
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
//   node scripts/vault-here.mjs needed    {"needed": true|false, "by": ["<what takes a key there>"]}: for the
//                                         evening save, which opens the vault's window only when something
//                                         of this brain takes a key in the vault (2026-12-22: whoever had the
//                                         vault for another harness was asked for its password every evening,
//                                         for a brain that needs no key). In doubt, needed.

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

if (verb === "needed") {
  /** @type {string[]} */
  const by = [];
  try {
    const { ROOT, config, loadEnv, isRunner } = await import("./lib.mjs");
    const { tokenOutsideVault } = await import("./judge-token.mjs");
    const { meaningAgreed } = await import("./embeddings.mjs");
    const { existsSync, readFileSync, readdirSync } = await import("node:fs");
    const cfg = config();
    loadEnv();
    const dir = join(ROOT, "sources");
    if (isRunner(cfg)) for (const n of existsSync(dir) ? readdirSync(dir) : []) {
      let d;
      try {
        d = JSON.parse(readFileSync(join(dir, n, "source.json"), "utf8"));
      } catch {
        continue; // not a source
      }
      if (!d || d.enabled === false || d.paused === true) continue;
      if ([].concat(d.needs ?? []).some((k) => k !== "CLAUDE_CODE" || !tokenOutsideVault())) by.push(n);
    }
    if (cfg.cloud?.database && cfg.cloud.paused !== true) by.push("the cloud copy");
    if (cfg.letter?.channel === "brevo" && !process.env.BREVO_API_KEY) by.push("the alert email");
    if (cfg.letter?.channel === "resend" && !process.env.RESEND_API_KEY) by.push("the alert email");
    if (meaningAgreed() && !process.env.EMBEDDINGS_API_KEY && !process.env.OPENAI_API_KEY) by.push("search by meaning");
  } catch (e) {
    by.push(`(${String(e?.message ?? e).slice(0, 120)})`);
  }
  process.stdout.write(`${JSON.stringify({ needed: by.length > 0, by })}\n`);
  process.exit(0);
}

console.error("Usage: vault-here.mjs where | needed | sweep");
process.exit(1);
