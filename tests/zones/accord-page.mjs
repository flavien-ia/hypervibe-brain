// tests/zones/accord-page.mjs - the accord page of the live view (2026-12-06,
// live/server.mjs "the person's accord", live/page/accord.*). On a throwaway
// home, a real server on a port of its own, asked over HTTP as a browser and
// as a program would:
//   - the view listens on ::1 as on 127.0.0.1 (a browser reaches "localhost"
//     by ::1 first: the place is not left to another program);
//   - the accord page is one of the view's documents: nothing for the
//     asking, a key OF ITS OWN against a code at the name localhost (a cookie
//     knows a name, never a port: the view's token must not be sent to every
//     other server opened at localhost), good for its own routes and no other;
//   - the view's token is only ever given at the address by number;
//   - what waits is given by cause, as facts a page words;
//   - the routes of the gesture ask for the token, are POST only, take JSON
//     only, and answer only to the page at localhost, port included;
//   - the whole road: the gesture turned on, a lot asked, the answer signed
//     (the authenticator is played here), the things approved and standing;
//   - an answer replayed, given for another address, or given after what was
//     shown changed approves nothing.
// What a program does with the files of the account is tests/zones/presence.mjs.
//
//   node tests/zones/accord-page.mjs

import { spawn, spawnSync } from "node:child_process";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPTS = join(PLUGIN, "scripts");
const BASE = join(tmpdir(), `hvb-accord-page-${process.pid}`);
const HOME = join(BASE, "home");
const HB = join(HOME, ".hypervibe-brain");
const BRAIN = join(BASE, "brain");
// A port nobody holds, asked of the system: two runs side by side never meet.
const PORT = await new Promise((res) => {
  const s = createServer().listen(0, "127.0.0.1", () => {
    const { port } = /** @type {import("node:net").AddressInfo} */ (s.address());
    s.close(() => res(port));
  });
});
const DOOR = `http://localhost:${PORT}`;
rmSync(BASE, { recursive: true, force: true });
mkdirSync(HOME, { recursive: true });

const env = {
  ...process.env, HVBRAIN_HOME: HOME, HVBRAIN_DIR: "", HVBRAIN_HOST: "", HVBRAIN_ACCESS: "off", HVBRAIN_VAULT: "off", HVBRAIN_NO_WINDOW: "1", HVBRAIN_NO_OPEN: "1", HVBRAIN_OPEN: "off", HVBRAIN_CLAUDE: "no-claude-for-the-zone", HVBRAIN_WHO: "", HVBRAIN_RULES_BLOCK: "off", HVBRAIN_SUGGEST: "off",
  CLAUDE_CODE_OAUTH_TOKEN: "", OPENAI_API_KEY: "", EMBEDDINGS_API_KEY: "", EMBEDDINGS_BASE_URL: "", BRAIN_LIVE_PORT: String(PORT),
};
// Never the real home, never the person's view.
if (!env.HVBRAIN_HOME.startsWith(tmpdir()) || PORT === 47615) {
  console.error("the zone's checks only run on a throwaway home, on a port of their own");
  process.exit(2);
}

let failures = 0;
let total = 0;
const check = (name, cond, detail = "") => {
  total++;
  if (cond) console.log(`  ok    ${name}`);
  else {
    failures++;
    console.log(`  FAIL  ${name}${detail ? `\n        ${String(detail).slice(0, 1400)}` : ""}`);
  }
};
const clean = (s) => String(s ?? "").split("\n").filter((l) => !/ExperimentalWarning|trace-warnings/.test(l)).join("\n").trim();
const node = (script, a = [], o = {}) => {
  const r = spawnSync(process.execPath, [script.includes("/") || script.includes("\\") ? script : join(SCRIPTS, script), ...a], { cwd: BASE, env: { ...env, ...(o.env ?? {}) }, input: o.input ?? "", encoding: "utf8", windowsHide: true, timeout: 120_000 });
  return { ok: r.status === 0, out: `${r.stdout ?? ""}`, all: `${r.stdout ?? ""}${clean(r.stderr)}` };
};
const json = (s) => {
  try {
    return JSON.parse(String(s));
  } catch {
    return null;
  }
};
const read = (f) => readFileSync(f, "utf8");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b64u = (buf) => Buffer.from(buf).toString("base64url");
const sha = (buf) => createHash("sha256").update(buf).digest();

