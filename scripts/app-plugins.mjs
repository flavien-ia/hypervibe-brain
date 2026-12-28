// app-plugins.mjs - The plugins the Claude app installed by itself (2026-12-08).
//
// A plugin given to the desktop app (uploaded there, or taken from its
// catalogue) is not written in Claude Code's registry: the app keeps it in a
// registry of its own, in its data folder, one folder `plugin_<id>` per plugin
// beside a `manifest.json` that names them. A harness installed that way was
// missing from the brain's floor without a word, while it went on running.
// They are read here, from the manifest of the account in use (the one written
// last: an account signed out of keeps its folder).
//
// TWO PLACES FOR THAT REGISTRY, by the version of the app (2026-12-28). Both
// are looked at on every system, in the app's data folder and in each profile
// of it:
//   - rpm/<account>/<organisation>/                              seen on Windows
//   - local-agent-mode-sessions/<account>/<organisation>/rpm/    seen on a Mac
// Only the first was known: on a Mac, no uploaded plugin was seen, the brain's
// own included.
//
// ONLY THE PERSON'S OWN: what they gave the app themselves. What comes from
// the catalogue of the app's maker (`marketplaceKind: "anthropic_catalog"`,
// the plugin that manages plugins, for one) is the app's own furniture, not a
// harness of theirs, and is left out.
//
// Reads only. Under the person's home as the plugin knows it, so that a bench
// under another home never reads the person's own.

import { readdirSync } from "node:fs";
import { join } from "node:path";
import { HOME, readJsonFile } from "./lib.mjs";

/** How a plugin is named: <plugin>@<marketplace>. */
export const HARNESS_KEY = /^[\w.-]+@[\w.-]+$/;

const DATA = [
  ["AppData", "Local", "Claude-Data"],
  ["AppData", "Roaming", "Claude"],
  ["Library", "Application Support", "Claude"],
  [".config", "Claude"],
];

const folders = (dir) => {
  try {
    return readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => join(dir, d.name));
  } catch {
    return [];
  }
};

/** The folders that may hold a manifest: one per organisation of each account. */
function registries() {
  const places = DATA.flatMap((parts) => {
    const base = join(HOME, ...parts);
    return [base, ...folders(base)];
  });
  const organisations = (dir) => folders(dir).flatMap(folders);
  return places.flatMap((p) => [...organisations(join(p, "rpm")), ...organisations(join(p, "local-agent-mode-sessions")).map((o) => join(o, "rpm"))]);
}

/** @returns {{ key: string, name: string, root: string, install: any, app: true }[]} */
export function appPlugins() {
  /** @type {{ dir: string, at: number, plugins: any[] } | null} */
  let latest = null;
  for (const dir of registries()) {
    const manifest = readJsonFile(join(dir, "manifest.json"), null).value;
    if (!Array.isArray(manifest?.plugins)) continue;
    const at = Number(manifest.lastUpdated) || 0;
    if (!latest || at > latest.at) latest = { dir, at, plugins: manifest.plugins };
  }
  if (!latest) return [];
  const out = [];
  for (const entry of latest.plugins) {
    const id = String(entry?.id ?? "");
    if (!/^plugin_[A-Za-z0-9]+$/.test(id) || entry?.marketplaceKind === "anthropic_catalog") continue;
    const root = join(latest.dir, id);
    const own = readJsonFile(join(root, ".claude-plugin", "plugin.json"), null).value;
    const name = String(own?.name ?? entry?.name ?? "");
    // Where it came from, as a marketplace's name is written ("My Uploads" reads my-uploads).
    const from = String(entry?.marketplaceName ?? "app").toLowerCase().replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "") || "app";
    const key = `${name}@${from}`;
    if (!own || !HARNESS_KEY.test(key)) continue;
    out.push({ key, name, root, install: { version: String(own.version ?? "") }, app: true });
  }
  return out;
}
