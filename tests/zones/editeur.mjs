#!/usr/bin/env node
// editeur.mjs - The checks of the zone "the person changes a note by hand in
// the live view" (2026-12-27): what the view gives to change, what it writes,
// what it refuses, the way back, and the window that never loses a text.
// A throwaway brain, a view on a port of its own; the window is run with a
// browser made of nothing.
//
//   node tests/zones/editeur.mjs

import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = mkdtempSync(join(tmpdir(), "hvb-editeur-"));
const BRAIN = join(BASE, "brain");
const HOME = join(BASE, "home");
const env = { ...process.env, HVBRAIN_DIR: BRAIN, HVBRAIN_HOME: HOME, HVBRAIN_NO_WINDOW: "1", HVBRAIN_VAULT: "off", HVBRAIN_NO_OPEN: "1", HVBRAIN_OPEN: "off", HVBRAIN_CLAUDE: "no-claude-for-the-zone", HVBRAIN_WHO: "", HVBRAIN_SUGGEST: "off", CLAUDE_CODE_OAUTH_TOKEN: "", OPENAI_API_KEY: "", EMBEDDINGS_API_KEY: "" };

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
const node = (script, args = [], more = {}) => {
  const r = spawnSync(process.execPath, [join(REPO, "scripts", script), ...args], { encoding: "utf8", windowsHide: true, env: { ...env, ...more } });
  const line = String(r.stdout ?? "").trim().split("\n").pop() ?? "";
  try {
    return JSON.parse(line);
  } catch {
    return { ok: false, error: `${line} ${r.stderr}` };
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let server = null;
try {
  const made = spawnSync(process.execPath, [join(REPO, "scripts", "init.mjs"), "--dir", BRAIN, "--name", "Camille", "--domains", "work,writing", "--lang", "en", "--switch", "--no-git"], { encoding: "utf8", windowsHide: true, env });
  if (made.status !== 0) throw new Error(`the throwaway brain could not be created: ${made.stdout}${made.stderr}`);
  const FILE = join(BRAIN, "vault", "notes", "the-rates.md");
  const ZONE = "<!-- mail:auto -->\nThree exchanges this month.\n<!-- /mail:auto -->";
  mkdirSync(dirname(FILE), { recursive: true });
  writeFileSync(FILE, `---\r\ntitle: "The rates"\r\ntype: note\r\nstatus: seed\r\ndomains: [work]\r\nvisibility: internal\r\ncreated: 2026-11-01\r\nupdated: 2026-11-01\r\nsource: test://rates\r\n---\r\n\r\nA day costs 500.\r\n\r\n${ZONE.replace(/\n/g, "\r\n")}\r\n`, "utf8");
  const text = () => readFileSync(FILE, "utf8");

  // ---------------------------------------------------------------- the view
  const port = await new Promise((done) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const p = /** @type {any} */ (s.address()).port;
      s.close(() => done(p));
    });
  });
  let log = "";
  server = spawn(process.execPath, [join(REPO, "live", "server.mjs")], { cwd: BASE, env: { ...env, BRAIN_LIVE_PORT: String(port) }, windowsHide: true });
  server.stdout.on("data", (d) => (log += d));
  server.stderr.on("data", (d) => (log += d));
  const at = `http://127.0.0.1:${port}`;
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    await sleep(250);
    up = await fetch(`${at}/api/ping`).then((r) => r.ok).catch(() => false);
  }
  check("the view starts", up, log);
  const token = JSON.parse(readFileSync(join(HOME, ".hypervibe-brain", "live-token.json"), "utf8")).token;
  const ask = async (route, body, headers = { "x-brain-token": token }) => {
    const r = await fetch(`${at}${route}`, { method: "POST", headers: { ...headers, ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const said = await r.text();
    try {
      return { status: r.status, ...JSON.parse(said) };
    } catch {
      return { status: r.status, said };
    }
  };

  const open = await ask("/api/edit/read?note=the-rates");
  check("the title and the text are given, without what the machine keeps", open.ok && open.title === "The rates" && open.body === "A day costs 500." && /^[0-9a-f]{16}$/.test(open.mark), open);
  const strangers = [await ask("/api/edit/read?note=the-rates", null, {}), await ask("/api/edit", { note: "the-rates", title: "x", body: "y", mark: open.mark }, {})];
  check("not without the view's key, and never by a GET", strangers.every((r) => r.status === 401) && (await fetch(`${at}/api/edit?note=the-rates`, { headers: { "x-brain-token": token } })).status === 405, strangers);

  const before = text();
  const bad = [
    await ask("/api/edit", { note: "the-rates", title: "  ", body: "y", mark: open.mark }),
    await ask("/api/edit", { note: "the-rates", title: "x", body: " ", mark: open.mark }),
    await ask("/api/edit", { note: "--read", title: "x", body: "y", mark: open.mark }),
    await ask("/api/edit", { note: "../brain", title: "x", body: "y", mark: open.mark }),
    await ask("/api/edit", { note: "the-rates", title: "x", body: "y" }),
  ];
  check("nothing is written without a title, a text, a note's name or its mark", bad.every((r) => r.ok === false && r.code === "invalid") && text() === before, bad);

  const kept = await ask("/api/edit", { note: "the-rates", title: 'The "new" rates', body: "A day: 600 €.\n\n- half a day: 350", mark: open.mark });
  const now = text();
  check(
    "the change is written: title, text, date; the rest of the note stays, its zone and its line endings too",
    kept.ok && /title: "The \\"new\\" rates"\r\n/.test(now) && now.includes("A day: 600 €.\r\n\r\n- half a day: 350\r\n") && !now.includes("500") && now.includes(ZONE.replace(/\n/g, "\r\n")) && /status: seed\r\n/.test(now) && /source: test:\/\/rates/.test(now) && !/updated: 2026-11-01/.test(now) && !/[^\r]\n/.test(now),
    { kept, now },
  );
  const late = await ask("/api/edit", { note: "the-rates", title: "Mine", body: "From an old window.", mark: open.mark });
  check("a note that changed since it was opened is not written over", late.ok === false && late.code === "changed" && text() === now, late);

  const line = readFileSync(join(HOME, ".hypervibe-brain", "events.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).find((e) => e.id === kept.event);
  check("the journal says the person did it", line?.who === "person" && line.what === "rewritten" && line.note === "the-rates", line ?? "no line");
  const again = await ask("/api/edit/read?note=the-rates");
  const short = await ask("/api/edit", { note: "the-rates", title: again.title, body: "Ok.", mark: again.mark });
  check("their own text may be as short as they like", short.ok && text().includes("\r\nOk.\r\n"), short);
  const back = node("undo.mjs", [short.event]);
  check("and it can be undone", back.ok && text().includes("A day: 600 €."), back);

  const body = join(BASE, "short.md");
  writeFileSync(body, "Ok.", "utf8");
  const ai = node("rewrite.mjs", ["--note", "the-rates", "--file", body, "--who", "person", "--why", "x"], { HVBRAIN_WHO: "ai:documents" });
  check("a Claude of the background does not pass for the person", ai.ok === false && /nearly empty/.test(ai.error), ai);
  check("no copy of the text stays behind", !readdirSync(tmpdir()).some((n) => n.startsWith("brain-edit-")), "a folder brain-edit-* remains");
} catch (e) {
  check("the zone ran to its end", false, e.stack ?? String(e));
} finally {
  server?.kill();
}

// ---------------------------------------------------------------- the window
{
  const PAGE = `${pathToFileURL(join(REPO, "live", "page")).href}/`;
  const made = [];
  class Box {
    constructor(tag) { this.tag = tag; this.children = []; this.on = {}; this.value = ""; this.textContent = ""; this.style = {}; this.classList = { add() {} }; this.gone = false; made.push(this); }
    setAttribute() {}
    append(...x) { this.children.push(...x); }
    remove() { this.gone = true; }
    focus() { document.activeElement = this; }
    setSelectionRange() {}
    addEventListener(k, fn) { this.on[k] = fn; }
  }
  const keys = new Set();
  globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
  globalThis.document = { activeElement: null, body: new Box("body"), documentElement: { lang: "en" }, createElement: (t) => new Box(t) };
  globalThis.addEventListener = (_, fn) => keys.add(fn);
  globalThis.removeEventListener = (_, fn) => keys.delete(fn);
  const { editDialog } = await import(new URL("modal.js", PAGE));
  const visit = (save) => {
    made.length = 0;
    editDialog({ heading: "Edit", title: "T", body: "B", save });
    const of = (c) => made.find((b) => String(b.className).split(" ").includes(c));
    const press = (key, more = {}) => [...keys].forEach((fn) => fn({ key, preventDefault() {}, stopImmediatePropagation() {}, ...more }));
    return { backdrop: made[0], form: of("modal-edit"), name: made.find((b) => b.tag === "input"), text: of("modal-text"), no: of("modal-no"), yes: of("modal-yes"), says: of("modal-says"), press };
  };
  const submit = async (w) => { w.form.on.submit({ preventDefault() {} }); await new Promise((r) => setTimeout(r, 5)); };
  let asked = 0;
  const count = async () => (asked++, null);
  let w = visit(count);
  w.press("Escape");
  check("closed untouched, the window asks nothing", w.backdrop.gone && asked === 0);
  w = visit(count);
  w.text.value = "B and more";
  w.press("Escape");
  const held = !w.backdrop.gone && w.says.textContent !== "";
  w.backdrop.on.mousedown({ target: w.backdrop });
  await submit(w);
  const stays = !w.backdrop.gone && w.text.value === "B and more" && w.says.textContent === "" && asked === 0;
  w.press("Escape");
  w.no.on.click();
  check("with a text that changed it asks first: go on, or drop it", held && stays && w.backdrop.gone && asked === 0, { held, stays });
  w = visit(async () => "refused, and why");
  w.text.value = "Mine";
  await submit(w);
  check("refused, the text stays in the window with the reason", !w.backdrop.gone && w.says.textContent === "refused, and why" && w.text.value === "Mine" && w.yes.disabled === false);
  w.no.on.click();
  w.no.on.click();
  let got = null;
  w = visit(async (x) => ((got = x), null));
  w.name.value = "T2";
  w.press("s", { ctrlKey: true });
  await new Promise((r) => setTimeout(r, 5));
  check("kept, it closes (Ctrl+S too)", w.backdrop.gone && got?.title === "T2" && got.body === "B" && keys.size === 0, got);
}

// ---------------------------------------------------------------- a note taken out (removal.js)
{
  const PAGE = `${pathToFileURL(join(REPO, "live", "page")).href}/`;
  // An element that accepts everything: only what this check looks at is real.
  const made = [];
  const element = (tag) => {
    const on = {};
    const own = { tag, on, children: [], hidden: false, textContent: "", value: "", checked: false, dataset: {}, className: "", addEventListener: (k, fn) => { on[k] = fn; }, append: (...x) => { own.children.push(...x); }, querySelectorAll: () => [], getBoundingClientRect: () => ({ top: 0, left: 0, width: 800, height: 600, right: 800, bottom: 600 }), clientWidth: 800, clientHeight: 600, width: 800, height: 600 };
    const any = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : any()), set: () => true, apply: () => any() });
    const box = new Proxy(own, { get: (o, k) => (k in o ? o[k] : any()), set: (o, k, v) => { o[k] = v; if (k === "textContent") o.children.length = 0; return true; } });
    made.push(box);
    return box;
  };
  const bySelector = new Map();
  const root = element("html");
  root.lang = "en";
  globalThis.document = { activeElement: null, body: element("body"), documentElement: root, hidden: false, createElement: element, createElementNS: (_, t) => element(t), querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, querySelector: (s) => bySelector.get(s) ?? bySelector.set(s, element(s)).get(s) };
  globalThis.HTMLElement ??= class {};
  globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
  globalThis.getComputedStyle ??= () => ({ display: "block", getPropertyValue: () => "" });
  globalThis.requestAnimationFrame ??= () => 0;
  globalThis.devicePixelRatio ??= 1;
  globalThis.innerWidth ??= 1280;
  globalThis.innerHeight ??= 800;

  const row = (id, type, status) => [id, `Title of ${id}`, type, ["a"], 1, status, null, "2026-11-01", ""];
  const map = { nodes: [row("a", "domain", "trusted"), row("s1", "note", "seed"), row("s2", "note", "seed"), row("t1", "note", "trusted")], links: [["s1", "s2"], ["t1", "s1"]], vocabulary: null };
  const asked = [];
  let answers = {};
  globalThis.fetch = async (url) => {
    const [route, query] = String(url).split("?");
    asked.push(`${route}?${query ?? ""}`);
    const body = route === "/api/map" ? map : answers[route] ?? {};
    return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => "application/json" } };
  };
  const { state } = await import(new URL("state.js", PAGE));
  const { loadMap } = await import(new URL("data.js", PAGE));
  const { canRemove, removeNote } = await import(new URL("removal.js", PAGE));
  const settle = () => new Promise((r) => setTimeout(r, 20));
  const has = (id) => state.noteById.has(id);
  const toast = () => made.filter((x) => x.className === "toast").at(-1);
  await loadMap();
  check("any note can be taken out but the note of a domain, and one that is not there", canRemove("s1") && canRemove("t1") && !canRemove("a") && !canRemove("nothing"));

  answers = { "/api/reject": { ok: true, note: "s1", event: "ev1" }, "/api/undo": { ok: true } };
  state.selection = "s1";
  let next = 0;
  let going = removeNote("s1", () => next++);
  const atOnce = !has("s1") && state.selection === null && !(state.neighbours.get("t1") ?? []).includes("s1");
  await going;
  check("a seed leaves the map and its card closes before the server answers, without a question", atOnce && asked.includes("/api/reject?note=s1") && next === 0, { atOnce, asked });
  await loadMap();
  check("a map read before the index follows does not bring it back", !has("s1"));
  const button = toast().children.find((x) => x.tag === "button");
  check("the message names the note and offers to undo", /Title of s1/.test(toast().textContent) && button?.textContent === "Undo", toast().textContent);
  button.on.click();
  const backAtOnce = has("s1");
  await settle();
  check("undone, it is back at once, and the server is asked for that very removal", backAtOnce && has("s1") && asked.some((x) => x.startsWith("/api/undo?") && x.includes("ev1")), asked);

  answers = { "/api/reject": { ok: false, code: "refused", error: "no" } };
  await removeNote("s1", () => next++);
  check("refused by the brain, the note comes back and the page says so, without a button", has("s1") && /still in your brain/.test(toast().textContent) && toast().children.length === 0, toast().textContent);

  answers = { "/api/reject": { ok: true, note: "s1", event: "ev2" } };
  state.seedFilter = true;
  state.selection = "s1";
  await removeNote("s1", () => next++);
  check("when the person goes through their seeds, the next one opens", next === 1 && !has("s1"));
  state.seedFilter = false;

  const before = asked.length;
  going = removeNote("t1", () => {});
  await settle();
  check("a note the person had validated is asked about first: nothing leaves before the answer", has("t1") && !asked.slice(before).some((x) => x.startsWith("/api/reject")), asked.slice(before));
}

rmSync(BASE, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
console.log(`\n${total - failures} ok, ${failures} FAIL (of ${total})\n`);
process.exit(failures ? 1 : 0);
