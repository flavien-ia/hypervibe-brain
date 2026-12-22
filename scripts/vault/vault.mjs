#!/usr/bin/env node
// vault.mjs - The vault facade: cross-OS, NON-INTERACTIVE access to the person's vault.
//
// This is the workhorse called by every skill that needs to READ a secret. It never
// prompts: it asks the vault module chosen for this machine (scripts/stack/resolve.mjs,
// capability "vault") and hands back the answer. Which vault that is, nobody here knows:
// the module lives in scripts/vault/providers/<provider>/ and implements
// scripts/vault/contract.mjs. With no manifest the choice is the one the harness has
// always made, so an existing installation does not notice the seam.
//
// The interactive operations (login / unlock / add) live in launch.mjs + interactive.mjs,
// because they need a real terminal window for masked input (Claude's tool I/O can't take
// a typed master password).
//
// SUBCOMMANDS
// -----------
//   node vault.mjs get <ITEM> [FIELD]   -> prints field value (default field: "value")
//   node vault.mjs delete <ITEM>        -> removes an item (the vault decides what is kept: a trash, an archive)
//   node vault.mjs list                 -> [{ name, folder, service, fields: [{ name, secret }], updated }]:
//                                          the inventory, names only, never a value
//   node vault.mjs status               -> prints "unlocked" | "locked" | "expired" | "unresponsive"
//   node vault.mjs status --json        -> {"status","provider","displayName"}, to name the vault to the person
//   node vault.mjs account              -> {"signedIn": true|false, "account": ...}: is an account connected on this machine?
//   node vault.mjs install              -> makes sure the vault's CLI is there: OK | INSTALLED ... | ERROR: <reason>
//   node vault.mjs sweep                -> the SessionStart hook of hooks/hooks.json: every vault module
//                                          ends a session of its own that is over (decision 20), a line
//                                          said for each one that did, nothing otherwise; always 0
//   node vault.mjs providers            -> {"current","available":[{"provider","displayName","sides"}]}: the vaults this harness knows
//   node vault.mjs use <provider> [--account <address>] [--auth app|session] [--space <name>]
//                                       -> writes the person's choice to ~/.hypervibe/stack.json. Never a default:
//                                          only when the person says which vault they use. Refused (6) when the
//                                          module lacks a side this harness relies on (an organisation's vault).
//
// EXIT CODES (relied on by the auto-unlock pattern of every skill)
//   0 ok | 2 vault locked (no session) | 3 session expired | 4 item not found
//   5 field not found | 6 not supported by this vault | 7 no such vault module | 1 other error
//
// MODULE USAGE
//   import { getSecret } from "./vault.mjs";
//   const v = getSecret("<ITEM>", "<field>"); // string  (throws {code} on failure)

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { EXIT, PROVIDER_NAME, ProviderError } from "../stack/contract.mjs";
import { loadModule, resolveProvider } from "../stack/resolve.mjs";

// The module is chosen once, when this file is imported. A problem (unreadable manifest,
// module missing) is kept for the first call instead of breaking the import: a script that
// imports the facade but never reads a secret keeps working.
let chosen = null;
let loadError = null;
try {
  chosen = await loadModule("vault");
} catch (e) {
  loadError = e;
}

function vault() {
  if (loadError) throw loadError;
  return chosen.module;
}

/** Read a field from a vault item. Throws an Error with `.code` (2/3/4/5/1) on failure. */
export function getSecret(itemName, field = "value") {
  return vault().getSecret(itemName, field);
}

/** Remove a vault item by name (the vault may keep it in a trash or an archive). Throws { code } on failure. */
export function deleteSecret(itemName) {
  return vault().deleteSecret(itemName);
}

/** Create or update an item NON-interactively. fields: [{ name, value, type: "secret"|"text" }].
 *  Merges into an existing item, never replaces it. Returns "created" | "updated".
 *  An empty value is refused before any vault is opened, whatever the module: the vault is the
 *  source of truth of the global keys the next projects copy, and fields are merged, so an empty
 *  value would replace the real one without a word. In a pipe it is what a step that failed
 *  upstream sends (3.3.4). `opts.allowEmpty`: on purpose. */
export function putItem(name, fields, opts = {}) {
  const empty = (fields ?? []).filter((f) => !String(f?.value ?? "").trim()).map((f) => f?.name);
  if (empty.length && !opts?.allowEmpty) {
    const e = new Error(`Refused: ${empty.join(", ")} of ${name} would be set to an empty value. Nothing was written to the vault.`);
    e.code = 1;
    throw e;
  }
  return vault().putItem(name, fields, opts);
}

