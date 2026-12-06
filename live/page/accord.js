// accord.js: the page where the person says yes to what would run by itself
// on this computer (accord.html).
//
// THE ACCORD PAGE (2026-12-06). One shared file of a brain changed, twelve
// programs ran with it, and a terminal asked twelve questions in a row. Here
// what waits is shown BY CAUSE: the cause once (the file that changed, what
// changed in it), then what runs with it, each thing in plain words and
// ticked; one button says yes to what is ticked. The yes is THE COMPUTER'S OWN
// GESTURE (a fingerprint, a face, its code, through WebAuthn with the person
// verified): the browser hands back a signature the server checks, and that
// is checked again each time the thing is about to run (the plugin's
// presence.mjs). A click alone approves nothing.
//
// THE PAGE LIVES AT localhost: the gesture is bound to that name, and the
// browser refuses it at the address 127.0.0.1. Opened anywhere else, it says
// how to open it.
//
// Everything a brain's files say (a name, a description, the lines of a
// change) is written as text, never as markup.

import { $ } from "./dom.js";
import { FULL_DAY, formatDate } from "./format.js";
import { startLanguage, t } from "./i18n.js";

/** @typedef {{ thing: string, kind: string, name: string, says: string, fresh: boolean, moments?: string[], files?: string[], count?: number, tools?: string[], hosts?: string[], secrets?: string[], paths?: string[] }} Thing */
/** @typedef {{ why: "changed" | "new" | "alone" | "gesture", kind?: string, files?: string[], when?: string, subject?: string, uncommitted?: boolean, added?: number, removed?: number, lines?: string[], things: Thing[] }} Cause */
/** @typedef {{ ok: boolean, count: number, causes: Cause[], keys: { registered: boolean, required: boolean, changed?: { what: string } }, door: string }} State */

/** @type {State | null} what the server last said */
let state = null;
/** Whether a question to the computer is under way: the buttons wait (a second click would cancel the first gesture). */
let busy = false;
/** @type {Set<string>} the things the person unticked, kept across a refresh */
const unticked = new Set();
/** Whether this computer can ask for the person's own gesture in this browser; null while not known. @type {boolean | null} */
let canGesture = null;
/** On the first screen of a brain that arrives: whether the person asked to choose (the list is then shown). */
let choosing = false;

/**
 * A BRAIN THAT ARRIVES (2026-12-06): nothing of what waits was ever allowed on
 * this computer. Its first screen says what the brain brings, in one
 * sentence, with two choices: allow everything, or choose (the list by cause,
 * as for anything else that waits).
 */
const arriving = () => Boolean(state && state.count >= 2 && state.causes.every((c) => c.things.every((x) => x.fresh)));
/** What an arriving brain brings, counted by kind, in the order it is said. @returns {[string, number][]} */
function brought() {
  /** @type {Map<string, number>} */
  const counts = new Map();
  for (const thing of (state?.causes ?? []).flatMap((c) => c.things)) {
    const kind = thing.kind === "judge" ? "source" : thing.kind;
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  return ["source", "guard", "skill", "data", "watch", "scripts"].filter((k) => counts.has(k)).map((k) => [k, counts.get(k) ?? 0]);
}

const atDoor = () => location.hostname === "localhost";
/** @param {ArrayBuffer | ArrayBufferView | null} buffer */
const b64u = (buffer) => {
  const bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : buffer ? new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength) : new Uint8Array();
  let text = "";
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
};
/** @param {string} text */
const fromB64u = (text) => Uint8Array.from(atob(String(text).replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));

/** @param {string} route */
const get = async (route) => (await fetch(route, { cache: "no-store" })).json();
/** @param {string} route @param {unknown} body */
const post = async (route, body) => (await fetch(route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) })).json();

/**
 * An element with its text, set as text.
 * @param {string} tag @param {string} [text] @param {string} [className]
 */
function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

/** What is said once the page has done something: in green, or in red when nothing was allowed. @param {string} text @param {boolean} [failed] */
function say(text, failed = false) {
  const box = $("#result");
  box.textContent = text;
  box.classList.toggle("failed", failed);
  box.hidden = !text;
}

/** Everything that waits, by its name for the server. */
const everything = () => (state?.causes ?? []).flatMap((c) => c.things.map((x) => x.thing));
/** The things ticked now, by their name for the server. */
const ticked = () => (state?.causes ?? []).flatMap((c) => c.things.map((x) => x.thing)).filter((x) => !unticked.has(x));

