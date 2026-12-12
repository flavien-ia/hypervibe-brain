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
// THE VEIL OF THE OPENING, UNTIL THE PAGE RELOADS (2026-12-12). A restart takes
// a few seconds (the hub stops and starts, the server hands its port over),
// and all the page said of it was a short message that left before the end:
// nothing seemed to happen, and a second request made meanwhile was dropped
// without a word. The veil of the opening ("the brain wakes up") now covers
// the page from the request to the reload. The page reloads by itself as soon
// as another server answers (it asks, twice a second), and the veil of the new
// page stays long enough to be seen (veilTime, read by main.js).

import { attempt, getNotice, getRunning, restartBrain, setNotice } from "./api.js";
import { $, $all, closest } from "./dom.js";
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

/** Kept for the page that comes after the reload: when the restart was asked, and whether the hub came back. */
const RESTARTED = "brain-restarted";
const HUB_FAILED = "brain-restart-hub";
/** @param {string} key @returns {string} what the session keeps under a key ("" without storage) */
const kept = (key) => {
  try {
    return sessionStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
};
/** @param {string} key @param {string | null} value null takes it away */
const keep = (key, value) => {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    // without storage, the page of after only shows its veil as usual
  }
};

/**
 * The veil of the opening, put back over the whole page while the brain
 * starts again, or taken away.
 * @param {boolean} on
 */
function wake(on) {
  const there = document.getElementById("loading");
  if (!on) return void there?.remove();
  if (there) return void there.classList.remove("done", "failed");
  const veil = document.createElement("div");
  veil.id = "loading";
  veil.setAttribute("role", "status");
  veil.setAttribute("aria-live", "polite");
  // Above every page and every dialog of the view.
  veil.style.zIndex = "2147482000";
  veil.innerHTML = '<div class="loading-rings"><span></span><span></span><span></span></div><p></p>';
  /** @type {HTMLElement} */ (veil.querySelector("p")).textContent = t("loading");
  document.body.append(veil);
}

/**
 * How long the veil of this page stays, in milliseconds: after a restart the
 * person asked for, long enough to be seen (seven tenths of a second from the
 * start of the page); otherwise no longer than the loading itself.
 * @returns {number}
 */
export function veilTime() {
  const at = Number(kept(RESTARTED)) || 0;
  keep(RESTARTED, null);
  return at && Date.now() - at < 60_000 ? Math.max(0, 700 - performance.now()) : 0;
}

/** @param {RunningResponse["hub"]} hub @returns {string} what the hub's line says */
function hubWords(hub) {
  if (!hub.here) return t("runningHubElsewhere");
  if (!hub.on) return t("runningHubOff");
  const beat = hub.lastBeat ? t("runningHubBeat", shortWhen(hub.lastBeat)) : t("runningHubNoBeat");
  return hub.running ? beat : t("runningHubStopped", beat);
}

// HOW THE PERSON IS TOLD THAT SOMETHING WAITS FOR THEIR ACCORD (2026-12-12).
// View closed, the banner says nothing: the hub looks every minute and tells
// the person, by a small window of the brain's own (the default, which shows
// in "do not disturb" too), by a notice of the computer, or not at all. The
// choice is theirs, in the card under "What runs": it changes on the screen at
// once, the server follows, and comes back if the server refuses.

/** @param {"window" | "system" | "off" | undefined} channel @param {boolean} [hub] whether the hub runs here */
function showNotice(channel, hub = true) {
  for (const button of $all("#notice-choice button")) {
    const on = button.dataset.notice === channel;
    button.classList.toggle("active", on);
    button.setAttribute("aria-checked", String(on));
  }
  // The hub does the telling: stopped, nothing is said, whatever is chosen here.
  $("#notice-note").textContent = channel !== "off" && !hub ? t("noticeNoHub") : "";
}

/** Reads how the person is told and shows it in its card. */
async function drawNotice() {
  if (!$("#settings-notice")) return;
  const read = await attempt(getNotice());
  if (read?.ok) showNotice(read.channel, read.hub);
}

/** The person chooses how they are told. @param {HTMLElement} button */
async function chooseNotice(button) {
  const before = $all("#notice-choice button").find((b) => b.classList.contains("active"))?.dataset.notice;
  const to = /** @type {"window" | "system" | "off"} */ (button.dataset.notice);
  if (!to || to === before) return;
  showNotice(to);
  const said = await attempt(setNotice(to));
  if (said?.ok) return void showNotice(said.channel, said.hub);
  showNotice(/** @type {"window" | "system" | "off" | undefined} */ (before));
  toast(t("noticeFailed"));
}

/** Reads what runs and writes it in the card of the Settings. */
export async function drawRunning() {
  drawNotice();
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
  const buttons = (/** @type {boolean} */ off) => { for (const button of document.querySelectorAll("[data-restart]")) /** @type {HTMLButtonElement} */ (button).disabled = off; };
  buttons(true);
  /** The page is given back as it was: the restart could not be asked, or no new server came. */
  const giveBack = () => {
    wake(false);
    restarting = false;
    buttons(false);
    keep(RESTARTED, null);
    toast(t("restartFailed"));
    drawRunning();
  };
  // Which server answers now: the one that answers after it is another.
  const before = (await attempt(getRunning()))?.view.started ?? "";
  const asked = Date.now();
  wake(true);
  const said = await attempt(restartBrain());
  if (!said?.ok) return void giveBack();
  keep(RESTARTED, String(asked));
  keep(HUB_FAILED, said.hub === "failed" ? "1" : null);
  // The page reloads as soon as another server answers (its stream would tell it too, a few seconds later).
  while (Date.now() - asked < 45_000) {
    await new Promise((done) => setTimeout(done, 500));
    const now = (await attempt(getRunning()))?.view.started;
    if (now && (before ? now !== before : Date.now() - asked > 6000)) return void location.reload();
  }
  giveBack();
}

/** The button that starts the brain again, as it stands beside a notice. @returns {string} */
export const restartButton = () => `<button type="button" class="restart-button" data-restart>${escapeHtml(t("restartButton"))}</button>`;

/** Wires the buttons, and asks the question when the page was opened on the request. */
export function setUpRunning() {
  document.addEventListener("click", (ev) => {
    if (closest(ev, "[data-restart]")) return void restart();
    const choice = closest(ev, "#notice-choice button");
    if (choice) chooseNotice(choice);
  });
  // The page of after a restart says what its veil could not: the hub did not come back.
  if (kept(HUB_FAILED)) {
    keep(HUB_FAILED, null);
    toast(t("restartHubFailed"));
  }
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
