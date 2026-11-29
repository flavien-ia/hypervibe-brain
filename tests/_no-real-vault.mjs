// _no-real-vault.mjs - Loaded into every Node process of a test by run-all.mjs
// (NODE_OPTIONS --import): the vaults' own tools (`bw`, `op`) never run during
// a test. A launch is refused, without reaching anything, and written down;
// run-all.mjs then fails the piece that did it, naming it.
//
// Why: the plugin carries the vault of the keys (scripts/vault) since 0.18.0,
// and a test never opens the person's vault. Each test already works under a
// throwaway home (HVBRAIN_HOME), where the plugin's own copy of the vault is
// not looked for; this guard is the second lock on the same door, for the day
// a test forgets the first one. A test that needs a vault plays a fake one.
import childProcess from "node:child_process";
import { appendFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";

const LOG = process.env.HVBRAIN_TEST_VAULT_LOG ?? process.env.HV_RECETTE_VAULT_LOG;
const isVaultTool = (command) => /(^|[\\/])(?:bw|op)(\.exe|\.cmd)?$/i.test(String(command ?? "").trim());
/** Where the launch came from: the first frame of the call stack outside this guard and Node. */
const caller = () =>
  (new Error().stack ?? "")
    .split("\n")
    .slice(1)
    .map((line) => line.trim())
    .find((line) => line.startsWith("at ") && !line.includes("_no-real-vault.mjs") && !line.includes("node:")) ?? "unknown";
const refused = (args) => {
  if (LOG) {
    try {
      appendFileSync(LOG, `${JSON.stringify({ script: caller(), verb: (args ?? []).slice(0, 2) })}\n`);
    } catch {
      // The piece fails all the same: the refused launch answers as a failure.
    }
  }
  return { status: 1, signal: null, pid: 0, output: [null, "", ""], stdout: "", stderr: "refused: a test never runs the vault's tool" };
};

const { spawnSync, execFileSync } = childProcess;
childProcess.spawnSync = function (command, args) {
  return isVaultTool(command) ? refused(Array.isArray(args) ? args : []) : spawnSync.apply(this, arguments);
};
childProcess.execFileSync = function (command, args) {
  if (isVaultTool(command)) {
    refused(Array.isArray(args) ? args : []);
    throw Object.assign(new Error("refused: a test never runs the vault's tool"), { status: 1 });
  }
  return execFileSync.apply(this, arguments);
};
syncBuiltinESMExports();