let token = "";
/**
 * One request, written as its sender would: where it connects (the address by
 * number, or ::1), the Host and the Origin it says, the token or a cookie.
 * @param {string} method @param {string} path
 * @param {{ to?: string, host?: string, origin?: string | null, token?: boolean, cookie?: string, body?: unknown, type?: string, headers?: Record<string, string> }} [o]
 */
const call = (method, path, o = {}) =>
  new Promise((done) => {
    const body = o.body === undefined ? "" : typeof o.body === "string" ? o.body : JSON.stringify(o.body);
    const headers = {
      host: o.host ?? `localhost:${PORT}`,
      ...(o.origin === null ? {} : { origin: o.origin ?? DOOR }),
      ...(o.token === false ? {} : { "x-brain-token": token }),
      ...(o.cookie ? { cookie: o.cookie } : {}),
      ...(o.headers ?? {}),
      ...(method === "POST" ? { "content-type": o.type ?? "application/json", "content-length": Buffer.byteLength(body) } : {}),
    };
    const req = request({ host: o.to ?? "127.0.0.1", port: PORT, method, path, headers, timeout: 20_000 }, (res) => {
      let text = "";
      res.on("data", (d) => (text += d));
      res.on("end", () => done({ status: res.statusCode, headers: res.headers, text, body: json(text) }));
    });
    req.on("error", (e) => done({ status: 0, headers: {}, text: String(e?.code ?? e), body: null }));
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.end(body);
  });
const state = async () => (await call("GET", "/api/accord/state", { origin: null })).body;

// ---- the authenticator, played here
const softKey = (() => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const spki = publicKey.export({ type: "spki", format: "der" });
  return { privateKey, spki: b64u(spki), id: b64u(sha(spki)).slice(0, 24) };
})();
const authData = (flags = 0x05) => Buffer.concat([sha(Buffer.from("localhost")), Buffer.from([flags, 0, 0, 0, 1])]);
/** What a browser hands back after the gesture, for a challenge. */
const answer = (challenge, origin = DOOR) => {
  const cd = Buffer.from(JSON.stringify({ type: "webauthn.get", challenge, origin, crossOrigin: false }));
  const ad = authData();
  return { id: softKey.id, clientDataJSON: b64u(cd), authenticatorData: b64u(ad), signature: b64u(sign("sha256", Buffer.concat([ad, sha(cd)]), softKey.privateKey)) };
};

const SRC = (n) => join(BRAIN, "sources", n);
const source = (name, description, shared) => {
  mkdirSync(SRC(name), { recursive: true });
  writeFileSync(join(SRC(name), "source.json"), JSON.stringify({ name, kind: "script", every: "day", description }), "utf8");
  writeFileSync(join(SRC(name), "run.mjs"), `${shared ? 'import "../../scripts/shared.mjs";\n' : ""}console.log(${JSON.stringify(name)});\n`, "utf8");
};
writeFileSync(join(BASE, "asks.mjs"), `const T = await import(${JSON.stringify(pathToFileURL(join(SCRIPTS, "trust.mjs")).href)});\nconsole.log(JSON.stringify({ trusted: T.sourceTrusted(process.argv[2]) }));\n`, "utf8");
const trustedHere = (name) => json(node(join(BASE, "asks.mjs"), [name], { env: { HVBRAIN_DIR: BRAIN } }).out)?.trusted;