/** The details of one thing: its files, what it may use, where it sends keys. @param {Thing} thing */
function detailsOf(thing) {
  /** @type {[string, string[] | undefined][]} */
  const rows = [
    [t("accordMoments"), thing.moments],
    [t("accordTools"), thing.tools],
    [t("accordHosts"), thing.hosts],
    [t("accordSecrets"), thing.secrets],
    [t("accordPaths"), thing.paths],
    [t("accordFiles"), thing.files],
  ];
  const shown = rows.filter(([, values]) => values?.length);
  if (!shown.length) return null;
  const more = /** @type {HTMLDetailsElement} */ (el("details", undefined, "more"));
  more.append(el("summary", t("accordDetails")));
  const list = el("dl");
  for (const [label, values] of shown) {
    list.append(el("dt", label));
    for (const value of values ?? []) list.append(el("dd", value));
  }
  more.append(list);
  // What leaves the computer is the point of a source of data: its details are open.
  if (thing.kind === "data") more.open = true;
  return more;
}

/** One thing that waits: its box to tick, what it is, what it says it does. @param {Thing} thing @param {number} index */
function thingItem(thing, index) {
  const item = el("li");
  const id = `thing-${index}`;
  const box = /** @type {HTMLInputElement} */ (el("input"));
  box.type = "checkbox";
  box.id = id;
  box.checked = !unticked.has(thing.thing);
  box.disabled = busy || !state?.keys.registered;
  box.addEventListener("change", () => {
    if (box.checked) unticked.delete(thing.thing);
    else unticked.add(thing.thing);
    drawBar();
  });
  const body = el("div", undefined, "thing-body");
  const label = /** @type {HTMLLabelElement} */ (el("label", t("accordThing", thing.kind, thing.name, thing.count ?? 0)));
  label.htmlFor = id;
  body.append(label, el("p", t("accordWhatItIs", thing.kind), "what"));
  if (thing.kind !== "scripts" && thing.kind !== "watch") body.append(el("p", thing.says ? t("accordSays", thing.says) : t("accordSaysNothing"), "says"));
  const more = detailsOf(thing);
  if (more) body.append(more);
  item.append(box, body);
  return item;
}

/** One cause: said once, then what runs with it. @param {Cause} cause @param {number} from the number of its first thing on the page */
function causeCard(cause, from) {
  const card = el("section", undefined, "cause");
  if (cause.why === "changed") {
    card.append(el("h2", t("accordCauseChanged", cause.files ?? [])));
    if (cause.when) card.append(el("p", t("accordCauseWhen", formatDate(cause.when, FULL_DAY), cause.subject ?? ""), "when"));
    if (cause.uncommitted) card.append(el("p", t("accordCauseUnsaved"), "when"));
    if (cause.lines?.length) {
      const changed = el("details", undefined, "changed");
      changed.append(el("summary", t("accordWhatChanged", cause.removed ?? 0, cause.added ?? 0)));
      const diff = el("div", undefined, "diff");
      for (const line of cause.lines) diff.append(el("span", line, line.startsWith("+") ? "plus" : line.startsWith("-") ? "minus" : ""));
      changed.append(diff);
      /** @type {HTMLDetailsElement} */ (changed).open = cause.lines.length <= 12;
      card.append(changed);
    }
    card.append(el("p", t("accordUses", cause.things.length), "uses"));
  } else if (cause.why === "new") card.append(el("h2", t("accordCauseNew", cause.kind ?? "", cause.things.length)));
  else if (cause.why === "gesture") card.append(el("h2", t("accordCauseGesture", cause.things.length)));
  else card.append(el("h2", t("accordCauseAlone")));
  const list = el("ul", undefined, "things");
  cause.things.forEach((thing, i) => list.append(thingItem(thing, from + i)));
  card.append(list);
  return card;
}

/** The bar at the bottom: the one button, and what the computer will ask. */
function drawBar() {
  const bar = $("#accord-bar");
  const button = /** @type {HTMLButtonElement} */ ($("#allow"));
  const n = ticked().length;
  bar.hidden = !state?.count || !state.keys.registered || Boolean(state.keys.changed) || !atDoor() || (arriving() && !choosing);
  button.disabled = busy || n === 0;
  button.textContent = busy ? t("accordWaiting") : n === 0 ? t("accordAllowNone") : t("accordAllow", n);
}

