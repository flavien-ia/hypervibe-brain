#!/usr/bin/env node
// presence.mjs - The person's own gesture: the door where an accord is given on
// a computer that can ask for it (2026-12-06).
//
// WHY. An approval of the brain was a line in a file of the person's account
// (~/.hypervibe-brain/config.json), kept away from the AI by a lock of the
// plugin. Whatever ran under the account could write that line, and the lock
// is a hook: on 2026-12-06 it was found not loaded in a session. The person
// asked for an accord no program can give in their place, and for nothing
// heavier than what they already do to open their computer.
//
// THE GESTURE. The computer itself keeps a key it uses only after the person's
// own gesture (Windows Hello, Touch ID, the computer's code: WebAuthn, with the
// person verified). Its public half is registered here, once
// (~/.hypervibe-brain/presence.json). From then on:
//   - what waits is asked as a LOT (trust.mjs, lotOf): each thing by its key
//     and the print of what would be approved;
//   - the gesture signs a challenge made of that lot and of a number drawn for
//     the question (hook-guard.mjs, accordChallenge);
//   - the signature is kept with the lot in the settings ("accords") and each
//     approval names its accord (trust.mjs, approve);
//   - whatever asks whether a thing is approved checks the signature again
//     (hook-guard.mjs, accordProblem): the launcher of the guards before each
//     run, trust.mjs for a source, a skill, a data entry, a watched folder.
// Nothing of this relies on a hook being loaded in a session.
//
// THE DOOR. This file is the door's own side: it gives a challenge, and takes
// back what the browser hands over after the gesture. The page that carries
// both lives in the live view (live/server.mjs), at http://localhost:<port>:
// WebAuthn knows a name, not the address 127.0.0.1. The challenges live in the
// memory of the program that gave them, two minutes, and serve once: an answer
// kept from an earlier gesture, or made up, opens nothing.
//
// WHAT IT CHECKS, each time: the kind of answer, the challenge, the page (this
// computer's own, port included), the site, the person present AND verified,
// the signature by a key registered here; and, before anything is approved,
// that what the person was shown is still what is there.
//
// A SECOND KEY (another reader, a new code) is registered with the gesture of
// a key already there. A person who lost every key takes them away from their
// own keyboard (`reset`), which a program cannot do for them; approvals then
// stand as on any computer without a key, until a key is registered again.
//
// WHAT IT DOES NOT STOP, AND SAYS INSTEAD. The key is a file of the account:
// a program written on purpose could put its own key there and sign every
// approval again, or show the person a page of its own. No administrator
// right and no key to plug in were wanted (the person's decision), so this is
// not walled: it is SAID. The settings remember which keys the door itself
// registered; a key file that no longer matches ("replaced"), or that is gone
// ("gone"), is told first by everything that says what waits, and a key file
// gone or unreadable closes rather than opens.
//
//   node scripts/presence.mjs state     the keys registered here, and whether anything is odd
//   node scripts/presence.mjs reset     takes every key away (the person's own gesture, at their keyboard)

import { createPublicKey, randomBytes } from "node:crypto";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { PRESENCE_SITE, accordChallenge, checkSigned, presenceOf, recordPrint } from "./hook-guard.mjs";
import { logEvent } from "./journal.mjs";
import { HOME, PLUGIN_ROOT, setUserConfig, userConfig, writeFileAtomic } from "./lib.mjs";

const DIR = () => join(HOME, ".hypervibe-brain");
export const KEYS_FILE = () => join(DIR(), "presence.json");
const fwd = (p) => String(p).replaceAll("\\", "/");
const LOCAL_PAGE = /^http:\/\/localhost:\d{1,5}$/;
const MINUTES = 2;
/** The kinds of key a browser may hand over: ES256, RS256, EdDSA. */
const ALGS = new Set([-7, -257, -8]);

/** @type {Map<string, any>} the challenges given by THIS program, each serving once */
const challenges = new Map();
function give(entry) {
  const now = Date.now();
  for (const [c, e] of challenges) if (e.until < now) challenges.delete(c);
  // (Never more than a few at once: a page asks one question at a time.)
  while (challenges.size >= 32) challenges.delete(challenges.keys().next().value);
  const challenge = entry.challenge ?? randomBytes(32).toString("base64url");
  challenges.set(challenge, { ...entry, until: now + MINUTES * 60_000 });
  return challenge;
}
/** Takes a challenge back: it serves once, whatever comes of it. */
function take(response, kind) {
  let challenge = "";
  try {
    challenge = String(JSON.parse(Buffer.from(String(response?.clientDataJSON ?? ""), "base64url").toString("utf8"))?.challenge ?? "");
  } catch {
    return { why: "the answer cannot be read" };
  }
  const entry = challenges.get(challenge);
  challenges.delete(challenge);
  if (!entry || entry.kind !== kind) return { why: "this answer is for no question this door asked (or its question already served)" };
  if (entry.until < Date.now()) return { why: "the question is too old: ask again" };
  return { entry, challenge };
}

