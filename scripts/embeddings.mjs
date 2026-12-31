// embeddings.mjs - Turns text into vectors, for "search by meaning".
//
// Optional: without a key, everything works except that one search. Any
// OpenAI-compatible endpoint will do (EMBEDDINGS_BASE_URL), the default being
// OpenAI itself. The key lives in the brain's own .env, never in a note.
//
// ONLY WHEN THE PERSON TURNED IT ON (2026-12-22). To turn a note into numbers
// is to send its text to that service, the private notes included. A key found
// on the computer for something else (OPENAI_API_KEY in the environment, the
// item OPENAI of a vault) used to be enough: whoever had one saw their whole
// brain leave at the first index, without a question. A key is now used only
// for a brain whose person said yes, which is one of two things:
//   - the key is in the brain's own .env: they put it there for this;
//   - brain.json says so (components.meaning, `components.mjs set meaning on`,
//     by /brain:add-embeddings): the key may then come from the environment or
//     from the vault.
// `set meaning off` turns it off, whatever keys are around.
//
// THE BRAIN'S OWN KEY COMES FIRST (2026-12-27). /brain:add-embeddings has a key made for this
// alone, which can do nothing else and stops at a few dollars a month. A general OpenAI key left
// in the environment used to be taken before it, and the limited one never served.
//
// Cost, for scale: a few thousand notes cost a few cents once; afterwards
// only the notes whose text changed are sent again.

import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { HOME, brainEnv, config, hypervibeVault, hypervibeVaultLater, readJsonFile, writeFileAtomic } from "./lib.mjs";

const BATCH = 64;

// WHEN IT FAILS, IT SAYS SO, AND WHY (2026-12-31). A spending limit reached,
// a key refused: every search went on by words alone, and only a journal
// nobody reads knew it, for days. The last failure is now kept in a small file
// every program of the brain reads (the search, the status, the evening's
// alert, the start of a conversation), with its cause and since when; the
// first call that works takes it away.
//   cap      the account has no credit left, or its limit is reached
//   busy     too many calls at once
//   key      the key is refused, or not allowed to do this
//   model    the service does not know this model or this address
//   service  the service answered with an error of its own
//   slow     no answer in time
//   network  the service cannot be reached
//   nokey    no key could be read (never kept in the file: said by the search)
const HEALTH = () => join(HOME, ".hypervibe-brain", "embeddings-down.json");
/** A call given less than this proves nothing by its silence (the hook's short patience). */
const PATIENT = 3000;
const KINDS = {
  cap: ["le plafond de dépense ou le crédit du compte est atteint", "the account's spending limit or credit is used up"],
  busy: ["le service refuse trop d'appels à la fois", "the service refuses so many calls at once"],
  key: ["la clé est refusée, ou n'a pas le droit de faire ce calcul", "the key is refused, or is not allowed to do this"],
  model: ["le service ne connaît pas ce modèle ou cette adresse", "the service does not know this model or this address"],
  service: ["le service répond par une erreur de son côté", "the service answers with an error of its own"],
  slow: ["le service n'a pas répondu à temps", "the service did not answer in time"],
  network: ["le service est injoignable", "the service cannot be reached"],
  nokey: ["aucune clé n'a pu être lue (coffre fermé, ou clé absente)", "no key could be read (a closed vault, or no key)"],
};
/** The cause of a failure, in plain words. */
export const sayMeaning = (kind, fr = false) => (KINDS[kind] ?? KINDS.service)[fr ? 0 : 1];
/** What an HTTP answer of the service means. */
function kindOfAnswer(status, text) {
  // (A plain rate limit may name the billing page too: "add a payment method to increase your rate limit".)
  const rate = /rate.?limit/i.test(text) && !/insufficient_quota|exceeded your current quota/i.test(text);
  if (status === 402 || ([400, 403, 429].includes(status) && !rate && /quota|billing|credit|spend|budget|exhausted/i.test(text))) return "cap";
  if (status === 429) return "busy";
  if (status === 401 || status === 403 || (status === 400 && /api.?key/i.test(text))) return "key";
  if (status === 404 || (status === 400 && /model|dimension/i.test(text))) return "model";
  return "service";
}
/** Keeps a failure: since when it lasts, and until when nobody asks again (`until`). Never fails its caller. */
export function noteMeaningDown(kind, { until } = {}) {
  try {
    const was = readJsonFile(HEALTH(), {}).value ?? {};
    const now = new Date().toISOString();
    writeFileAtomic(HEALTH(), JSON.stringify({ ...was, ...(until ? { until } : {}), kind, since: was.since ?? now, last: now }));
  } catch {
    // the next failure will say it
  }
}
function noteMeaningUp() {
  try {
    if (existsSync(HEALTH())) rmSync(HEALTH(), { force: true });
  } catch {
    // read again, and judged by its date
  }
}
/**
 * The failure under way, or null: { kind, since, last, until, lasting, told }.
 * `lasting`: worth telling the person. A cause that does not go away by itself
 * is, at once; a service that is slow or away is after an hour of it. A failure
 * nobody met again for two days proves nothing any more.
 */
export function meaningHealth() {
  const h = readJsonFile(HEALTH(), null).value;
  if (!h?.kind || !h.since || !(Date.now() - Date.parse(h.last) < 2 * 86_400_000)) return null;
  return { ...h, lasting: ["cap", "key", "model"].includes(h.kind) || Date.parse(h.last) - Date.parse(h.since) > 3_600_000 };
}
/** The evening's alert told the person of this failure: once is enough. */
export function noteMeaningTold() {
  try {
    const h = readJsonFile(HEALTH(), null).value;
    if (h?.since) writeFileAtomic(HEALTH(), JSON.stringify({ ...h, told: new Date().toISOString() }));
  } catch {
    // told again tomorrow, at worst
  }
}

