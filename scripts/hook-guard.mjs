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
// or that was never approved here, is NOT run: a guard that may have been
// rewritten must not decide. Until 2026-12-17 what it guards was refused
// meanwhile; since, the version the person approved runs instead, from a copy
// kept beside the settings, and a guard never approved here blocks nothing
// (see "the approved copies" below).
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

import { spawn, spawnSync } from "node:child_process";
import { createHash, createPublicKey, verify } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { isBuiltin } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";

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
      content = contentPrint(readFileSync(join(root, rel), "utf8"));
    } catch {
      content = "missing";
    }
    h.update(`${rel}\n${content}\n`);
  }
  return h.digest("hex");
}
/** The fingerprint of one file's text, line endings aside. @param {string} text */
const contentPrint = (text) => createHash("sha256").update(String(text).replace(/\r\n/g, "\n")).digest("hex");
/**
 * The fingerprint of one file by itself, from its text: what printFiles(root,
 * [rel]) gives when that is the file's text (a version read from git, say).
 * @param {string} rel @param {string} text
 */
export const printText = (rel, text) => createHash("sha256").update(`${fwd(rel)}\n${contentPrint(text)}\n`).digest("hex");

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

// ------------------------------------------------------------ the approved copies
//
// WHAT WAITS NO LONGER STOPS EVERYTHING (2026-12-17). Until then a guard that
// waited for the person (changed since its approval, never approved here,
// not found, approved without the gesture a computer asks for) was not run,
// and what it guards was refused. Most guards are wired on every command of
// the terminal: one guard that waited stopped every command, in every
// conversation, until the person came. The rule of the audit stays, read to
// the letter: a guard that may have been rewritten never decides. What
// decides instead is the version the person DID approve:
//   - at each approval, the files of the guard (its own, those beside it, and
//     what they import or start) are copied beside the settings
//     (~/.hypervibe-brain/approved-guards/<fingerprint>/files/...), with the
//     approval and, where the gesture is asked, its signed accord
//     (seal.json). The plugin's lock keeps the AI out of that folder as it
//     keeps it out of the settings (lock-paths.mjs, settingsRefusal);
//   - CHANGED since its approval, or NOT FOUND: the copy of the approved
//     version runs, read only when its files give, to the byte, the
//     fingerprint of the approval (an approval kept in the settings, never
//     in the copy). The new version waits for the person, as before;
//   - APPROVED WITHOUT THE GESTURE a computer asks for: the last version
//     approved WITH it runs, from its copy, whose accord is checked against
//     the computer's key as any accord is. None: as below;
//   - NEVER APPROVED HERE (with the gesture, where it is asked): it does not
//     run, and nothing is refused meanwhile, exactly as before it came
//     (the person's choice of 2026-12-17);
//   - a copy that is NOT what was approved (altered), no copy at all of a
//     guard approved before the copies were kept, a copy that names a package
//     (it would look for it around the copy, where nobody approved one), a
//     copy that fails as it runs, settings there and unreadable, or keys of
//     presence that cannot be read: nothing approved can be run, so the
//     refusal stays, the one case where it does (a hook that fails would let
//     the action through). Reviewed by a reader who had not seen the work,
//     2026-12-17: its findings are each a check of tests/zones/securite.mjs.
// The state of the floor says, for each guard, which of these holds
// (executive.mjs state: "runs" and "meanwhile").
// What a copy does not hold: a file the guard reads at run time without its
// text naming it (it is run from the copy's folder), a package of the brain's
// node_modules. Said in docs/executive.md.

/** The folder of the copies, beside the settings. */
export const COPIES = "approved-guards";
const HASH = /^[0-9a-f]{64}$/;
/** Whether a path of an approval may be a file of a copy: relative, and inside it. @param {unknown} rel */
const insideCopy = (rel) => typeof rel === "string" && rel.length > 0 && rel.length < 400 && !/^([\\/]|[a-z]:)/i.test(rel) && !fwd(rel).split("/").some((s) => s === ".." || s === "." || s === "");
/** A JSON file, or null. A file too big to be a seal is not read (a hook has seconds, not minutes). @param {string} file */
const readJson = (file) => {
  try {
    if (statSync(file).size > 512_000) return null;
    const raw = readFileSync(file, "utf8");
    return JSON.parse(raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw);
  } catch {
    return null;
  }
};

