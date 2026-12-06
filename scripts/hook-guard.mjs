#!/usr/bin/env node
// hook-guard.mjs - Runs a guard of the brain's executive floor, once it has
// checked that the guard is still the one the person approved on this computer.
//
//   node hook-guard.mjs <brain>/executive/guards/<file>
//
// WHY (2026-11-27, security audit). The platform's settings ran each guard
// straight from the brain's folder: a guard that arrived by a pull, or that
// was changed by one, was code run at the next action, with nobody asked. The
// settings now run this program, which runs the guard only when its files are
// to the byte those the person approved (executive.mjs trust, kept in
// ~/.hypervibe-brain/config.json, never in the brain). A guard that changed,
// or that was never approved here, is NOT run, and what it guards is refused
// meanwhile (a PreToolUse answer "deny"): a guard that may have been rewritten
// must not decide, and an action it would have stopped must not pass.
//
// IT IS COPIED BESIDE THE SETTINGS. executive.mjs copies this file to
// ~/.hypervibe-brain/guard.mjs and the platform's settings run that copy: an
// update of the plugin can move the plugin's folder, and a hook that points
// at a folder that is gone does not run at all (the platform then lets the
// action through). So this file imports nothing of the plugin: only Node.
//
// ONE START OF NODE. A guard written as a module (.mjs) is loaded in this
// very process, which then is the guard: it reads the hook's input and answers
// as if it had been started alone. Any other guard is started as a program of
// its own, the input and the output handed over as they are.

import { spawnSync } from "node:child_process";
import { createHash, createPublicKey, verify } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const fwd = (p) => String(p).replaceAll("\\", "/");
const CASELESS = process.platform === "win32" || process.platform === "darwin";
/** Two spellings of one key of the approvals (a brain's folder, then what is approved). */
const sameKey = (a, b) => (CASELESS ? a.toLowerCase() === b.toLowerCase() : a === b);

/**
 * The fingerprint of a set of files: each one's path (as given, relative to
 * `root`) and its content, line endings aside (git on Windows checks a file
 * out with other line endings than on a Mac). A file that cannot be read
 * counts as missing, and the fingerprint says so: it never equals one taken
 * when the file was there.
 * @param {string} root @param {string[]} rels
 */
export function printFiles(root, rels) {
  const h = createHash("sha256");
  for (const rel of [...rels].map(fwd).sort()) {
    let content = "missing";
    try {
      content = createHash("sha256").update(readFileSync(join(root, rel), "utf8").replace(/\r\n/g, "\n")).digest("hex");
    } catch {
      content = "missing";
    }
    h.update(`${rel}\n${content}\n`);
  }
  return h.digest("hex");
}

/** The approval of one thing in this computer's settings, or null. @param {any} settings @param {string} key */
export function approvalOf(settings, key) {
  const all = settings?.trusted;
  if (!all || typeof all !== "object") return null;
  if (all[key]) return all[key];
  const found = Object.keys(all).find((k) => sameKey(k, key));
  return found ? all[found] : null;
}

// ------------------------------------------------------------ the gesture
//
// AN ACCORD NO PROGRAM CAN GIVE IN THE PERSON'S PLACE (2026-12-06). The
// approvals are a file of the person's account: whatever runs under that
// account could write one, and on 2026-12-06 the lock that kept the AI away
// from that file was found not loaded in a session. Once the computer holds a
// KEY OF PRESENCE (presence.json beside the settings: the public half of a key
// the computer itself keeps, and uses only after the person's own gesture, a
// fingerprint, a face or its code, through WebAuthn), an approval stands only
// with that gesture's signature over exactly what was approved:
//   - what is signed is a LOT: each thing by its key and the print of its
//     approval (recordPrint), under a number drawn for that one question;
//   - the signature is kept with the lot (the settings' "accords"), and each
//     approval names its accord;
//   - it is CHECKED AGAIN EACH TIME the thing is about to run (here for a
//     guard, trust.mjs for the rest): nothing relies on a hook being loaded.
// A computer without such a key goes on as before. Keys that cannot be read,
// or that the settings say were registered and are gone, close: nothing
// stands until the person comes back to it. What this does not stop, and the
// plugin says instead (presence.mjs): a program written to deceive, that
// replaces the key by its own and signs everything again.
// Only Node here: this file runs alone, beside the settings.

/** A value written the same way whatever the order of its keys. */
const canonical = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const digest = (b) => createHash("sha256").update(b).digest();
/** The site the keys of presence belong to: the brain's own page on this computer. */
export const PRESENCE_SITE = "localhost";
const LOCAL_PAGE = /^http:\/\/localhost:\d{1,5}$/;

/** What of an approval the gesture signs: its fingerprint, its files, its wiring, its folders. Not when, nor how. @param {any} record */
export function recordPrint(record) {
  /** @type {Record<string, any>} */
  const kept = {};
  for (const k of ["hash", "files", "wiring", "folders"]) if (record?.[k] !== undefined) kept[k] = record[k];
  return digest(canonical(kept)).toString("hex");
}
/** The print of a lot: each thing's key and the print of its approval, in one order. @param {[string, string][]} items */
export const lotPrint = (items) => digest(canonical((Array.isArray(items) ? items : []).map((i) => [String(i?.[0]), String(i?.[1])]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1)))).toString("hex");
/** What the gesture is asked to sign for a lot, under the number drawn for the question. @param {string} nonce @param {[string, string][]} items */
export const accordChallenge = (nonce, items) => digest(`${String(nonce)}\n${lotPrint(items)}`).toString("base64url");

