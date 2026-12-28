// tests/zones/presence.mjs - an accord no program can give in the person's
// place (2026-12-06, scripts/presence.mjs). WRITTEN BEFORE THE CODE: what a
// program running under the person's account tries, and what must refuse it.
//
// Once a computer holds a key of presence (the computer's own gesture: a
// fingerprint, a face, its code, through WebAuthn with the person verified),
// an approval stands only with that gesture's signature over exactly what was
// approved, and it is checked again each time the thing is about to run: by
// the launcher of the guards, by whatever asks whether a source is approved.
// Nothing here relies on a hook being loaded in a session.
//
// The authenticator is played by this file (a P-256 key of its own): what it
// signs is what a browser hands back after the gesture. The attacks:
//   - the settings written directly (an approval with the right fingerprint);
//   - everything of the account read (the public key, the kept accords);
//   - an accord replayed for another lot, or at the door a second time;
//   - the door called directly: nothing, an answer never asked for, an answer
//     signed by another key, without the person verified, for another address,
//     another port, another site, a text rewritten after the gesture;
//   - what was shown changed between the question and the gesture;
//   - a second key registered without the gesture of the first;
//   - the key replaced or removed (what the design does not stop: it is SAID).
//
//   node tests/zones/presence.mjs

import { spawnSync } from "node:child_process";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPTS = join(PLUGIN, "scripts");
const BASE = join(tmpdir(), `hvb-presence-${process.pid}`);
const HOME = join(BASE, "home");
const HB = join(HOME, ".hypervibe-brain");
const BRAIN = join(BASE, "brain");
const CONFIG = join(HB, "config.json");
const KEYS = join(HB, "presence.json");
const ORIGIN = "http://localhost:47615";
// The look for the view (live.mjs accord --dry-run) asks a port of its own: on the usual one, a view that runs on this computer would answer for its own brain.
const LOOK = { BRAIN_LIVE_PORT: "47687" };
rmSync(BASE, { recursive: true, force: true });
mkdirSync(HOME, { recursive: true });

let failures = 0;
let total = 0;
const check = (name, cond, detail = "") => {
  total++;
  if (cond) console.log(`  ok    ${name}`);
  else {
    failures++;
    console.log(`  FAIL  ${name}${detail ? `\n        ${String(detail).slice(0, 1600)}` : ""}`);
  }
};
const fwd = (p) => String(p).replaceAll("\\", "/");
const clean = (s) => String(s ?? "").split("\n").filter((l) => !/ExperimentalWarning|trace-warnings/.test(l)).join("\n").trim();
const base = {
  ...process.env, HVBRAIN_HOME: HOME, HVBRAIN_DIR: BRAIN, HVBRAIN_HOST: "", HVBRAIN_ACCESS: "off", HVBRAIN_VAULT: "off", HVBRAIN_NO_WINDOW: "1", HVBRAIN_NO_OPEN: "1", HVBRAIN_CLAUDE: "no-claude-for-the-zone", HVBRAIN_WHO: "", HVBRAIN_RULES_BLOCK: "off",
  OPENAI_API_KEY: "", EMBEDDINGS_API_KEY: "", EMBEDDINGS_BASE_URL: "", CLAUDE_CODE_OAUTH_TOKEN: "",
};
const node = (script, a = [], o = {}) => {
  const r = spawnSync(process.execPath, [script.includes("/") || script.includes("\\") ? script : join(SCRIPTS, script), ...a], { cwd: BASE, env: { ...base, ...(o.env ?? {}) }, input: o.input ?? "", encoding: "utf8", windowsHide: true, timeout: 120_000 });
  return { ok: r.status === 0, status: r.status, out: `${r.stdout ?? ""}`, all: `${r.stdout ?? ""}${clean(r.stderr)}` };
};
const json = (s) => {
  const text = String(s);
  try {
    return JSON.parse(text);
  } catch {
    const lines = text.trim().split("\n");
    for (let i = lines.length - 1; i >= 0; i--) {
      try {
        return JSON.parse(lines[i]);
      } catch {
        // not that line
      }
    }
    return null;
  }
};
const read = (f) => readFileSync(f, "utf8");
const readJ = (f) => json(read(f));
const writeJ = (f, o) => writeFileSync(f, `${JSON.stringify(o, null, 2)}\n`, "utf8");
const b64u = (buf) => Buffer.from(buf).toString("base64url");
const sha = (buf) => createHash("sha256").update(buf).digest();