/**
 * The copy of one approved version, checked against the fingerprint of its
 * approval: { root } (the folder that holds its files, laid out as in the
 * brain), or why there is none ("absent", "altered").
 * @param {string} dir the plugin's folder on this computer @param {string} hash @param {string[]} files
 * @returns {{ root: string, why?: undefined } | { root?: undefined, why: "absent" | "altered" }}
 */
export function copyOf(dir, hash, files) {
  if (!HASH.test(String(hash)) || !Array.isArray(files) || !files.length || !files.every(insideCopy)) return { why: "absent" };
  const root = join(dir, COPIES, String(hash), "files");
  if (!existsSync(root)) return { why: "absent" };
  return printFiles(root, files) === hash ? { root } : { why: "altered" };
}

/**
 * Keeps beside the settings a copy of one version of a guard the person
 * approved: its files as `read` gives them (by default as they are under
 * `root`), kept only when they give the approval's fingerprint, to the byte.
 * A copy already there and right is left as it is, its seal.json brought up
 * to date (an accord given since). Returns the copy's folder, or null.
 * @param {string} dir @param {string} key the approval's key (<brain>::guard::<file>) @param {any} record the approval as kept
 * @param {any} accord the signed accord it names, or null @param {string} root the brain
 * @param {(rel: string) => Buffer | string | null} [read]
 */
export function sealGuard(dir, key, record, accord, root, read) {
  const hash = String(record?.hash ?? "");
  const files = Array.isArray(record?.files) ? record.files.map(String) : [];
  if (!HASH.test(hash) || !files.length || !files.every(insideCopy)) return null;
  const at = join(dir, COPIES, hash);
  const seal = { key: String(key), file: String(key).split("::guard::").pop(), record, accord: accord ?? null };
  const reader = read ?? ((rel) => readFileSync(join(root, rel)));
  const tmp = `${at}.tmp-${process.pid}-${Date.now()}`;
  try {
    if (copyOf(dir, hash, files).root) {
      const before = readJson(join(at, "seal.json"));
      if (before && canonical({ ...before, sealed: undefined }) === canonical(seal)) return at;
      // A seal whose accord holds is never replaced by one whose accord does not (an approval
      // written since without the gesture, a list of the settings rewritten): it is what runs then.
      const holds = (s) => Boolean(s?.accord && typeof s.record?.accord === "string" && !accordProblem({ accords: { [s.record.accord]: s.accord } }, presenceOf(dir, {}), String(s.key ?? ""), s.record));
      if (holds(before) && !holds(seal)) return at;
      writeFileSync(`${tmp}.json`, JSON.stringify({ ...seal, sealed: new Date().toISOString() }, null, 2), "utf8");
      renameSync(`${tmp}.json`, join(at, "seal.json"));
      return at;
    }
    for (const rel of files) {
      let content = null;
      try {
        content = reader(rel);
      } catch {
        content = null;
      }
      // (A file the approval counted missing stays missing: the fingerprint says which.)
      if (content === null || content === undefined) continue;
      mkdirSync(dirname(join(tmp, "files", rel)), { recursive: true });
      writeFileSync(join(tmp, "files", rel), content);
    }
    mkdirSync(join(tmp, "files"), { recursive: true });
    if (printFiles(join(tmp, "files"), files) !== hash) return null;
    writeFileSync(join(tmp, "seal.json"), JSON.stringify({ ...seal, sealed: new Date().toISOString() }, null, 2), "utf8");
    rmSync(at, { recursive: true, force: true });
    renameSync(tmp, at);
    return at;
  } catch {
    return null;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
    rmSync(`${tmp}.json`, { force: true });
  }
}

/**
 * Lets go the copies of one guard nobody needs any more: every version an
 * approval of this computer names is kept (whatever the guard or the brain),
 * and, for this guard, the last one approved with a gesture (what runs when a
 * later approval bears none).
 * @param {string} dir @param {string} key @param {any} settings
 */