/** Draws the whole page from what the server said. */
function draw() {
  const causes = $("#causes");
  causes.replaceChildren();
  if (!state) return;
  const keyNotice = $("#key-notice");
  keyNotice.hidden = !state.keys.changed;
  if (state.keys.changed) keyNotice.textContent = t("accordKeyChanged", state.keys.changed.what);
  $("#meta").textContent = !atDoor() ? t("accordWrongAddress") : state.count ? t("accordIntro") : t("accordNone");
  // With nothing left to say yes to, the way back to the brain is the one thing to do here.
  $("#back").classList.toggle("main", !state.count);
  // The gesture is not on yet: offered where the computer can give it, else the way that works here is said.
  const setup = $("#setup");
  const offer = atDoor() && !state.keys.registered && !state.keys.changed;
  setup.hidden = !offer || canGesture === null;
  document.getElementById("setup-meanwhile")?.remove();
  if (offer && canGesture !== null) {
    $("#setup-text").textContent = canGesture ? t("accordSetupText") : t("accordSetupUnavailable");
    const button = /** @type {HTMLButtonElement} */ ($("#setup-button"));
    button.hidden = !canGesture;
    button.disabled = busy;
    // Until the gesture is on, what waits is still said yes to in a conversation.
    if (canGesture && state.count) setup.append(Object.assign(el("p", t("accordWithoutGesture")), { id: "setup-meanwhile" }));
  }
  // A brain that arrives: its first screen, until the person asks to choose.
  const arrive = atDoor() && arriving();
  if (!arrive) choosing = false;
  const first = arrive && !choosing;
  $("#arrival").hidden = !first;
  causes.hidden = first;
  // (The first screen says it itself: the line under the title would say it twice.)
  $("#meta").hidden = first;
  if (first) {
    const yes = state.keys.registered && !state.keys.changed;
    $("#arrival-title").textContent = t("accordArrivalTitle", brought());
    $("#arrival-text").textContent = yes ? t("accordArrivalText") : t("accordArrivalTextNoGesture");
    const all = /** @type {HTMLButtonElement} */ ($("#allow-all"));
    all.hidden = !yes;
    all.disabled = busy;
    all.textContent = busy ? t("accordWaiting") : t("accordAllowAll");
    $("#choose").textContent = yes ? t("accordChoose") : t("accordSeeDetail");
  }
  let n = 0;
  for (const cause of state.causes) {
    causes.append(causeCard(cause, n));
    n += cause.things.length;
  }
  drawBar();
}

/** Reads what waits again, and draws it. */
async function refresh() {
  try {
    state = await get("/api/accord/state");
    // What no longer waits is no longer remembered as unticked.
    const there = new Set((state?.causes ?? []).flatMap((c) => c.things.map((x) => x.thing)));
    for (const thing of unticked) if (!there.has(thing)) unticked.delete(thing);
    draw();
  } catch {
    if (!state) $("#meta").textContent = t("accordUnreachable");
  }
}

/** Whether the person closed the computer's own window, or let it run out. @param {unknown} e */
const cancelled = (e) => e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "AbortError");

/** Turns the gesture on: the computer makes a key of its own, kept behind the person's gesture. */
async function turnOn() {
  if (busy) return;
  let on = false;
  busy = true;
  say("");
  draw();
  try {
    const question = await post("/api/accord/register/begin", {});
    if (!question.ok) throw new Error(String(question.why ?? "refused"));
    const made = /** @type {PublicKeyCredential | null} */ (await navigator.credentials.create({
      publicKey: {
        challenge: fromB64u(question.challenge),
        rp: { id: "localhost", name: "Hypervibe Brain" },
        user: { id: fromB64u(question.user), name: "brain", displayName: "Brain" },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }, { type: "public-key", alg: -8 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
        attestation: "none",
        excludeCredentials: (question.known ?? []).map((/** @type {string} */ id) => ({ type: "public-key", id: fromB64u(id) })),
        timeout: 120_000,
      },
    }));
    const response = /** @type {AuthenticatorAttestationResponse | undefined} */ (made?.response);
    if (!made || !response) throw new Error("no key");
    const answer = await post("/api/accord/register", { id: made.id, publicKey: b64u(response.getPublicKey()), alg: response.getPublicKeyAlgorithm(), clientDataJSON: b64u(response.clientDataJSON), authenticatorData: b64u(response.getAuthenticatorData()) });
    on = Boolean(answer.ok);
    say(on ? t("accordSetupDone") : t("accordFailed"), !on);
  } catch (e) {
    say(cancelled(e) ? t("accordCancelled") : t("accordFailed"), true);
  }
  busy = false;
  await refresh();
  // THE SECOND GESTURE COMES AT ONCE (2026-12-06). From the instant the
  // gesture is on, what was allowed before waits for it, and nothing of the
  // brain runs by itself meanwhile: the person who turned it on and left the
  // page had everything stopped without knowing. What was already allowed
  // (and nothing else: what is new or changed is still read first) is asked
  // right away. Where the browser will not ask twice in a row, the page says
  // that one gesture is left, and that nothing runs until then.
  if (on) {
    const already = (state?.causes ?? []).filter((c) => c.why === "gesture").flatMap((c) => c.things.map((x) => x.thing));
    if (already.length) await allow(false, already);
  }
}

