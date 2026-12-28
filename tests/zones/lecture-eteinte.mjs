#!/usr/bin/env node
// lecture-eteinte.mjs - The checks of the zone "the settings show the
// conversations nobody reads" (live/page/settings.js, 2026-12-27). The page's
// own settings, notices and texts are loaded as they are, each opening in a
// program of its own, with a browser made of nothing; the other modules and
// the server's answers are stand-ins. No view is opened, no brain is read.
//
//   node tests/zones/lecture-eteinte.mjs

import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PAGE = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "live", "page");

/** One opening of the settings: what the server answers, then what is on the screen. */
const VISIT = `
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
const { page, read, tools } = JSON.parse(process.argv[1]);
const REAL = /\\/(settings|setup|format|i18n|lang|fr|en)\\.js$/;
const COUNTED = {
  "api.js": "export const attempt = async (x) => x; export const getSettings = () => globalThis.read; export const getSetup = () => null; export const excludePattern = () => null; export const saveSettings = () => null;",
  "state.js": "export const state = { tools: globalThis.tools, logos: {}, rawLogos: {}, nextRuns: {}, notes: [], chosenTool: null, setup: null, camera: { k: 1 } }; export const toolById = (id) => state.tools.find((x) => x.id === id); export const realId = (id) => id; export const familyColor = () => '#fff'; export const toScreen = () => ({ x: 0, y: 0 });",
  "dom.js": "export const $ = (s) => globalThis.element(s); export const $all = () => []; export const closest = () => null;",
};
const wanted = {};
for (const f of ["settings.js", "setup.js", "format.js", "i18n.js"]) for (const m of readFileSync(new URL(f, page), "utf8").matchAll(/^import \\{([^}]+)\\} from "\\.\\/([^"]+)"/gm)) (wanted[m[2]] ??= new Set()), m[1].split(",").forEach((n) => wanted[m[2]].add(n.trim().split(" as ")[0]));
registerHooks({
  load(url, context, next) {
    if (!url.startsWith("file:") || !url.includes("/live/page/") || REAL.test(url)) return next(url, context);
    const name = url.split("/").pop();
    return { format: "module", shortCircuit: true, source: COUNTED[name] ?? [...(wanted[name] ?? [])].map((n) => "export const " + n + " = () => '';").join("\\n") };
  },
});
Object.assign(globalThis, { read, tools });
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const elements = new Map();
globalThis.element = (s) => {
  if (!elements.has(s)) elements.set(s, { innerHTML: "", hidden: false, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, addEventListener() {} });
  return elements.get(s);
};
globalThis.document = { documentElement: { lang: "en", style: { setProperty() {} } }, body: { classList: { add() {}, remove() {} } }, querySelector: () => null, querySelectorAll: () => [] };
const { openSettings } = await import(new URL("settings.js", page));
await openSettings();
console.log(JSON.stringify({ menu: element("#settings-sources").innerHTML, open: element("#settings-detail").innerHTML, top: element("#settings-notices").innerHTML }));
`;

let failures = 0;
let total = 0;
const check = (name, cond, detail) => {
  total++;
  if (cond) console.log(`  ok    ${name}`);
  else {
    failures++;
    console.log(`  FAIL  ${name}\n        ${JSON.stringify(detail).slice(0, 1200)}`);
  }
};
const TOOLS = [{ id: "mail", name: "Mail", family: "other" }, { id: "claude-code", name: "Claude Code", family: "code" }];
const open = ({ sources = [], judges = [], tools = TOOLS } = {}) => {
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", VISIT, JSON.stringify({ page: `${pathToFileURL(PAGE).href}/`, tools, read: { sources, judges, inner: [], models: [] } })], { encoding: "utf8", windowsHide: true, timeout: 20_000 });
  try {
    return JSON.parse(r.stdout);
  } catch {
    return { menu: "", open: "", top: "", error: r.stderr.slice(-900) };
  }
};
const mail = { name: "mail", tools: ["mail"], paused: false, every: "week", choices: ["week"], description: "", rhythm: "" };
const judge = { name: "conversations", tools: ["claude-code"], paused: false, model: "sonnet", batch: 5, hours: [7, 23], exclude: [], dailyTokens: 0, spentToday: 0, capped: false };
const OFF = /reading off/;
const SAY = /turn on the reading of my conversations/;

let v = open();
check("a brain where nothing is read: Claude Code is in the list, said to be off", /data-tool="claude-code"/.test(v.menu) && OFF.test(v.menu), v);
check("it opens on it, with the words that turn the reading on, said once", SAY.test(v.open) && !SAY.test(v.top) && !/without being judged/.test(v.open), v);
v = open({ sources: [mail] });
check("beside another source: both are in the list, only the conversations are off", /data-tool="mail"/.test(v.menu) && /data-tool="claude-code"/.test(v.menu) && v.menu.match(/reading off/g)?.length === 1, v);
check("the other source keeps its own card", /data-source="mail"/.test(v.open) && !SAY.test(v.open), v);
check("a source Claude reads itself says it is read at the review, with nothing to choose and what to say to the AI", /every week, at the review/.test(v.open) && /Have my source mail read during the day/.test(v.open) && !/data-field="every"/.test(v.open), v);
v = open({ judges: [judge], tools: [TOOLS[1]] });
check("the reading is on: its judge can be set, nothing says it is off", /data-source="conversations"/.test(v.open) && !SAY.test(v.open) && !OFF.test(v.menu), v);
v = open({ judges: [{ ...judge, paused: true }], tools: [TOOLS[1]] });
check("a reading on pause is not a reading that is off: it has its button to resume", /data-paused="1"/.test(v.open) && !SAY.test(v.open) && !OFF.test(v.menu), v);

console.log(`\n${total - failures} ok, ${failures} FAIL (of ${total})\n`);
process.exit(failures ? 1 : 0);
