// 1Password - the vault module (personal side).
//
// Implements scripts/vault/contract.mjs on top of the 1Password CLI (`op`). Nothing outside
// this folder knows that the vault is 1Password: skills and scripts go through the facade.
//
// Built from the documentation, in front of a stand-in CLI (scripts/tests/fixtures/
// fake-op.mjs) that reproduces what matters: a session that can be refused, values that
// come back CONCEALED unless asked otherwise, an edit that REPLACES the item wholesale.
//
// RUN AGAINST A REAL ACCOUNT on 18/09/2026 (individual account on my.1password.eu, Windows,
// CLI 2.39.0, "session" way): installation, first sign-in and later unlock in the window,
// a session accepted from another process, secure notes with section-less fields, values
// byte for byte (multi-line, quotes, accents, 4000 characters), merge, archive on delete,
// a refused session answered 3. What the real run corrected is said where it was fixed
// (cli.mjs: where winget puts the binary, the address written with its protocol;
// install.mjs: the winget alias). NOT seen yet: the "app" way, macOS and Linux, the natural
// end of a session after 30 minutes (a refused token was used instead), an account whose
// members cannot create vaults.
//
// How an item is kept: a Secure Note in the space of the manifest (default "Hypervibe"),
// titled like the item (MY_SERVICE), one custom field per key (label = the field's name,
// CONCEALED for a secret, STRING for a text), tagged `hypervibe`.
//
// Two choices made for an agent's hands:
//   - a deletion ARCHIVES the item (the person restores it from the application's
//     Archive), it never destroys it;
//   - nothing is decided from the WORDING of an error of the CLI. "Signed in?" is the
//     exit code of `whoami`, "does the space exist?" is asked of `vault list`. The wording
//     only ever improves a message.

import { cliRuns, config, isAuthFailure, runOp, runOpInteractive, sameAddress } from "./cli.mjs";
import { ensureCli, MANUAL_INSTALL } from "./install.mjs";
import { forgetSessionFile, parseSignin, readSessionFile, writeSessionFile } from "./session.mjs";

export { ensureCli };

export const meta = {
  capability: "vault",
  provider: "onepassword",
  displayName: "1Password",
  cli: "op",
  setup: "SETUP.md",
  notApplicable: ["inventory", "quotas", "snapshot", "remove"],
};

const ITEM_NAME = /^[A-Za-z0-9_]+$/;
const WRITE = { timeoutMs: 90000 };

function fail(code, message) {
  const e = new Error(message);
  e.code = code;
  return e;
}

/** A failed call, turned into the contract's codes: 2 never signed in here, 3 a session
 *  that is no longer accepted, 1 anything else. */
function failure(res, what) {
  if (isAuthFailure(res)) {
    return config().auth === "session" && readSessionFile()
      ? fail(3, "Session no longer valid (run unlock).")
      : fail(2, "Vault locked (not signed in). Run unlock.");
  }
  return fail(1, `${what}: ${(res.stderr || res.stdout || "unknown error").trim().split(/\r?\n/)[0]}`);
}

function json(res, what) {
  try {
    return JSON.parse(res.stdout || "null");
  } catch {
    throw fail(1, `${what}: unreadable answer from the CLI`);
  }
}

function signedIn() {
  return runOp(["whoami", "--format", "json"]).status === 0;
}

/** Refuses early, with the right code, when nothing can be read: every verb starts here,
 *  so that "absent" (4) is only ever answered by a lookup that really ran. */
function ready() {
  const res = runOp(["whoami", "--format", "json"]);
  if (res.status === 0) return;
  // A machine that is offline is not a closed vault: opening a window would not help.
  if (!isAuthFailure(res) && /network|connection|timed? ?out|dial tcp|no such host|unreachable/i.test(res.stderr)) {
    throw fail(1, `1Password could not be reached: ${res.stderr.trim().split(/\r?\n/)[0]}`);
  }
  throw config().auth === "session" && readSessionFile()
    ? fail(3, "Session no longer valid (run unlock).")
    : fail(2, "Vault locked (not signed in). Run unlock.");
}

/** Does the space of the manifest exist? Asked of the CLI's own list, by exact name or
 *  id, never read in the wording of an error. */
