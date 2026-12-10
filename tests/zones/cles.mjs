#!/usr/bin/env node
// tests/zones/cles.mjs - The AI's keys listed in the brain (2026-11-28):
// scripts/keys.mjs reads the vault's inventory (names and fields, never a
// value), keeps what each key is for, and tells which skills name it.
//
// Everything runs on a throwaway home and brain, with a vault that is a small
// program of the test: never the person's vault, never their brain.

import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = join(tmpdir(), `hvb-cles-${process.pid}`);
const HOME = join(BASE, "home");
const BRAIN = join(BASE, "brain");
const HV = join(BASE, "hypervibe");
const KEYS = join(BRAIN, "executive", "keys.json");
rmSync(BASE, { recursive: true, force: true });

let failures = 0;
let total = 0;
const check = (name, cond, detail = "") => {
  total++;
  if (cond) console.log(`  ok    ${name}`);
  else {
    failures++;
    console.log(`  FAIL  ${name}${detail ? `\n        ${String(detail).slice(0, 900)}` : ""}`);
  }
};
const fwd = (p) => p.replaceAll("\\", "/");
const base = { ...process.env, HVBRAIN_HOME: HOME, HVBRAIN_DIR: BRAIN, HVBRAIN_VAULT: "" };
if (!HOME.startsWith(tmpdir())) {
  console.error("the zone's checks only run on a throwaway home");
  process.exit(2);
}
const keys = (args, env = {}) => {
  const r = spawnSync(process.execPath, [join(PLUGIN, "scripts", "keys.mjs"), ...args], { env: { ...base, ...env }, encoding: "utf8" });
  let out = null;
  try { out = JSON.parse(r.stdout); } catch { out = null; }
  return { code: r.status, out, raw: r.stdout + r.stderr };
};
// The vault of the test: what `vault.mjs list` hands back, or a closed vault, or an older one without `list`.
const vault = (mode, items = []) => {
  mkdirSync(join(HV, "scripts", "vault"), { recursive: true });
  const body =
    mode === "locked" ? 'process.stderr.write("Vault locked (no session). Run unlock.\\n"); process.exit(2);'
    : mode === "old" ? 'console.error("Usage: vault.mjs <get|delete|status|account> ..."); process.exit(1);'
    : `if (process.argv[2] === "list") { process.stdout.write(${JSON.stringify(JSON.stringify(items))}); process.exit(0); } process.exit(1);`;
  writeFileSync(join(HV, "scripts", "vault", "vault.mjs"), `${body}\n`, "utf8");
};
const readKeys = () => JSON.parse(readFileSync(KEYS, "utf8"));

