// install.js: the page as an app. Installed, it becomes an application of
// its own: a shortcut with its own icon, which stays its own once pinned.

import { $ } from "./dom.js";
import { t } from "./i18n.js";
import { language } from "./lang.js";

/** What the browser hands over when the page can be installed (not in the standard types yet). @typedef {Event & { prompt: () => void, userChoice: Promise<unknown> }} InstallInvitation */

/**
 * Links the manifest of the page's language (the app's name and description
 * are in it). The link is not in the markup: the browser must only ever see
 * the manifest of the right language, else an installed app could be renamed.
 */
export function linkManifest() {
  const href = language() === "fr" ? "manifest.fr.webmanifest" : "manifest.webmanifest";
  let link = /** @type {HTMLLinkElement | null} */ (document.querySelector('link[rel="manifest"]'));
  if (!link) {
    link = document.createElement("link");
    link.rel = "manifest";
    document.head.append(link);
  }
  if (link.getAttribute("href") !== href) link.href = href;
}

// ONE WINDOW (2026-12-28). The view opened from a conversation has a window of
// its own, without an address bar. Installed from there, the browser opens the
// app in ANOTHER window and leaves the first one behind: two brains side by
// side. The page that was installed therefore closes itself, but only once the
// app's own page says it is there. When the browser turned the very window into
// the app instead (it does so with an ordinary tab), no other page speaks, and
// nothing closes.
const NEAR = 30_000;

/**
 * Decides when the window the app was installed from leaves. Two things must
 * have happened, in any order and close to each other: the app was installed
 * from here, and another page of the view has just opened.
 * @param {() => void} leave @param {() => number} [now]
 */
export function oneWindow(leave, now = Date.now) {
  let installed = -Infinity, opened = -Infinity, left = false;
  const look = () => {
    if (left || Math.abs(installed - opened) > NEAR) return;
    left = true;
    leave();
  };
  return {
    installed() { installed = now(); look(); },
    opened() { opened = now(); look(); },
  };
}

/** Closes this window; a browser that keeps it shows, in place of a second map, that it can be closed. */
function leaveToTheApp() {
  window.close();
  setTimeout(() => {
    const over = document.createElement("div");
    over.className = "moved-to-app";
    over.setAttribute("role", "status");
    over.textContent = t("movedToApp");
    document.body.append(over);
  }, 600);
}

/** Wires the install button: shown when the browser offers to install the page as an app. */
export function setUpInstall() {
  /** @type {InstallInvitation | null} */
  let invitation = null;
  const button = $("#install");
  addEventListener("beforeinstallprompt", (ev) => {
    ev.preventDefault();
    invitation = /** @type {InstallInvitation} */ (ev);
    button.hidden = false;
  });
  button.addEventListener("click", async () => {
    if (!invitation) return;
    invitation.prompt();
    await invitation.userChoice;
    invitation = null;
    button.hidden = true;
  });
  const windows = oneWindow(leaveToTheApp);
  addEventListener("appinstalled", () => { button.hidden = true; windows.installed(); });
  // (Each page says it opens; it never hears itself.)
  const others = new BroadcastChannel("hypervibe-brain-view");
  others.addEventListener("message", (ev) => { if (ev.data === "opened") windows.opened(); });
  others.postMessage("opened");
}