function spaceExists() {
  const res = runOp(["vault", "list", "--format", "json"]);
  if (res.status !== 0) throw failure(res, "Could not list the spaces of the account");
  const space = config().space;
  return (json(res, "vault list") ?? []).some((v) => v.name === space || v.id === space);
}

/** The items of the space whose title is EXACTLY `name`. A title is matched here, never
 *  by the CLI: asking it for OPENAI must never hand back OPENAI_ADMIN. */
function itemsNamed(name, { missingSpace = [] } = {}) {
  const res = runOp(["item", "list", "--vault", config().space, "--format", "json"]);
  if (res.status !== 0) {
    // A space that does not exist yet holds no item: the lookup ran, the item is absent.
    // (A writer asks to be told, with `missingSpace: null`, so that it can create it.)
    if (!isAuthFailure(res) && !spaceExists()) return missingSpace;
    throw failure(res, "Could not list the vault's items");
  }
  return (json(res, "item list") ?? []).filter((i) => i.title === name);
}

function fullItem(id, { reveal = false } = {}) {
  const args = ["item", "get", id, "--vault", config().space, "--format", "json"];
  let res = runOp(reveal ? [...args, "--reveal"] : args);
  // An older CLI has no --reveal and never conceals: ask again without it.
  if (reveal && res.status !== 0 && /unknown flag|reveal/i.test(res.stderr)) res = runOp(args);
  if (res.status !== 0) throw failure(res, "Could not read the item");
  return json(res, "item get");
}

export function sessionStatus() {
  if (signedIn()) return "unlocked";
  return config().auth === "session" && readSessionFile() ? "expired" : "locked";
}

/** The facade's `sweep`, at the start of a session of Claude Code (decision 20): 1Password's tool
 *  ends its own sessions (after a time without use, or with the application that authorised it),
 *  and a token left in this module's file opens nothing once 1Password has ended it. Nothing to
 *  end here, at once. */
export function sweep() {
  return { action: "none" };
}

export function getSecret(itemName, field = "value") {
  if (!ITEM_NAME.test(itemName)) throw fail(1, `Invalid item name: ${itemName}`);
  ready();
  const found = itemsNamed(itemName);
  if (!found.length) throw fail(4, `Item '${itemName}' not found in vault`);
  if (found.length > 1) throw fail(1, `Ambiguous: ${found.length} items named '${itemName}'`);
  // The short way first: one call, the field read by its label through the ids the listing
  // has just given (so the item is the one matched HERE, exactly). `op read` always gives
  // the real value. On the first real account each call to the service took about a
  // second: this saves one read in three.
  if (/^[A-Za-z0-9_.-]+$/.test(field)) {
    const direct = runOp(["read", "--no-newline", `op://${found[0].vault?.id ?? config().space}/${found[0].id}/${field}`]);
    if (direct.status === 0) return direct.stdout;
  }
  // It did not answer: look at the item, to say why (an absent field is 5) or to read
  // through the reference the CLI itself gives for that field (a field inside a section).
  const item = fullItem(found[0].id);
  const fields = Array.isArray(item.fields) ? item.fields : [];
  const match = fields.find((f) => f.label === field);
  if (!match) {
    const available = fields.filter((f) => f.purpose !== "NOTES").map((f) => f.label).join(", ") || "(none)";
    throw fail(5, `Field '${field}' not found on '${itemName}'. Available: ${available}`);
  }
  // The value is read through its reference: `op read` always gives the real value,
  // where `op item get` may give a concealed placeholder.
  const reference = match.reference ?? `op://${config().space}/${found[0].id}/${match.id ?? match.label}`;
  const res = runOp(["read", "--no-newline", reference]);
  if (res.status !== 0) throw failure(res, `Could not read '${field}' of '${itemName}'`);
  return res.stdout;
}

/** The inventory of the space, WITHOUT ANY VALUE (contract: listItems, amended on 29/11/2026).
 *  The listing gives no field: each item is read WITHOUT --reveal, for the names of its fields
 *  only, so a concealed value never even reaches this process (one call per item: slow on a large
 *  space, never wrong). Where it is filed is its tag other than "hypervibe", as putItem writes it. */