/** "unlocked" | "locked" | "expired" | "unresponsive": the ONLY authoritative "can I read now?"
 *  signal. "unresponsive": the tool did not answer, the vault is not known to be closed: never a
 *  reason to ask the person to open it again (contract.mjs, SessionStatus). */
export function sessionStatus() {
  return vault().sessionStatus();
}

/** Whether an account is set up on this machine, without unlocking anything: {signedIn, account}.
 *  A closed vault ("locked") is told from a vault never set up here with this, never with the
 *  vault's own tool (the `account` verb of the command line, for a script). */
export function vaultAccount() {
  return vault().status();
}

/** Which vault answers here, for a skill that wants to name it to the person. */
export function vaultInfo() {
  const { meta } = vault();
  return { provider: meta.provider, displayName: meta.displayName };
}

/** What a vault module can carry: the person's own keys (every module), and, in an Enterprise
 *  harness, the organisation's vault seen by its administrator or by a collaborator. */
const SIDES = { personal: "index.mjs", organisation: "org.mjs", projectSpace: "project-space.mjs" };

/** The vault modules this harness ships, and the one in use. */
async function listProviders(root = join(dirname(fileURLToPath(import.meta.url)), "providers")) {
  const available = [];
  for (const name of existsSync(root) ? readdirSync(root).sort() : []) {
    const index = join(root, name, "index.mjs");
    if (!PROVIDER_NAME.test(name) || !existsSync(index)) continue;
    const { meta } = await import(pathToFileURL(index).href);
    const sides = Object.keys(SIDES).filter((side) => existsSync(join(root, name, SIDES[side])));
    available.push({ provider: name, displayName: meta?.displayName ?? name, sides });
  }
  let current = null;
  try {
    current = resolveProvider("vault").provider;
  } catch {
    current = null; // an unreadable manifest: `use` is how it gets repaired
  }
  return { current, available };
}

/** `sweep`, the SessionStart hook of hooks/hooks.json (decision 20 of the pass before lot 9): every
 *  vault module this harness ships is asked to end a session of its own that is over, the one
 *  chosen for this machine or not (a session a vault no longer chosen left behind opens that vault
 *  all the same), and each one that did says so in one line. Nothing is said when there is nothing
 *  to do, and a module that fails is passed over: a check that fails must never slow down or break
 *  the start of a session. */
async function sweepAll(root = join(dirname(fileURLToPath(import.meta.url)), "providers")) {
  const said = [];
  let names = [];
  try {
    names = existsSync(root) ? readdirSync(root).sort() : [];
  } catch {
    names = [];
  }
  for (const name of names) {
    const index = join(root, name, "index.mjs");
    if (!PROVIDER_NAME.test(name) || !existsSync(index)) continue;
    try {
      const mod = await import(pathToFileURL(index).href);
      const r = typeof mod.sweep === "function" ? mod.sweep() : null;
      if (r?.action === "ending" && r.message) said.push(String(r.message));
    } catch {
      // passed over: a module never holds up the start of a session
    }
  }
  return said;
}

/** `use <provider> [--account <sign-in address>] [--auth app|session] [--space <name>]`
 *  writes the PERSON'S choice to the machine manifest (~/.hypervibe/stack.json), leaving
 *  what the manifest says about other capabilities untouched. A choice, never a default:
 *  a skill runs this only when the person says which vault they use. */
