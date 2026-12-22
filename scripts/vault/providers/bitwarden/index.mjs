// Bitwarden - the vault module (personal side).
//
// Implements scripts/vault/contract.mjs on top of the Bitwarden CLI. Nothing
// outside this folder knows that the vault is Bitwarden: skills and scripts go
// through the facade (scripts/vault/vault.mjs, launch.mjs), which resolves this
// module. A self-hosted server (Vaultwarden included) is the same module:
// `launch.mjs login --server <url>`.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { cliIsStandIn, isAuthFailure, cliRuns, runBw, runBwInteractive } from "./cli.mjs";
import { classifyBwFailure, configuredServer, failureKind } from "./offline.mjs";
import { requireServer, serverAnswers, tryAttempts } from "../../offline.mjs";
import { ensureCli } from "./install.mjs";
import { readSession, scheduleLock, sessionFile, sweep as sweepSession, TTL_HOURS, writeSession } from "./session.mjs";
import { firstLine, note } from "../../journal.mjs";

export { ensureCli };

export const meta = {
  capability: "vault",
  provider: "bitwarden",
  displayName: "Bitwarden",
  cli: "bw",
  defaultServer: "https://vault.bitwarden.eu",
  setup: "SETUP.md",
  /** What the vault costs (stack/contract.mjs, costProblems), the same figures as the sheet's
   *  "Before you start": read on the provider's pricing page on 19/11/2026. */
  costs: {
    checked: "2026-11-19",
    source: "https://bitwarden.com/pricing/",
    free: "The Free personal plan (\"Always free\"): unlimited passwords and unlimited devices, which is all the harness uses",
    billedWhen: ["a paid plan the person chooses for themselves (Premium, Families): the harness never asks for one"],
    prices: [{ item: "Premium plan, billed annually", amount: 19.8, currency: "USD", per: "year, taxes not included" }],
  },
  // A vault holds no project resource: nothing to inventory, meter, back up or delete.
  notApplicable: ["inventory", "quotas", "snapshot", "remove"],
};

const ITEM_NAME = /^[A-Za-z0-9_]+$/;
const WRITE = { timeoutMs: 90000 };
const SYNC = { timeoutMs: 45000 };
/** The second try of a reading that failed on a good session: a loaded computer needs longer. */
const READ_AGAIN = { timeoutMs: 45000 };
/** How long a sync vouches for bw's local copy, in seconds: a skill that asks for several absent
 *  keys in a row pays one sync, not one for each. */
const SYNC_FRESH_SECONDS = 60;
const syncStamp = () => join(dirname(sessionFile()), "bw-synced");

/**
 * Bring the server's state into bw's LOCAL copy of the vault. bw reads that copy and nothing else,
 * and brings nothing back by itself: a key granted, shared or added elsewhere since the last sync
 * is not in it (04/12/2026: a key an administrator had just granted read as "absent" on the
 * collaborator's computer, and a skill that reads "absent" offers to add a key that exists).
 *
 * Forced: an unforced `bw sync` can decide nothing changed and skip what was shared since (seen on
 * a collection the person already held, project-space.mjs). At most once a minute unless `always`
 * (an unlock): the stamp sits beside the session. Never throws, and a sync that fails is never
 * taken for a fresh copy.
 * @returns {boolean} true when a sync just ran and worked: a second read is then worth it
 */
function refresh(token, { always = false } = {}) {
  if (!always) {
    try {
      if (Date.now() / 1000 - Number(readFileSync(syncStamp(), "utf8")) < SYNC_FRESH_SECONDS) return false;
    } catch {
      // No stamp yet: never synced from here.
    }
  }
  let worked = false;
  try {
    worked = runBw(["sync", "--force"], token, undefined, SYNC).status === 0;
  } catch {
    worked = false;
  }
  if (!worked) return false;
  try {
    writeFileSync(syncStamp(), String(Math.floor(Date.now() / 1000)));
  } catch {
    // Without its stamp the next absent key syncs again: slower, never wrong.
  }
  return true;
}

function fail(code, message) {
  const e = new Error(message);
  e.code = code;
  return e;
}

/**
 * Read a field from a vault item. Returns the value as a string.
 * Throws an Error with `.code` (2/3/4/5/1) on failure.
 */
export function getSecret(itemName, field = "value") {
  if (!ITEM_NAME.test(itemName)) throw fail(1, `Invalid item name: ${itemName}`);
  const { token } = readSession();
  try {
    return readField(itemName, field, token);
  } catch (e) {
    // "Absent" is only true of bw's local copy: before answering 4 or 5, bring the server's state
    // back once and read again (`refresh`). A sync that fails, or one done within the minute,
    // leaves the first answer as it is.
    if ((e?.code === 4 || e?.code === 5) && refresh(token)) return readField(itemName, field, token);
    throw e;
  }
}