const here = () => presenceOf(DIR(), userConfig());

/**
 * The keys of presence of this computer: whether one is registered, whether
 * the gesture is asked, and whether the key file is still what the door wrote.
 */
export function presenceState() {
  const p = here();
  const ids = p.keys.map((k) => String(k.id));
  let changed = null;
  if (p.unreadable) changed = { what: "unreadable" };
  else if (p.witnessed.length && !ids.length) changed = { what: "gone" };
  else if (ids.length !== p.witnessed.length || ids.some((id) => !p.witnessed.includes(id))) changed = { what: "replaced" };
  return { ok: true, registered: ids.length > 0, required: p.required, keys: p.keys.map((k) => ({ id: String(k.id), alg: k.alg ?? null, at: k.at ?? null })), ...(changed ? { changed } : {}) };
}

/** Keeps the launcher beside the settings equal to the plugin's own: it is the one that checks the gesture before a guard runs. */
function refreshLauncher() {
  try {
    const kept = join(DIR(), "guard.mjs");
    if (!existsSync(kept)) return;
    const own = readFileSync(join(PLUGIN_ROOT, "scripts", "hook-guard.mjs"), "utf8");
    if (readFileSync(kept, "utf8") !== own) writeFileAtomic(kept, own);
  } catch {
    // executive.mjs puts it right at its next reading of the floor
  }
}

/** The question a registration answers. */
export function beginRegistration() {
  const p = here();
  if (p.unreadable) return { ok: false, why: "this computer's keys of presence cannot be read: the person takes them away from their own keyboard (presence.mjs reset), then registers again" };
  if (!p.keys.length && p.witnessed.length) return { ok: false, why: "a key of presence was registered on this computer and is gone: the person takes what is left away from their own keyboard (presence.mjs reset), then registers again" };
  const challenge = give({ kind: "register" });
  return { ok: true, challenge, site: PRESENCE_SITE, user: randomBytes(16).toString("base64url"), known: p.keys.map((k) => String(k.id)), proof: p.keys.length > 0 };
}

/**
 * Registers the key a browser hands over after the person's gesture.
 * @param {{ id?: string, publicKey?: string, alg?: number, clientDataJSON?: string, authenticatorData?: string, proof?: any }} response
 * @param {{ origin: string }} at the door's own address (http://localhost:<port>)
 */
export function finishRegistration(response, { origin }) {
  const no = (why) => ({ ok: false, why });
  if (!LOCAL_PAGE.test(String(origin))) return no("this door is not the brain's own page on this computer");
  const taken = take(response, "register");
  if (!taken.entry) return no(taken.why);
  const p = here();
  if (p.unreadable) return no("this computer's keys of presence cannot be read");
  const id = String(response?.id ?? "");
  const key = { id, alg: Number(response?.alg), spki: String(response?.publicKey ?? "") };
  if (!/^[\w-]{8,1024}$/.test(id) || !ALGS.has(key.alg) || !/^[\w-]{40,4096}$/.test(key.spki)) return no("the key handed over is not one this door knows how to read");
  try {
    createPublicKey({ key: Buffer.from(key.spki, "base64url"), format: "der", type: "spki" });
  } catch {
    return no("the key handed over is not one this door knows how to read");
  }
  // A registration signs nothing with the new key: what is checked is where it was made, and that the person was verified.
  const made = checkSigned({ key, clientDataJSON: String(response?.clientDataJSON ?? ""), authenticatorData: String(response?.authenticatorData ?? ""), signature: "AA", type: "webauthn.create", challenge: taken.challenge, origin });
  if (made && !/signature/.test(made)) return no(made);
  if (p.keys.some((k) => String(k.id) === id)) return no("this key is already registered here");
  if (p.keys.length) {
    // A second key comes with the gesture of one already there, over the same question.
    const proof = response?.proof;
    const known = p.keys.find((k) => String(k.id) === String(proof?.id ?? ""));
    const why = checkSigned({ key: known, clientDataJSON: String(proof?.clientDataJSON ?? ""), authenticatorData: String(proof?.authenticatorData ?? ""), signature: String(proof?.signature ?? ""), type: "webauthn.get", challenge: taken.challenge, origin });
    if (!known || why) return no(`another key is registered with the gesture of a key already here, and this one came without it (${why ?? "no such key"})`);
  }
  const keys = [...p.keys, { ...key, at: new Date().toISOString(), origin }];
  // The settings first (what the door registered), then the keys: a stop between the two closes, it does not open.
  setUserConfig({ presence: { ids: keys.map((k) => String(k.id)), at: new Date().toISOString() } });
  writeFileAtomic(KEYS_FILE(), `${JSON.stringify({ keys }, null, 2)}\n`);
  refreshLauncher();
  logEvent({ act: "signal", who: "person", what: "presence-key", how: p.keys.length ? "added" : "registered", key: id.slice(0, 12), keys: keys.length });
  return { ok: true, keys: keys.length };
}