export function pruneCopies(dir, key, settings) {
  // (Letting a copy go is never worth a failed run: a file held open is left for the next time.)
  try {
    pruneOnce(dir, key, settings);
  } catch {
    // left as it is
  }
}
/** @param {string} dir @param {string} key @param {any} settings */
function pruneOnce(dir, key, settings) {
  const gone = (/** @type {string} */ p) => {
    try {
      rmSync(p, { recursive: true, force: true });
    } catch {
      // held open: the next time
    }
  };
  const named = new Set(Object.values(settings?.trusted ?? {}).map((r) => String(r?.hash ?? "")));
  let names = [];
  try {
    names = readdirSync(join(dir, COPIES));
  } catch {
    return;
  }
  /** @type {{ name: string, at: string }[]} */
  const signed = [];
  for (const name of names) {
    const at = join(dir, COPIES, name);
    // (A copy left half written by a run that stopped: gone after an hour.)
    if (/\.tmp-/.test(name)) {
      try {
        if (Date.now() - statSync(at).mtimeMs > 3600_000) gone(at);
      } catch {
        // gone already
      }
      continue;
    }
    if (!HASH.test(name) || named.has(name)) continue;
    const seal = readJson(join(at, "seal.json"));
    if (!seal || !sameKey(String(seal.key ?? ""), key)) continue;
    if (seal.accord && typeof seal.record?.accord === "string") signed.push({ name, at: String(seal.record?.at ?? "") });
    else gone(at);
  }
  signed.sort((a, b) => (a.at < b.at ? 1 : -1));
  for (const old of signed.slice(1)) gone(join(dir, COPIES, old.name));
}

/**
 * The last version of a guard approved WITH the person's gesture whose copy
 * is right: { root, record }, or { altered: true } when such versions are kept
 * and none of their copies is what was signed, or null.
 * @param {string} dir @param {string} key @param {ReturnType<typeof presenceOf>} presence
 */
export function signedCopy(dir, key, presence) {
  let names = [];
  try {
    names = readdirSync(join(dir, COPIES));
  } catch {
    return null;
  }
  /** @type {{ root: string, record: any }[]} */
  const found = [];
  let altered = false;
  // (Bounded: a folder filled with thousands of copies must not make the hook miss its time.)
  for (const name of names.filter((n) => HASH.test(n)).slice(0, 200)) {
    const seal = readJson(join(dir, COPIES, name, "seal.json"));
    const record = seal?.record;
    if (!record || record.hash !== name || !sameKey(String(seal.key ?? ""), key) || typeof record.accord !== "string" || !seal.accord || typeof seal.accord !== "object") continue;
    // The accord is checked as any accord is: the computer's key, over exactly this approval.
    if (accordProblem({ accords: { [record.accord]: seal.accord } }, presence, key, record)) continue;
    const copy = copyOf(dir, name, Array.isArray(record.files) ? record.files.map(String) : []);
    if (copy.root) found.push({ root: copy.root, record });
    else altered = true;
  }
  found.sort((a, b) => (String(a.record.at ?? "") < String(b.record.at ?? "") ? 1 : -1));
  return found[0] ?? (altered ? { altered: true } : null);
}

/**
 * WHAT RUNS FOR ONE GUARD on this computer, and why. One reading for the
 * launcher and for the state of the floor:
 *   runs "approved": the guard as it is in the brain, approved here;
 *   runs "copy": a version the person approved, from its copy (cause:
 *     "changed", "missing", "gesture"), or from the brain when the brain
 *     holds that very version;
 *   runs "none": nothing runs, nothing is refused (why: "never", "gesture");
 *   runs "refused": what it guards is refused (why: "altered", "absent", "keys").
 * @param {string} dir the plugin's folder on this computer @param {any} settings @param {string} root the brain @param {string} file
 * @param {ReturnType<typeof presenceOf>} [presence]
 */