async function useProvider(rest, root) {
  const [provider, ...flags] = rest;
  const { available } = await listProviders(root);
  const target = available.find((p) => p.provider === provider);
  const usage = `Usage: vault.mjs use <${available.map((p) => p.provider).join("|")}> [--account <address>] [--auth app|session] [--space <name>]`;
  // No vault named is a usage error (1); a name this harness ships no module for is a vault not
  // set up here (7, as the stack's contract says it) (final review 1.15).
  if (!provider) throw new ProviderError(EXIT.ERROR, usage);
  if (!target) throw new ProviderError(EXIT.NOT_CONFIGURED, usage);
  // A harness relies on every side one of its modules carries: where a module holds an
  // organisation's vault, the skills call that side. A module without it would leave them
  // with nothing to answer, so the choice is refused here rather than discovered later.
  const relied = [...new Set(available.flatMap((p) => p.sides))];
  const missing = relied.filter((side) => !target.sides.includes(side));
  if (missing.length) {
    throw new ProviderError(EXIT.UNSUPPORTED, `${target.displayName} cannot be the vault here yet: this harness also uses the vault of an organisation (${missing.join(", ")}), which the ${target.displayName} module does not carry.`);
  }
  const options = {};
  for (let i = 0; i < flags.length; i += 2) {
    const key = String(flags[i] ?? "").replace(/^--/, "");
    if (!["account", "auth", "space"].includes(key) || flags[i + 1] === undefined) throw new ProviderError(EXIT.ERROR, `Unknown or incomplete option: ${flags[i]}`);
    options[key] = flags[i + 1];
  }
  const file = join(process.env.HYPERVIBE_STACK_HOME ?? homedir(), ".hypervibe", "stack.json");
  let manifest = {};
  if (existsSync(file)) {
    try {
      manifest = JSON.parse(readFileSync(file, "utf8"));
      if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) throw new Error("not a JSON object");
    } catch (e) {
      throw new ProviderError(EXIT.ERROR, `Unreadable stack manifest: ${file} (${e.message}). Fix or remove it, then choose again.`);
    }
  }
  manifest.vault = Object.keys(options).length ? { provider, ...options } : provider;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  return { vault: manifest.vault, file };
}

/** The command line, as a function so a recette can run it on any module.
 *  @returns {Promise<number>} the exit code */
export async function runCli(argv, { module = null, providersRoot, stdout = process.stdout, stderr = process.stderr } = {}) {
  const [cmd, ...rest] = argv;
  try {
    // Choosing the vault does not need a vault to answer: these two come first.
    // (`providersRoot`: recettes only, a folder of stand-in modules. In-process, like `module`.)
    if (cmd === "providers") {
      stdout.write(JSON.stringify(await listProviders(providersRoot)));
      return EXIT.OK;
    }
    if (cmd === "use") {
      stdout.write(JSON.stringify(await useProvider(rest, providersRoot)));
      return EXIT.OK;
    }
    if (cmd === "sweep") {
      // The vault at its one address (home.mjs): laid when none is there or an older one, in silence.
      try {
        if (!providersRoot) (await import("./home.mjs")).installHome();
      } catch {
        // never holds up the start of a session
      }
      try {
        for (const line of await sweepAll(providersRoot)) stdout.write(`[Hypervibe] ${line}\n`);
      } catch {
        // silent: what the hook prints enters the session, and a failing check says nothing
      }
      return EXIT.OK;
    }
    const mod = module ?? vault();
    if (cmd === "get") {
      const [item, field] = rest;
      if (!item) {
        stderr.write("Usage: vault.mjs get <ITEM> [FIELD]\n");
        return EXIT.ERROR;
      }
      stdout.write(mod.getSecret(item, field || "value"));
      return EXIT.OK;
    }
    if (cmd === "delete") {
      const [item] = rest;
      if (!item) {
        stderr.write("Usage: vault.mjs delete <ITEM>\n");
        return EXIT.ERROR;
      }
      mod.deleteSecret(item);
      stdout.write(`Deleted '${item}'.`);
      return EXIT.OK;
    }
    if (cmd === "list") {
      // The inventory, names only: the brain lists the AI's keys with it (3.4.35, 28/11/2026).
      stdout.write(JSON.stringify(mod.listItems()));
      return EXIT.OK;
    }
    if (cmd === "status") {
      const status = mod.sessionStatus();
      stdout.write(rest.includes("--json")
        ? JSON.stringify({ status, provider: mod.meta.provider, displayName: mod.meta.displayName })
        : status);
      return EXIT.OK;
    }
    if (cmd === "account") {
      // Which account is signed in on this machine, without unlocking anything:
      // {"signedIn": true|false, "account": ..., ...}. A skill tells "never set up"
      // from "set up, closed for now" with this, never with the vault's own tool.
      stdout.write(JSON.stringify(mod.status()));
      return EXIT.OK;
    }
    if (cmd === "install") {
      // Never fatal: the caller reports an ERROR and lets the person install by hand.
      stdout.write(String(await mod.ensureCli()));
      return EXIT.OK;
    }
    stderr.write("Usage: vault.mjs <get|delete|list|status|account|install|providers|use|sweep> ...\n");
    return EXIT.ERROR;
  } catch (e) {
    stderr.write(`${e.message || String(e)}\n`);
    return e.code || EXIT.ERROR;
  }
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

const isMain = launchedDirectly();
if (isMain) process.exit(await runCli(process.argv.slice(2)));