/**
 * The question an accord answers: the lot (what waits now, or the things
 * named among what waits), and the challenge the gesture signs.
 * @param {string[]} [things] "kind:name" each; without, everything that waits
 */
export async function beginAccord(things) {
  const p = here();
  if (!p.keys.length || p.unreadable) return { ok: false, why: "no key of presence is registered on this computer" };
  const { lotOf } = await import("./trust.mjs");
  const lot = await lotOf(things);
  if (!lot.ok) return { ok: false, why: lot.why };
  const nonce = randomBytes(16).toString("base64url");
  const items = lot.list.map(([kind, name, record]) => [lot.keyOf(kind, name), recordPrint(record)]);
  const challenge = give({ kind: "accord", challenge: accordChallenge(nonce, items), nonce, items, things: lot.things });
  return { ok: true, challenge, site: PRESENCE_SITE, known: p.keys.map((k) => String(k.id)), things: lot.things };
}

/**
 * Takes the gesture's answer to an accord: checked, then everything of the lot
 * is approved at once, or nothing is.
 * @param {{ id?: string, clientDataJSON?: string, authenticatorData?: string, signature?: string }} response
 * @param {{ origin: string }} at the door's own address (http://localhost:<port>)
 */
export async function finishAccord(response, { origin }) {
  const no = (why) => ({ ok: false, why });
  if (!LOCAL_PAGE.test(String(origin))) return no("this door is not the brain's own page on this computer");
  const taken = take(response, "accord");
  if (!taken.entry) return no(taken.why);
  const { entry } = taken;
  const p = here();
  if (p.unreadable) return no("this computer's keys of presence cannot be read");
  const key = p.keys.find((k) => String(k.id) === String(response?.id ?? ""));
  if (!key) return no("the answer bears no signature of a key of this computer");
  const why = checkSigned({ key, clientDataJSON: String(response?.clientDataJSON ?? ""), authenticatorData: String(response?.authenticatorData ?? ""), signature: String(response?.signature ?? ""), type: "webauthn.get", challenge: taken.challenge, origin });
  if (why) return no(why);
  // WHAT THE PERSON WAS SHOWN IS STILL WHAT IS THERE: read again, to the print.
  const { lotOf, approve } = await import("./trust.mjs");
  const lot = await lotOf(entry.things);
  const now = lot.ok ? lot.list.map(([kind, name, record]) => [lot.keyOf(kind, name), recordPrint(record)]) : [];
  if (!lot.ok || accordChallenge(entry.nonce, now) !== taken.challenge) return { ok: false, code: "changed", why: "what was shown changed since the question: nothing was approved. Ask again, and read what changed" };
  const id = randomBytes(9).toString("base64url");
  approve(lot.list, "person", { id, accord: { at: new Date().toISOString(), keyId: String(key.id), nonce: entry.nonce, items: entry.items, origin, clientDataJSON: String(response.clientDataJSON), authenticatorData: String(response.authenticatorData), signature: String(response.signature) } });
  // The floor's own things are put in place once approved (a guard wired, a skill linked).
  let placed;
  if (lot.list.some(([kind]) => ["guard", "skill", "scripts"].includes(kind))) {
    try {
      placed = (await import("./executive.mjs")).place();
    } catch (e) {
      placed = { ok: false, error: String(e?.message ?? e).slice(0, 200) };
    }
  }
  return { ok: true, approved: entry.things, ...(placed && placed.ok === false ? { placing: placed.error ?? placed.left } : {}) };
}

/** Takes every key away: approvals then stand as on a computer without a key. The person's own gesture, at their keyboard. */
export function resetPresence() {
  const had = here();
  rmSync(KEYS_FILE(), { force: true });
  setUserConfig({ presence: { ids: [], resetAt: new Date().toISOString() } });
  logEvent({ act: "signal", who: "person", what: "presence-key", how: "reset", keys: 0, had: had.keys.length });
  return { ok: true, removed: had.keys.length, file: fwd(KEYS_FILE()) };
}

const isMain = process.argv[1] && process.argv[1].replaceAll("\\", "/").endsWith("/scripts/presence.mjs");
if (isMain) {
  const command = process.argv[2] ?? "state";
  let result;
  try {
    if (command === "state") result = presenceState();
    else if (command === "reset") {
      const { WORD_NOT_TYPED, keyboardWord, personAsks } = await import("./trust.mjs");
      result = personAsks()
        ? (await keyboardWord())
          ? resetPresence()
          : WORD_NOT_TYPED()
        : { ok: false, error: "taking the keys of presence away is the person's own gesture, never run for them: it would let approvals stand without their gesture again. They run the line below in a terminal of their own", byHand: `node "${fwd(join(PLUGIN_ROOT, "scripts", "presence.mjs"))}" reset` };
    } else result = { ok: false, error: `unknown command "${String(command).slice(0, 40)}" (state, reset)` };
  } catch (e) {
    result = { ok: false, error: String(e?.message ?? e).slice(0, 300) };
  }
  console.log(JSON.stringify(result));
  process.exit(result.ok ? 0 : 1);
}
