// accord-notice.mjs - The computer says that something waits for the person's accord.
//
// WHY (2026-12-12). What waits for an accord does not run (a guard that
// changed: the version approved before runs meanwhile, hook-guards.mjs, and
// nothing is refused for it). The person only learned it with the live
// view open (its banner reads what waits when the page opens, when it comes
// forward, then every minute while it shows): view closed, they found out when
// a command of their AI was refused. The hub, which beats every minute with or
// without a view, now looks at what waits and asks the system for a notice.
//
// WHEN IT SPEAKS, AND WHEN IT KEEPS QUIET:
//   - ONCE A CAUSE. What was announced is kept (~/.hypervibe-brain/
//     accord-notice.json) and not said again while it still waits. Approved,
//     then changed again: it is new again.
//   - AFTER TWO MINUTES. A program may change a file and put it back within
//     seconds, and the person who changed something on purpose is often
//     already approving it: nothing is said of what waited less than that.
//   - NOT WHILE THE ACCORD PAGE IS OPEN, nor in the ten minutes after it was
//     opened: the person is at it, and the programs that open that page by
//     themselves need no notice on top.
//   - A REMINDER A DAY, AT MOST, for what still waits.
//
// HOW IT SPEAKS, the person's choice (the Settings of the live view, kept in
// the plugin's settings on the computer as "accordNotice"):
//   - "window" (the default): a small window of the brain's own, with two
//     buttons (accord-window.mjs). It does not go through the system's
//     notices, so it shows in "do not disturb" too: a person in that mode
//     otherwise still found out through a refusal.
//   - "system": a notice of the computer (notify.mjs), which the system may
//     keep silent. It is also what is used where the window cannot be shown.
//   - "off" (or false): nothing. The banner of the live view remains.
//
// A CLICK NEVER APPROVES ANYTHING. The window's first button, and on Windows a
// click on the notice, open the accord page by the plugin's own command
// (`live.mjs accord`): the gesture stays on that page. Where a notice opens
// nothing (macOS, Linux), its text says what to do.
//
// The text is short (a notice shows two or three lines), in the brain's
// language, for someone who does not read code. `HVBRAIN_NO_WINDOW` shows
// nothing (the benches).
//
//   node scripts/accord-notice.mjs state              how this computer is told, as one JSON line
//   node scripts/accord-notice.mjs set window|system|off

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { closeWindow, openWindow } from "./accord-window.mjs";
import { HOME, PLUGIN_ROOT, config, hasBrain, isFrench, setUserConfig, userConfig, writeHiddenStarter } from "./lib.mjs";
import { notify } from "./notify.mjs";

const DIR = join(HOME, ".hypervibe-brain");
/** What was announced, and since when each thing waits. */
export const KEPT = join(DIR, "accord-notice.json");
/** When the accord page was last opened or seen open (live.mjs accord, the view's server). */
export const PAGE = join(DIR, "accord-page.json");
/** What a click on the notice opens, where the system can (Windows). */
export const OPENER = join(DIR, "accord-open.vbs");

/** Nothing is said of what waited less than this. */
export const WAIT_MS = 2 * 60_000;
/** A thing first seen at this very look is not in the announcement: it may be gone at the next. */
const SEEN_BEFORE_MS = 30_000;
/** Between two reminders of what still waits. */
export const REMIND_MS = 24 * 3600_000;
/** Quiet for this long after the accord page was opened or seen open. */
export const PAGE_MS = 10 * 60_000;

/** @typedef {{ id: string, kind: "guard" | "skill" | "scripts" | "source" | "judge" | "data" | "watch" | "presence", name: string }} Thing */
/** @typedef {{ things: Record<string, { since: number, said?: number }>, last: number }} Kept */

/**
 * WHAT TO SAY NOW, from what was kept and what waits. No file, no clock, no
 * screen: the whole rule, to be read and tested as it is.
 * @param {Partial<Kept> | null} kept what the look before left
 * @param {string[]} waiting the things that wait now, by their id
 * @param {number} now milliseconds
 * @param {{ pageAt?: number }} [o] `pageAt`: when the accord page was last opened or seen open
 * @returns {{ kept: Kept, say: null | { things: string[], reminder: boolean } }}
 */
export function decide(kept, waiting, now, { pageAt = 0 } = {}) {
  const before = kept?.things && typeof kept.things === "object" ? kept.things : {};
  /** @type {Kept["things"]} */
  const things = {};
  // What no longer waits is forgotten: changed again later, it is new again.
  for (const id of waiting) things[id] = Number.isFinite(before[id]?.since) ? { ...before[id] } : { since: now };
  const next = { things, last: waiting.length ? Number(kept?.last) || 0 : 0 };
  if (!waiting.length) return { kept: next, say: null };
  if (pageAt && now - pageAt >= 0 && now - pageAt < PAGE_MS) return { kept: next, say: null };
  const unsaid = waiting.filter((id) => !things[id].said);
  if (unsaid.some((id) => now - things[id].since >= WAIT_MS)) {
    // One notice for what arrived together: everything not yet said that was already there at the look before.
    const say = unsaid.filter((id) => now - things[id].since >= SEEN_BEFORE_MS);
    for (const id of say) things[id].said = now;
    next.last = now;
    return { kept: next, say: { things: say, reminder: false } };
  }
  if (!unsaid.length && next.last && now - next.last >= REMIND_MS) {
    next.last = now;
    return { kept: next, say: { things: [...waiting], reminder: true } };
  }
  return { kept: next, say: null };
}