// The key: from the brain's .env, or else from the Hypervibe vault (item
// OPENAI, field api_key), read once per process and kept in memory: a server
// that stays up (the MCP) asks the vault once, not at every search. A locked
// vault: no key, the search goes on by words, the vectors wait for the evening.
// A vault that gave no key (none there, or locked) is not asked again at once
// (2026-11-21): each question walked the plugins' folder and started the
// vault's program once more, several times per build. Asked again after ten
// minutes, for a server that stays up while the person unlocks their vault.
let fromVault;
let vaultAskedAt = 0;
const VAULT_RETRY_MS = 10 * 60_000;
/** The key the person put in the brain's own .env for this, or "". */
function ownKey() {
  try {
    const held = brainEnv();
    return held.EMBEDDINGS_API_KEY || held.OPENAI_API_KEY || "";
  } catch {
    return "";
  }
}
/**
 * Whether this brain's texts may be sent to the service that turns them into
 * numbers: the person's own yes (see the top of this file). HVBRAIN_MEANING=on
 * is the test bench's.
 */
export function meaningAgreed() {
  let set;
  try {
    set = config().components?.meaning;
  } catch {
    set = undefined; // no brain, or one that cannot be read: nothing was agreed
  }
  if (set === false) return false;
  return set === true || process.env.HVBRAIN_MEANING === "on" || Boolean(ownKey());
}
const key = () => {
  if (!meaningAgreed()) return "";
  const env = process.env.EMBEDDINGS_API_KEY || ownKey() || process.env.OPENAI_API_KEY;
  if (env) return env;
  if (fromVault) return fromVault;
  if (vaultAskedAt && Date.now() - vaultAskedAt < VAULT_RETRY_MS) return "";
  vaultAskedAt = Date.now();
  fromVault = hypervibeVault("OPENAI", "api_key") || undefined;
  return fromVault ?? "";
};
export const embeddingsAvailable = () => Boolean(key());

// ASKED AS THE SERVER STARTS, WITHOUT STOPPING IT (2026-12-20). The first search by meaning of
// a conversation asked the vault for the key and held the whole server until it had it: seconds,
// in front of the person. A server that stays up now asks as it starts (warmKey), and goes on
// answering meanwhile; a search by meaning that comes before the vault has answered waits for
// that one reading (keySettled) instead of starting a second. Nothing is asked when the key is
// in the brain's .env, and a vault that gave none is left alone for ten minutes, as before.
let warming = null;
export function warmKey() {
  if (!meaningAgreed() || process.env.EMBEDDINGS_API_KEY || process.env.OPENAI_API_KEY || ownKey() || fromVault || vaultAskedAt) return Promise.resolve();
  vaultAskedAt = Date.now();
  warming = hypervibeVaultLater("OPENAI", "api_key")
    .then((v) => {
      fromVault = v || undefined;
    })
    .catch(() => {})
    .finally(() => {
      warming = null;
    });
  return warming;
}
/** Resolves once the vault, if it is being asked, has answered. */
export const keySettled = () => warming ?? Promise.resolve();

/**
 * `timeout`: how long one call to the API may take. Ninety seconds for a
 * batch of notes; the vector of a question asks for far less (engine.mjs).
 * `onBatch(start, vectors)` is called as each batch comes back, so that a
 * caller can keep what is already paid for when a later batch fails.
 * @param {string[]} texts
 * @param {object} cfg
 * @param {{ timeout?: number, onBatch?: (start: number, vectors: number[][]) => void }} [o]
 */
export async function embed(texts, cfg, { timeout = 90_000, onBatch } = {}) {
  const base = (process.env.EMBEDDINGS_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
  const out = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    // The API caps an input around 8,000 tokens: a very long note is cut, its
    // beginning carries its meaning.
    const input = texts.slice(i, i + BATCH).map((t) => t.slice(0, 24000));
    let res;
    let answered = "";
    try {
      res = await fetch(`${base}/embeddings`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key()}` },
        body: JSON.stringify({ model: cfg.embeddings.model, input, dimensions: cfg.embeddings.dims }),
        // A whole number of milliseconds: AbortSignal.timeout refuses 1280.3
        // (what is left of the hook's budget), and the hook then suggested
        // nothing, without a call (2026-11-21).
        signal: AbortSignal.timeout(Math.max(1, Math.round(Number(timeout) || 90_000))),
      });
      answered = await res.text();
    } catch (e) {
      const kind = /timeout|abort/i.test(`${e?.name} ${e?.message}`) ? "slow" : "network";
      if (!(timeout < PATIENT)) noteMeaningDown(kind);
      throw Object.assign(e instanceof Error ? e : new Error(String(e)), { kind });
    }
    if (!res.ok) {
      const kind = kindOfAnswer(res.status, answered);
      noteMeaningDown(kind);
      throw Object.assign(new Error(`embeddings API answered ${res.status}: ${answered.slice(0, 200)}`), { kind });
    }
    let json;
    try {
      json = JSON.parse(answered);
      if (!Array.isArray(json?.data)) throw new Error("no data");
    } catch {
      noteMeaningDown("service");
      throw Object.assign(new Error("embeddings API answered something that is not vectors"), { kind: "service" });
    }
    noteMeaningUp();
    const data = [...json.data].sort((a, b) => a.index - b.index);
    const batch = data.map((d) => d.embedding);
    out.push(...batch);
    if (onBatch) onBatch(i, batch);
  }
  return out;
}
