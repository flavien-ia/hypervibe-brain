#!/usr/bin/env node
// couronne.mjs - The checks of the zone "the crown of the harnesses waits for
// the person's answer" (live/page/filters.js, 2026-12-27). The page's own
// filters are loaded as they are, each visit in a program of its own, with a
// browser made of nothing: the modules they call are stand-ins, the server's
// answers too. No view is opened, no brain is read.
//
//   node tests/zones/couronne.mjs

import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PAGE = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "live", "page");

/** One visit: what the browser remembers, what the server says, then what happens. It answers what was seen at each step. */
const VISIT = `
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const { page, kept, floor, steps, slow } = JSON.parse(process.argv[1]);
const REAL = /\\/(filters|storage)\\.js$/;
// A stand-in for each module the filters call: every name they import, doing nothing, save the few that count here.
const COUNTED = {
  "executive.js": "export const applyFocus = () => {}; export const crownSeen = () => Boolean(localStorage.getItem('brain-live:crown')); export const floorWaiting = () => globalThis.held === undefined; export const floorChosen = () => globalThis.held === true; export const loadExecutive = async () => { globalThis.asked++; await globalThis.reading; globalThis.held = globalThis.server; };",
  "state.js": "export const state = { natureFilters: new Set(), moved: false, showHarnesses: false };",
  "camera.js": "export const overview = () => ({ k: 1 }); export const glideTo = () => { globalThis.framed++; };",
  "dom.js": "export const $ = (s) => globalThis.element(s); export const $input = $; export const $select = $; export const $all = (s) => (s.includes('checkbox') ? ['#layer-tools', '#layer-harnesses'].map($) : []);",
};
const wanted = {};
for (const f of ["filters.js", "storage.js"]) for (const m of readFileSync(new URL(f, page), "utf8").matchAll(/^import \\{([^}]+)\\} from "\\.\\/([^"]+)"/gm)) (wanted[m[2]] ??= new Set()), m[1].split(",").forEach((n) => wanted[m[2]].add(n.trim().split(" as ")[0]));
registerHooks({
  load(url, context, next) {
    if (!url.startsWith("file:") || !url.includes("/live/page/") || REAL.test(url)) return next(url, context);
    const name = url.split("/").pop();
    return { format: "module", shortCircuit: true, source: COUNTED[name] ?? [...(wanted[name] ?? [])].map((n) => "export const " + n + " = () => null;").join("\\n") };
  },
});
// (A slow server: the floor comes at the step "read" only.)
let arrived = () => {};
globalThis.reading = slow ? new Promise((r) => (arrived = r)) : null;
Object.assign(globalThis, { asked: 0, framed: 0, held: undefined, server: floor });
const memory = new Map(Object.entries(kept));
globalThis.localStorage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => void memory.set(k, String(v)), removeItem: (k) => void memory.delete(k) };
globalThis.document = { body: { classList: { toggle() {} } } };
const elements = new Map();
globalThis.element = (s) => {
  if (!elements.has(s)) {
    const el = new EventTarget();
    elements.set(s, Object.assign(el, { id: s.slice(1), type: "checkbox", checked: s === "#layer-tools", value: "", dataset: {}, classList: { toggle: () => false, contains: () => false, add() {}, remove() {} }, setAttribute() {}, closest: () => null }));
  }
  return elements.get(s);
};
const filters = await import(new URL("filters.js", page));
const { state } = await import(new URL("state.js", page));
const box = globalThis.element("#layer-harnesses");
const rest = () => new Promise((r) => setTimeout(r, 5));
const seen = [];
const look = () => seen.push(state.showHarnesses === box.checked ? state.showHarnesses : "the box and the map differ");
filters.setUpFilterBox();
filters.restoreLayers();
await rest();
look();
for (const s of steps) {
  if (s === "tick" || s === "untick") { box.checked = s === "tick"; box.dispatchEvent(new Event("change")); }
  else if (s === "read") arrived();
  else if (s === "other") globalThis.element("#layer-tools").dispatchEvent(new Event("change"));
  else { globalThis.server = s === "yes"; filters.followFloor(globalThis.server); }
  await rest();
  look();
}
console.log(JSON.stringify({ seen, asked: globalThis.asked, kept: Object.fromEntries(memory) }));
`;