/** A name as a notice may show it: one line, no control character, not too long. @param {unknown} name */
const shown = (name) => String(name ?? "").replace(/[\x00-\x1f\x7f-\x9f]+/g, " ").trim().slice(0, 60);

const WORDS = {
  fr: {
    title: "Ton brain attend ton accord",
    reminder: "Rappel : ",
    one: {
      guard: (n) => `Le garde-fou ${n} attend ton accord : d’ici là, sa nouvelle version ne tourne pas.`,
      skill: (n) => `La skill ${n} attend ton accord.`,
      scripts: () => "Les programmes de ton brain ont changé et attendent ton accord.",
      source: (n) => `La source ${n} attend ton accord : d’ici là, elle ne tourne pas.`,
      judge: (n) => `Le juge ${n} attend ton accord : d’ici là, il ne lit rien.`,
      data: (n) => `L’accès aux données ${n} attend ton accord.`,
      watch: (n) => `Le dossier surveillé ${n} attend ton accord.`,
      presence: () => "La clé qui prouve que c’est toi a changé sur cet ordinateur.",
    },
    several: (n) => `${n} éléments attendent ton accord : d’ici là, ils ne tournent pas.`,
    click: "Clique ici pour voir et autoriser.",
    open: "Ouvre ton brain pour voir et autoriser.",
    yes: "Voir et autoriser",
    later: "Plus tard",
  },
  en: {
    title: "Your brain waits for your accord",
    reminder: "Reminder: ",
    one: {
      guard: (n) => `The guard ${n} waits for your accord: until then, its new version does not run.`,
      skill: (n) => `The skill ${n} waits for your accord.`,
      scripts: () => "The programs of your brain changed and wait for your accord.",
      source: (n) => `The source ${n} waits for your accord: until then, it does not run.`,
      judge: (n) => `The judge ${n} waits for your accord: until then, it reads nothing.`,
      data: (n) => `The access to the data of ${n} waits for your accord.`,
      watch: (n) => `The watched folder ${n} waits for your accord.`,
      presence: () => "The key that proves it is you changed on this computer.",
    },
    several: (n) => `${n} things wait for your accord: until then, they do not run.`,
    click: "Click here to see and allow.",
    open: "Open your brain to see and allow.",
    yes: "See and allow",
    later: "Later",
  },
};

/**
 * The words of a notice.
 * @param {"fr" | "en"} lang
 * @param {Thing[]} things what the notice is about
 * @param {{ reminder?: boolean, click?: boolean, buttons?: boolean }} [o] `click`: the notice opens the accord page when clicked; `buttons`: the words go in the brain's own window, whose buttons say what to do
 * @returns {{ title: string, text: string, yes: string, later: string }}
 */
export function words(lang, things, { reminder = false, click = false, buttons = false } = {}) {
  const w = WORDS[lang === "fr" ? "fr" : "en"];
  const what = things.length === 1 ? (w.one[things[0].kind] ?? w.one.skill)(shown(things[0].name)) : w.several(things.length);
  return { title: w.title, text: `${reminder ? w.reminder : ""}${what}${buttons ? "" : ` ${click ? w.click : w.open}`}`, yes: w.yes, later: w.later };
}

/** How this computer is told that something waits: the person's choice, the brain's own window when they made none. @param {any} [cfg] the plugin's settings @returns {"window" | "system" | "off"} */
export const channelOf = (cfg = userConfig()) => (cfg?.accordNotice === false || cfg?.accordNotice === "off" ? "off" : cfg?.accordNotice === "system" ? "system" : "window");

/**
 * What waits for the person's accord on this computer, as the plugin itself
 * reads it (trust.mjs), each thing with a name a notice can show.
 * @returns {Promise<Thing[]>}
 */
export async function waitingNow() {
  const { pending } = await import("./trust.mjs");
  const p = await pending();
  /** @type {Thing[]} */
  const out = [];
  for (const g of p.guards ?? []) out.push({ id: `guard:${g.file}`, kind: "guard", name: String(g.file).replace(/\.[cm]?js$/, "") });
  for (const s of p.skills ?? []) out.push({ id: `skill:${s.folder}`, kind: "skill", name: s.name ?? s.folder });
  if ((p.scripts ?? []).length) out.push({ id: "scripts", kind: "scripts", name: "" });
  for (const s of p.sources ?? []) out.push({ id: `source:${s.name}`, kind: s.kind === "judge" ? "judge" : "source", name: s.name });
  for (const d of p.data ?? []) out.push({ id: `data:${d.scheme}`, kind: "data", name: d.tool ?? d.scheme });
  for (const f of p.watch ?? []) out.push({ id: `watch:${f}`, kind: "watch", name: basename(String(f)) });
  if (p.presence?.changed) out.push({ id: "presence", kind: "presence", name: "" });
  return out;
}

