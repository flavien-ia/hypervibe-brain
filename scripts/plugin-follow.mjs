// plugin-follow.mjs - The settings follow the plugin when its folder changes (2026-12-22).
//
// What runs without a conversation (the evening save, the background program,
// the live view) starts the plugin from the folder the settings of this
// computer name ("pluginRoot"). That line was only written when one of them
// was turned on. But Claude Desktop puts a plugin given as a zip in a NEW
// folder at each upload, and the old one stays there or goes away: the evening
// then ran the version of before for ever, or nothing at all.
//
// The brain's server starts with every conversation, from the folder the
// platform really reads: it is the one that knows. It corrects the line:
//   - when the folder named is gone;
//   - when it still stands, but holds an older version than this one.
// Never from a folder of development (one that carries its own .git): a
// developer who opens the plugin's source would take over the installed one.
// And never when nothing is named: nothing was turned on, there is nothing to
// follow.

import { existsSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { PLUGIN_ROOT, setUserConfig, userConfig } from "./lib.mjs";

const fwd = (p) => String(p).replaceAll("\\", "/");
const real = (p) => {
  try {
    return realpathSync.native(p);
  } catch {
    return String(p);
  }
};
const versionOf = (root) => {
  try {
    return String(JSON.parse(readFileSync(join(root, ".claude-plugin", "plugin.json"), "utf8")).version ?? "0").split(".").map((n) => parseInt(n, 10) || 0);
  } catch {
    return [0, 0, 0];
  }
};
const newer = (a, b) => {
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  return false;
};

/**
 * Makes the settings name this copy of the plugin, when they should.
 * @param {string} [own] the folder of this copy
 * @returns {"nothing-named" | "same" | "development" | "kept" | "followed"}
 */
export function followPlugin(own = PLUGIN_ROOT) {
  const named = String(userConfig().pluginRoot ?? "");
  if (!named) return "nothing-named";
  if (real(named) === real(own)) return "same";
  if (existsSync(join(own, ".git"))) return "development";
  const there = existsSync(join(named, "scripts", "save.mjs"));
  if (there && !newer(versionOf(own), versionOf(named))) return "kept";
  setUserConfig({ pluginRoot: fwd(own) });
  return "followed";
}
