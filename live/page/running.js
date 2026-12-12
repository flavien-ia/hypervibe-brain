// running.js: what runs, and starting it again.
//
// WHAT RUNS (2026-12-11). Two programs keep a brain alive on a computer: this
// view, and the hub that runs the sources. The Settings show both in a card
// at their foot (the view's version and when it started, the hub's last beat),
// with one button that starts both again. The same button stands beside the
// notice of a hub that stopped, and the installed app offers it in the menu of
// its icon (a shortcut of the manifest, which opens the page at `?do=restart`).
//
// A QUESTION FIRST, WHEN THE PAGE WAS OPENED ON IT. Any page of the web can
// send a browser to an address of this view: arriving at `?do=restart` only
// ever asks, and the restart is the person's click on the answer. In the
// Settings, the click on the button is that answer already.
//
// ONE WINDOW (2026-12-12). Asked from the icon's menu while the app was open,
// the request opened a second window of the brain beside the first. The
// manifest now says that a launch goes to the window that is open
// (`launch_handler`, "focus-existing"): the browser brings it forward and
// hands it the address that was asked, which is read here (`launchQueue`).
// The same holds for the app started again from the system's menu: its window
// comes forward, no second one opens. A browser that does not know this still
// opens a window on the address, and the question is asked there.
//
// The server answers, then leaves its port to a successor: the page's stream
// comes back on another server, and the page reloads by itself (stream.js).

import { attempt, getRunning, restartBrain } from "./api.js";
import { $, closest } from "./dom.js";
import { escapeHtml, shortWhen } from "./format.js";
import { t } from "./i18n.js";
import { confirmDialog, toast } from "./modal.js";

/** @typedef {import("../contract.d.ts").RunningResponse} RunningResponse */

/** Whether a restart was asked and the page waits for the new server. */
let restarting = false;
/** Whether the question is on the screen: a window opened on the request is also handed it by the browser, and asks once. */
let asking = false;
/** @param {string | null | undefined} address an address of the view @returns {boolean} whether it asks for a restart */
const asksRestart = (address) => {
  try {
    return new URL(String(address ?? ""), location.href).searchParams.get("do") === "restart";
  } catch {
    return false;
  }
};

/** @param {RunningResponse["hub"]} hub @returns {string} what the hub's line says */
function hubWords(hub) {
  if (!hub.here) return t("runningHubElsewhere");
  if (!hub.on) return t("runningHubOff");
  const beat = hub.lastBeat ? t("runningHubBeat", shortWhen(hub.lastBeat)) : t("runningHubNoBeat");
  return hub.running ? beat : t("runningHubStopped", beat);
}

/** Reads what runs and writes it in the card of the Settings. */
export async function drawRunning() {
  const card = $("#settings-running");
  if (!card) return;
  const running = await attempt(getRunning());
  const view = $("#running-view");
  const hub = $("#running-hub");
  if (!running) {
    view.textContent = t("runningUnreadable");
    hub.textContent = "";
    return;
  }
  view.innerHTML = escapeHtml(t("runningView", running.view.version || "?", shortWhen(running.view.started)));
  hub.innerHTML = escapeHtml(hubWords(running.hub));
  hub.classList.toggle("is-stopped", running.hub.here && running.hub.on && !running.hub.running);
}

/**
 * Starts the brain again: the hub, then this view.
 * @param {{ ask?: boolean }} [how] `ask`: with a question first (the page was opened on the request)
 */
export async function restart({ ask = false } = {}) {
  if (restarting) return;
  if (ask) {
    if (asking) return;
    asking = true;
    let yes = false;
    try {
      yes = await confirmDialog({ title: t("restartTitle"), text: t("restartText"), yes: t("restartYes"), no: t("cancel") });
    } finally {
      asking = false;
    }
    if (!yes) return;
  }
  restarting = true;
  for (const button of document.querySelectorAll("[data-restart]")) /** @type {HTMLButtonElement} */ (button).disabled = true;
  // Said at once: the hub takes a few seconds to stop and start, and the answer only comes after it.
  toast(t("restartGoing"));
  const said = await attempt(restartBrain());
  if (!said?.ok) {
    restarting = false;
    for (const button of document.querySelectorAll("[data-restart]")) /** @type {HTMLButtonElement} */ (button).disabled = false;
    return void toast(t("restartFailed"));
  }
  if (said.hub === "failed") toast(t("restartHubFailed"));
  // The page reloads when its stream finds the new server. Should the stream
  // say nothing (a server that came back as it was), the buttons come back.
  setTimeout(() => {
    restarting = false;
    for (const button of document.querySelectorAll("[data-restart]")) /** @type {HTMLButtonElement} */ (button).disabled = false;
    drawRunning();
  }, 20_000);
}

/** The button that starts the brain again, as it stands beside a notice. @returns {string} */
export const restartButton = () => `<button type="button" class="restart-button" data-restart>${escapeHtml(t("restartButton"))}</button>`;

/** Wires the buttons, and asks the question when the page was opened on the request. */
export function setUpRunning() {
  document.addEventListener("click", (ev) => {
    if (closest(ev, "[data-restart]")) restart();
  });
  // A request made while this window was open reaches it here (see ONE WINDOW).
  const launches = /** @type {any} */ (window).launchQueue;
  launches?.setConsumer?.((/** @type {{ targetURL?: string }} */ launch) => {
    if (asksRestart(launch?.targetURL)) restart({ ask: true });
  });
  const address = new URL(location.href);
  if (!asksRestart(address.href)) return;
  // The request leaves the address at once: a reload must not ask again.
  address.searchParams.delete("do");
  history.replaceState(null, "", `${address.pathname}${address.search}${address.hash}`);
  restart({ ask: true });
}
