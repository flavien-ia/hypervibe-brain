// live-app.mjs - The live view installed as an app of its own, with its own icon.
//
// The person installs it, never the plugin: the browser asks them to confirm, and
// no program may pin an icon to the taskbar in their place. What the plugin does
// is find that app again on this computer, to open the view through it (its icon
// then stays its own) and to know whether the icon is still to be offered.
//
//   Windows  a shortcut in a folder of the Start menu, which the browser names in
//            its own language ("Chrome Apps", "Applications Chrome", "Edge Apps"...)
//   macOS    a small application in the Applications folder of the person's home:
//            in a folder of the browser ("Chrome Apps.localized"...) for Chrome and
//            Edge, straight in it for Safari (File > Add to Dock, macOS 14 or later)
//
// Every folder is looked at, one level deep, rather than a list of names that
// misses a language or a browser. No other system is looked at: `null` there.
// Read only, and nothing of this module runs on import: scripts/live.mjs uses it.

import { existsSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";

/** @param {string} dir @returns {string[]} the folders of `dir` that are not applications themselves, "" (the folder itself) first */
function placesOf(dir) {
  try {
    return ["", ...readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.endsWith(".app")).map((d) => d.name)];
  } catch {
    return [""];
  }
}

/**
 * Where the installed app of the view is, or null.
 * @param {"windows" | "mac" | "linux"} os
 * @param {{ menu?: string, home?: string, names: string[] }} o `menu`: the Programs folder of the Start menu (Windows);
 *   `home`: the person's home (macOS); `names`: the names the app may carry, today's first
 * @returns {{ path: string, by: "browser" | "safari" } | null} `by`: "safari" for an app Safari made, whose cookies are
 *   its own (a window of a browser never gives it one)
 */
export function installedApp(os, { menu = "", home = "", names }) {
  const [root, extension] = os === "windows" ? [menu, ".lnk"] : os === "mac" && home ? [join(home, "Applications"), ".app"] : ["", ""];
  if (!root) return null;
  const places = placesOf(root);
  for (const name of names) {
    for (const place of places) {
      const path = join(root, place, `${name}${extension}`);
      if (existsSync(path)) return { path, by: os === "mac" && place === "" ? "safari" : "browser" };
    }
  }
  return null;
}

/**
 * The browser the view's window opens in, as the skill /brain:live names it to
 * say how the icon is installed. "default": the person's own default browser,
 * which this script does not know (Safari, Firefox...).
 * @param {{ how: string, cmd: string, args: string[] }} plan the window as live.mjs would open it, the installed app left aside
 * @returns {"chrome" | "edge" | "chromium" | "default"}
 */
export function browserOf({ how, cmd, args }) {
  if (how !== "app-window") return "default";
  // On a Mac the window is opened by `open -na "<the browser>"`.
  const name = basename(String(cmd === "open" ? args[1] : cmd).replaceAll("\\", "/")).toLowerCase();
  return /edge/.test(name) ? "edge" : /chromium/.test(name) ? "chromium" : "chrome";
}