/**
 * Says yes to what is ticked (or to everything, from the first screen of a
 * brain that arrives): one question to the server, one gesture, one answer.
 * @param {boolean} [all]
 * @param {string[]} [only] right after the gesture was turned on: what was already allowed, and nothing else
 */
async function allow(all = false, only) {
  const things = only ?? (all ? everything() : ticked());
  if (busy || !things.length) return;
  busy = true;
  say(only ? t("accordSecondGesture") : "");
  draw();
  try {
    const question = await post("/api/accord/begin", { things });
    if (!question.ok) throw new Error(String(question.why ?? "refused"));
    const given = /** @type {PublicKeyCredential | null} */ (await navigator.credentials.get({
      publicKey: {
        challenge: fromB64u(question.challenge),
        rpId: "localhost",
        allowCredentials: (question.known ?? []).map((/** @type {string} */ id) => ({ type: "public-key", id: fromB64u(id) })),
        userVerification: "required",
        timeout: 120_000,
      },
    }));
    const response = /** @type {AuthenticatorAssertionResponse | undefined} */ (given?.response);
    if (!given || !response) throw new Error("no answer");
    const answer = await post("/api/accord", { id: given.id, clientDataJSON: b64u(response.clientDataJSON), authenticatorData: b64u(response.authenticatorData), signature: b64u(response.signature) });
    if (answer.ok) say(t("accordDone", (answer.approved ?? things).length));
    else say(answer.code === "changed" ? t("accordChangedMeanwhile") : only ? t("accordOneMore") : t("accordFailed"), true);
  } catch (e) {
    say(only ? t("accordOneMore") : cancelled(e) ? t("accordCancelled") : t("accordFailed"), true);
  }
  busy = false;
  await refresh();
}

/**
 * Back to the view of the brain, in the view's own window.
 */
async function back() {
  const button = /** @type {HTMLButtonElement} */ ($("#back"));
  button.disabled = true;
  // THE VIEW'S OWN WINDOW (2026-12-06). The view lives at 127.0.0.1, most
  // often in its installed app; this page is a window of the browser, at
  // localhost. Showing the view HERE put the brain in the wrong window, at the
  // wrong address. The server is asked to open the view the way the person
  // opens it (its app when it is installed), then this window closes.
  let opened = false;
  try {
    opened = Boolean((await post("/api/accord/view", {})).ok);
  } catch {
    opened = false;
  }
  if (opened) {
    window.close();
    // (A window the browser did not let close is still here an instant later: it says the brain is open elsewhere.)
    setTimeout(() => {
      say(t("accordViewOpened"));
      button.disabled = false;
    }, 600);
    return;
  }
  // The view could not be opened for the person: this window goes to it, at its own address.
  location.href = `http://127.0.0.1:${location.port}/`;
}

async function start() {
  await startLanguage({ fresh: true });
  $("#back").addEventListener("click", back);
  $("#setup-button").addEventListener("click", turnOn);
  $("#allow").addEventListener("click", () => allow());
  $("#allow-all").addEventListener("click", () => allow(true));
  $("#choose").addEventListener("click", () => {
    choosing = true;
    draw();
  });
  await refresh();
  try {
    canGesture = atDoor() && Boolean(window.PublicKeyCredential) && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch {
    canGesture = false;
  }
  draw();
  // The page follows what waits: a file that changes while it is open shows here (never in the middle of a gesture).
  setInterval(() => { if (!busy && !document.hidden) refresh(); }, 20_000);
  document.addEventListener("visibilitychange", () => { if (!busy && !document.hidden) refresh(); });
}

start();