export function guardPlan(dir, settings, root, file, presence = presenceOf(dir, settings)) {
  const key = `${fwd(root)}::guard::${file}`;
  const rel = `executive/guards/${file}`;
  const own = join(root, rel);
  const record = approvalOf(settings, key);
  const files = Array.isArray(record?.files) && record.files.length ? record.files.map(String) : null;
  const present = existsSync(own);
  if (!record || !files) {
    // On a computer that asks for the gesture, an approval gone from the settings does not take away
    // what the gesture signed: the last version it approved still runs. Elsewhere: never approved.
    const signed = presence.required && presence.keys.length && !presence.unreadable ? signedCopy(dir, key, presence) : null;
    if (signed && "root" in signed) return fromCopy({ runs: "copy", cause: "gesture", path: join(signed.root, rel), root: signed.root, files: signed.record.files, at: String(signed.record.at ?? ""), key });
    if (signed?.altered) return { runs: "refused", why: "altered", cause: "gesture", key };
    return { runs: "none", why: "never", key };
  }
  const unsigned = accordProblem(settings, presence, key, record);
  if (unsigned) {
    // The keys themselves cannot be read, or are gone: nothing can be checked, and the person is told first.
    if (presence.unreadable || !presence.keys.length) return { runs: "refused", why: "keys", unsigned, key };
    const signed = signedCopy(dir, key, presence);
    if (signed && "root" in signed) {
      const here = present && printFiles(root, signed.record.files) === signed.record.hash;
      const plan = { runs: "copy", cause: "gesture", path: here ? own : join(signed.root, rel), at: String(signed.record.at ?? ""), unsigned, key };
      return here ? plan : fromCopy({ ...plan, root: signed.root, files: signed.record.files });
    }
    if (signed?.altered) return { runs: "refused", why: "altered", cause: "gesture", unsigned, key };
    return { runs: "none", why: "gesture", unsigned, key };
  }
  if (present && printFiles(root, files) === record.hash) return { runs: "approved", path: own, record, key };
  const cause = present ? "changed" : "missing";
  const copy = copyOf(dir, record.hash, files);
  if (copy.root) return fromCopy({ runs: "copy", cause, path: join(copy.root, rel), root: copy.root, files, at: String(record.at ?? ""), key });
  return { runs: "refused", why: copy.why, cause, key };
}

/**
 * A copy runs only if all it needs is in it. A package (a bare name in an
 * import or a require that is not one of Node's own) would be looked for in
 * folders around the copy that nobody approved (~/.hypervibe-brain/node_modules,
 * ~/node_modules...): such a copy is not run, and what the guard guards is
 * refused (the person approves the new version, which runs from the brain).
 * @param {{ runs: string, root: string, files: string[], [k: string]: any }} plan
 */
