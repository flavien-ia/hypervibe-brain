#!/usr/bin/env node
// resolve.mjs - Which vault module answers on this computer, for a plugin that has no stack.
//
// The reduced twin of a Hypervibe harness's scripts/stack/resolve.mjs (see contract.mjs beside
// it): the vault is a machine-scoped capability, so a project never chooses it, and the sources
// are, first one that speaks wins:
//   1. HYPERVIBE_STACK_VAULT in the environment    (tests)
//   2. ~/.hypervibe/stack.json                     (the person's or the organisation's choice,
//                                                   shared with every harness of the computer)
//   3. <plugin>/stack.default.json                 (when the plugin ships one)
//   4. the built-in fallback of contract.mjs       (today's vault)
// A manifest that exists but cannot be read is an error, never a silent fallback: reading
// secrets from the default vault when another one was chosen would be the wrong robustness.
//
//   node scripts/stack/resolve.mjs vault [--json]
//
// Module usage, as the vault calls it:
//   import { resolveProvider, loadModule } from "../stack/resolve.mjs";
//   const { module: vault } = await loadModule("vault");

import { existsSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { CAPABILITIES, EXIT, PROVIDER_NAME, ProviderError } from "./contract.mjs";

const SCRIPTS_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function readManifest(file) {
  if (!existsSync(file)) return null;
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not a JSON object");
    return parsed;
  } catch (e) {
    throw new ProviderError(EXIT.ERROR, `Unreadable stack manifest: ${file} (${e.message}). Fix or remove it.`, { file });
  }
}

/** A manifest entry is a provider name, or an object carrying it with the provider's own options. */
function entryOf(manifest, capability, file) {
  const raw = manifest?.[capability];
  if (raw === undefined || raw === null) return null;
  if (typeof raw === "string") return { provider: raw };
  if (typeof raw === "object" && !Array.isArray(raw) && typeof raw.provider === "string") return raw;
  throw new ProviderError(EXIT.ERROR, `Stack manifest ${file}: "${capability}" must be a provider name or an object with a "provider".`, { file });
}

function checked(capability, provider, source, file) {
  if (typeof provider !== "string" || !PROVIDER_NAME.test(provider)) {
    throw new ProviderError(
      EXIT.ERROR,
      `Invalid provider name for "${capability}" (from ${file ?? source}): a name is lowercase letters, digits and dashes, never a path.`,
      { file },
    );
  }
  return provider;
}

/**
 * @param {string} capability  "vault", the only one here
 * @param {{env?: object, home?: string, harnessRoot?: string, machine?: boolean, projectDir?: string|null}} [opts]
 *   `projectDir` is accepted and ignored: the vault is never a project's choice
 * @returns {{capability: string, provider: string, source: string, options: object, file?: string}}
 */
export function resolveProvider(capability, opts = {}) {
  const spec = CAPABILITIES[capability];
  if (!spec) {
    throw new ProviderError(EXIT.ERROR, `Unknown capability "${capability}". This plugin carries the vault only.`);
  }
  const env = opts.env ?? process.env;
  const home = opts.home ?? env.HYPERVIBE_STACK_HOME ?? homedir();
  const harnessRoot = opts.harnessRoot ?? join(SCRIPTS_ROOT, "..");

  const forced = env[`HYPERVIBE_STACK_${capability.toUpperCase()}`];
  if (forced) return { capability, provider: checked(capability, forced, "env"), source: "env", options: {} };

  const candidates = [];
  if (opts.machine !== false) candidates.push(["machine", join(home, ".hypervibe", "stack.json")]);
  candidates.push(["harness", join(harnessRoot, "stack.default.json")]);
  for (const [source, file] of candidates) {
    const entry = entryOf(readManifest(file), capability, file);
    if (!entry) continue;
    const { provider, ...options } = entry;
    return { capability, provider: checked(capability, provider, source, file), source, options, file };
  }
  return { capability, provider: spec.fallback, source: "default", options: {} };
}

/** Where a module lives. `scriptsRoot` is overridable so a test can point at a fixture tree. */
export function moduleDir(capability, provider, scriptsRoot = SCRIPTS_ROOT) {
  return join(scriptsRoot, capability, "providers", provider);
}

/** Resolves, then imports the module. NOT_CONFIGURED when the chosen provider has no module here. */
export async function loadModule(capability, opts = {}) {
  const resolved = resolveProvider(capability, opts);
  const dir = moduleDir(capability, resolved.provider, opts.scriptsRoot);
  const index = join(dir, "index.mjs");
  if (!existsSync(index)) {
    throw new ProviderError(
      EXIT.NOT_CONFIGURED,
      `This plugin ships no ${capability} module named "${resolved.provider}" (chosen by: ${resolved.file ?? resolved.source}).`,
      { provider: resolved.provider },
    );
  }
  const mod = await import(`${pathToFileURL(index).href}${opts.instance ? `?instance=${encodeURIComponent(opts.instance)}` : ""}`);
  return { ...resolved, dir, module: mod };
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
  const args = process.argv.slice(2);
  const capability = args.find((a) => !a.startsWith("--"));
  try {
    if (!capability) {
      console.error("Usage: resolve.mjs vault [--json]");
      process.exit(EXIT.ERROR);
    }
    const r = resolveProvider(capability);
    process.stdout.write(args.includes("--json") ? `${JSON.stringify(r)}\n` : `${r.provider}\t${r.source}\n`);
  } catch (e) {
    process.stderr.write(`${e.message || String(e)}\n`);
    process.exit(e.code || EXIT.ERROR);
  }
}