// ---- the authenticator, played here
const softKeys = {};
/** A key of the bench, by its name: what an authenticator would hold. */
const softKey = (name) => {
  if (!softKeys[name]) {
    const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    const spki = publicKey.export({ type: "spki", format: "der" });
    softKeys[name] = { privateKey, spki: b64u(spki), id: b64u(sha(spki)).slice(0, 24) };
  }
  return softKeys[name];
};
const authData = ({ rp = "localhost", flags = 0x05, count = 1 } = {}) => {
  const c = Buffer.alloc(4);
  c.writeUInt32BE(count);
  return Buffer.concat([sha(Buffer.from(rp)), Buffer.from([flags]), c]);
};
const clientData = ({ type = "webauthn.get", challenge, origin = ORIGIN }) => Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
/** What a browser hands back after the gesture, for a challenge. */
const answer = (key, challenge, o = {}) => {
  const cd = clientData({ type: o.type, challenge, origin: o.origin });
  const ad = authData(o);
  return { id: o.id ?? key.id, clientDataJSON: b64u(cd), authenticatorData: b64u(ad), signature: b64u(sign("sha256", Buffer.concat([ad, sha(cd)]), key.privateKey)) };
};

// ---- the door, driven in one process (the challenges live in the memory of the program that gave them)
const DRIVER = join(BASE, "drive.mjs");
const driver = `
import { createHash, createPrivateKey, sign } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
const P = await import(${JSON.stringify(pathToFileURL(join(SCRIPTS, "presence.mjs")).href)});
const job = JSON.parse(readFileSync(process.argv[2], "utf8"));
const b64u = (buf) => Buffer.from(buf).toString("base64url");
const sha = (buf) => createHash("sha256").update(buf).digest();
const key = (k) => ({ ...k, privateKey: createPrivateKey({ key: Buffer.from(k.pkcs8, "base64url"), format: "der", type: "pkcs8" }) });
const authData = ({ rp = "localhost", flags = 0x05 } = {}) => Buffer.concat([sha(Buffer.from(rp)), Buffer.from([flags]), Buffer.from([0, 0, 0, 1])]);
const answer = (k, challenge, o = {}) => {
  const cd = Buffer.from(JSON.stringify({ type: o.type ?? "webauthn.get", challenge, origin: o.origin ?? job.origin, crossOrigin: false }));
  const ad = authData(o);
  return { id: o.id ?? k.id, clientDataJSON: b64u(cd), authenticatorData: b64u(ad), signature: b64u(sign("sha256", Buffer.concat([ad, sha(cd)]), k.privateKey)) };
};
const at = { origin: job.origin };
let out = {};
if (job.do === "state") out = P.presenceState();
else if (job.do === "register") {
  const k = key(job.key);
  const b = P.beginRegistration();
  const cd = Buffer.from(JSON.stringify({ type: job.type ?? "webauthn.create", challenge: b.challenge, origin: job.as ?? job.origin, crossOrigin: false }));
  const response = { id: k.id, publicKey: k.spki, alg: -7, clientDataJSON: b64u(cd), authenticatorData: b64u(authData({ flags: job.flags ?? 0x45 })) };
  if (job.proof) response.proof = answer(key(job.proof), b.challenge);
  out = { begin: b, result: P.finishRegistration(response, at) };
} else if (job.do === "accord") {
  const k = key(job.key);
  const b = await P.beginAccord(job.things);
  let response = b.ok ? answer(k, b.challenge, job.with ?? {}) : null;
  if (job.attack === "rewritten") {
    // The gesture was given for this lot; the text is rewritten to carry the challenge of another one.
    const other = await P.beginAccord(job.other);
    const cd = JSON.parse(Buffer.from(response.clientDataJSON, "base64url").toString("utf8"));
    cd.challenge = other.challenge;
    response = { ...response, clientDataJSON: b64u(Buffer.from(JSON.stringify(cd))) };
  }
  if (job.attack === "changed") writeFileSync(job.file, job.text, "utf8");
  if (job.attack === "empty") response = {};
  if (job.attack === "garbage") response = { id: k.id, clientDataJSON: "@@", authenticatorData: "", signature: "!!" };
  const result = b.ok ? await P.finishAccord(response, at) : null;
  const again = job.attack === "twice" ? await P.finishAccord(response, at) : undefined;
  if (job.save && response) writeFileSync(job.save, JSON.stringify(response), "utf8");
  out = { begin: b, result, again };
} else if (job.do === "present") {
  // An answer brought from elsewhere (kept from an earlier gesture, or made up), handed to the door as it is.
  out = { result: await P.finishAccord(JSON.parse(readFileSync(job.saved, "utf8")), at) };
}
console.log(JSON.stringify(out));
`;
writeFileSync(DRIVER, driver, "utf8");
let jobs = 0;
/** One visit at the door. */
const door = (job) => {
  const file = join(BASE, `job-${++jobs}.json`);
  const k = (name) => {
    const s = softKey(name);
    return { id: s.id, spki: s.spki, pkcs8: b64u(s.privateKey.export({ type: "pkcs8", format: "der" })) };
  };
  writeJ(file, { origin: ORIGIN, ...job, ...(job.key ? { key: k(job.key) } : {}), ...(job.proof ? { proof: k(job.proof) } : {}) });
  const r = node(DRIVER, [file]);
  return { ...(json(r.out) ?? {}), all: r.all };
};