function fromCopy(plan) {
  const { root, files, ...rest } = plan;
  const wanted = packagesOf(root, files);
  return wanted.length ? { runs: "refused", why: "packages", cause: rest.cause, packages: wanted, key: rest.key } : rest;
}
/** The packages the code files of a copy name. @param {string} root @param {string[]} files */
export function packagesOf(root, files) {
  const found = new Set();
  for (const rel of (Array.isArray(files) ? files : []).map(String)) {
    if (!/\.(mjs|cjs|js)$/i.test(rel)) continue;
    let text = "";
    try {
      text = readFileSync(join(root, rel), "utf8");
    } catch {
      continue;
    }
    for (const m of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)(["'`])([^"'`\n]{1,200})\1/g)) {
      const spec = m[2];
      if (/^(\.{1,2}\/|\/|node:|file:|data:|[A-Za-z]:[\\/])/.test(spec) || spec === "." || spec === "..") continue;
      if (isBuiltin(spec) || !/^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*(\/[\w.@-]+)*$/i.test(spec)) continue;
      found.add(spec);
    }
  }
  return [...found].sort();
}

/** The answer of a hook that refuses, for the moment it runs at. @param {string} reason @param {string} [read] the hook's input, when it was read already */
function refuse(reason, read) {
  let event = "";
  let tool = false;
  try {
    const input = JSON.parse((read ?? readFileSync(0, "utf8")) || "{}");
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

/** This computer's settings of the brain, and whether they are there and cannot be read. @param {string} dir */
function brainSettings(dir) {
  try {
    const raw = readFileSync(join(dir, "config.json"), "utf8");
    const settings = JSON.parse(raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw) ?? {};
    return { settings, unreadable: typeof settings !== "object" || Array.isArray(settings) };
  } catch (e) {
    // NOT THERE is a computer where nothing was approved; THERE AND UNREADABLE is not (2026-12-17):
    // what was approved cannot be told, so nothing approved can run, and what it guards is refused.
    return { settings: {}, unreadable: /** @type {any} */ (e)?.code !== "ENOENT" };
  }
}

/** What the person is told to do when a guard waits for their approval. @param {any} settings */
const askOf = (settings) => {
  const how = settings.pluginRoot ? `run node "${fwd(join(String(settings.pluginRoot), "scripts", "trust.mjs"))}" state and follow its \`how\`, which says how they approve on this computer` : "/brain:executive";
  return `Tell the person, in their words: they read what the guard does and approve it themselves (${how}). Do not look for another way to do what was refused.`;
};

/**
 * What the launcher does for one guard named on its command line, decided as
 * it was for the only one before 2026-12-20: { refuse: why } (what it guards
 * is refused), { none: true } (nothing runs, nothing is refused), or { run }
 * (its plan, the path that runs, its file and its brain).
 * @param {string} arg @param {string} dir @param {any} settings @param {boolean} unreadable
 * @returns {{ refuse: string } | { none: true } | { run: { plan: any, path: string, file: string, root: string } }}
 */
function decide(arg, dir, settings, unreadable) {
  const guard = resolve(String(arg ?? ""));
  const m = /^(.*)\/executive\/guards\/([\w.-]+\.m?js)$/.exec(fwd(guard));
  const ask = askOf(settings);
  if (!m) return { refuse: `Refused: "${fwd(String(arg ?? ""))}" is not a guard of a brain's executive floor (executive/guards/<file>.mjs), so nothing was run. ${ask}` };
  const [, root, file] = m;
  if (unreadable) return { refuse: `Refused: this computer's settings of the brain (${fwd(join(dir, "config.json"))}) cannot be read, so what the person approved cannot be told: the guard ${file} was not run, and what it guards is refused meanwhile. Tell the person, in their words: the file must be repaired (a copy of it may be kept beside it, config.json.bad); /brain:status says how. Do not look for another way to do what was refused.` };
  /** @type {any} */
  let plan;
  try {
    plan = guardPlan(dir, settings, root, file, presenceOf(dir, settings));
  } catch (e) {
    // (A launcher that fails would let the action through: it refuses instead.)
    return { refuse: `Refused: the guard ${file} of the brain's executive floor could not be checked (${String(/** @type {any} */ (e)?.message ?? e).slice(0, 160)}), so it was not run, and what it guards is refused meanwhile. Tell the person. Do not look for another way to do what was refused.` };
  }
  // NEVER APPROVED HERE (with the gesture, where it is asked): not run, and nothing refused (see "the approved copies").
  if (plan.runs === "none") return { none: true };
  if (plan.runs === "refused") {
    const gesture = `Tell the person, in their words: this computer asks for their own gesture (their fingerprint, their face or its code) before anything runs by itself; they give it on the page of their brain's live view, where what waits is shown${settings.pluginRoot ? ` (you may open it for them: node "${fwd(join(String(settings.pluginRoot), "scripts", "live.mjs"))}" accord)` : " (/brain:live)"}. Do not look for another way to do what was refused.`;
    if (plan.why === "keys") return { refuse: `Refused: the guard ${file} of the brain's executive floor does not bear the person's own gesture on this computer (${plan.unsigned}), so it was not run, and what it guards is refused meanwhile. ${gesture}` };
    if (plan.why === "packages") return { refuse: `Refused: the guard ${file} of the brain's executive floor ${plan.cause === "missing" ? "is no longer where the settings look for it" : plan.cause === "gesture" ? "waits for the person's own gesture" : "has changed since the person approved it on this computer"}, and the version they approved uses packages (${plan.packages.join(", ")}) that its copy beside the settings cannot hold: it cannot run from there, so what it guards is refused meanwhile. ${ask}` };
    if (plan.why === "altered") return { refuse: `Refused: the guard ${file} of the brain's executive floor ${plan.cause === "missing" ? "is no longer where the settings look for it" : plan.cause === "gesture" ? "waits for the person's own gesture" : "has changed since the person approved it on this computer"}, and the copy of the version they approved, kept beside the settings, is no longer that version (it was altered): nothing they did not approve may run, so what it guards is refused meanwhile. ${plan.cause === "gesture" ? gesture : ask}` };
    if (plan.cause === "missing") {
      const place = settings.pluginRoot ? `node "${fwd(join(String(settings.pluginRoot), "scripts", "executive.mjs"))}" place` : "/brain:executive";
      return { refuse: `Refused: the guard ${file} is no longer where the settings look for it (${fwd(guard)}): the brain may have been moved, or its disk is not there, and no copy of the version the person approved is kept on this computer. It could not be run, so what it guards is refused meanwhile. Tell the person, in their words: once their brain is back, they put its guards in place again themselves, in a terminal of their own (${place}). Do not look for another way to do what was refused.` };
    }
    return { refuse: `Refused: the guard ${file} of the brain's executive floor has changed since the person approved it on this computer, and no copy of the version they approved is kept here (it was approved before the copies were kept), so it was not run, and what it guards is refused meanwhile. ${ask}` };
  }
  // Approved and as approved: it runs from the brain, and its copy is kept if it is not yet.
  if (plan.runs === "approved" && !existsSync(join(dir, COPIES, String(plan.record.hash), "seal.json"))) {
    sealGuard(dir, plan.key, plan.record, typeof plan.record.accord === "string" ? (settings.accords?.[plan.record.accord] ?? null) : null, root);
    pruneCopies(dir, plan.key, settings);
  }
  return { run: { plan, path: String(plan.path), file, root } };
}

/** Why a copy that failed refuses what it guards. @param {string} file @param {string} failure @param {any} settings */
const copyFailed = (file, failure, settings) =>
  `Refused: the guard ${file} of the brain's executive floor waits for the person, and the version they approved, run from its copy beside the settings, failed (${failure}), so what it guards is refused meanwhile. ${askOf(settings)}`;

/** Runs the guard named on the command line, or refuses; several named, they run in one process (several, below). */
async function main() {
  const here = dirname(fileURLToPath(import.meta.url));
  // Beside the settings (its copy), the settings are its neighbours; run from
  // the plugin (a test), they are those of the home folder.
  const dir = basename(here) === ".hypervibe-brain" ? here : join(process.env.HVBRAIN_HOME || homedir(), ".hypervibe-brain");
  const { settings, unreadable } = brainSettings(dir);
  const args = process.argv.slice(2);
  if (args.length > 1) return several(args, dir, settings, unreadable);
  const d = decide(String(args[0] ?? ""), dir, settings, unreadable);
  if ("refuse" in d) refuse(d.refuse);
  if ("none" in d) process.exit(0);
  const { plan, path, file, root } = /** @type {any} */ (d).run;
  // FROM A COPY, A FAILURE REFUSES (2026-12-17). A hook that fails lets the action through: a copy
  // that cannot load (a file it needs is not in it) must not open what the guard guards. So a copy
  // runs as a program of its own, handed the input, and only an answer it gives is passed on.
  if (plan.runs === "copy" && path !== join(root, "executive", "guards", file)) {
    let input = "";
    try {
      input = readFileSync(0, "utf8");
    } catch {
      input = "";
    }
    const r = spawnSync(process.execPath, [path], { input, stdio: ["pipe", "pipe", "inherit"], windowsHide: true, maxBuffer: 4_000_000 });
    if (r.status === 0 || r.status === 2) {
      process.stdout.write(r.stdout ?? "");
      process.exit(r.status);
    }
    refuse(copyFailed(file, r.error ? String(r.error.message).slice(0, 120) : `exit ${r.status ?? r.signal}`, settings), input);
  }
  let text = "";
  try {
    text = readFileSync(path, "utf8");
  } catch {
    text = "";
  }
  // A guard that asks whether it is the program that was started is started as
  // one: loaded here, it would answer no, and guard nothing.
  if (/\.mjs$/.test(file) && !/import\.meta\.main|require\.main|process\.mainModule|module\.parent/.test(text)) {
    process.argv.splice(1, process.argv.length - 1, path);
    await import(pathToFileURL(path).href);
    return;
  }
  const r = spawnSync(process.execPath, [path], { stdio: "inherit", windowsHide: true });
  process.exit(r.status ?? 1);
}

// ------------------------------------------------------------ several guards, one process
//
// ONE START OF NODE FOR SEVERAL GUARDS (2026-12-20). On Windows each process a
// hook starts waits its turn (a security scan holds each new one: about a third
// of a second at rest, a second when the computer is busy, measured on
// a computer with a real-time antivirus): five guards wired on every command were five turns, and
// with several conversations at once the hooks of the plugins passed their
// time limit and let actions through unchecked. One command of the settings
// may now name several guards:
//   node guard.mjs <brain>/executive/guards/a.mjs <brain>/executive/guards/b.mjs
// Each is decided exactly as when it is named alone (decide: its approval, its
// copy, a refusal that stays a refusal), then those that run, run side by side,
// each in a thread of its own: it reads the hook's input from its standard
// input and answers on its standard output, as if it had been started alone,
// and its process.exit ends its thread only. The answer is the stricter of all,
// as the platform does with separate hooks: a refusal (an answer "deny", or a
// guard that ends with code 2), else a question, else an approval with what it
// changes, else what was to be said. A guard that breaks lets the action
// through as it did alone (the platform's own rule for a hook that fails), and
// it is said. What is not run in a thread is started as a program of its own,
// as before: a copy beside the settings (its failure refuses), a guard that
// asks whether it is the program started, one that reads its standard input as
// a stream, one that is not a module.

/** The thread a guard runs in: its standard input given, its outputs and its end kept, then handed over. */
const THREAD = `const { workerData, parentPort } = require("node:worker_threads");
const fs = require("node:fs");
const { syncBuiltinESMExports } = require("node:module");
let out = "", err = "", sent = false;
const send = (code, error) => { if (sent) return; sent = true; parentPort.postMessage({ out, err, code, error }); };
const input = Buffer.from(workerData.input, "utf8");
const readFile = fs.readFileSync, write = fs.writeSync;
fs.readFileSync = function (p, o) { if (p === 0 || p === "/dev/stdin") { const enc = typeof o === "string" ? o : o && o.encoding; return enc ? input.toString(enc) : Buffer.from(input); } return readFile.apply(this, arguments); };
fs.writeSync = function (fd, data) { if (fd === 1 || fd === 2) { const s = typeof data === "string" ? data : Buffer.from(data.buffer ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : data).toString("utf8"); if (fd === 1) out += s; else err += s; return Buffer.byteLength(s); } return write.apply(this, arguments); };
const keep = (which) => function (chunk, enc, cb) { const s = typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"); if (which === 1) out += s; else err += s; const f = typeof enc === "function" ? enc : cb; if (f) f(); return true; };
process.stdout.write = keep(1);
process.stderr.write = keep(2);
const end = process.exit;
process.exit = function (code) { send(code ?? process.exitCode ?? 0); end.call(process, code); };
syncBuiltinESMExports();
process.argv[1] = workerData.path;
import(workerData.url).then(() => send(process.exitCode ?? 0), (e) => send(1, String((e && e.message) || e)));`;

/** Runs one guard in a thread of its own: { out, err, code, error }. @param {string} path @param {string} input @returns {Promise<any>} */
function inThread(path, input) {
  return new Promise((done) => {
    /** @type {any} */
    let got = null;
    let worker;
    try {
      worker = new Worker(THREAD, { eval: true, argv: [], workerData: { path, url: pathToFileURL(path).href, input }, stdout: true, stderr: true });
    } catch (e) {
      done({ out: "", err: "", code: 1, error: String(/** @type {any} */ (e)?.message ?? e) });
      return;
    }
    worker.on("message", (m) => (got = m));
    worker.on("error", (e) => (got ??= { out: "", err: "", code: 1, error: String(e?.message ?? e) }));
    worker.on("exit", (code) => done(got ?? { out: "", err: "", code, error: `its thread ended (${code})` }));
  });
}

/** Runs one guard as a program of its own: { out, err, code, error }. @param {string} path @param {string} input @returns {Promise<any>} */
function asProgram(path, input) {
  return new Promise((done) => {
    let out = "";
    let err = "";
    let child;
    try {
      child = spawn(process.execPath, [path], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    } catch (e) {
      done({ out, err, code: 1, error: String(/** @type {any} */ (e)?.message ?? e) });
      return;
    }
    child.stdout.on("data", (b) => (out += b));
    child.stderr.on("data", (b) => (err += b));
    child.on("error", (e) => done({ out, err, code: 1, error: String(e?.message ?? e) }));
    child.on("close", (code, signal) => done({ out, err, code: code ?? 1, ...(code === null ? { error: `stopped (${signal})` } : {}) }));
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

/** The answer a guard gave on its standard output, when it is one JSON object (all of it, or its last line). @param {string} out */
function answerOf(out) {
  const text = String(out ?? "").trim();
  if (!text) return null;
  for (const candidate of [text, text.split(/\r?\n/).filter(Boolean).pop() ?? ""]) {
    try {
      const o = JSON.parse(candidate);
      if (o && typeof o === "object" && !Array.isArray(o)) return o;
    } catch {
      // not JSON
    }
  }
  return null;
}

/**
 * Runs the guards named on the command line in one process, and answers once.
 * @param {string[]} args @param {string} dir @param {any} settings @param {boolean} unreadable
 */
async function several(args, dir, settings, unreadable) {
  let input = "";
  try {
    input = readFileSync(0, "utf8");
  } catch {
    input = "";
  }
  /** @type {any} */
  let event = {};
  try {
    event = JSON.parse(input || "{}") ?? {};
  } catch {
    event = {};
  }
  const before = event.hook_event_name === "PreToolUse" || (!event.hook_event_name && typeof event.tool_name === "string");
  /** @type {string[]} */
  const denies = [];
  /** @type {Promise<{ file: string, copy: boolean, r: any }>[]} */
  const running = [];
  for (const arg of [...new Set(args.map(String))]) {
    const d = decide(arg, dir, settings, unreadable);
    if ("refuse" in d) {
      denies.push(d.refuse);
      continue;
    }
    if ("none" in d) continue;
    const { plan, path, file, root } = /** @type {any} */ (d).run;
    const copy = plan.runs === "copy" && path !== join(root, "executive", "guards", file);
    let text = "";
    try {
      text = readFileSync(path, "utf8");
    } catch {
      text = "";
    }
    // In a thread: a module of the brain that reads its input the way the guards do. Anything else: a program of its own.
    const thread = !copy && /\.mjs$/.test(file) && !/import\.meta\.main|require\.main|process\.mainModule|module\.parent|process\.stdin/.test(text);
    running.push((thread ? inThread(path, input) : asProgram(path, input)).then((r) => ({ file, copy, r })));
  }
  /** @type {string[]} */
  const asks = [];
  /** @type {any[]} */
  const allows = [];
  /** @type {any[]} */
  const others = [];
  /** @type {string[]} */
  const broken = [];
  for (const { file, copy, r } of await Promise.all(running)) {
    const o = r.code === 0 && !r.error ? answerOf(r.out) : null;
    const decision = o?.hookSpecificOutput?.permissionDecision;
    if (r.code === 2) denies.push(String(r.err || `the guard ${file} refused this action`).trim());
    else if (r.code !== 0 || r.error) {
      // FROM A COPY, A FAILURE REFUSES, as when it runs alone; from the brain, it lets the action through, saying so.
      if (copy) denies.push(copyFailed(file, r.error ? String(r.error).slice(0, 120) : `exit ${r.code}`, settings));
      else broken.push(`${file}: ${String(r.error || r.err || `exit ${r.code}`).trim().slice(0, 300)}`);
    } else if (decision === "deny") denies.push(String(o.hookSpecificOutput.permissionDecisionReason ?? ""));
    else if (decision === "ask") asks.push(String(o.hookSpecificOutput.permissionDecisionReason ?? ""));
    else if (decision === "allow") allows.push(o);
    else if (o) others.push(o);
  }
  /** @param {string[]} list */
  const joined = (list) => [...new Set(list.filter(Boolean))].join("\n\n");
  /** @param {string} text */
  const said = (text) => (broken.length ? `${text}\n\n(${broken.length > 1 ? "Guards that failed, and let it through" : "A guard that failed, and let it through"}: ${broken.join("; ")})` : text);
  if (denies.length) {
    if (before) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: said(joined(denies)) } }));
    else process.stdout.write(JSON.stringify({ systemMessage: said(joined(denies)) }));
    process.exit(0);
  }
  if (asks.length) {
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: said(joined(asks)) } }));
    process.exit(0);
  }
  if (allows.length) {
    // An approval may carry what it changes (updatedInput): the first one is passed on as it is.
    process.stdout.write(JSON.stringify(allows[0]));
    process.exit(0);
  }
  if (others.length) {
    const messages = others.map((o) => o.systemMessage).filter((m) => typeof m === "string");
    const one = others.length === 1 || !messages.length ? others[0] : { systemMessage: joined(messages) };
    process.stdout.write(JSON.stringify(broken.length && typeof one.systemMessage === "string" ? { ...one, systemMessage: said(one.systemMessage) } : one));
    process.exit(0);
  }
  if (broken.length) {
    // As a guard that fails alone: an error that does not block, which the platform shows; the action goes on.
    process.stderr.write(`${broken.join("\n")}\n`);
    process.exit(1);
  }
  process.exit(0);
}

if (/[\\/](hook-)?guard\.mjs$/i.test(process.argv[1] ?? "")) await main();