try {
  mkdirSync(join(HOME, ".hypervibe-brain"), { recursive: true });
  mkdirSync(join(HOME, ".claude", "plugins"), { recursive: true });
  mkdirSync(join(BRAIN, "executive", "skills", "factures"), { recursive: true });
  writeFileSync(join(HOME, ".hypervibe-brain", "config.json"), JSON.stringify({ brain: fwd(BRAIN) }), "utf8");
  writeFileSync(join(BRAIN, "brain.json"), JSON.stringify({ lang: "fr", format: "en" }), "utf8");
  writeFileSync(join(HOME, ".claude", "plugins", "installed_plugins.json"), JSON.stringify({ version: 2, plugins: { "hypervibe@a-market": [{ installPath: HV }] } }), "utf8");
  // A skill of the person's: it names one key and asks the vault for another the vault lacks.
  writeFileSync(join(BRAIN, "executive", "skills", "factures", "SKILL.md"), "# factures\n\nLis la clé `BILLING_API` du coffre, puis `node vault.mjs get MISSING_ONE api_key`.\n", "utf8");

  console.log("\nWithout a vault, or with one closed or too old: said, nothing written");
  {
    writeFileSync(join(HOME, ".claude", "plugins", "installed_plugins.json"), JSON.stringify({ version: 2, plugins: {} }), "utf8");
    let r = keys(["sync"]);
    check("no Hypervibe vault on the computer: said, and no list made", r.code === 1 && r.out?.why === "no-vault", r.raw);
    writeFileSync(join(HOME, ".claude", "plugins", "installed_plugins.json"), JSON.stringify({ version: 2, plugins: { "hypervibe@a-market": [{ installPath: HV }] } }), "utf8");
    vault("locked");
    r = keys(["sync"]);
    check("a closed vault: said (exit 2), so that the skill opens it", r.code === 2 && r.out?.why === "locked", r.raw);
    vault("old");
    r = keys(["sync"]);
    check("a Hypervibe that cannot list its vault yet: told to update", r.code === 1 && r.out?.why === "update", r.raw);
    r = keys(["state"]);
    check("no list yet: the state is empty and says so", r.code === 0 && r.out?.count === 0 && r.out.keys.length === 0, r.raw);
  }

  console.log("\nThe inventory read in: names and fields, never a value");
  {
    vault("ok", [
      { name: "BILLING_API", folder: "Global", service: "Billing", fields: [{ name: "api_key", secret: true }, { name: "account", secret: false }], updated: "2026-11-01T10:00:00Z", value: "should-never-be-kept" },
      { name: "MAPS", folder: "Global", service: null, fields: [{ name: "api_key", secret: true }], updated: null },
      { name: "not a name!", folder: null, fields: [] },
    ]);
    let r = keys(["sync"]);
    const k = readKeys();
    check("two keys read in, the odd name left out", r.code === 0 && r.out?.keys === 2 && r.out.added === 2 && Object.keys(k.keys).join() === "BILLING_API,MAPS", r.raw);
    check("each with its fields, secret or not, its service and its folder", JSON.stringify(k.keys.BILLING_API.fields) === '[{"name":"api_key","secret":true},{"name":"account","secret":false}]' && k.keys.BILLING_API.service === "Billing" && k.keys.BILLING_API.folder === "Global");
    check("nothing the vault handed beside the names is kept (no value)", !readFileSync(KEYS, "utf8").includes("should-never-be-kept") && !/"value"/.test(readFileSync(KEYS, "utf8")));
    check("both said to be described", JSON.stringify(r.out?.undescribed) === '["BILLING_API","MAPS"]', r.raw);
    const instructions = join(HOME, ".claude", "CLAUDE.md");
    let said = "";
    try { said = readFileSync(instructions, "utf8"); } catch { said = ""; }
    check("their names, by service, stay in sight in the AI's instructions", /Au coffre, par service : Billing \(BILLING_API\), MAPS\./.test(said), said.slice(-400));

    r = keys(["describe", "BILLING_API", "--what", "La facturation des clients.", "--how", "En-tête `Authorization: Bearer <clé>` sur l'API de facturation."]);
    check("a description is written", r.code === 0 && r.out?.written === 1 && readKeys().keys.BILLING_API.what === "La facturation des clients.", r.raw);
    const leak = ["sk", "-proj-", "Ab3xY9zQ2wE5rT7uI0oP1aS4dF6gH8jK"].join("");
    r = keys(["describe", "MAPS", "--what", `La carte. Clé : ${leak}`]);
    check("a description that seems to hold a secret is refused, said by its kind, and nothing is written", r.code === 1 && /secret/.test(r.out?.refused?.[0]?.why ?? "") && !readFileSync(KEYS, "utf8").includes(leak) && !readKeys().keys.MAPS.what, r.raw);
    r = keys(["describe", "NOT_THERE", "--what", "x"]);
    check("a key that is not in the list is not described", r.code === 1 && /not in the list/.test(r.out?.refused?.[0]?.why ?? ""), r.raw);
    const from = join(BASE, "descriptions.json");
    writeFileSync(from, JSON.stringify({ MAPS: { what: "Les cartes des sites.", service: "Maps" } }), "utf8");
    r = keys(["describe", "--from", from]);
    check("several at once, from a file", r.code === 0 && readKeys().keys.MAPS.what === "Les cartes des sites." && readKeys().keys.MAPS.service === "Maps", r.raw);

    r = keys(["state"]);
    const bill = r.out?.keys?.find((x) => x.name === "BILLING_API");
    check("the skills that name a key are found", JSON.stringify(bill?.usedBy) === '["factures"]', JSON.stringify(bill));
    check("a key no skill names is said so", JSON.stringify(r.out?.unused) === '["MAPS"]', JSON.stringify(r.out?.unused));
    check("a key a skill asks the vault for, and the vault lacks, is said with the skill", JSON.stringify(r.out?.missing) === '[{"name":"MISSING_ONE","askedBy":["factures"]}]', JSON.stringify(r.out?.missing));
    check("one key by its name", keys(["state", "--name", "MAPS"]).out?.keys?.length === 1);

    // A harness of a marketplace added from a folder is read in that folder, where the platform runs
    // it, not in the copy the registry names (scripts/plugin-folder.mjs): its skills are the folder's.
    const plugins = join(HOME, ".claude", "plugins");
    const market = join(BASE, "harnesses");
    const stale = join(plugins, "cache", "harnesses", "atelier", "0.1.0");
    for (const [root, skill, text] of [[stale, "ancienne", "Lis `BILLING_API`."], [join(market, "atelier", "plugin"), "nouvelle", "Lis `MAPS`."]]) {
      mkdirSync(join(root, "skills", skill), { recursive: true });
      writeFileSync(join(root, "skills", skill, "SKILL.md"), `# ${skill}\n\n${text}\n`, "utf8");
    }
    mkdirSync(join(market, ".claude-plugin"), { recursive: true });
    writeFileSync(join(market, ".claude-plugin", "marketplace.json"), JSON.stringify({ name: "harnesses", plugins: [{ name: "atelier", source: "./atelier/plugin" }] }), "utf8");
    const registry = readFileSync(join(plugins, "installed_plugins.json"), "utf8");
    writeFileSync(join(plugins, "installed_plugins.json"), JSON.stringify({ version: 2, plugins: { ...JSON.parse(registry).plugins, "atelier@harnesses": [{ installPath: stale }] } }), "utf8");
    writeFileSync(join(plugins, "known_marketplaces.json"), JSON.stringify({ harnesses: { source: { source: "directory", path: market } } }), "utf8");
    r = keys(["state"]);
    const by = (name) => JSON.stringify([...(r.out?.keys?.find((x) => x.name === name)?.usedBy ?? [])].sort());
    check("a harness of a marketplace added from a folder: the skills of the folder the platform reads, not those of the registry's copy", by("MAPS") === '["atelier:nouvelle"]' && by("BILLING_API") === '["factures"]', `${by("MAPS")} ${by("BILLING_API")}`);
    rmSync(join(plugins, "known_marketplaces.json"), { force: true });
    r = keys(["state"]);
    check("a marketplace the platform does not say came from a folder: the registry's copy", by("MAPS") === "[]" && by("BILLING_API") === '["atelier:ancienne","factures"]', `${by("MAPS")} ${by("BILLING_API")}`);
    writeFileSync(join(plugins, "installed_plugins.json"), registry, "utf8");
  }

  console.log("\nA key gone from the vault is kept, marked; back, it is whole again");
  {
    vault("ok", [{ name: "BILLING_API", folder: "Global", service: "Billing", fields: [{ name: "api_key", secret: true }], updated: null }]);
    let r = keys(["sync"]);
    check("gone from the vault: kept with its description, marked gone", r.out?.gone === 1 && readKeys().keys.MAPS.gone === true && readKeys().keys.MAPS.what === "Les cartes des sites.", r.raw);
    check("a description is never lost to a sync", readKeys().keys.BILLING_API.what === "La facturation des clients.");
    vault("ok", [{ name: "BILLING_API", fields: [] }, { name: "MAPS", fields: [{ name: "api_key", secret: true }] }]);
    r = keys(["sync"]);
    check("back in the vault, no longer marked", r.code === 0 && readKeys().keys.MAPS.gone === undefined, r.raw);
    r = keys(["forget", "MAPS"]);
    check("a key the vault still has is not forgotten", r.code === 1 && /still in the vault/.test(r.out?.refused?.[0]?.why ?? "") && Boolean(readKeys().keys.MAPS), r.raw);
    vault("ok", [{ name: "BILLING_API", fields: [] }]);
    keys(["sync"]);
    r = keys(["forget", "MAPS"]);
    check("removed from the vault on purpose, it is forgotten by the list", r.code === 0 && JSON.stringify(r.out?.forgotten) === '["MAPS"]' && !readKeys().keys.MAPS, r.raw);
  }

  console.log("\nThe start: the vault in the first part, the keys in the executive floor");
  {
    const start = () => {
      const r = spawnSync(process.execPath, [join(PLUGIN, "scripts", "start.mjs"), "state"], { env: base, encoding: "utf8" });
      try { return JSON.parse(r.stdout); } catch { return { raw: r.stdout + r.stderr }; }
    };
    const step = (s, id) => s.steps?.find((x) => x.id === id)?.state;
    const listBefore = readFileSync(KEYS, "utf8");
    const fake = (signedIn) => {
      mkdirSync(join(HV, "scripts", "vault"), { recursive: true });
      writeFileSync(join(HV, "scripts", "vault", "vault.mjs"), `if (process.argv[2] === "account") { process.stdout.write(${JSON.stringify(JSON.stringify({ signedIn }))}); process.exit(0); } if (process.argv[2] === "list") { process.stdout.write("[]"); process.exit(0); } process.exit(1);\n`, "utf8");
    };
    fake(false);
    let s = start();
    check("no account connected: the vault is to do, in the first part", step(s, "vault") === "todo" && s.parts?.find((p) => p.id === "computer")?.steps?.includes("vault"), JSON.stringify(s).slice(0, 400));
    check("and the keys do not apply while there is no vault", step(s, "keys") === "na", JSON.stringify(s.steps));
    const refused = spawnSync(process.execPath, [join(PLUGIN, "scripts", "start.mjs"), "mark", "vault", "declined"], { env: base, encoding: "utf8" });
    check("the vault cannot be declined", refused.status !== 0 && step(start(), "vault") === "todo", refused.stdout + refused.stderr);
    fake(true);
    s = start();
    check("an account connected: the vault is done", step(s, "vault") === "done", JSON.stringify(s.steps));
    fake(false);
    check("and kept: the vault is not asked again at every reading", step(start(), "vault") === "done");
    writeFileSync(KEYS, JSON.stringify({ synced: "2026-11-29T00:00:00Z", keys: { A_KEY: { fields: [], what: "" } } }), "utf8");
    check("a key without its description: the keys are to do", step(start(), "keys") === "todo");
    writeFileSync(KEYS, JSON.stringify({ synced: "2026-11-29T00:00:00Z", keys: { A_KEY: { fields: [], what: "Something." } } }), "utf8");
    check("every key described: done", step(start(), "keys") === "done");
    const where = spawnSync(process.execPath, [join(PLUGIN, "scripts", "vault-here.mjs"), "where"], { env: base, encoding: "utf8" });
    check("the copy that answers is the registered harness's, never the brain's own on a throwaway home", JSON.parse(where.stdout).dir === fwd(join(HV, "scripts", "vault")) && JSON.parse(where.stdout).own === false, where.stdout);
    const sweep = spawnSync(process.execPath, [join(PLUGIN, "scripts", "vault-here.mjs"), "sweep"], { env: base, encoding: "utf8" });
    check("with a harness installed, the brain's sweep leaves it to the harness's own, and never fails", sweep.status === 0 && sweep.stdout === "", sweep.stdout + sweep.stderr);
    writeFileSync(KEYS, listBefore, "utf8");
  }

  console.log("\nThe brain's rules in CLAUDE.md say where the keys are, once there are some");
  {
    const md = join(BASE, "CLAUDE.md");
    writeFileSync(md, "# My own rules\n", "utf8");
    const r = spawnSync(process.execPath, [join(PLUGIN, "scripts", "rules-block.mjs"), "--file", md], { env: base, encoding: "utf8" });
    const text = readFileSync(md, "utf8");
    check("the rule names the command that lists them", r.status === 0 && /keys\.mjs" state --name <ITEM>/.test(text) && text.startsWith("# My own rules"), r.stdout + r.stderr);
    rmSync(KEYS, { force: true });
    spawnSync(process.execPath, [join(PLUGIN, "scripts", "rules-block.mjs"), "--file", md], { env: base, encoding: "utf8" });
    check("without a list, the rule goes away, and the person's own rules stay", !/keys\.mjs/.test(readFileSync(md, "utf8")) && readFileSync(md, "utf8").startsWith("# My own rules"));
  }
} catch (e) {
  check(`the checks stopped: ${e?.stack ?? e}`, false);
} finally {
  for (let tries = 0; tries < 5; tries++) {
    try { rmSync(BASE, { recursive: true, force: true }); break; } catch { /* a file still held */ }
  }
}

console.log(`\n${total - failures} ok, ${failures} FAIL (${total} checks)\n`);
process.exit(failures ? 1 : 0);
