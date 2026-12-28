// uninstall-facts.mjs - What a brain's folder says to uninstall.mjs. Reads
// only, and never fails: a brain that was moved or deleted by hand must not
// keep the person from uninstalling the plugin.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const names = (dir) => {
  try {
    return readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
};

/**
 * @param {string | undefined} brain the folder of the active brain
 * @returns {{ coldCopy: string | null, cloud: { worker?: string, database?: string, bucket?: string } | null, remote: string | null, skills: number, guards: number, scripts: boolean, instructions: boolean }}
 */
export function readBrainJson(brain) {
  const none = { coldCopy: null, cloud: null, remote: null, skills: 0, guards: 0, scripts: false, instructions: false };
  if (!brain || !existsSync(String(brain))) return none;
  const dir = String(brain);
  let cfg = {};
  try {
    const text = readFileSync(join(dir, "brain.json"), "utf8");
    cfg = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  } catch {
    cfg = {};
  }
  const c = cfg.cloud;
  const floor = join(dir, "executive");
  const remote = spawnSync("git", ["-C", dir, "remote", "get-url", "origin"], { encoding: "utf8", windowsHide: true, timeout: 15_000 });
  const cold = cfg.components?.coldCopy?.dir;
  return {
    coldCopy: cold && existsSync(String(cold)) ? String(cold).replaceAll("\\", "/") : null,
    cloud: c?.database || c?.worker ? { worker: c.worker, database: c.database, bucket: c.bucket } : null,
    // (Without what an address may carry before its host: a name, a token.)
    remote: remote.status === 0 ? String(remote.stdout).trim().replace(/\/\/[^/@]*@/, "//") || null : null,
    skills: names(join(floor, "skills")).filter((d) => d.isDirectory()).length,
    guards: names(join(floor, "guards")).filter((d) => d.isFile() && /\.mjs$/.test(d.name)).length,
    scripts: existsSync(join(floor, "scripts")),
    instructions: existsSync(join(floor, "AGENTS.md")),
  };
}