/**
 * bw's items for a name, asked a second time when the first try failed on a session that is good.
 *
 * On 21/12/2026 two evening sources of a second brain said their key absent on an open vault, and
 * readings of the mail had failed the same way three times that week: bw had failed once (killed
 * at its 20 seconds on a loaded computer, or stopped by another bw), the check of the session
 * right after answered "open", and the reading was given up there. The check was asked again when
 * it did not answer, the reading never was. Now it is, once, after a pause and with a longer wait.
 *
 * Every reading that needed it goes to the journal, with what bw said on its ERROR output alone:
 * a list that was cut may have begun to write items, values included, on the other one.
 */
function listFor(itemName, token) {
  const tries = [];
  const ask = (options) => {
    const at = Date.now();
    const r = runBw(["list", "items", "--search", itemName], token, undefined, options);
    tries.push({ code: r.status, ms: Date.now() - at, kind: r.status === 0 ? "read" : r.status === null ? "silence" : classifyBwFailure(r) === "network" ? "network" : "other", said: firstLine(r.stderr) });
    return r;
  };
  const first = ask();
  if (first.status === 0) return first;
  // Distinguish "session no longer accepted by bw" (re-unlock, code 3) from other failures.
  // A confirmatory `unlock --check` tells us whether the session is actually usable; the error
  // wording isn't stable across bw versions, so we don't rely on regex alone.
  // "Not usable" is only said when bw answered so: a check that did not answer (a computer just
  // woken up) is a tool that does not answer, never a session to open again (checkToken).
  const check = isAuthFailure(first) ? { refused: true, answered: true } : checkToken(token);
  if (check.refused) throw fail(3, "Session no longer valid (run unlock).");
  if (!check.answered) throw fail(1, `The vault's tool did not answer: '${itemName}' was not read. The vault is not closed: try again in a moment.`);
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, CHECK.pausesMs[0]);
  const second = ask(READ_AGAIN);
  note({ event: "read", verdict: second.status === 0 ? "read" : "failed", why: second.status === 0 ? "answered-after-a-retry" : "failed-twice", tries }, { standIn: cliIsStandIn() });
  if (second.status === 0) return second;
  if (isAuthFailure(second)) throw fail(3, "Session no longer valid (run unlock).");
  throw fail(1, `The vault's tool failed twice: '${itemName}' was not read. The vault is not closed: try again in a moment.`);
}

/** One reading of bw's local copy, with getSecret's codes. */
function readField(itemName, field, token) {
  // Resolve by EXACT name via list+filter. bw's fuzzy `get item <name>` returns a WRONG item
  // when the requested name is a substring/prefix of another item's name (e.g. asking for
  // OPENAI when only OPENAI_ADMIN exists) -> it silently hands back the wrong secret. We list
  // and match on name equality instead. (Same root cause as the old `deleteSecret` bug.)
  const res = listFor(itemName, token);
  let candidates;
  try {
    candidates = JSON.parse(res.stdout || "[]");
  } catch {
    throw fail(1, "Could not parse bw items JSON");
  }
  // list succeeded -> the session is usable, so a missing exact match means the item is
  // genuinely absent (code 4), not an auth problem. A false "absent" would make a skill offer
  // to ADD a key that already exists, hence we only conclude this when the query itself worked.
  // Two items of that name (revue finale 1.9): the organisation's wins, as it does for a write
  // (putItem below), so a key renewed through the window is the one read back; two of the
  // organisation, or two personal ones, are an error, never a guess (rule 3 of the contract).
  // Only among the items that carry the field asked for (Enterprise bench, 06/11/2026): the
  // project's AI key is filed in the project's space under OPENROUTER, the name of the
  // organisation's management key. The project's item won, had no management_key, and the
  // management key read as absent as soon as one project had AI: /delete-project no longer
  // revoked the project's key, and a second project could not get one.
  const named = candidates.filter((i) => i.name === itemName);
  const carrying = named.filter((i) => (Array.isArray(i.fields) ? i.fields : []).some((f) => f.name === field));
  const matches = carrying.length ? carrying : named;
  const ofOrg = matches.filter((i) => i.organizationId);
  const own = matches.filter((i) => !i.organizationId);
  if (ofOrg.length > 1 || (!ofOrg.length && own.length > 1)) {
    throw fail(1, `Ambiguous: ${ofOrg.length > 1 ? ofOrg.length : own.length} items named '${itemName}'${ofOrg.length > 1 ? " in the organisation" : ""}`);
  }
  const item = ofOrg[0] ?? own[0];
  if (!item) throw fail(4, `Item '${itemName}' not found in vault`);
  const fields = Array.isArray(item.fields) ? item.fields : [];
  const match = fields.find((f) => f.name === field);
  if (!match) {
    const available = fields.map((f) => f.name).join(", ") || "(none)";
    throw fail(5, `Field '${field}' not found on '${itemName}'. Available: ${available}`);
  }
  return match.value;
}

