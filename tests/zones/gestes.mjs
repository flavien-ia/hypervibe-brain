#!/usr/bin/env node
// gestes.mjs - The checks of the zone "the gestures of the person"
// (2026-12-28): a text pasted in a window shows stars and is kept whole, two
// fingers on a trackpad zoom as they should, one window is left once the view
// is installed as an app, and the start does not take the weekly review for
// done. On a throwaway home and a throwaway brain; no window is opened, no
// service is called. Every pasted text here is plain invented words, never in
// the form of a real key.
//
//   node tests/zones/gestes.mjs

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = mkdtempSync(join(tmpdir(), "brain-gestes-"));
const HOME = join(BASE, "home");
const BRAIN = join(BASE, "brain");
mkdirSync(HOME);
const inherited = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(HVBRAIN_|BREVO_|RESEND_|EMBEDDINGS_|OPENAI_)/.test(k)));
Object.assign(process.env, { HVBRAIN_HOME: HOME, HVBRAIN_DIR: "" });
const env = { ...inherited, HVBRAIN_HOME: HOME, HVBRAIN_DIR: "", HVBRAIN_VAULT: "off", HVBRAIN_NO_WINDOW: "1", HVBRAIN_NO_OPEN: "1" };
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };

let failures = 0;
let total = 0;
const check = (name, cond, detail) => {
  total++;
  if (cond) console.log(`  ok    ${name}`);
  else {
    failures++;
    console.log(`  FAIL  ${name}\n        ${String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)}`);
  }
};
const load = (...p) => import(pathToFileURL(join(ROOT, ...p)).href);
const node = (script, args = []) => {
  const r = spawnSync(process.execPath, [join(ROOT, "scripts", script), ...args], { encoding: "utf8", env, windowsHide: true, timeout: 60_000 });
  let said = null;
  try {
    said = JSON.parse(r.stdout);
  } catch {
    // not an answer in JSON
  }
  return { ok: r.status === 0, said, all: `${r.stdout}${r.stderr}` };
};

console.log("\nStars, and a text pasted whole");
const { typed, stars, gestures } = await load("scripts", "ask-hidden.mjs");
const paste = (...chunks) => chunks.reduce((s, c) => ({ ...typed(s.text, c) }), { text: "", enter: false, stop: false });
let r = paste("red-apple", "\r");
check("a text pasted, then Enter", r.text === "red-apple" && r.enter, r);
r = paste("\x1b[200~red-apple\x1b[201~");
check("the marks a terminal leaves around a pasted text are not part of it", r.text === "red-apple" && !r.enter, r);
r = paste("red-apple\r\n  -and-pear", "\r");
check("a text cut in two lines by the window is one text", r.text === "red-apple-and-pear" && r.enter, r);
check("the space inside a text is kept", paste("ab cd").text === "ab cd", paste("ab cd"));
check("a character erased", paste("abc\x7f").text === "ab", paste("abc\x7f"));
check("Ctrl+C is told apart, and adds nothing", paste("abc", "\x03").stop && paste("abc", "\x03").text === "abc", paste("abc", "\x03"));
check("one star for each character, taken back with it", stars(0, 3) === "***" && stars(3, 2) === "\b \b" && stars(2, 2) === "", stars(0, 3));
check("a long text never runs past the line", stars(0, 300).length === 40 && stars(300, 299) === "" && stars(41, 39) === "\b \b", stars(0, 300).length);
check("the gestures of each system, in both languages", ["win32", "darwin", "linux"].every((os) => ["fr", "en"].every((l) => gestures(l, os).copy && gestures(l, os).paste)) && /Cmd/.test(gestures("fr", "darwin").paste), gestures("fr", "darwin"));
for (const f of ["judge-token.mjs", "mailbox.mjs", "brain-key.mjs"]) {
  const text = readFileSync(join(ROOT, "scripts", f), "utf8");
  check(`${f}: the window says that stars show, never that nothing does`, /toiles s'affichent/.test(text) && /Stars show/.test(text) && !/Rien ne s'affiche|Nothing shows/.test(text), f);
}

console.log("\nTwo fingers and a wheel");
const { wheelFactor } = await load("live", "page", "zoom.js");
const many = (turn, n) => wheelFactor(turn) ** n;
check("the wheel zooms as before", Math.abs(wheelFactor({ deltaY: -100 }) - Math.exp(0.15)) < 1e-9, wheelFactor({ deltaY: -100 }));
// Fingers whose distance doubles: a browser sends -100 * ln(2) in all, in small pieces.
const doubled = many({ deltaY: (-100 * Math.log(2)) / 20, ctrlKey: true }, 20);
check("fingers that double their distance at least double the map", doubled >= 2 && doubled < 4, doubled);
check("the same gesture backwards comes back where it started", Math.abs(doubled * many({ deltaY: (100 * Math.log(2)) / 20, ctrlKey: true }, 20) - 1) < 1e-9, doubled);
check("one notch of a real wheel with Ctrl does not cross the map", wheelFactor({ deltaY: -100, ctrlKey: true }) < 1.7, wheelFactor({ deltaY: -100, ctrlKey: true }));
check("a wheel counted in lines", Math.abs(wheelFactor({ deltaY: -3, deltaMode: 1 }) - wheelFactor({ deltaY: -99 })) < 1e-9, wheelFactor({ deltaY: -3, deltaMode: 1 }));

