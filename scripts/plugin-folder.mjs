// plugin-folder.mjs - The folder Claude Code really reads an installed plugin from.
//
// THE REGISTRY'S `installPath` IS NOT ALWAYS THE FOLDER THAT RUNS (2026-12-10).
// Claude Code's registry of plugins (~/.claude/plugins/installed_plugins.json)
// names for each plugin an `installPath`. For a plugin of a marketplace added
// from a folder of the computer, that path is a copy made in the cache on the
// day of the installation, which Claude Code does not read again: the plugin
// "loads in place from its path inside the marketplace folder", at every
// session, "whatever its version string says" (code.claude.com/docs, plugins,
// loading). Measured with Claude Code 2.1.332: `claude plugin list --json`
// gives both, `installPath` (the cache) and `readFromFolder` (the folder read).
//
// Everything here that looked into a plugin (its skills, its hooks, its
// version, its vault, its own view) read the cache: a harness whose folder had
// been replaced by a newer version was shown, and run, as the old one.
//
// THE RULE, IN ONE PLACE. When the plugin's marketplace
// (known_marketplaces.json, the part of the key after the @) was added from a
// folder (`source.source === "directory"`) and names the plugin by a path
// inside itself, the folder read is that path, resolved from the marketplace's
// folder. In every other case (a marketplace on GitHub or at an address, a
// plugin the marketplace fetches from elsewhere, a registry that cannot be
// read, a folder that is gone) the registry's `installPath` holds.
//
// Only what the documentation says and what was measured: a marketplace added
// from one file (`source.source === "file"`) is left to `installPath`, its
// root was not measured.

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

/**
 * The folder Claude Code reads a plugin from.
 *
 * It names nothing outside itself but `existsSync`, `readFileSync`, `join` and
 * `resolve`: the launcher of the view, a file that stands alone, carries its
 * text as it is (scripts/live.mjs).
 * @param {string} plugins Claude Code's folder of plugins (~/.claude/plugins)
 * @param {string} key the plugin's key in the registry, "<plugin>@<marketplace>"
 * @param {any} install its entry in the registry
 * @returns {string} the folder, "" when the registry names none
 */
export function readFolder(plugins, key, install) {
  const listed = typeof install?.installPath === "string" ? install.installPath : "";
  const json = (file) => {
    try {
      return JSON.parse(readFileSync(file, "utf8"));
    } catch {
      return null;
    }
  };
  const at = String(key).lastIndexOf("@");
  if (at < 1) return listed;
  const source = json(join(String(plugins), "known_marketplaces.json"))?.[String(key).slice(at + 1)]?.source;
  if (source?.source !== "directory" || typeof source.path !== "string" || !source.path) return listed;
  const market = json(join(source.path, ".claude-plugin", "marketplace.json"));
  const entry = (Array.isArray(market?.plugins) ? market.plugins : []).find((p) => p?.name === String(key).slice(0, at));
  // (A plugin the marketplace fetches from elsewhere, `source` an object, is a copy in the cache.)
  if (typeof entry?.source !== "string") return listed;
  // Its path is counted from the marketplace's folder, after the base the marketplace may name for all its plugins.
  const base = typeof market?.metadata?.pluginRoot === "string" ? market.metadata.pluginRoot : "";
  // Never out of the marketplace's folder: Claude Code refuses such a path, and so does this.
  const inside = (p) => !/^([A-Za-z]:|[\\/])/.test(p) && !p.includes("\\") && !p.split("/").includes("..");
  if (!inside(entry.source) || !inside(base)) return listed;
  const folder = resolve(source.path, base, entry.source);
  return existsSync(folder) ? folder : listed;
}