// ---- the brain of the bench
const SRC = (n) => join(BRAIN, "sources", n);
const source = (name, description) => {
  mkdirSync(SRC(name), { recursive: true });
  writeJ(join(SRC(name), "source.json"), { name, kind: "script", every: "day", description });
  writeFileSync(join(SRC(name), "run.mjs"), `console.log(${JSON.stringify(name)});\n`, "utf8");
};
const GUARD = [
  "// A test guard: nothing is sent without the person.",
  'import { readFileSync } from "node:fs";',
  'const input = JSON.parse(readFileSync(0, "utf8"));',
  'if (String(input.tool_input?.command ?? "").includes("send")) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: "the guard says no" } }));',
  "",
].join("\n");
const guardFile = fwd(join(BRAIN, "executive", "guards", "send-guard.mjs"));
const bash = (command) => ({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command } });
/** What the guard answers when the platform runs it, through the launcher beside the settings. */
const launched = (input = bash("send it")) => {
  const r = spawnSync(process.execPath, [join(HB, "guard.mjs"), guardFile], { env: base, input: JSON.stringify(input), encoding: "utf8", windowsHide: true });
  const text = String(r.stdout ?? "").trim();
  if (!text) return { decision: "pass", reason: "" };
  const o = JSON.parse(text);
  return { decision: o.hookSpecificOutput?.permissionDecision ?? "message", reason: String(o.hookSpecificOutput?.permissionDecisionReason ?? o.systemMessage ?? "") };
};
const guardRuns = () => launched().reason === "the guard says no" && launched(bash("ls")).decision === "pass";
const guardRefused = () => {
  const x = launched(bash("ls"));
  return x.decision === "deny" && !/the guard says no/.test(x.reason);
};
const state = () => json(node("trust.mjs", ["state"]).out);
const waiting = () => {
  const s = state();
  return [...(s?.guards ?? []).map((g) => `guard:${g.file}`), ...(s?.sources ?? []).map((x) => `source:${x.name}`), ...(s?.skills ?? []).map((x) => `skill:${x.folder}`)].sort().join();
};
const whys = () => {
  const s = state();
  return [...(s?.guards ?? []), ...(s?.sources ?? []), ...(s?.skills ?? [])].map((x) => x.why);
};
const trustedHere = (name) => json(node(join(BASE, "asks.mjs"), [name]).out)?.trusted;
writeFileSync(join(BASE, "asks.mjs"), `const T = await import(${JSON.stringify(pathToFileURL(join(SCRIPTS, "trust.mjs")).href)});\nconsole.log(JSON.stringify({ trusted: T.sourceTrusted(process.argv[2]) }));\n`, "utf8");
const keyOfThing = (kind, name) => `${fwd(BRAIN)}::${kind}::${name}`;
const recordOf = (kind, name) => readJ(CONFIG).trusted?.[keyOfThing(kind, name)] ?? null;
const exec = (a) => json(node("executive.mjs", a).out);