/** @param {string} file @returns {any} what a JSON file holds, or null */
const readJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
};

/** Notes that the accord page was opened or is open, for the notices to keep quiet (see the top). @param {string} [file] */
export function notePage(file = PAGE) {
  try {
    mkdirSync(DIR, { recursive: true });
    writeFileSync(file, `${JSON.stringify({ at: new Date().toISOString() })}\n`, "utf8");
  } catch {
    // a note that could not be written only costs a notice too many
  }
}

/**
 * The file a click on the notice opens (Windows): it runs the plugin's own
 * command that opens the accord page, with no window of its own. Written at
 * each notice, from the copy of the plugin that runs: an update may move it.
 * @returns {string | undefined} the file, or undefined where a notice opens nothing
 */
function opener() {
  if (process.platform !== "win32") return undefined;
  try {
    mkdirSync(DIR, { recursive: true });
    const quoted = (s) => `""${String(s).replaceAll('"', "")}""`;
    writeHiddenStarter(OPENER, `' Written by Hypervibe Brain (scripts/accord-notice.mjs): opens the page where the person gives their accord.\r\nCreateObject("WScript.Shell").Run "${quoted(process.execPath)} ${quoted(join(PLUGIN_ROOT, "scripts", "live.mjs"))} accord", 0, False\r\n`);
    return OPENER;
  } catch {
    return undefined;
  }
}

/**
 * ONE LOOK: reads what waits, decides, and asks the system for a notice when
 * there is something to say. Called by the hub between two beats.
 * @param {{ now?: number, read?: () => Promise<Thing[]>, say?: typeof notify, window?: typeof openWindow, close?: typeof closeWindow, channel?: "window" | "system" | "off", lang?: "fr" | "en", kept?: string, page?: string, open?: () => string | undefined }} [o] everything it reads and does can be replaced (the tests show nothing)
 * @returns {Promise<{ said: boolean, waiting: number, why?: string, by?: "window" | "system", things?: string[], reminder?: boolean, title?: string, text?: string }>}
 */
export async function watchAccord({ now = Date.now(), read = waitingNow, say = notify, window = openWindow, close = closeWindow, channel = channelOf(), lang, kept = KEPT, page = PAGE, open = opener } = {}) {
  if (!hasBrain()) return { said: false, waiting: 0, why: "no brain" };
  if (channel === "off") return { said: false, waiting: 0, why: "turned off" };
  const things = await read();
  // Nothing waits any more (the person gave their accord): a window still open has nothing left to say.
  if (!things.length) close();
  const before = readJson(kept);
  const pageAt = Date.parse(readJson(page)?.at ?? "") || 0;
  const d = decide(before, things.map((t) => t.id), now, { pageAt });
  // Kept BEFORE anything is shown: a notice that fails is not said again every minute.
  const text = `${JSON.stringify(d.kept)}\n`;
  if (text !== `${JSON.stringify(before)}\n`) {
    mkdirSync(DIR, { recursive: true });
    writeFileSync(kept, text, "utf8");
  }
  if (!d.say) return { said: false, waiting: things.length };
  const about = d.say.reminder ? things : things.filter((t) => d.say.things.includes(t.id));
  const speaks = lang ?? (isFrench(config()) ? "fr" : "en");
  const told = { said: true, waiting: things.length, things: d.say.things, reminder: d.say.reminder };
  if (channel === "window") {
    const w = words(speaks, about, { reminder: d.say.reminder, buttons: true });
    if (window(w)) return { ...told, by: "window", title: w.title, text: w.text };
    // (This computer cannot show the window: the system's notice says it.)
  }
  const file = open();
  const w = words(speaks, about, { reminder: d.say.reminder, click: Boolean(file) });
  say(w.title, w.text, file ? { open: file } : {});
  return { ...told, by: "system", title: w.title, text: w.text };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === String(process.argv[1]).toLowerCase();
if (isMain) {
  const [command, to] = process.argv.slice(2);
  if (command === "state") console.log(JSON.stringify({ ok: true, channel: channelOf() }));
  else if (command === "set" && ["window", "system", "off"].includes(to)) {
    setUserConfig({ accordNotice: to });
    // Turned off, or handed to the system: a window still open is closed.
    if (to !== "window") closeWindow();
    console.log(JSON.stringify({ ok: true, channel: channelOf() }));
  } else {
    console.log(JSON.stringify({ ok: false, error: "usage: accord-notice.mjs state | set window|system|off" }));
    process.exitCode = 1;
  }
}