/** Permanently delete a PERSONAL vault item by name: an organisation's item of the same name is
 *  never reached from here (the organisation side has its own verb, behind the guard). Throws
 *  { code } on failure. */
export function deleteSecret(itemName) {
  if (!ITEM_NAME.test(itemName)) throw fail(1, `Invalid item name: ${itemName}`);
  const { token } = readSession();
  // Resolve by EXACT name. `bw get item <name>` does a fuzzy search and fails with
  // "More than one result found" when the name is a PREFIX of another item's name
  // (e.g. OPENAI vs OPENAI_ADMIN) -> it would wrongly report "not found" and never delete.
  // We list + filter on exact name instead. A `sync` first avoids acting on a stale cache.
  runBw(["sync", "--quiet"], token, undefined, WRITE);
  const listed = runBw(["list", "items", "--search", itemName], token, undefined, WRITE);
  if (listed.status !== 0) {
    if (isAuthFailure(listed)) throw fail(3, "Session no longer valid. Run unlock.");
    throw fail(1, `Failed to query vault for '${itemName}'`);
  }
  const matches = JSON.parse(listed.stdout || "[]").filter((i) => i.name === itemName && !i.organizationId);
  if (matches.length === 0) throw fail(4, `Item '${itemName}' not found among your own items`);
  if (matches.length > 1) throw fail(1, `Ambiguous: ${matches.length} items named '${itemName}'`);
  const del = runBw(["delete", "item", matches[0].id, "--permanent"], token, undefined, WRITE);
  if (del.status !== 0) throw fail(1, `Failed to delete '${itemName}'`);
}

/** The inventory of the vault, WITHOUT ANY VALUE (contract: listItems, amended on 29/11/2026):
 *  each item's name, folder, service (from a "Service: X" note, nothing else of the notes) and the
 *  NAMES of its fields, each said secret or text. The values bw hands back stay in this process:
 *  only names leave it. Throws { code } as getSecret does. */
