// offline.mjs - Telling "no internet" from "wrong master password", in the vault's window.
//
// On 18/11/2026, without a connection, the author typed their RIGHT master password three times and the
// window answered "Master password incorrect" three times: an empty answer of the vault's tool was
// read as a typo, whatever the cause, and the three tries were burnt on a network that was down.
// Now a vault module whose tool needs its server asks it first (a short request, bounded in time)
// and says that internet is needed, without asking anything; and after a failure it asks again: a
// network that failed never counts as a try, and never shows as a wrong password.
//
// What is neutral lives here: the probe, the tries, the error and its exit code. What a vault's tool
// says when its server is out of reach, and where that server is set, lives in the vault's module
// (scripts/vault/providers/<provider>/), which hands the window an error marked `offline`.
//
// The exit code of a window closed for want of a network is OFFLINE_EXIT, distinct from every other
// one (1 a failure, 130 Ctrl+C, and the codes of scripts/stack/contract.mjs, 2 to 7): launch.mjs
// passes it through and says so to Claude, and the skills then wait for the person to be connected
// again instead of reopening the window.

/** The window's exit code when the vault's server cannot be reached. */
export const OFFLINE_EXIT = 8;
/** How long a server is given to answer, in milliseconds: a few seconds, never a long wait. */
export const PROBE_TIMEOUT_MS = 5000;

/** The causes that say the network itself failed: the name not found, nobody answering, the
 *  connection cut. Anything else (a certificate refused, an answer of any status) says there is a
 *  network, and the window leaves the verdict to the vault's tool. */
const NETWORK_CODES = new Set([
  "ENOTFOUND", "EAI_AGAIN", "EAI_FAIL", "ECONNREFUSED", "ETIMEDOUT", "ECONNRESET", "ENETUNREACH",
  "EHOSTUNREACH", "ENETDOWN", "EPIPE", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_SOCKET", "UND_ERR_HEADERS_TIMEOUT",
]);

function isNetworkError(e) {
  if (!e) return false;
  if (e.name === "TimeoutError" || e.name === "AbortError") return true;
  for (let cause = e, depth = 0; cause && depth < 5; cause = cause.cause, depth++) {
    if (NETWORK_CODES.has(cause.code) || NETWORK_CODES.has(cause.errno)) return true;
    if (Array.isArray(cause.errors) && cause.errors.some((inner) => NETWORK_CODES.has(inner?.code))) return true;
  }
  return false;
}

/** Whether a proxy is set for this process: Node's fetch does not go through it, a vault's tool
 *  may. The probe then says nothing, and only what the tool answers decides. */
const proxied = (env) => ["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy", "ALL_PROXY", "all_proxy"].some((name) => env[name]);

/**
 * Whether the server answers: any answer at all, whatever its status, means the network is there.
 * False only when the network failed (name not found, refused, cut, no answer within `timeoutMs`).
 * `fetchImpl`: recettes only.
 */
export async function serverAnswers(url, { timeoutMs = PROBE_TIMEOUT_MS, fetchImpl = globalThis.fetch, env = process.env } = {}) {
  if (!url || proxied(env) || typeof fetchImpl !== "function") return true;
  // A timer of our own, which keeps the process alive and bounds the wait even for a request that
  // would ignore its signal (AbortSignal.timeout does neither).
  const controller = new AbortController();
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const e = Object.assign(new Error(`no answer within ${timeoutMs} ms`), { name: "TimeoutError" });
      controller.abort(e);
      reject(e);
    }, timeoutMs);
  });
  try {
    await Promise.race([fetchImpl(url, { method: "HEAD", redirect: "manual", signal: controller.signal }), deadline]);
    return true;
  } catch (e) {
    return !isNetworkError(e);
  } finally {
    clearTimeout(timer);
  }
}

/** The error a window throws when the network is missing: its exit code is OFFLINE_EXIT. */
export function offlineError(message) {
  return Object.assign(new Error(message), { offline: true });
}

/** The exit code of a window that failed with `e`. */
export const exitCodeOf = (e) => (e?.offline ? OFFLINE_EXIT : 1);

/** Throws the offline error, saying `message`, when the server does not answer. Called before the
 *  window asks for anything. `probe`: recettes only. */
export async function requireServer(server, message, { probe = serverAnswers } = {}) {
  if (!(await probe(server))) throw offlineError(message);
}

/**
 * The window's tries at a password, the network told apart. `ask(attempt)` asks and resolves to what
 * was typed; `run(answer)` runs the vault's tool and resolves to {ok: true, value} or {ok: false,
 * res}; `kindOf(res)` resolves to what failed: "network", "signed-out" or "password" (the module
 * reads its tool's words, then asks the server again). A network failure throws the offline error at
 * once, the try not counted; no account here throws `signedOut`; a refused password calls
 * `onRefused(attempt)` before the next try. Resolves to the first success's value, or to undefined
 * once `max` tries were refused (the caller says so).
 */
export async function tryAttempts({ max, ask, run, kindOf, offline, signedOut, onRefused = () => {} }) {
  for (let attempt = 1; attempt <= max; attempt++) {
    const out = await run(await ask(attempt));
    if (out?.ok) return out.value;
    const kind = await kindOf(out?.res ?? {});
    if (kind === "network") throw offlineError(offline);
    if (kind === "signed-out" && signedOut) throw new Error(signedOut);
    if (attempt < max) onRefused(attempt);
  }
  return undefined;
}

/** What launch.mjs says to Claude when the window closed for want of a network (read by Claude,
 *  not by the person: in English, like every diagnostic of the vault's scripts). */
export const OFFLINE_NOTE = `[vault] exit ${OFFLINE_EXIT}: no internet connection, the vault's server did not answer. The master password was not refused. Tell the person in one sentence that internet is needed to open the vault, then wait until they say they are connected again. Do not reopen the window on your own, and never speak of a wrong password.`;
