// offline.mjs - What `bw` says when its server is out of reach, and where that server is set.
//
// The neutral side (scripts/vault/offline.mjs) probes a server and plays the window's tries; this
// file tells it which server, and reads bw's own words after a failure.
//
// What bw REALLY prints when its server cannot be reached (bw 2026.4.2, captured on 18/11/2026 in a
// throwaway data folder, fixtures in scripts/tests/fixtures/bw-offline.json): EVERY command, even
// `bw status` that then succeeds, first writes on stderr
//   Unable to fetch ServerConfig from https://vault.invalid/api FetchError: request to
//   https://vault.invalid/api/config failed, reason: getaddrinfo ENOTFOUND vault.invalid
// (ECONNREFUSED for a closed port, ETIMEDOUT for a network that does not answer, and every command
// then waits 10 to 25 s), and a sign-in ends on "FetchError: request to
// .../identity/accounts/prelogin/password failed, reason: ...". A refused password at sign-in ends
// on "Invalid master password. Confirm your email is correct and your account was created on
// vault.bitwarden.eu.". What `bw unlock` prints offline for a signed-in account could not be captured
// without a real account: whatever it prints, a server that does not answer right after the failure
// makes it a network failure, which is why the server is asked again.

import { readFileSync } from "node:fs";
import { homedir, platform } from "node:os";
import { join } from "node:path";
import { serverAnswers } from "../../offline.mjs";

/** The server of a machine that says nothing else (the EU cloud, the module's default). */
export const DEFAULT_SERVER = "https://vault.bitwarden.eu";

const CLOUD = { US: "https://vault.bitwarden.com", EU: "https://vault.bitwarden.eu" };

/** bw's data folder: the one bw-home.mjs points every bw at (BITWARDENCLI_APPDATA_DIR), else bw's
 *  own one on this system. */
export function bwDataDir({ env = process.env, os = platform(), home = homedir() } = {}) {
  if (env.BITWARDENCLI_APPDATA_DIR) return env.BITWARDENCLI_APPDATA_DIR;
  if (os === "win32") return env.APPDATA ? join(env.APPDATA, "Bitwarden CLI") : null;
  if (os === "darwin") return join(home, "Library", "Application Support", "Bitwarden CLI");
  return join(env.XDG_CONFIG_HOME || join(home, ".config"), "Bitwarden CLI");
}

/** The address of one environment record of bw's data.json: a cloud region, or a server's own. */
function addressOf(record) {
  if (!record || typeof record !== "object") return null;
  const region = String(record.region ?? "").toUpperCase();
  if (CLOUD[region]) return CLOUD[region];
  const urls = record.urls ?? {};
  for (const url of [urls.base, urls.webVault, urls.api, urls.identity]) {
    if (typeof url === "string" && /^https?:\/\//i.test(url)) return url.replace(/\/+$/, "");
  }
  return null;
}

/** The server bw is set to, read in its data.json (the signed-in account's environment first,
 *  then the machine's one), without running bw: offline, every bw command first waits for the
 *  server. The default when nothing can be read. Reads no secret: only addresses. */
export function configuredServer({ dir = bwDataDir(), read = (file) => readFileSync(file, "utf8") } = {}) {
  if (!dir) return DEFAULT_SERVER;
  let data;
  try {
    data = JSON.parse(read(join(dir, "data.json")));
  } catch {
    return DEFAULT_SERVER;
  }
  const active = data?.global_account_activeAccountId;
  const candidates = [];
  if (typeof active === "string") candidates.push(data[`user_${active}_environment_environment`]);
  for (const [key, value] of Object.entries(data ?? {})) {
    if (/^user_.+_environment_environment$/.test(key)) candidates.push(value);
  }
  candidates.push(data?.global_environment_environment);
  for (const record of candidates) {
    const address = addressOf(record);
    if (address) return address;
  }
  return DEFAULT_SERVER;
}

/** What bw writes when it could not reach its server (the shapes captured above). */
const NETWORK_TEXT = /fetch ?failed|FetchError|ENOTFOUND|EAI_AGAIN|getaddrinfo|ECONNREFUSED|ETIMEDOUT|ECONNRESET|ENETUNREACH|EHOSTUNREACH|ENETDOWN|socket hang up/i;
/** What bw writes when nobody is signed in: neither a network nor a password. */
const SIGNED_OUT_TEXT = /you are not logged in|not logged in|no active account/i;

/**
 * What a failed bw run says: "network" (it could not reach its server), "signed-out" (no account
 * here) or "password" (the master password was refused; also the reading of an answer bw words in
 * its own way, as before: the server is asked again right after, see failureKind).
 */
export function classifyBwFailure(res = {}) {
  const text = `${res.stderr ?? ""}\n${res.stdout ?? ""}\n${res.error ? String(res.error) : ""}`;
  if (NETWORK_TEXT.test(text)) return "network";
  if (SIGNED_OUT_TEXT.test(text)) return "signed-out";
  return "password";
}

/** The kind of a failed bw run, the server asked again when the text alone does not say network:
 *  a server that does not answer right after a failure makes it a network failure, whatever bw
 *  wrote. `probe`: recettes only. */
export async function failureKind(res, { server = DEFAULT_SERVER, probe = serverAnswers } = {}) {
  const kind = classifyBwFailure(res);
  if (kind === "network") return kind;
  return (await probe(server)) ? kind : "network";
}