console.log("\nOne window once installed");
globalThis.document ??= { documentElement: { lang: "en" }, querySelector: () => null, querySelectorAll: () => [] };
const { oneWindow } = await load("live", "page", "install.js");
const play = (...steps) => {
  let left = 0;
  let now = 1_000_000;
  const w = oneWindow(() => left++, () => now);
  for (const s of steps) typeof s === "number" ? (now += s) : w[s]();
  return left;
};
check("installed, then the app's window opens: this one leaves", play("installed", 900, "opened") === 1, "");
check("the app's window opened first: the same", play("opened", 900, "installed") === 1, "");
check("installed and no other window opens: this one is the app, it stays", play("installed", 60_000) === 0, "");
check("another window of the view opened, nothing installed: it stays", play("opened", 500, "opened") === 0, "");
check("a window opened long after the installation closes nothing", play("installed", 60_000, "opened") === 0, "");
check("it leaves once", play("installed", "opened", "opened", "installed") === 1, "");

console.log("\nA line put in the brain's .env by its window");
const { goodName, notAKey, tryMeaning, withKey } = await load("scripts", "brain-key.mjs");
check("a good name, and nothing else", goodName("BREVO_API_KEY") && !goodName("a=b") && !goodName("PATH\nX") && !goodName(undefined), "");
check("what cannot be one is refused", notAKey("") === "empty" && notAKey("red apple and pear") === "spaces" && notAKey("abc") === "short" && notAKey('"red-apple-and-pear"') === "signs" && notAKey("red-apple-and-pear") === null, notAKey("red-apple-and-pear"));
check("a first line makes the file", withKey("", "FRUIT", "pear") === "FRUIT=pear\n", withKey("", "FRUIT", "pear"));
const mixed = withKey("# mine\r\nB=2\r\nFRUIT=old\r\nC=3\r\nFRUIT=older\r\n", "FRUIT", "new");
check("the other lines stay as they are, and this one is there once", mixed === "# mine\r\nB=2\r\nFRUIT=new\r\nC=3\r\n", mixed);
const openai = (status, body = "") => async () => ({ ok: status === 200, status, text: async () => body });
const answers = {
  ok: await tryMeaning("x", openai(200)),
  wrong: await tryMeaning("x", openai(401, "Incorrect API key provided")),
  right: await tryMeaning("x", openai(401, "You have insufficient permissions for this operation. Missing scopes: model.request")),
  credit: await tryMeaning("x", openai(429)),
  unknown: await tryMeaning("x", async () => { throw new Error("offline"); }),
};
check("the one of search by meaning is tried, and each refusal has its cause", Object.entries(answers).every(([want, got]) => want === got), answers);
node("init.mjs", ["--dir", BRAIN, "--name", "Tom", "--domains", "work,writing", "--lang", "en", "--no-git", "--switch"]);
check("the throwaway brain is there", existsSync(join(BRAIN, "brain.json")), BRAIN);
r = node("brain-key.mjs", ["state", "--name", "BREVO_API_KEY"]);
check("nothing yet", r.said?.has === false, r.all);
r = node("brain-key.mjs", ["window", "--name", "BREVO_API_KEY"]);
check("the window: what to do when none can open, and the page of the service", r.said?.ok && r.said.opened === false && /guide --name BREVO_API_KEY/.test(r.said.byHand) && /^https:\/\/app\.brevo\.com\//.test(r.said.page), r.all);
writeFileSync(join(BRAIN, ".env"), withKey("", "BREVO_API_KEY", "red-apple-and-pear"), "utf8");
r = node("brain-key.mjs", ["state", "--name", "BREVO_API_KEY"]);
check("once there it is said to be there, never shown", r.said?.has === true && !r.all.includes("pear"), r.all);
check("a name that is not one is refused", !node("brain-key.mjs", ["window", "--name", "x; rm"]).ok, "");

console.log("\nThe start and the weekly review");
const step = () => (node("start.mjs", ["state"]).said?.steps ?? []).find((s) => s.id === "routines");
const evening = spawnSync(process.execPath, ["--input-type=module", "-e", `import { setUserConfig, userConfig } from ${JSON.stringify(pathToFileURL(join(ROOT, "scripts", "lib.mjs")).href)}; setUserConfig({ routines: { ...(userConfig().routines ?? {}), save: { time: "21:00", task: "zone", armed: new Date().toISOString() } } });`], { encoding: "utf8", env, windowsHide: true, timeout: 30_000 });
let s = step();
check("an evening save alone does not settle the step: the review is missing", evening.status === 0 && s?.save === true && s.state === "todo" && s.reviewIs === "missing", { s, err: evening.stderr });
r = node("routines.mjs", ["note-review", "--declined"]);
s = step();
check("declined once, it is not asked again", r.said?.declined === true && s?.state === "done" && s.reviewIs === "declined" && s.review === false, { r: r.all, s });
r = node("routines.mjs", ["note-review", "--off"]);
check("forgotten, it is offered again", step()?.state === "todo", r.all);
r = node("routines.mjs", ["note-review", "--when", "Sunday 18:00", "--id", "brain-weekly-review"]);
s = step();
check("recorded, the step is done", r.said?.review?.id === "brain-weekly-review" && s?.state === "done" && s.reviewIs === "on", { r: r.all, s });

console.log(`\n${total - failures} ok, ${failures} FAIL (of ${total})\n`);
process.exit(failures ? 1 : 0);