/** @type {import("node:child_process").ChildProcess | null} */
let server = null;
let log = "";
try {
  let r = node("init.mjs", ["--dir", BRAIN, "--name", "Camille", "--domains", "work,writing", "--lang", "en", "--no-git"]);
  check("a throwaway brain is created", r.ok && existsSync(join(BRAIN, "brain.json")), r.all);
  mkdirSync(join(BRAIN, "scripts"), { recursive: true });
  writeFileSync(join(BRAIN, "scripts", "shared.mjs"), "export const call = 1;\n", "utf8");
  source("mail", "Reads the mail of the day.", true);
  source("notes", "Reads the notes of the day.", true);
  r = node("trust.mjs", ["guide"], { input: "yes\nyes\n", env: { HVBRAIN_DIR: BRAIN } });
  check("two programs are approved in the terminal, before any key", trustedHere("mail") === true && trustedHere("notes") === true, r.all);

  server = spawn(process.execPath, [join(PLUGIN, "live", "server.mjs")], { cwd: BASE, env, windowsHide: true });
  server.stdout?.on("data", (d) => (log += d));
  server.stderr?.on("data", (d) => (log += d));
  for (let i = 0; i < 80 && (await call("GET", "/api/ping", { token: false, origin: null })).status !== 200; i++) await sleep(250);
  token = String(json(existsSync(join(HB, "live-token.json")) ? read(join(HB, "live-token.json")) : "")?.token ?? "");
  check("the server starts on a port of its own", /^[0-9a-f]{64}$/.test(token), log);

  console.log("\nThe view answers at the name localhost, on both addresses of this computer");
  let six = { status: 0, text: "" };
  for (let i = 0; i < 20 && six.status !== 200; i++) {
    six = await call("GET", "/api/ping", { to: "::1", origin: null });
    if (six.status !== 200) await sleep(250);
  }
  check("it listens on ::1 as on 127.0.0.1", six.status === 200 && /^brain-live/.test(six.text), `${six.status} ${six.text} ${log.slice(-400)}`);

  console.log("\nThe accord page is one of the view's documents");
  let page = await call("GET", "/accord.html", { token: false, origin: null });
  check("asked for with neither a cookie nor a code: no token, a screen that says how to open the view", page.status === 200 && !page.headers["set-cookie"] && !page.text.includes(token) && !page.text.includes("accord.js"), page.text.slice(0, 200));
  const code = (await call("POST", "/api/code", { host: `127.0.0.1:${PORT}`, origin: `http://127.0.0.1:${PORT}`, body: {} })).body?.code;
  page = await call("GET", `/accord.html?code=${code}`, { token: false, origin: null });
  const keys = page.headers["set-cookie"] ?? [];
  const cookie = String(keys[0] ?? "").split(";")[0];
  check("with a code the view asked for, at localhost: a key of its own, never the view's token, and the address without the code", page.status === 302 && page.headers.location === "/accord.html" && /^brain-accord-\d+=[0-9a-f]{64}$/.test(cookie) && !keys.join().includes(token), JSON.stringify(page.headers));
  check("and the view's token, if that name still carried it, is taken away", new RegExp(`^brain-live-${PORT}=;`).test(String(keys[1] ?? "")) && /Max-Age=0/.test(String(keys[1] ?? "")), JSON.stringify(keys));
  check("that key opens what waits", (await call("GET", "/api/accord/state", { token: false, cookie, origin: null })).status === 200);
  check("and nothing else of the view: not the map, not a code, not the keys", (await Promise.all([call("GET", "/api/map", { token: false, cookie, origin: null }), call("POST", "/api/code", { token: false, cookie, body: {} }), call("GET", "/api/keys", { token: false, cookie, origin: null })])).every((x) => x.status === 401));
  check("a key that is not the page's own opens nothing", (await call("GET", "/api/accord/state", { token: false, cookie: `brain-accord-${PORT}=${"0".repeat(64)}`, origin: null })).status === 401);
  // At the name localhost, the accord page is the one document: the view itself is asked for again at the address by number.
  let other = await call("GET", "/index.html", { token: false, origin: null });
  check("another document asked for at localhost is sent to the address by number, with nothing given", other.status === 302 && other.headers.location === `http://127.0.0.1:${PORT}/index.html` && !other.headers["set-cookie"], JSON.stringify(other.headers));
  const fresh = (await call("POST", "/api/code", { host: `127.0.0.1:${PORT}`, origin: `http://127.0.0.1:${PORT}`, body: {} })).body?.code;
  other = await call("GET", `/?code=${fresh}`, { token: false, origin: null });
  check("its code goes with it, untouched", other.status === 302 && other.headers.location === `http://127.0.0.1:${PORT}/?code=${fresh}` && !other.headers["set-cookie"], JSON.stringify(other.headers));
  other = await call("GET", `/?code=${fresh}`, { token: false, origin: null, host: `127.0.0.1:${PORT}` });
  check("and serves there: the view's token is given at the address by number, and only there", other.status === 302 && String(other.headers["set-cookie"]).startsWith(`brain-live-${PORT}=${token}`), JSON.stringify(other.headers));
  // A page of version 0.20.0 still carries the view's token at localhost: let in once more, it leaves with its own key.
  other = await call("GET", "/accord.html", { token: false, cookie: `brain-live-${PORT}=${token}`, origin: null });
  check("a page that still carries the view's token at localhost gets the page, its own key, and loses the token there", other.status === 200 && other.text.includes('src="accord.js"') && /^brain-accord-/.test(String(other.headers["set-cookie"]?.[0])) && /Max-Age=0/.test(String(other.headers["set-cookie"]?.[1])), JSON.stringify(other.headers["set-cookie"]));
  check("the same code a second time gives nothing", !(await call("GET", `/accord.html?code=${code}`, { token: false, origin: null })).headers["set-cookie"]);
  page = await call("GET", "/accord.html", { token: false, cookie, origin: null });
  check("with its cookie: the page, its script and its one button", page.status === 200 && page.text.includes('src="accord.js"') && page.text.includes('id="allow"') && /frame-ancestors 'none'/.test(String(page.headers["content-security-policy"])), page.text.slice(0, 200));
  // From the view at 127.0.0.1 to this page at localhost (and back), a browser sends no cookie with the navigation: the document asks for itself again.
  const crossed = { "sec-fetch-site": "cross-site" };
  page = await call("GET", "/accord.html", { token: false, origin: null, headers: crossed });
  check("reached from the other name of this computer, without its cookie: it asks for itself again, and is given nothing", page.status === 200 && page.text.includes('src="/again.js"') && !page.headers["set-cookie"] && !page.text.includes(token) && !page.text.includes("accord.js"), page.text.slice(0, 300));
  check("the file that asks again keeps what follows the #", (await call("GET", "/again.js", { token: false, origin: null })).text.includes("?again=1${location.hash}"));
  page = await call("GET", "/accord.html?again=1", { token: false, cookie, origin: null, headers: crossed });
  check("asked again with its cookie: the page, at its address without the mark", page.status === 302 && page.headers.location === "/accord.html" && !page.headers["set-cookie"], JSON.stringify(page.headers));
  page = await call("GET", "/accord.html?again=1", { token: false, origin: null, headers: crossed });
  check("asked again without a cookie: the screen that says how to open the view, never a loop", page.status === 200 && !page.text.includes("again.js") && !page.text.includes("accord.js") && !page.headers["set-cookie"], page.text.slice(0, 200));
  const main = (await call("GET", "/index.html", { host: `127.0.0.1:${PORT}`, origin: null })).text;
  check("the view's own page carries the banner, hidden until something waits", /<section id="accord-banner" hidden/.test(main) && main.includes('id="accord-banner-open"'));
  for (const file of ["/accord.js", "/accord-banner.js"]) check(`${file} is served`, (await call("GET", file, { token: false, origin: null })).status === 200);

  r = node("live.mjs", ["accord", "--dry-run"], { env: { HVBRAIN_DIR: BRAIN } });
  check("the plugin opens the page for the person from a conversation (live.mjs accord), at localhost", json(r.out)?.ok === true && json(r.out).wouldOpen === "accord" && json(r.out).url === `${DOOR}/accord.html` && json(r.out).wouldStart === false, r.all);

  console.log("\nWhat waits, for the banner and the page");
  check("without the token: nothing is said", (await call("GET", "/api/accord/state", { token: false, origin: null })).status === 401);
  let s = await state();
  check("with it: nothing waits, no key is registered, and the door's address is said", s?.ok === true && s.count === 0 && s.causes.length === 0 && s.keys.registered === false && s.keys.required === false && s.door === DOOR && s.lang === "en", JSON.stringify(s));
  writeFileSync(join(BRAIN, "scripts", "shared.mjs"), "export const call = 2;\n", "utf8");
  s = await state();
  const cause = s?.causes?.[0];
  check("a shared file changed: one cause, the file said once, the two programs that run with it", s?.count === 2 && s.causes.length === 1 && cause.why === "changed" && cause.files.join() === "scripts/shared.mjs" && cause.things.map((x) => x.thing).join() === "source:mail,source:notes", JSON.stringify(s?.causes));
  check("each thing comes as facts a page can word: what it is, what it says it does, its files", cause?.things?.[0]?.kind === "source" && cause.things[0].name === "mail" && cause.things[0].says === "Reads the mail of the day." && cause.things[0].fresh === false && cause.things[0].files.includes("scripts/shared.mjs"), JSON.stringify(cause?.things?.[0]));
  writeFileSync(join(BRAIN, "scripts", "shared.mjs"), "export const call = 1;\n", "utf8");
  check("(put back: nothing waits, read afresh)", (await state())?.count === 0);

  console.log("\nThe routes of the gesture answer only to the page at localhost");
  const routes = ["/api/accord/register/begin", "/api/accord/register", "/api/accord/begin", "/api/accord", "/api/accord/view"];
  check("each is a POST, never a GET", (await Promise.all(routes.map((p) => call("GET", p, { origin: null })))).every((x) => x.status === 405));
  check("each asks for the view's token", (await Promise.all(routes.map((p) => call("POST", p, { token: false, body: {} })))).every((x) => x.status === 401));
  const begin = "/api/accord/register/begin";
  let x = await call("POST", begin, { host: `127.0.0.1:${PORT}`, origin: `http://127.0.0.1:${PORT}`, body: {} });
  check("from the view at the address by number: refused (the gesture is bound to the name)", x.status === 403 && x.body?.code === "door", `${x.status} ${x.text}`);
  x = await call("POST", begin, { origin: `http://127.0.0.1:${PORT}`, body: {} });
  check("at localhost, from a page of the address by number: refused", x.status === 403 && x.body?.code === "door", `${x.status} ${x.text}`);
  x = await call("POST", begin, { origin: null, body: {} });
  check("with no page at all behind it (a program): refused", x.status === 403 && x.body?.code === "door", `${x.status} ${x.text}`);
  x = await call("POST", begin, { origin: "http://localhost:9", body: {} });
  check("from a page of another port: refused before any route", x.status === 403, `${x.status} ${x.text}`);
  x = await call("POST", begin, { host: "localhost.example.org", origin: DOOR, body: {} });
  check("under another name that leads here: refused before any route", x.status === 403, `${x.status} ${x.text}`);
  x = await call("POST", begin, { body: "a=1", type: "application/x-www-form-urlencoded" });
  check("a form instead of JSON: refused", x.status === 415, `${x.status} ${x.text}`);
  check("nothing of all this registered a key", (await state())?.keys?.registered === false && !existsSync(join(HB, "presence.json")));

  console.log("\nThe whole road, as the page walks it");
  x = await call("POST", begin, { body: {} });
  check("the page asks to turn the gesture on: a challenge, the site, no proof asked for a first key", x.status === 200 && x.body?.ok === true && x.body.site === "localhost" && x.body.proof === false && typeof x.body.challenge === "string", x.text);
  {
    const cd = Buffer.from(JSON.stringify({ type: "webauthn.create", challenge: x.body.challenge, origin: DOOR, crossOrigin: false }));
    x = await call("POST", "/api/accord/register", { body: { id: softKey.id, publicKey: softKey.spki, alg: -7, clientDataJSON: b64u(cd), authenticatorData: b64u(authData(0x45)) } });
  }
  s = await state();
  check("the computer's key is registered, and the gesture is asked from now on", x.body?.ok === true && s?.keys?.registered === true && s.keys.required === true && !s.keys.changed, `${x.text} ${JSON.stringify(s?.keys)}`);
  check("what was approved before waits for it, as one cause", s?.count === 2 && s.causes.length === 1 && s.causes[0].why === "gesture" && trustedHere("mail") === false, JSON.stringify(s?.causes));
  x = await call("POST", "/api/accord/begin", { body: { things: ["source:mail"] } });
  check("the page asks for one of the two: a challenge for that lot", x.body?.ok === true && x.body.things.join() === "source:mail" && x.body.known.join() === softKey.id, x.text);
  const given = answer(x.body.challenge);
  x = await call("POST", "/api/accord", { body: given });
  check("the gesture's answer approves it, and only it", x.body?.ok === true && x.body.approved.join() === "source:mail" && trustedHere("mail") === true && trustedHere("notes") === false && (await state())?.count === 1, x.text);
  x = await call("POST", "/api/accord", { body: given });
  check("the same answer sent again approves nothing", x.body?.ok === false && trustedHere("notes") === false, x.text);
  x = await call("POST", "/api/accord/begin", { body: { things: ["source:notes"] } });
  x = await call("POST", "/api/accord", { body: answer(x.body.challenge, `http://127.0.0.1:${PORT}`) });
  check("an answer given on a page of the address by number approves nothing", x.body?.ok === false && trustedHere("notes") === false, x.text);
  x = await call("POST", "/api/accord/begin", { body: { things: ["source:notes"] } });
  writeFileSync(join(SRC("notes"), "run.mjs"), 'import "../../scripts/shared.mjs";\nconsole.log("changed after the question");\n', "utf8");
  x = await call("POST", "/api/accord", { body: answer(x.body.challenge) });
  check("what was shown changed before the gesture: nothing approved, and the page is told why", x.body?.ok === false && x.body.code === "changed" && trustedHere("notes") === false, x.text);
  x = await call("POST", "/api/accord/begin", { body: { things: ["source:nowhere"] } });
  check("a lot that names nothing that waits is not opened", x.body?.ok === false, x.text);
  x = await call("POST", "/api/accord/view", { token: false, cookie, body: {} });
  check("the page's way back asks the server to open the view in its own window (a bench opens nothing)", x.status === 200 && x.body?.ok === true && x.body.dryRun === true, x.text);
  x = await call("POST", "/api/accord/begin", { token: false, cookie, body: {} });
  x = await call("POST", "/api/accord", { token: false, cookie, body: answer(x.body.challenge) });
  check("everything that waits, in one gesture, with the page's own key alone: nothing waits any more", x.body?.ok === true && trustedHere("notes") === true && (await state())?.count === 0, x.text);
} catch (e) {
  check(`the checks stopped: ${e?.stack ?? e}`, false, log.slice(-600));
} finally {
  server?.kill();
  await sleep(300);
  for (let tries = 0; tries < 5; tries++) {
    try {
      rmSync(BASE, { recursive: true, force: true });
      break;
    } catch {
      await sleep(300);
    }
  }
}

console.log(`\n${total - failures} ok, ${failures} FAIL (${total} checks)\n`);
process.exit(failures ? 1 : 0);