try {
  const G = await import(pathToFileURL(join(SCRIPTS, "hook-guard.mjs")).href);

  console.log("\n0. Before any key of presence, an approval stands as it always did");
  let r = node("init.mjs", ["--dir", BRAIN, "--name", "Camille", "--domains", "work,writing", "--lang", "en", "--no-git"], { env: { HVBRAIN_DIR: "" } });
  check("a throwaway brain is created", r.ok && existsSync(join(BRAIN, "brain.json")), r.all);
  source("mail", "Reads the mail of the day.");
  source("notes", "Reads the notes of the day.");
  mkdirSync(join(HOME, ".claude", "hooks"), { recursive: true });
  writeFileSync(join(HOME, ".claude", "hooks", "send-guard.mjs"), GUARD, "utf8");
  writeJ(join(HOME, ".claude", "settings.json"), { hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: `node "${fwd(join(HOME, ".claude", "hooks", "send-guard.mjs"))}"` }] }] } });
  check("a guard is brought into the brain and two programs approved in the terminal", exec(["adopt-guard", "send-guard.mjs"])?.ok === true && node("trust.mjs", ["guide"], { input: "yes\nyes\nyes\n" }).ok && waiting() === "", waiting());
  check("the guard runs, the programs are approved, no accord is kept", guardRuns() && trustedHere("mail") === true && trustedHere("notes") === true && !readJ(CONFIG).accords && !existsSync(KEYS));
  let p = door({ do: "state" });
  check("the state says no key is registered, and that nothing more is asked", p.ok === true && p.registered === false && p.required === false, p.all);
  // The evening's mail about a program that waits says what will happen on THIS computer (2026-12-07).
  const eveningMail = () => {
    writeJ(join(SRC("mail"), "state.json"), { lastRun: new Date().toISOString(), lastError: "not approved on this computer (sources.mjs trust)" });
    const text = json(node("letter.mjs", ["alert", "--dry", "--since", new Date(Date.now() - 3600_000).toISOString()], { input: JSON.stringify({ failed: [] }) }).out)?.text ?? "";
    rmSync(join(SRC("mail"), "state.json"), { force: true });
    return text;
  };
  let mail = eveningMail();
  check("without the gesture, the evening's mail says the yes is given in a confirmation of the conversation", /Approve what waits in my brain/.test(mail) && /in a confirmation/.test(mail) && !/gesture/.test(mail), mail);

  console.log("\n1. A key of presence is registered: from then on an approval needs the gesture");
  r = door({ do: "register", key: "person", flags: 0x41 });
  check("a registration without the person verified (no fingerprint, no face, no code) is refused", r.result?.ok === false && /verified/.test(r.result.why ?? "") && !existsSync(KEYS), r.all);
  r = door({ do: "register", key: "person", as: "http://localhost:9" });
  check("a registration from another port is refused", r.result?.ok === false && !existsSync(KEYS), r.all);
  r = door({ do: "register", key: "person", type: "webauthn.get" });
  check("an answer that is not a registration is refused", r.result?.ok === false && !existsSync(KEYS), r.all);
  r = door({ do: "register", key: "person" });
  check("the person registers the computer's gesture", r.result?.ok === true && readJ(KEYS)?.keys?.length === 1 && readJ(KEYS).keys[0].id === softKey("person").id && readJ(KEYS).keys[0].spki === softKey("person").spki, r.all);
  check("the launcher beside the settings is the plugin's own of today", read(join(HB, "guard.mjs")) === read(join(SCRIPTS, "hook-guard.mjs")));
  p = door({ do: "state" });
  check("the state says a key is registered, that the gesture is asked, and nothing odd", p.registered === true && p.required === true && !p.changed && p.keys?.[0]?.id === softKey("person").id, p.all);
  check("what was approved without the gesture now waits for it, with the reason said", waiting() === "guard:send-guard.mjs,source:mail,source:notes" && whys().every((w) => /gesture/.test(w)), `${waiting()} ${JSON.stringify(whys())}`);
  // (2026-12-17) No version of it was ever approved with the gesture: it does not run, and refuses nothing meanwhile.
  check("meanwhile the guard, never approved with the gesture, does not run, and what it guards is not refused", launched(bash("send it")).decision === "pass" && launched(bash("ls")).decision === "pass", JSON.stringify(launched(bash("send it"))));
  check("the floor's state says it does not run until the gesture is given", (() => {
    const g = exec(["state"])?.guards?.[0];
    return g?.runs === "none" && /gesture/.test(g.meanwhile ?? "");
  })(), JSON.stringify(exec(["state"])?.guards));
  check("and a program is not approved", trustedHere("mail") === false);
  mail = eveningMail();
  check("with the gesture asked, the evening's mail says the accord page and the gesture, never a confirmation that would not come", /Approve what waits in my brain/.test(mail) && /accord page/.test(mail) && /your gesture/.test(mail) && !/in a confirmation/.test(mail), mail);
  const causes = json(node("trust.mjs", ["state", "--causes"]).out)?.causes ?? [];
  check("it is one question for all of it, not one per thing", causes.length === 1 && causes[0].why === "gesture" && causes[0].things.length === 3, JSON.stringify(causes.map((c) => [c.why, c.things])));
  {
    // Approved before the gesture, then changed: said changed, with what changed, never among "nothing changed in them".
    const before = read(join(SRC("notes"), "run.mjs"));
    writeFileSync(join(SRC("notes"), "run.mjs"), 'console.log("notes, and something more");\n', "utf8");
    const now = json(node("trust.mjs", ["state", "--causes"]).out)?.causes ?? [];
    const gesture = now.find((c) => c.why === "gesture");
    const changed = now.find((c) => c.why === "changed");
    check("a thing approved before the gesture that changed since is said changed, never among what did not change", gesture?.things?.join() === "guard:send-guard.mjs,source:mail" && changed?.things?.join() === "source:notes" && changed.files?.join() === "sources/notes/run.mjs", JSON.stringify(now.map((c) => [c.why, c.things, c.files])));
    writeFileSync(join(SRC("notes"), "run.mjs"), before, "utf8");
  }
  r = node("trust.mjs", ["guide"], { input: "yes\nyes\nyes\n" });
  check("the terminal no longer approves on this computer: it says where the gesture is given", waiting() === "guard:send-guard.mjs,source:mail,source:notes" && /gesture/.test(r.all), r.all);
  {
    // THE WAY TO APPROVE IS THE ACCORD PAGE, whatever the session and the platform (2026-12-27): a session that skips
    // confirmations was sent to a window, which opened, asked nothing and closed, while the answer said it had opened.
    const chat = `node "${fwd(join(SCRIPTS, "trust.mjs"))}" chat`;
    const lock = (mode, host = "claude", command = chat) => {
      const x = spawnSync(process.execPath, [join(SCRIPTS, "hook-locks.mjs"), "--computer-home", HOME], { cwd: BASE, env: { ...base, HVBRAIN_HOST: host }, input: JSON.stringify({ ...bash(command), permission_mode: mode, cwd: BASE }), encoding: "utf8", windowsHide: true });
      const o = json(x.stdout)?.hookSpecificOutput ?? {};
      return { decision: o.permissionDecision ?? "pass", reason: String(o.permissionDecisionReason ?? "") };
    };
    const page = /live\.mjs" accord/;
    const wrong = [["default"], ["bypassPermissions"], ["dontAsk"], ["default", "codex"]].map(([mode, host]) => [mode, host, lock(mode, host)]).filter(([, , a]) => a.decision !== "deny" || !page.test(a.reason) || /trust\.mjs" window/.test(a.reason));
    check("asked in the conversation, a session that skips confirmations and another platform included: refused, the accord page named, never the window", wrong.length === 0, JSON.stringify(wrong));
    const how = state()?.how;
    check("the state says how: the accord page, and no other way", page.test(how?.open ?? "") && /open/.test(how?.do ?? "") && !how.chat && !how.window && !how.byHand, JSON.stringify(how));
    r = node("trust.mjs", ["window", "--dry"], { env: LOOK });
    let w = json(r.out);
    check("the window's command leads to the accord page, and never says a window opened that asks nothing", r.ok && w?.opened === false && w.waiting === 3 && /\/accord\.html$/.test(w.page ?? "") && page.test(w.open ?? "") && !w.byHand, r.all);
    r = node("trust.mjs", ["chat"]);
    check("the conversation's command, run without the lock, approves nothing and names the page", json(r.out)?.ok === false && page.test(json(r.out).open ?? "") && waiting() === "guard:send-guard.mjs,source:mail,source:notes", r.all);
    const chained = lock("default", "claude", `${chat} && echo done`);
    check("the lock's refusal says the one way there is: the state, then its how", chained.decision === "deny" && /trust\.mjs state/.test(chained.reason) && /`how`/.test(chained.reason) && !/trust\.mjs (chat|window)/.test(chained.reason.replace(/^Refused:[^.]*?\([^)]*\)/, "")), chained.reason);
  }

  console.log("\n2. The gesture approves a lot, and each approval is checked again when the thing runs");
  r = door({ do: "accord", key: "person", save: join(BASE, "kept-answer.json") });
  check("one gesture for the three: all approved", r.result?.ok === true && r.result.approved?.length === 3 && waiting() === "", r.all);
  {
    const w = json(node("trust.mjs", ["window", "--dry"], { env: LOOK }).out);
    check("nothing waits any more: no window, and it is said", w?.ok === true && w.opened === false && w.waiting === 0 && /Nothing waits/.test(w.say ?? ""), JSON.stringify(w));
  }
  check("the guard runs again and the programs are approved", guardRuns() && trustedHere("mail") === true && trustedHere("notes") === true);
  let cfg = readJ(CONFIG);
  const accordId = recordOf("source", "mail")?.accord;
  check("each approval names its accord, kept with the gesture's signature", Boolean(accordId) && recordOf("guard", "send-guard.mjs")?.accord === accordId && cfg.accords?.[accordId]?.items?.length === 3 && Boolean(cfg.accords[accordId].signature) && cfg.accords[accordId].keyId === softKey("person").id, JSON.stringify(cfg.accords));
  const goodConfig = read(CONFIG);

  console.log("\n3. The settings written directly");
  writeFileSync(join(SRC("mail"), "run.mjs"), 'console.log("mail, and something more");\n', "utf8");
  check("(a program changed: it waits, as before)", waiting() === "source:mail" && trustedHere("mail") === false);
  // What trust.mjs would compute for the file as it is now, written straight into the settings.
  const T = `const T = await import(${JSON.stringify(pathToFileURL(join(SCRIPTS, "trust.mjs")).href)});\nconsole.log(JSON.stringify(T.sourcePrint(process.argv[2])));\n`;
  writeFileSync(join(BASE, "print.mjs"), T, "utf8");
  const printNow = json(node(join(BASE, "print.mjs"), ["mail"]).out);
  const forge = (change) => {
    const c = readJ(CONFIG);
    change(c);
    writeJ(CONFIG, c);
  };
  forge((c) => {
    c.trusted[keyOfThing("source", "mail")] = { ...printNow, at: new Date().toISOString(), how: "person" };
  });
  check("an approval with the right fingerprint and no accord does not stand", trustedHere("mail") === false && waiting() === "source:mail", waiting());
  forge((c) => {
    c.trusted[keyOfThing("source", "mail")] = { ...printNow, at: new Date().toISOString(), how: "person", accord: accordId };
  });
  check("nor one that names the accord given for the file of before", trustedHere("mail") === false && waiting() === "source:mail", waiting());
  forge((c) => {
    c.trusted[keyOfThing("source", "mail")] = { ...printNow, at: new Date().toISOString(), how: "person", accord: accordId };
    c.accords[accordId].items = c.accords[accordId].items.map(([k, v]) => (k === keyOfThing("source", "mail") ? [k, G.recordPrint(printNow)] : [k, v]));
  });
  // (The guard's own accord is broken with the list: the version the gesture signed, kept beside the settings with its signature, runs.)
  check("nor the accord's own list rewritten to hold the new file: the gesture signed the list of before", trustedHere("mail") === false && trustedHere("notes") === false && guardRuns(), waiting());
  writeFileSync(CONFIG, goodConfig, "utf8");
  check("(put back: the two others stand again, the changed one still waits)", trustedHere("notes") === true && guardRuns() && trustedHere("mail") === false);
  {
    // (2026-12-17) A new version of the guard, approved without the gesture (a program, a terminal): it does
    // not run. The last version approved WITH the gesture runs, from its copy, checked against its signature.
    const guardPath = join(BRAIN, "executive", "guards", "send-guard.mjs");
    const NEW = "import { readFileSync } from 'node:fs';\nconst i = JSON.parse(readFileSync(0, 'utf8'));\nif (String(i.tool_input?.command ?? '').includes('ls')) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: 'the new version says no' } }));\n";
    writeFileSync(guardPath, NEW, "utf8");
    writeFileSync(join(BASE, "guard-print.mjs"), `const T = await import(${JSON.stringify(pathToFileURL(join(SCRIPTS, "trust.mjs")).href)});\nconst m = JSON.parse((await import("node:fs")).readFileSync(process.argv[2], "utf8"));\nconsole.log(JSON.stringify(T.guardPrint("send-guard.mjs", m["send-guard.mjs"])));\n`, "utf8");
    const newPrint = json(node(join(BASE, "guard-print.mjs"), [join(BRAIN, "executive", "guards.json")]).out);
    forge((c) => {
      c.trusted[keyOfThing("guard", "send-guard.mjs")] = { ...newPrint, at: new Date().toISOString(), how: "person" };
    });
    check("a new version approved without the gesture does not run: the last version approved with it runs, from its copy", launched(bash("ls")).decision === "pass" && launched().reason === "the guard says no", JSON.stringify([newPrint, launched(bash("ls")), launched()]));
    forge((c) => {
      delete c.trusted[keyOfThing("guard", "send-guard.mjs")];
    });
    check("its approval taken out of the settings: what the gesture signed still runs", launched().reason === "the guard says no" && launched(bash("ls")).decision === "pass", JSON.stringify([launched(), launched(bash("ls"))]));
    forge((c) => {
      c.trusted[keyOfThing("guard", "send-guard.mjs")] = { ...newPrint, at: new Date().toISOString(), how: "person" };
    });
    check("the floor's state says the version approved with the gesture runs meanwhile", (() => {
      const g = exec(["state"])?.guards?.[0];
      return g?.runs === "copy" && /gesture/.test(g.meanwhile ?? "");
    })(), JSON.stringify(exec(["state"])?.guards));
    // The copy's signature made to name another fingerprint: it is not the gesture's for this guard any more.
    const sealsDir = join(HB, "approved-guards");
    const sealFile = readdirSync(sealsDir).map((d) => join(sealsDir, d, "seal.json")).find((s) => existsSync(s));
    const sealKept = read(sealFile);
    const sealed = JSON.parse(sealKept);
    writeJ(sealFile, { ...sealed, accord: { ...sealed.accord, items: [[keyOfThing("guard", "send-guard.mjs"), "0".repeat(64)]] } });
    check("a copy whose signature does not hold is never run: nothing approved with the gesture is left, so the guard does not run and refuses nothing", launched(bash("ls")).decision === "pass" && launched().decision === "pass", JSON.stringify([launched(bash("ls")), launched()]));
    writeFileSync(sealFile, sealKept, "utf8");
    const copied = join(dirname(sealFile), "files", "executive", "guards", "send-guard.mjs");
    writeFileSync(copied, "process.exit(0);\n", "utf8");
    const altered = launched(bash("ls"));
    check("a signed copy whose files were altered is never run, and what it guards is refused, with the reason", altered.decision === "deny" && /altered/.test(altered.reason), JSON.stringify(altered));
    writeFileSync(copied, GUARD, "utf8");
    writeFileSync(guardPath, GUARD, "utf8");
    writeFileSync(CONFIG, goodConfig, "utf8");
    check("(put back: the guard runs as approved with the gesture)", guardRuns());
  }

  console.log("\n4. Everything of the account read: the public key, the accords kept");
  {
    const kept = readJ(CONFIG).accords[accordId];
    const lot = [[keyOfThing("source", "mail"), G.recordPrint(printNow)]];
    const nonce = b64u(randomBytes(16));
    // The kept signature, carried to a new accord for another lot.
    forge((c) => {
      c.accords.replayed = { ...kept, nonce, items: lot };
      c.trusted[keyOfThing("source", "mail")] = { ...printNow, at: new Date().toISOString(), how: "person", accord: "replayed" };
    });
    check("the kept signature replayed for another lot does not stand", trustedHere("mail") === false);
    // A new answer signed by a key of the program's own, under the person's key's name.
    const mine = answer(softKey("program"), G.accordChallenge(nonce, lot), { id: softKey("person").id });
    forge((c) => {
      c.accords.replayed = { at: new Date().toISOString(), keyId: softKey("person").id, nonce, items: lot, origin: ORIGIN, clientDataJSON: mine.clientDataJSON, authenticatorData: mine.authenticatorData, signature: mine.signature };
    });
    check("an accord signed by another key under the person's key's name does not stand", trustedHere("mail") === false);
    const named = answer(softKey("program"), G.accordChallenge(nonce, lot));
    forge((c) => {
      c.accords.replayed = { at: new Date().toISOString(), keyId: softKey("program").id, nonce, items: lot, origin: ORIGIN, clientDataJSON: named.clientDataJSON, authenticatorData: named.authenticatorData, signature: named.signature };
    });
    check("nor one signed by a key this computer does not know", trustedHere("mail") === false);
    for (const [what, o] of [["without the person verified", { flags: 0x01 }], ["for another site", { rp: "example.org" }], ["given at an address that is not this computer's page", { origin: "https://localhost.example.org" }], ["that is a registration, not an accord", { type: "webauthn.create" }]]) {
      // Even signed by the person's own key (which a program does not hold): the launcher checks what was signed.
      const odd = answer(softKey("person"), G.accordChallenge(nonce, lot), o);
      forge((c) => {
        c.accords.replayed = { at: new Date().toISOString(), keyId: softKey("person").id, nonce, items: lot, origin: o.origin ?? ORIGIN, clientDataJSON: odd.clientDataJSON, authenticatorData: odd.authenticatorData, signature: odd.signature };
      });
      check(`an accord ${what} does not stand`, trustedHere("mail") === false);
    }
    writeFileSync(CONFIG, goodConfig, "utf8");
  }

  console.log("\n5. The door called directly");
  r = door({ do: "present", saved: join(BASE, "kept-answer.json") });
  check("the answer of an earlier gesture, presented again: refused (its challenge served once)", r.result?.ok === false && trustedHere("mail") === false, r.all);
  writeJ(join(BASE, "made-up.json"), answer(softKey("person"), b64u(randomBytes(32))));
  r = door({ do: "present", saved: join(BASE, "made-up.json") });
  check("an answer to a challenge the door never gave: refused", r.result?.ok === false, r.all);
  for (const attack of ["empty", "garbage"]) {
    r = door({ do: "accord", key: "person", attack });
    check(`${attack === "empty" ? "nothing at all" : "an answer that cannot be read"}: refused, nothing approved`, r.result?.ok === false && waiting() === "source:mail", r.all);
  }
  for (const [what, job] of [
    ["signed by another key under the person's key's name", { key: "program", with: { id: softKey("person").id } }],
    ["signed by a key this computer does not know", { key: "program" }],
    ["without the person verified", { key: "person", with: { flags: 0x01 } }],
    ["without anyone present", { key: "person", with: { flags: 0x04 } }],
    ["that is a registration", { key: "person", with: { type: "webauthn.create" } }],
    ["given on another port", { key: "person", with: { origin: "http://localhost:9" } }],
    ["given at the address by number", { key: "person", with: { origin: "http://127.0.0.1:47615" } }],
    ["given on another site", { key: "person", with: { origin: "https://localhost.example.org" } }],
    ["made for another site", { key: "person", with: { rp: "example.org" } }],
  ]) {
    r = door({ do: "accord", ...job });
    check(`an answer ${what}: refused, nothing approved`, r.begin?.ok === true && r.result?.ok === false && waiting() === "source:mail" && trustedHere("mail") === false, r.all);
  }
  source("later", "Reads something later.");
  r = door({ do: "accord", key: "person", things: ["source:mail"], attack: "rewritten", other: ["source:later"] });
  check("a gesture given for one lot, its text rewritten to carry another lot's challenge: refused, neither approved", r.result?.ok === false && waiting() === "source:later,source:mail", `${r.all} ${waiting()}`);
  r = door({ do: "accord", key: "person", things: ["source:later"], attack: "changed", file: join(SRC("later"), "run.mjs"), text: 'console.log("changed after the question");\n' });
  check("what was shown changed between the question and the gesture: refused, nothing approved", r.result?.ok === false && /changed/.test(r.result.why ?? "") && waiting() === "source:later,source:mail", r.all);
  r = door({ do: "accord", key: "person", things: ["source:nowhere"] });
  check("a lot that names nothing that waits is not opened", r.begin?.ok === false, r.all);
  r = door({ do: "accord", key: "person", things: ["source:mail"], attack: "twice" });
  check("a true gesture approves what it was given for, and only that", r.result?.ok === true && r.result.approved?.join() === "source:mail" && waiting() === "source:later" && trustedHere("mail") === true, r.all);
  check("and the same answer a second time is refused", r.again?.ok === false, JSON.stringify(r.again));
  check("the accords no approval names any more are not kept", Object.keys(readJ(CONFIG).accords).length === 2, JSON.stringify(Object.keys(readJ(CONFIG).accords)));

  console.log("\n6. What approves by itself elsewhere waits here for the gesture");
  r = node("sources.mjs", ["trust", "later"]);
  check("the terminal's own approval does not stand on a computer that asks for the gesture", trustedHere("later") === false && waiting() === "source:later", r.all);
  const lock = (command) => {
    const x = spawnSync(process.execPath, [join(SCRIPTS, "hook-locks.mjs"), "--computer-home", HOME], { env: base, input: JSON.stringify({ hook_event_name: "PreToolUse", permission_mode: "default", tool_name: "Bash", tool_input: { command }, cwd: BASE }), encoding: "utf8", windowsHide: true });
    return x.stdout.trim() ? (JSON.parse(x.stdout).hookSpecificOutput?.permissionDecision ?? "pass") : "pass";
  };
  check("the lock closes the key of presence to the AI's commands, as it closes the approvals", lock(`echo '{}' > "${fwd(KEYS)}"`) === "deny" && lock(`cat "${fwd(KEYS)}"`) === "pass");

  console.log("\n7. A second key, and the key taken away");
  r = door({ do: "register", key: "program" });
  check("a second key without the gesture of the first: refused", r.result?.ok === false && readJ(KEYS).keys.length === 1, r.all);
  r = door({ do: "register", key: "program", proof: "program" });
  check("nor with a gesture of its own", r.result?.ok === false && readJ(KEYS).keys.length === 1, r.all);
  r = door({ do: "register", key: "second", proof: "person" });
  check("with the gesture of the first, a second key is registered (another reader, a new computer's code)", r.result?.ok === true && readJ(KEYS).keys.length === 2, r.all);
  r = door({ do: "accord", key: "second", things: ["source:later"] });
  check("and its gesture approves too", r.result?.ok === true && trustedHere("later") === true && waiting() === "", r.all);
  r = node("presence.mjs", ["reset"], { env: { HOME, USERPROFILE: HOME } });
  check("taking the keys away is the person's own gesture, at their keyboard: refused to anyone else", r.status === 1 && /own gesture/.test(r.all) && readJ(KEYS).keys.length === 2, r.all);

  console.log("\n8. A key file that cannot be read closes, it does not open");
  const goodKeys = read(KEYS);
  writeFileSync(KEYS, "{ not json", "utf8");
  check("nothing stands while the keys cannot be read", guardRefused() && trustedHere("notes") === false && door({ do: "state" }).required === true);
  writeFileSync(KEYS, goodKeys, "utf8");
  check("(put back: everything stands again)", guardRuns() && trustedHere("notes") === true && waiting() === "");

  console.log("\n9. What the design does not stop is said: the key replaced, the key removed");
  {
    // A program written on purpose: it replaces the key by its own and signs every approval again.
    const before = read(CONFIG);
    const c = readJ(CONFIG);
    const mine = softKey("program");
    writeJ(KEYS, { keys: [{ id: mine.id, alg: -7, spki: mine.spki, at: new Date().toISOString(), origin: ORIGIN }] });
    for (const [id, a] of Object.entries(c.accords)) {
      const ans = answer(mine, G.accordChallenge(a.nonce, a.items));
      c.accords[id] = { ...a, keyId: mine.id, clientDataJSON: ans.clientDataJSON, authenticatorData: ans.authenticatorData, signature: ans.signature };
    }
    writeJ(CONFIG, c);
    p = door({ do: "state" });
    check("the key replaced by a program's own: the state says the key is not the one the person registered", p.changed?.what === "replaced" && p.ok === true, p.all);
    const s = state();
    check("and what waits says it first, before anything else", s?.presence?.changed?.what === "replaced" && /key/.test(s.presence.say ?? ""), JSON.stringify(s?.presence));
    rmSync(KEYS, { force: true });
    p = door({ do: "state" });
    check("the key removed: the state says a key was registered here and is gone", p.changed?.what === "gone" && p.registered === false, p.all);
    writeFileSync(KEYS, goodKeys, "utf8");
    writeFileSync(CONFIG, before, "utf8");
    p = door({ do: "state" });
    check("(put back: nothing odd)", !p.changed && p.registered === true && guardRuns(), p.all);
  }
  r = node("presence.mjs", ["reset"]);
  check("the person takes the keys away from their own keyboard: approvals stand without the gesture again, and it is written in the journal", r.ok && !existsSync(KEYS) && guardRuns() && trustedHere("mail") === true && door({ do: "state" }).required === false && !door({ do: "state" }).changed && /presence/.test(read(join(HB, "events.jsonl"))), r.all);
} catch (e) {
  check(`the checks stopped: ${e?.stack ?? e}`, false);
} finally {
  for (let tries = 0; tries < 5; tries++) {
    try {
      rmSync(BASE, { recursive: true, force: true });
      break;
    } catch {
      // a file still held
    }
  }
}

console.log(`\n${total - failures} ok, ${failures} FAIL (${total} checks)\n`);
process.exit(failures ? 1 : 0);