export function listItems() {
  const { token } = readSession();
  // The list is read in bw's local copy too: what was granted since the last sync would be missing.
  refresh(token);
  const res = runBw(["list", "items"], token);
  if (res.status !== 0) {
    const sessionUsable = runBw(["unlock", "--check", "--nointeraction"], token).status === 0;
    if (isAuthFailure(res) || !sessionUsable) throw fail(3, "Session no longer valid (run unlock).");
    throw fail(1, "Could not list the vault");
  }
  let items;
  let folders;
  try {
    items = JSON.parse(res.stdout || "[]");
    folders = JSON.parse(runBw(["list", "folders"], token).stdout || "[]");
  } catch {
    throw fail(1, "Could not parse bw JSON");
  }
  const folderName = new Map((Array.isArray(folders) ? folders : []).map((f) => [f.id, f.name]));
  return items
    .filter((i) => typeof i?.name === "string")
    .map((i) => {
      const service = /^Service: ([\p{L}\p{N} ._&'-]{1,60})$/u.exec(String(i.notes ?? "").split(/\r?\n/)[0] ?? "")?.[1] ?? null;
      const fields = (Array.isArray(i.fields) ? i.fields : []).map((f) => ({ name: String(f.name ?? ""), secret: f.type !== 0 }));
      // A login item: the names of what it holds, never what.
      if (i.login) for (const k of ["username", "password", "totp"]) if (i.login[k]) fields.push({ name: k, secret: k !== "username" });
      return { name: i.name, folder: folderName.get(i.folderId) ?? null, service, fields, updated: i.revisionDate ?? null };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Create or update an item NON-interactively (value supplied programmatically, not prompted).
 *  Used by the window once the values are typed, and when a value comes from a file (a
 *  downloaded service-account JSON), not a keystroke.
 *  fields: [{ name, value, type: "secret"|"text" }]. Returns "created" | "updated". Throws { code }. */
/** What the tool's `create` and `edit` read on their standard input: the object as JSON, in
 *  base64. That is all its `encode` command does, done here: every launch of the tool costs
 *  about 3 seconds whatever it does (measured on 10/12/2026), and a write took one or two more
 *  for this alone. */
const encode = (obj) => Buffer.from(JSON.stringify(obj), "utf8").toString("base64");

export function putItem(name, fields, { service, folder = "Global" } = {}) {
  if (!ITEM_NAME.test(name)) throw fail(1, `Invalid item name: ${name}`);
  const { token } = readSession();
  runBw(["sync", "--quiet"], token, undefined, WRITE);
  // A listing that fails is never "nothing there" (revue finale 1.9): taken as empty, it made a
  // second folder, or a second item next to the existing one. Refused before anything is written.
  const listedOk = (res, what) => {
    if (res.status !== 0) {
      if (isAuthFailure(res)) throw fail(3, "Session no longer valid. Run unlock.");
      throw fail(1, `Could not list the vault's ${what}: nothing was written for '${name}'.`);
    }
    try {
      return JSON.parse(res.stdout || "[]");
    } catch {
      throw fail(1, `Unreadable list of the vault's ${what}: nothing was written for '${name}'.`);
    }
  };
  const folders = listedOk(runBw(["list", "folders"], token, undefined, WRITE), "folders");
  let folderObj = folders.find((f) => f.name === folder);
  if (!folderObj) {
    const enc = encode({ name: folder });
    folderObj = JSON.parse(runBw(["create", "folder"], token, enc, WRITE).stdout || "null");
    if (!folderObj || !folderObj.id) throw fail(1, `Failed to create vault folder: ${folder}`);
  }
  const folderId = folderObj.id;
  const search = listedOk(runBw(["list", "items", "--search", name], token, undefined, WRITE), "items");
  // An item of that name can live in the PERSONAL vault (the folder above) or in a
  // COLLECTION of an organisation (Enterprise edition: the root keys are filed there). The
  // organisation's item wins: otherwise a rotation would create a personal duplicate next
  // to the shared item, and the two would diverge at the next key.
  // An item that already carries one of the fields written goes first (Enterprise bench,
  // 06/11/2026): a project's AI key lives in the project's space under OPENROUTER, and renewing
  // the organisation's management key must not merge it into that project's item.
  const named = search.filter((i) => i.name === name);
  const written = new Set(fields.map((f) => f.name));
  const carrying = named.filter((i) => (Array.isArray(i.fields) ? i.fields : []).some((f) => written.has(f.name)));
  const matches = carrying.length ? carrying : named;
  const existing = matches.find((i) => i.organizationId) || matches.find((i) => i.folderId === folderId);

  // MERGE the fields, never replace them. A vault item can carry fields this call does not
  // rewrite: set by another skill, by another edition of the plugin, or by hand. Replacing
  // the `fields` array would make those keys DISAPPEAR without anyone seeing it. Real case:
  // an item carrying a public key and a secret key, of which a skill rewrites only one, and
  // the other vanished without a word. The fields given here win over their namesakes.
  const given = fields.map((f) => ({ name: f.name, value: f.value, type: f.type === "text" ? 0 : 1, linkedId: null }));
  const byName = new Map((Array.isArray(existing?.fields) ? existing.fields : []).map((f) => [f.name, f]));
  for (const f of given) byName.set(f.name, f);

  // An organisation's item stays in its organisation and its collections: overwriting
  // organizationId with null would take it out of the shared collection (or make the edit
  // fail). A personal item keeps its folder. No effect for a person with no organisation.
  const payload = {
    organizationId: existing?.organizationId ?? null,
    ...(existing?.organizationId && Array.isArray(existing?.collectionIds) ? { collectionIds: existing.collectionIds } : {}),
    folderId: existing?.organizationId ? (existing?.folderId ?? null) : folderId,
    type: 2, name,
    notes: service ? `Service: ${service}` : (existing?.notes ?? null),
    favorite: false,
    fields: [...byName.values()],
    secureNote: { type: 0 }, login: null, card: null, identity: null, reprompt: 0,
  };
  const enc = encode(payload);
  const res = existing
    ? runBw(["edit", "item", existing.id], token, enc, WRITE)
    : runBw(["create", "item"], token, enc, WRITE);
  if (res.status !== 0) throw fail(1, `Failed to store '${name}'`);
  return existing ? "updated" : "created";
}

/** Returns "unlocked" | "locked" | "expired" | "unresponsive". Probes bw with the stored token so it reflects
 *  whether the vault is ACTUALLY usable, not just the file timestamp (a token can be revoked /
 *  rejected before its TTL_HOURS are over). We use `unlock --check`, which validates the token against the
 *  unlocked session and returns non-zero ("Vault is locked.") when it is NOT genuinely usable.
 *  Hardened with --nointeraction (+ BW_NOINTERACTION) so a stale token can NEVER make bw hang on
 *  an interactive master-password prompt - it fails fast as "expired" instead.
 *  NB: `bw sync` is deliberately NOT used here - it returns 0 even on an invalid token (it only
 *  pulls public data), so it would falsely report "unlocked".
 *  IMPORTANT: this is the ONLY authoritative "is the vault open?" signal. Do NOT use the bare
 *  `bw status` (no token) to decide - it ALWAYS reports "locked" because the bw daemon holds no
 *  persistent unlocked session of its own; only this Hypervibe token unlocks it. */
export function sessionStatus() {
  let token;
  try {
    token = readSession().token;
  } catch (e) {
    return e.code === 3 ? "expired" : "locked";
  }
  // Token present but rejected by bw -> expired/revoked rather than "never logged in". A check
  // that never got an answer (bw silent until its timeout, or its server out of reach) is no
  // session refused: "unresponsive", which no caller may read as a vault to open again
  // (22/12/2026: on a computer at 93 % of its processor, bw took 20 to 45 s to answer, and a
  // deletion was refused three times on a vault said "expired" while it was open).
  const check = checkToken(token);
  return check.open ? "unlocked" : check.answered ? "expired" : "unresponsive";
}

/** A check of the session: how long one try waits for bw, the pauses between tries, and how long
 *  the whole check may take. One try waits as long as a read that is asked again (READ_AGAIN):
 *  on a busy computer bw answered in 20 to 45 s, and a try cut at 20 s was a silence while the
 *  session was good (22/12/2026). Two silences are still the last, so a caller waits about a
 *  minute and a half at most for the vault's state, and is told "unresponsive", never "expired". */
let CHECK = { timeoutMs: 45000, pausesMs: [2000, 5000, 10000], budgetMs: 100000 };
/** Recettes only: shorter waits, so that a tool that does not answer is played in a second. */
export function useCheckForRecette(settings) {
  CHECK = { ...CHECK, ...settings };
}

/**
 * Whether bw accepts the session's token. The vault is said closed only when bw says so.
 *
 * One check that failed used to be "closed", whatever had failed. On 11/12/2026 the person was
 * asked for their master password twice in a week on a session one hour and five hours old, each
 * time right after the computer woke; the journal then caught the cause the same evening: bw
 * answers `unlock --check` only after asking its server for its settings, and without a network
 * it fails in two seconds ("Unable to fetch ServerConfig ... FetchError"), which is a network that
 * is not there yet, not a session refused. So:
 *   - bw says the session is not accepted (isAuthFailure): closed, at once;
 *   - bw could not reach its server (classifyBwFailure: "network"), or did not answer at all
 *     (killed at its timeout: status null): asked again, up to four times in all, after 2, 5
 *     then 10 seconds: the time a computer that wakes up takes to find its network. A second
 *     silence is the last: each can last the whole timeout;
 *   - bw failed on anything else: asked once more, then closed, as before.
 * A check that ends on a network or a silence answers `answered: false`, which no caller may read
 * as a session refused. Every verdict that is not a plain "open at the first try" goes to the
 * journal (journal.mjs): what bw answered, in how long, at which try. Never the token.
 * @returns {{open: boolean, refused: boolean, answered: boolean}}
 */
function checkToken(token) {
  const started = Date.now();
  const tries = [];
  const said = (verdict, why) => note({ event: "verdict", verdict, why, tries }, { standIn: cliIsStandIn() });
  let silences = 0;
  let others = 0;
  let last = "other";
  for (;;) {
    const at = Date.now();
    const r = runBw(["unlock", "--check", "--nointeraction"], token, undefined, { timeoutMs: CHECK.timeoutMs });
    last = r.status === 0 ? "open" : r.status === null ? "silence" : classifyBwFailure(r) === "network" ? "network" : isAuthFailure(r) ? "refused" : "other";
    tries.push({ code: r.status, ms: Date.now() - at, kind: last, said: firstLine(r.stderr || r.stdout) });
    if (last === "open") {
      if (tries.length > 1) said("open", "answered-after-a-retry");
      return { open: true, refused: false, answered: true };
    }
    if (last === "refused") {
      said("closed", "refused");
      return { open: false, refused: true, answered: true };
    }
    if (last === "silence") silences += 1;
    if (last === "other") others += 1;
    const pause = CHECK.pausesMs[tries.length - 1];
    if (pause === undefined || silences >= 2 || others >= 2 || Date.now() - started + pause + CHECK.timeoutMs > CHECK.budgetMs) break;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, pause);
  }
  const answered = last === "other";
  said("closed", last === "network" ? "no-network" : last === "silence" ? "no-answer" : "failed");
  return { open: false, refused: answered, answered };
}

// ─── The interactive side: runs INSIDE the window launch.mjs opens ────────────

// Defensive JSON parse: bw output can be empty/whitespace on a cold start -> fall back, never throw.
const parseJson = (s, fallback) => {
  try { const t = (s || "").trim(); return t ? JSON.parse(t) : fallback; }
  catch { return fallback; }
};

/** Make sure `bw` is installed and runnable, installing it ONCE when it is not. This is what
 *  makes a missing tool self-heal instead of dead-ending the person. */
async function ensureReady(io) {
  if (cliRuns()) return;
  io.log(io.t("installing"));
  io.log(await ensureCli());
  if (!cliRuns()) throw new Error(io.t("cliMissing"));
}

/** The server a window asks before anything is typed, and how it asks (scripts/vault/offline.mjs):
 *  the server bw is set to, read in its folder without running bw. A recette's io brings both; a
 *  recette's stand-in CLI without them never reaches the network nor the machine's bw folder. */
function serverOf(io, chosen) {
  if (io.server) return io.server;
  if (chosen) return chosen;
  return cliIsStandIn() ? meta.defaultServer : configuredServer();
}
const probeOf = (io) => io.probe ?? (cliIsStandIn() ? async () => true : serverAnswers);

/** Before a value is typed for the vault (the window's `add`), and again after a write that failed:
 *  without its server, bw cannot write, and the window says so (an error marked offline). */
export async function checkOnline(io) {
  await requireServer(serverOf(io), io.t("offlineSave"), { probe: probeOf(io) });
}

/** First sign-in on this machine. `io.flags.server` chooses the server (EU cloud by default,
 *  a self-hosted one otherwise). */
export async function interactiveLogin(io) {
  await ensureReady(io);
  const server = serverOf(io, io.flags.server || meta.defaultServer);
  const probe = probeOf(io);
  // No server, no sign-in: said before anything is asked (scripts/vault/offline.mjs).
  await requireServer(server, io.t("offline"), { probe });
  let status = parseJson(runBwInteractive(["status"]).stdout, {});
  if (!status.serverUrl || status.serverUrl !== server) {
    if (status.status && status.status !== "unauthenticated") runBwInteractive(["logout"]);
    runBwInteractive(["config", "server", server]);
    status = parseJson(runBwInteractive(["status"]).stdout, {});
  }
  if (status.status && status.status !== "unauthenticated") {
    io.log(io.t("alreadyLoggedIn", { email: status.userEmail, server: status.serverUrl }));
    return;
  }
  // Collect email (visible) and master password OURSELVES so the password field shows
  // masking stars - exactly like unlock/add. If we delegated the whole prompt to
  // `bw login` (inherit), bw's own password input is FULLY hidden (no stars at all),
  // which feels broken to users. We pass the password via env (--passwordenv) and let
  // bw handle only the 2FA step interactively (it prompts by itself when 2FA is on).
  let email = await io.promptVisible(io.t("email"));
  if (!email) throw new Error(io.t("emailRequired"));
  // The 2FA explanation is a one-time briefing, not a status line: print it once, before the
  // first attempt, so a retry does not bury bw's own error message under four lines of prose.
  io.log("");
  io.log(io.t("twoFactorIntro"));
  io.log(io.t("twoFactorWhere"));
  io.log(io.t("twoFactorMail"));
  io.log(io.t("twoFactorType"));
  // A wrong password, a mistyped 2FA code or a typo in the email is the ORDINARY case. We
  // re-ask HERE instead of closing the window and making the person launch the whole sign-in
  // again. The email is kept between attempts and Enter accepts it, so only what was actually
  // wrong has to be typed a second time.
  //
  // bw writes its own error on the screen (stdio inherited, for its 2FA question), so a failure is
  // read by asking the server again (failureKind): a network never counts as a try.
  const signedIn = await tryAttempts({
    max: io.maxAttempts,
    offline: io.t("offline"),
    kindOf: (res) => failureKind(res, { server, probe }),
    ask: async (attempt) => {
      if (attempt > 1) {
        const again = (await io.promptVisible(io.t("emailAgain", { email }))).trim();
        if (again) email = again;
      }
      return io.promptMasked(io.t("masterPassword"));
    },
    run: async (pwd) => {
      io.log("");
      io.log(io.t("signingIn"));
      io.log("");
      // inherit: keep stdin live so bw can prompt for the 2FA code if needed.
      const res = runBwInteractive(["login", email, "--passwordenv", "BW_PASSWORD_LOGIN"], {
        inherit: true, extraEnv: { BW_PASSWORD_LOGIN: pwd },
      });
      return res.status === 0 ? { ok: true, value: true } : { ok: false, res };
    },
    onRefused: (attempt) => io.log(io.t("signInRetry", { attempt, total: io.maxAttempts })),
  });
  if (signedIn) {
    io.log(io.t("signedIn"));
    return;
  }
  // Thrown = non-zero exit, so the caller knows no account got signed in.
  throw new Error(io.t("signInFailedFinal", { total: io.maxAttempts }));
}

/** Every later unlock: the master password, typed in the window, becomes a session of TTL_HOURS
 *  hours, whose real end is scheduled at once in the system's own scheduler (session.mjs,
 *  decision 20): a schedule that fails never undoes the unlock, it is said, and the session is
 *  locked all the same by the first read after its end, or at the next start of Claude Code. */
export async function interactiveUnlock(io) {
  await ensureReady(io);
  // The server first, before bw status (offline, every bw command first waits for it) and before
  // the password: without it the vault does not open, and the person is told so without being asked
  // anything (scripts/vault/offline.mjs).
  const server = serverOf(io);
  const probe = probeOf(io);
  await requireServer(server, io.t("offline"), { probe });
  // Distinguish "bw not found" from "genuinely not logged in". A null status means bw could not
  // run at all (resolution/PATH problem) - different message + non-zero exit so the caller does
  // NOT loop on unlock. `unauthenticated` means bw ran fine but no account is logged in here.
  const status = parseJson(runBwInteractive(["status"]).stdout, null);
  if (status === null) throw new Error(io.t("cliCannotRun"));
  if (!status.status || status.status === "unauthenticated") throw new Error(io.t("notSignedIn"));
  io.log(io.t("unlocking", { email: status.userEmail }));
  // A mistyped master password is the ORDINARY case, not an exception. Closing the window on the
  // first miss sent the person back to the conversation to have the whole step re-launched, just
  // to type one character differently. So we ask again HERE, in the same window: a typo, a caps
  // lock or the wrong keyboard layout is one retry away. We stop after maxAttempts instead of
  // looping forever - past that point the cause is rarely a typo (wrong account, forgotten
  // password), and an endless prompt would only hide it.
  //
  // What failed is read in what bw said and in the server asked again (failureKind): a network never
  // counts as a try and never shows as a wrong password (the author, 18/11/2026: three right master
  // passwords refused, offline).
  const token = await tryAttempts({
    max: io.maxAttempts,
    offline: io.t("offline"),
    signedOut: io.t("notSignedIn"),
    kindOf: (res) => failureKind(res, { server, probe }),
    ask: () => io.promptMasked(io.t("masterPassword")),
    run: async (pwd) => {
      const res = runBwInteractive(["unlock", "--passwordenv", "BW_PASSWORD_UNLOCK", "--raw"], {
        extraEnv: { BW_PASSWORD_UNLOCK: pwd },
      });
      const value = (res.stdout || "").trim();
      return value ? { ok: true, value } : { ok: false, res };
    },
    onRefused: (attempt) => io.log(io.t("unlockWrongPassword", { attempt, total: io.maxAttempts })),
  });
  if (token) {
    const ts = writeSession(token);
    note({ event: "unlocked", session: ts, askedBy: io.flags?.for ?? null }, { standIn: cliIsStandIn() });
    io.log(io.t("unlocked"));
    const scheduled = scheduleLock({ at: ts });
    if (!scheduled.ok) io.log(io.t("lockNotScheduled", { detail: scheduled.detail || "?" }));
    // An unlock opens bw's local copy as it was left: bring back what changed while it was closed.
    // A sync that fails never undoes the unlock (the next absent key syncs again).
    refresh(token, { always: true });
    return;
  }
  // Thrown = non-zero exit, so the caller knows the vault stayed closed and does not loop blindly.
  throw new Error(io.t("unlockFailedFinal", { total: io.maxAttempts }));
}

// ─── Common verbs ─────────────────────────────────────────────────────────────

/** The common verb's shape, {clis, secrets}, like every other module (final review 1.12): the
 *  vault's own tool, and no key (the vault is where the keys are). */
export function requirements() {
  return { clis: [{ name: meta.cli, label: `${meta.displayName} CLI`, install: "the module itself (vault.mjs install)", version: `${meta.cli} --version` }], secrets: [] };
}

/** Which account is signed in on this machine, without unlocking anything. */
export function status() {
  const s = parseJson(runBw(["status"]).stdout, null);
  if (!s || !s.status || s.status === "unauthenticated") return { signedIn: false, account: null, server: s?.serverUrl ?? null };
  return { signedIn: true, account: s.userEmail ?? null, server: s.serverUrl ?? null };
}

/** The vault's line in the global CLAUDE.md (lot 8, step 7d: the module's, no longer the
 *  catalogue's). Its earlier wordings, and the other vault's line, are known by their fingerprints:
 *  an untouched copy of any of them becomes this one; a copy the person edited stays theirs. */
export function rules() {
  return [
    {
      id: "vault-global-keys",
      scope: "global",
      // The first line of the global block, as it was in the catalogue: an installed block keeps its order.
      place: "first",
      text: "Coffre-fort (Bitwarden) : les clés GLOBALES réutilisées entre projets y vivent, jamais en clair ni dans le chat. Lire `scripts/vault/vault.mjs get <SERVICE> <champ>`, ajouter `launch.mjs add` (fenêtre masquée). Les secrets d'un projet restent dans son `.env`.",
      previousShas: ["3bfcab49c43b", "cc9875e6ef36", "9e74f4b48b17"],
      // The long wording of 2.x, with its placeholder written as the real folder of a version (seen
      // on 2026-11-09): known by the fingerprint of its path-free form (managed-block.mjs).
      previousBareShas: ["a6b0945a604f"],
    },
  ];
}

/** The facade's `sweep`, at the start of every session of Claude Code (the SessionStart hook of
 *  hooks/hooks.json, decision 20): a session older than TTL_HOURS is locked for real, in a process
 *  of its own, and the answer says so in one line; otherwise nothing, at once. It reads the session's
 *  file, never runs bw itself, never throws. */
export function sweep() {
  try {
    const r = sweepSession();
    if (r.action !== "locking") return { action: "none" };
    return { action: "ending", message: `The vault's session was more than ${TTL_HOURS} h old: it is being locked now. The next key read opens the unlock window, as usual.` };
  } catch {
    return { action: "none" };
  }
}

export function subprocessor() {
  return null;
}

// ─── What the window says. Written WITHOUT accents on purpose, see scripts/vault/i18n.mjs. ───

export const strings = {
  en: {
    installing: "Vault tool not found, running automatic installation...\n",
    cliMissing: "The vault tool was not found and automatic installation failed. Check your connection, or install it manually: https://bitwarden.com/help/cli/",
    cliCannotRun: "Cannot run the vault tool. Set up the vault again to reinstall it.",
    email: "Email: ",
    emailRequired: "An email address is required.",
    masterPassword: "Master password: ",
    alreadyLoggedIn: "Already signed in as {email} on {server}.",
    signingIn: "Signing in...",
    twoFactorIntro: "If two-factor authentication (2FA) is enabled on your account, a CODE will be requested right after.",
    twoFactorWhere: "  - Depending on your setup, this code arrives either in your authenticator app (Google Authenticator, etc.),",
    twoFactorMail: "    or by EMAIL (check your inbox, the message arrives at sign-in time).",
    twoFactorType: "  - Type the code into this window, then Enter.",
    emailAgain: "Email [{email}] (Enter to keep it): ",
    signInRetry: "\nSign-in failed, wrong password or 2FA code? (attempt {attempt} of {total}). Try again.\n",
    signInFailedFinal: "Sign-in failed {total} times in a row. Start the operation again to retry.",
    signedIn: "\nSigned in. Next step: unlock.",
    notSignedIn: "No account is signed in on this machine. Sign in first, before unlocking.",
    unlocking: "Unlocking the vault for {email}...",
    unlockWrongPassword: "\nWrong master password (attempt {attempt} of {total}). Try again.\n",
    unlockFailedFinal: "Wrong master password {total} times in a row. Start the operation again to retry.",
    unlocked: `Vault unlocked for ${TTL_HOURS}h: after that, it locks itself again.`,
    lockNotScheduled: `The automatic lock in ${TTL_HOURS}h could not be scheduled on this computer ({detail}). The vault will still lock itself at the first key read, or at the first start of Claude, after ${TTL_HOURS}h.`,
  },
  fr: {
    installing: "Outil de coffre introuvable, installation automatique en cours...\n",
    cliMissing: "L'outil de coffre est introuvable et l'installation automatique a echoue. Verifie ta connexion, ou installe-le manuellement : https://bitwarden.com/help/cli/",
    cliCannotRun: "Impossible de lancer l'outil de coffre. Relance la configuration du coffre pour le reinstaller.",
    email: "Email : ",
    emailRequired: "Une adresse email est necessaire.",
    masterPassword: "Mot de passe maitre : ",
    alreadyLoggedIn: "Deja connecte en tant que {email} sur {server}.",
    signingIn: "Connexion en cours...",
    twoFactorIntro: "Si la double authentification (2FA) est active sur ton compte, un CODE va etre demande juste apres.",
    twoFactorWhere: "  - Selon ta configuration, ce code arrive soit dans ton application d'authentification (Google Authenticator, etc.),",
    twoFactorMail: "    soit par EMAIL (regarde ta boite, le message arrive au moment de la connexion).",
    twoFactorType: "  - Saisis le code dans cette fenetre, puis Entree.",
    emailAgain: "Email [{email}] (Entree pour le garder) : ",
    signInRetry: "\nEchec de la connexion, mauvais mot de passe ou mauvais code 2FA ? (essai {attempt} sur {total}). Reessaie.\n",
    signInFailedFinal: "Echec de la connexion {total} fois de suite. Relance l'operation pour reessayer.",
    signedIn: "\nLa connexion a reussi. Etape suivante : le deverrouillage.",
    notSignedIn: "Aucun compte n'est connecte sur cette machine. Connecte-toi d'abord, avant de deverrouiller.",
    unlocking: "Deverrouillage du coffre pour {email}...",
    unlockWrongPassword: "\nMot de passe maitre incorrect (essai {attempt} sur {total}). Reessaie.\n",
    unlockFailedFinal: "Mot de passe maitre incorrect {total} fois de suite. Relance l'operation pour reessayer.",
    unlocked: `Le coffre est ouvert pour ${TTL_HOURS}h : ensuite, il se referme tout seul.`,
    lockNotScheduled: `La fermeture automatique dans ${TTL_HOURS}h n'a pas pu etre programmee sur cet ordinateur ({detail}). Le coffre se refermera quand meme a la premiere lecture d'une cle, ou au premier lancement de Claude, apres ${TTL_HOURS}h.`,
  },
};