/**
 * The keys of presence of this computer, and whether the gesture is asked.
 * @param {string} dir the plugin's folder on this computer @param {any} settings
 * @returns {{ keys: { id: string, alg: number, spki: string, at?: string }[], unreadable: boolean, witnessed: string[], required: boolean }}
 */
export function presenceOf(dir, settings) {
  /** @type {any[]} */
  let keys = [];
  let unreadable = false;
  try {
    const raw = readFileSync(join(dir, "presence.json"), "utf8");
    const o = JSON.parse(raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw);
    if (Array.isArray(o?.keys) && o.keys.every((k) => k && typeof k.id === "string" && typeof k.spki === "string")) keys = o.keys;
    else unreadable = true;
  } catch (e) {
    if (/** @type {any} */ (e)?.code !== "ENOENT") unreadable = true;
  }
  // What the settings remember of the keys registered here: a key file taken away does not open anything.
  const witnessed = Array.isArray(settings?.presence?.ids) ? settings.presence.ids.map(String) : [];
  return { keys, unreadable, witnessed, required: keys.length > 0 || unreadable || witnessed.length > 0 };
}

/**
 * Checks what an authenticator signed: the kind of answer, the challenge, the
 * page it was given on, the site it is for, the person present AND verified,
 * and the signature. Null when all holds, else why not.
 * @param {{ key: any, clientDataJSON: string, authenticatorData: string, signature: string, type: string, challenge: string, origin?: string }} o
 */
export function checkSigned({ key, clientDataJSON, authenticatorData, signature, type, challenge, origin }) {
  let clientData;
  const text = Buffer.from(String(clientDataJSON ?? ""), "base64url");
  const auth = Buffer.from(String(authenticatorData ?? ""), "base64url");
  const sig = Buffer.from(String(signature ?? ""), "base64url");
  try {
    clientData = JSON.parse(text.toString("utf8"));
  } catch {
    return "the answer cannot be read";
  }
  if (!clientData || typeof clientData !== "object") return "the answer cannot be read";
  if (clientData.type !== type) return "the answer is not of the kind asked for";
  if (typeof challenge !== "string" || !challenge || clientData.challenge !== challenge) return "the answer is not for this question";
  if (typeof clientData.origin !== "string" || !LOCAL_PAGE.test(clientData.origin) || (origin !== undefined && clientData.origin !== origin)) return "the answer was not given on this computer's own page of the brain";
  if (clientData.crossOrigin === true) return "the answer was given from inside another page";
  if (auth.length < 37 || !auth.subarray(0, 32).equals(digest(PRESENCE_SITE))) return "the answer is for another site";
  if (!(auth[32] & 0x01)) return "nobody was present";
  if (!(auth[32] & 0x04)) return "the person was not verified (no fingerprint, no face, no code)";
  if (!key || !sig.length) return "the answer bears no signature of a key of this computer";
  try {
    const pub = createPublicKey({ key: Buffer.from(String(key.spki), "base64url"), format: "der", type: "spki" });
    const signed = Buffer.concat([auth, digest(text)]);
    // ES256 and RS256 sign a SHA-256 of it; an Ed25519 key signs it as it is.
    if (!verify(pub.asymmetricKeyType === "ed25519" ? null : "sha256", signed, pub, sig)) return "the signature is not this computer's key's";
  } catch {
    return "the signature cannot be checked";
  }
  return null;
}

/** @type {Map<string, string | null>} what was already checked in this run */
const checked = new Map();
/**
 * Why an approval does not stand on a computer that asks for the gesture, or
 * null when it stands (or when no gesture is asked here).
 * @param {any} settings @param {ReturnType<typeof presenceOf>} presence @param {string} key @param {any} record
 */
export function accordProblem(settings, presence, key, record) {
  if (!presence.required) return null;
  if (presence.unreadable) return "this computer's keys of presence cannot be read";
  if (!presence.keys.length) return "the key of presence registered on this computer is gone";
  const id = typeof record?.accord === "string" ? record.accord : "";
  const accord = id && settings?.accords && typeof settings.accords === "object" ? settings.accords[id] : null;
  if (!accord || !Array.isArray(accord.items)) return "it was approved without this computer's own gesture";
  const print = recordPrint(record);
  if (!accord.items.some((i) => Array.isArray(i) && sameKey(String(i[0]), key) && i[1] === print)) return "the gesture it names was given for something else";
  const memo = `${id}\n${accord.keyId}\n${accord.signature}\n${accord.clientDataJSON}\n${accord.authenticatorData}\n${accord.nonce}\n${lotPrint(accord.items)}\n${presence.keys.map((k) => `${k.id}:${k.spki}`).join()}`;
  if (!checked.has(memo)) {
    checked.set(memo, checkSigned({ key: presence.keys.find((k) => k.id === accord.keyId), clientDataJSON: accord.clientDataJSON, authenticatorData: accord.authenticatorData, signature: accord.signature, type: "webauthn.get", challenge: accordChallenge(accord.nonce, accord.items) }));
  }
  return checked.get(memo) ?? null;
}