export function listItems() {
  ready();
  const res = runOp(["item", "list", "--vault", config().space, "--format", "json"]);
  if (res.status !== 0) {
    // A space that does not exist yet holds no item: the lookup ran, the inventory is empty.
    if (!isAuthFailure(res) && !spaceExists()) return [];
    throw failure(res, "Could not list the vault's items");
  }
  return (json(res, "item list") ?? [])
    .filter((i) => typeof i?.title === "string")
    .map((i) => {
      const item = fullItem(i.id);
      const all = Array.isArray(item.fields) ? item.fields : [];
      const notes = all.find((f) => f.purpose === "NOTES");
      const service = /^Service: ([\p{L}\p{N} ._&'-]{1,60})$/u.exec(String(notes?.value ?? "").split(/\r?\n/)[0] ?? "")?.[1] ?? null;
      const fields = all.filter((f) => f.purpose !== "NOTES").map((f) => ({ name: String(f.label ?? ""), secret: f.type === "CONCEALED" }));
      const folder = (Array.isArray(i.tags) ? i.tags : []).find((t) => t !== "hypervibe") ?? null;
      return { name: i.title, folder, service, fields, updated: i.updated_at ?? item.updated_at ?? null };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function deleteSecret(itemName) {
  if (!ITEM_NAME.test(itemName)) throw fail(1, `Invalid item name: ${itemName}`);
  ready();
  const found = itemsNamed(itemName);
  if (!found.length) throw fail(4, `Item '${itemName}' not found`);
  if (found.length > 1) throw fail(1, `Ambiguous: ${found.length} items named '${itemName}'`);
  // Archived, not destroyed: the item leaves every listing (so a read answers 4), and the
  // person can still restore it from the application's Archive.
  const res = runOp(["item", "delete", found[0].id, "--vault", config().space, "--archive"], WRITE);
  if (res.status !== 0) throw failure(res, `Failed to delete '${itemName}'`);
}

function ensureSpace() {
  if (spaceExists()) return;
  const space = config().space;
  const res = runOp(["vault", "create", space, "--format", "json"], WRITE);
  if (res.status !== 0) {
    throw fail(1, `The space '${space}' does not exist and could not be created (${(res.stderr || "no detail").trim().split(/\r?\n/)[0]}). Create a vault named '${space}' in the 1Password application, or choose an existing one (vault.mjs use onepassword --space <name>).`);
  }
}

export function putItem(name, fields, { service, folder = "Global" } = {}) {
  if (!ITEM_NAME.test(name)) throw fail(1, `Invalid item name: ${name}`);
  ready();
  // A listing that answers proves the space exists: it is only looked for, and created,
  // when the listing says it is not there (one call less on every write but the first).
  let found = itemsNamed(name, { missingSpace: null });
  if (found === null) {
    ensureSpace();
    found = [];
  }
  if (found.length > 1) throw fail(1, `Ambiguous: ${found.length} items named '${name}'`);
  const given = fields.map((f) => ({ label: f.name, value: f.value, type: f.type === "text" ? "STRING" : "CONCEALED" }));

  let payload;
  if (found.length) {
    // MERGE, never replace (contract, rule 4). The CLI's edit REPLACES the item with what
    // it is handed, so the item is read WITH its real values (--reveal), the given fields
    // are laid over it, and the whole goes back. Sending back a concealed placeholder
    // would destroy a key in silence: the write is reread below before it is trusted.
    const current = fullItem(found[0].id, { reveal: true });
    const now = Array.isArray(current.fields) ? current.fields : [];
    // Before anything is sent back: the secrets this call does NOT rewrite must have come
    // back with their REAL value. Revealing is a property of the whole answer, so ONE of
    // them is checked against `op read`, which never conceals: a witness. A CLI that
    // conceals in spite of --reveal stops here, the item untouched.
    const witness = now.find((f) => f.type === "CONCEALED" && f.value && !given.some((g) => g.label === f.label));
    if (witness) {
      const real = runOp(["read", "--no-newline", witness.reference ?? `op://${config().space}/${found[0].id}/${witness.id ?? witness.label}`]);
      if (real.status !== 0 || real.stdout !== witness.value) {
        throw fail(1, `'${name}' was NOT modified: this version of the CLI does not give back the real value of '${witness.label}', and writing would have replaced it. Update the 1Password CLI, or add the field in the 1Password application.`);
      }
    }
    for (const g of given) {
      const at = now.find((f) => f.label === g.label);
      if (at) Object.assign(at, { value: g.value, type: g.type });
      else now.push(g);
    }
    const notes = now.find((f) => f.purpose === "NOTES");
    if (service && notes) notes.value = `Service: ${service}`;
    payload = { ...current, fields: now };
  } else {
    payload = {
      title: name,
      category: "SECURE_NOTE",
      tags: ["hypervibe", folder],
      fields: [{ id: "notesPlain", type: "STRING", purpose: "NOTES", label: "notesPlain", value: service ? `Service: ${service}` : "" }, ...given],
    };
  }

  // The values travel on stdin, never in the argument list.
  const args = found.length
    ? ["item", "edit", found[0].id, "--vault", config().space, "--format", "json"]
    : ["item", "create", "--vault", config().space, "--format", "json", "-"];
  const res = runOp(args, { ...WRITE, input: JSON.stringify(payload) });
  if (res.status !== 0) throw failure(res, `Failed to store '${name}'`);

  // Trust only what reads back: every field that should be there, with its value.
  const id = found.length ? found[0].id : json(res, "item create")?.id;
  const after = fullItem(id, { reveal: true });
  const expected = new Map((payload.fields ?? []).filter((f) => f.purpose !== "NOTES").map((f) => [f.label, f.value]));
  for (const [label, value] of expected) {
    const back = (after.fields ?? []).find((f) => f.label === label);
    if (!back || back.value !== value) throw fail(1, `'${name}' was written but does not read back as expected (field '${label}'). Check it in 1Password before using it.`);
  }
  return found.length ? "updated" : "created";
}

// ─── The interactive side: runs INSIDE the window launch.mjs opens ────────────

async function ensureReady(io) {
  if (cliRuns()) return;
  io.log(io.t("installing"));
  io.log(await ensureCli());
  if (!cliRuns()) throw new Error(io.t("cliMissing", { url: MANUAL_INSTALL }));
}

// 1Password's CLI asks its own questions: it reads the Secret Key and the password from
// its own console prompt, and refuses them from another program (seen on the first real
// account, Windows, CLI 2.39.0: answers handed on its standard input were refused, the same
// reason it fails in Git Bash without winpty). Asking them in the window first only made
// the person type everything twice. So the window FRAMES the CLI's questions: it says
// beforehand what will be asked and that the password shows nothing (no star is possible
// there), then lets the CLI ask, once. Its prompt shows the Secret Key in clear while it is
// typed: the window is cleared as soon as that prompt is over, so that the key does not stay
// on screen, where a copy of the window would carry it away.

/** One sign-in through the CLI's own prompts. Only what it prints on its standard output
 *  comes back here: that is where the session token is, and it is never shown. */
function signInOnce(args) {
  const res = runOpInteractive(args, { capture: true });
  const session = res.status === 0 ? parseSignin(res.stdout) : null;
  if (!session) return false;
  writeSessionFile(session.name, session.token);
  if (signedIn()) return true;
  forgetSessionFile();
  return false;
}

function knownAccounts() {
  return json(runOp(["account", "list", "--format", "json"]), "account list") ?? [];
}

/** Is THE account of this vault known to the CLI of this machine? */
function accountKnown(address = config().account) {
  const accounts = knownAccounts();
  return address ? accounts.some((a) => sameAddress(a.url) === sameAddress(address)) : accounts.length > 0;
}

/** Forget the copy of the account the CLI keeps on this machine (its Secret Key included),
 *  after ending its session. Local: the account itself is untouched. */
function forgetThisAccount() {
  runOp(["signout"]);
  forgetSessionFile();
  const { account } = config();
  const known = knownAccounts();
  const target = account ? known.find((a) => sameAddress(a.url) === account) : known.length === 1 ? known[0] : null;
  if (target) runOp(["account", "forget", target.account_uuid ?? target.shorthand ?? sameAddress(target.url)]);
}

/** Three tries at most. An account the CLI does not know yet is added AND signed in by the
 *  same call, for one password. */
async function signInFromTheWindow(io) {
  const { account } = config();
  for (let tries = 1; tries <= io.maxAttempts; tries++) {
    const adding = !accountKnown(account);
    io.log(io.t(adding ? "addingAccount" : "typePassword"));
    const args = adding
      ? account ? ["account", "add", "--address", account, "--signin"] : ["account", "add", "--signin"]
      : account ? ["signin", "--account", account] : ["signin"];
    const ok = signInOnce(args);
    // The Secret Key was just typed in clear: it leaves the screen, whatever the outcome.
    if (adding) io.clear?.();
    if (ok) return true;
    if (tries < io.maxAttempts) io.log(io.t(adding ? "addRetry" : "signInRetry", { attempt: tries, total: io.maxAttempts }));
  }
  return false;
}

/** The "app" way: the desktop application shows its own prompt. */
function signInThroughTheApp() {
  const { account } = config();
  const res = runOpInteractive(account ? ["signin", "--account", account] : ["signin"]);
  return res.status === 0 && signedIn();
}

/** First sign-in on this machine. With `--again`, the copy of the account kept here is
 *  forgotten first (a Secret Key regenerated since leaves that copy stale). */
export async function interactiveLogin(io) {
  await ensureReady(io);
  if (config().auth === "app") {
    if (signedIn()) return void io.log(io.t("alreadySignedIn"));
    io.log(io.t("appIntegration"));
    if (signInThroughTheApp()) return void io.log(io.t("signedIn"));
    throw new Error(io.t("signInFailedFinal", { total: 1 }));
  }
  if (io.flags?.again === "true") {
    forgetThisAccount();
    io.log(io.t("forgotten"));
  } else if (signedIn()) {
    return void io.log(io.t("alreadySignedIn"));
  }
  if (await signInFromTheWindow(io)) return void io.log(io.t("signedIn"));
  throw new Error(io.t("signInFailedFinal", { total: io.maxAttempts }));
}

/** Every later unlock: a new session, for one password. */
export async function interactiveUnlock(io) {
  await ensureReady(io);
  if (signedIn()) return void io.log(io.t("unlocked"));
  if (config().auth === "app") {
    if (signInThroughTheApp()) return void io.log(io.t("unlocked"));
    throw new Error(io.t("signInFailedFinal", { total: 1 }));
  }
  if (!accountKnown()) throw new Error(io.t("notSignedIn"));
  if (await signInFromTheWindow(io)) return void io.log(io.t("unlocked"));
  throw new Error(io.t("signInFailedFinal", { total: io.maxAttempts }));
}

// ─── Common verbs ─────────────────────────────────────────────────────────────

/** The common verb's shape, {clis, secrets}, like every other module (final review 1.12): the
 *  vault's own tool, and no key (the vault is where the keys are). */
export function requirements() {
  return { clis: [{ name: meta.cli, label: `${meta.displayName} CLI`, install: "the module itself (vault.mjs install), through the system's package manager", version: `${meta.cli} --version` }], secrets: [] };
}

export function status() {
  const res = runOp(["whoami", "--format", "json"]);
  if (res.status === 0) {
    const who = json(res, "whoami") ?? {};
    return { signedIn: true, account: who.email ?? null, server: who.url ?? null };
  }
  // Not signed in right now. An account the CLI already knows (added to it in the
  // "session" way, handed over by the application in the "app" way) means the vault was
  // set up here and is only closed.
  const known = runOp(["account", "list", "--format", "json"]);
  let accounts = [];
  try {
    accounts = known.status === 0 ? (JSON.parse(known.stdout || "[]") ?? []) : [];
  } catch {
    accounts = [];
  }
  // With an account named in the manifest, only that one counts: another account known
  // to the CLI does not make this vault "set up".
  const wanted = config().account;
  const mine = wanted ? accounts.find((a) => sameAddress(a.url) === wanted) : accounts[0];
  return mine
    ? { signedIn: true, account: mine.email ?? null, server: mine.url ?? null }
    : { signedIn: false, account: null, server: null };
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
      text: "Coffre-fort (1Password) : les clés GLOBALES réutilisées entre projets y vivent, jamais en clair ni dans le chat. Lire `scripts/vault/vault.mjs get <SERVICE> <champ>`, ajouter `launch.mjs add` (fenêtre masquée). Les secrets d'un projet restent dans son `.env`.",
      previousShas: ["3bfcab49c43b", "cc9875e6ef36", "bee2817d8b7d"],
      // The long wording of 2.x, with its placeholder written as the real folder of a version (seen
      // on 2026-11-09): known by the fingerprint of its path-free form (managed-block.mjs).
      previousBareShas: ["a6b0945a604f"],
    },
  ];
}

export function subprocessor() {
  return null;
}

// ─── What the window says. Written WITHOUT accents on purpose, see scripts/vault/i18n.mjs. ───

export const strings = {
  en: {
    installing: "Vault tool not found, running automatic installation...\n",
    cliMissing: "The vault tool was not found and automatic installation failed. Install it from {url}, then start again.",
    alreadySignedIn: "Already signed in to 1Password on this machine.",
    appIntegration: "1Password will ask you to authorise this window (fingerprint, face or password).\nIf nothing appears: open the 1Password application, Settings, Developer, and turn on \"Integrate with 1Password CLI\".\n",
    addingAccount: "First time on this machine. 1Password will now ask, itself, for your email, your Secret Key (it is in your Emergency Kit, it starts with A3-) and your password, once.\n- The Secret Key shows while you type it: this window is cleared right after, never copy its content.\n- The password shows NOTHING while you type it, not even stars: that is how 1Password's tool works. Type it, then Enter.\n- If two-step verification is on, it then asks for the six-digit code.\n",
    typePassword: "1Password will now ask for your password. Nothing shows while you type it, not even stars: that is how 1Password's tool works. Type it, then Enter.\n",
    addRetry: "\nThe account could not be connected (attempt {attempt} of {total}). Check the Secret Key and the password, then try again.\n",
    forgotten: "The copy of your account kept on this machine has been forgotten. Let us connect it again.\n",
    signInRetry: "\nSign-in failed (attempt {attempt} of {total}). Try again.\n",
    signInFailedFinal: "Sign-in failed {total} times in a row. Start the operation again to retry. If you regenerated your Secret Key recently, say so: the account has to be connected again on this machine.",
    signedIn: "\nSigned in. The vault is open.",
    notSignedIn: "No 1Password account is set up on this machine. Sign in first, before unlocking.",
    unlocked: "Vault unlocked. 1Password closes it after 30 minutes without use.",
  },
  fr: {
    installing: "Outil de coffre introuvable, installation automatique en cours...\n",
    cliMissing: "L'outil de coffre est introuvable et l'installation automatique a echoue. Installe-le depuis {url}, puis recommence.",
    alreadySignedIn: "Deja connecte a 1Password sur cette machine.",
    appIntegration: "1Password va te demander d'autoriser cette fenetre (empreinte, visage ou mot de passe).\nSi rien n'apparait : ouvre l'application 1Password, Reglages, Developpeur, et active \"Integrer avec la CLI 1Password\".\n",
    addingAccount: "Premiere fois sur cette machine. 1Password va maintenant te demander lui-meme ton email, ta cle secrete (elle est dans ton kit d'urgence, elle commence par A3-) et ton mot de passe, une seule fois.\n- La cle secrete s'affiche pendant que tu la tapes : cette fenetre est effacee juste apres, n'en copie jamais le contenu.\n- Le mot de passe n'affiche RIEN pendant la saisie, pas meme des etoiles : c'est le fonctionnement de l'outil de 1Password. Tape-le, puis Entree.\n- Si la verification en deux etapes est activee, il demande ensuite le code a six chiffres.\n",
    typePassword: "1Password va maintenant te demander ton mot de passe. Rien ne s'affiche pendant la saisie, pas meme des etoiles : c'est le fonctionnement de l'outil de 1Password. Tape-le, puis Entree.\n",
    addRetry: "\nLe compte n'a pas pu etre connecte (essai {attempt} sur {total}). Verifie la cle secrete et le mot de passe, puis reessaie.\n",
    forgotten: "La copie de ton compte gardee sur cette machine est oubliee. On le reconnecte.\n",
    signInRetry: "\nLa connexion a echoue (essai {attempt} sur {total}). Reessaie.\n",
    signInFailedFinal: "La connexion a echoue {total} fois de suite. Relance l'operation pour reessayer. Si tu as regenere ta cle secrete recemment, dis-le : il faut reconnecter le compte sur cette machine.",
    signedIn: "\nLa connexion a reussi. Le coffre est ouvert.",
    notSignedIn: "Aucun compte 1Password n'est configure sur cette machine. Connecte-toi d'abord, avant de deverrouiller.",
    unlocked: "Le coffre est ouvert. 1Password le referme apres 30 minutes sans usage.",
  },
};