let failures = 0;
let total = 0;
const check = (name, cond, detail) => {
  total++;
  if (cond) console.log(`  ok    ${name}`);
  else {
    failures++;
    console.log(`  FAIL  ${name}\n        ${JSON.stringify(detail).slice(0, 900)}`);
  }
};
const visit = ({ kept = {}, floor = false, steps = [], slow = false } = {}) => {
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", VISIT, JSON.stringify({ page: `${pathToFileURL(PAGE).href}/`, kept, floor, steps, slow })], { encoding: "utf8", windowsHide: true, timeout: 20_000 });
  try {
    return JSON.parse(r.stdout);
  } catch {
    return { seen: [], kept: {}, error: r.stderr.slice(-700) };
  }
};
const is = (r, ...expected) => JSON.stringify(r.seen) === JSON.stringify(expected);

let v = visit({ steps: ["no", "yes"] });
check("a new person: no crown at the opening, nor while nothing is agreed; it comes at their yes, without a reload", is(v, false, false, true), v);
check("and nothing is written as if they had chosen it", v.kept["brain-live:harnesses"] === undefined, v);
v = visit({ floor: true });
check("a person who has an executive floor: the crown at the opening", is(v, true), v);
v = visit({ floor: false, steps: ["tick", "no"] });
check("ticked by hand without a floor: the crown comes, and stays", is(v, false, true, true) && v.kept["brain-live:harnesses"] === "shown", v);
v = visit({ floor: true, steps: ["untick", "yes"] });
check("unticked by hand: it goes, and does not come back by itself", is(v, true, false, false) && v.kept["brain-live:harnesses"] === "hidden", v);
v = visit({ floor: true, kept: { "brain-live:harnesses": "hidden" } });
check("the choice of the last visit prevails, and the floor is not read for nothing", is(v, false) && v.asked === 0, v);
v = visit({ floor: false, kept: { "brain-live:layers": JSON.stringify({ "layer-harnesses": true, "layer-tools": true }) } });
check("ticked in the memory of before, which kept it for everyone: it is no choice, no crown", is(v, false), v);
v = visit({ floor: true, kept: { "brain-live:layers": JSON.stringify({ "layer-harnesses": false, "layer-tools": true }) }, steps: ["other"] });
check("unticked in the memory of before: it was the person, and it is kept", is(v, false, false) && v.kept["brain-live:harnesses"] === "hidden", v);

// While the floor is read, its place is held for whoever is about to see it, and for nobody else.
const SEEN = { "brain-live:crown": "[[0,1,3]]" };
v = visit({ floor: true, slow: true, kept: SEEN, steps: ["read"] });
check("a crown seen last time: its place is held at once, then it comes", is(v, true, true), v);
v = visit({ floor: true, slow: true, steps: ["yes", "read"] });
check("a browser that has seen none: held as soon as the server says there is one", is(v, false, true, true), v);
v = visit({ floor: false, slow: true, steps: ["no", "read"] });
check("a person without an executive floor: nothing is ever held", is(v, false, false, false), v);
v = visit({ floor: false, slow: true, kept: SEEN, steps: ["no", "read"] });
check("a floor given up since the last visit: its place goes away", is(v, true, false, false), v);
v = visit({ floor: true, slow: true, kept: { ...SEEN, "brain-live:harnesses": "hidden" }, steps: ["yes"] });
check("unticked by the person: nothing is held", is(v, false, false) && v.asked === 0, v);
v = visit({ floor: false, slow: true, kept: { "brain-live:harnesses": "shown" }, steps: ["read"] });
check("ticked by the person: held, whatever the server says of the floor", is(v, true, true), v);

const { shapeOf, shapeRead } = await import(pathToFileURL(join(PAGE, "crown-shape.js")).href);
const shape = shapeOf([{ a0: -1.57081, a1: 0.5, n: 12, name: "tea", key: "tea@shop" }, { a0: 0.55, a1: 2, n: 4 }]);
check("the shape kept: angles and counts, no name", shape === "[[-1.571,0.5,12],[0.55,2,4]]" && JSON.stringify(shapeRead(shape)) === shape, shape);
check("a shape that is not one is no shape", ["", null, "x", "{}", "[]", "[[1,0,3]]", "[[0,1]]", "[[0,1,0]]", "[[0,9,3]]", "[[0,1,999999]]", '[[0,1,"3"]]'].every((s) => shapeRead(s) === null) && shapeOf([]) === "", "");

console.log(`\n${total - failures} ok, ${failures} FAIL (of ${total})\n`);
process.exit(failures ? 1 : 0);