/** The answer of a hook that refuses, for the moment it runs at. @param {string} reason */
function refuse(reason) {
  let event = "";
  let tool = false;
  try {
    const input = JSON.parse(readFileSync(0, "utf8") || "{}");
    event = String(input?.hook_event_name ?? "");
    tool = typeof input?.tool_name === "string";
  } catch {
    event = "";
  }
  // Before an action: the action is refused. At any other moment (the end of
  // an answer, the start of a session) there is nothing to refuse: it is said.
  if (event === "PreToolUse" || (!event && tool)) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason } }));
  else process.stdout.write(JSON.stringify({ systemMessage: reason }));
  process.exit(0);
}

/** Runs the guard named on the command line, or refuses. */
async function main() {
  const here = dirname(fileURLToPath(import.meta.url));
  // Beside the settings (its copy), the settings are its neighbours; run from
  // the plugin (a test), they are those of the home folder.
  const dir = basename(here) === ".hypervibe-brain" ? here : join(process.env.HVBRAIN_HOME || homedir(), ".hypervibe-brain");
  const guard = resolve(String(process.argv[2] ?? ""));
  const m = /^(.*)\/executive\/guards\/([\w.-]+\.m?js)$/.exec(fwd(guard));
  let settings = {};
  try {
    const raw = readFileSync(join(dir, "config.json"), "utf8");
    settings = JSON.parse(raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw) ?? {};
  } catch {
    settings = {};
  }
  const how = settings.pluginRoot ? `node "${fwd(join(String(settings.pluginRoot), "scripts", "trust.mjs"))}" guide` : "/brain:executive";
  const ask = `Tell the person, in their words: they read what the guard does and approve it themselves, in a terminal of their own (${how}). Do not look for another way to do what was refused.`;
  if (!m) refuse(`Refused: "${fwd(String(process.argv[2] ?? ""))}" is not a guard of a brain's executive floor (executive/guards/<file>.mjs), so nothing was run. ${ask}`);
  const [, root, file] = /** @type {RegExpExecArray} */ (m);
  const record = approvalOf(settings, `${root}::guard::${file}`);
  const files = Array.isArray(record?.files) && record.files.length ? record.files.map(String) : null;
  // A guard that is no longer where the settings look for it (the brain was
  // moved, its disk is not there): nothing can be checked, so nothing passes.
  if (!existsSync(guard)) {
    const place = settings.pluginRoot ? `node "${fwd(join(String(settings.pluginRoot), "scripts", "executive.mjs"))}" place` : "/brain:executive";
    refuse(`Refused: the guard ${file} is no longer where the settings look for it (${fwd(guard)}): the brain may have been moved, or its disk is not there. It could not be run, so what it guards is refused meanwhile. Tell the person, in their words: once their brain is back, they put its guards in place again themselves, in a terminal of their own (${place}). Do not look for another way to do what was refused.`);
  }
  if (!record || !files) refuse(`Refused: the guard ${file} of the brain's executive floor was never approved on this computer, so it was not run, and what it guards is refused meanwhile. ${ask}`);
  if (printFiles(root, /** @type {string[]} */ (files)) !== record.hash) refuse(`Refused: the guard ${file} of the brain's executive floor has changed since the person approved it on this computer, so it was not run, and what it guards is refused meanwhile. ${ask}`);
  // On a computer that asks for the person's own gesture, the approval must bear it (see "the gesture").
  const unsigned = accordProblem(settings, presenceOf(dir, settings), `${root}::guard::${file}`, record);
  if (unsigned) refuse(`Refused: the guard ${file} of the brain's executive floor does not bear the person's own gesture on this computer (${unsigned}), so it was not run, and what it guards is refused meanwhile. Tell the person, in their words: this computer asks for their own gesture (their fingerprint, their face or its code) before anything runs by itself; they give it on the page of their brain's live view, where what waits is shown${settings.pluginRoot ? ` (you may open it for them: node "${fwd(join(String(settings.pluginRoot), "scripts", "live.mjs"))}" accord)` : " (/brain:live)"}. Do not look for another way to do what was refused.`);
  let text = "";
  try {
    text = readFileSync(guard, "utf8");
  } catch {
    text = "";
  }
  // A guard that asks whether it is the program that was started is started as
  // one: loaded here, it would answer no, and guard nothing.
  if (/\.mjs$/.test(file) && !/import\.meta\.main|require\.main|process\.mainModule|module\.parent/.test(text)) {
    process.argv.splice(1, process.argv.length - 1, guard);
    await import(pathToFileURL(guard).href);
    return;
  }
  const r = spawnSync(process.execPath, [guard], { stdio: "inherit", windowsHide: true });
  process.exit(r.status ?? 1);
}

if (/[\\/](hook-)?guard\.mjs$/i.test(process.argv[1] ?? "")) await main();
