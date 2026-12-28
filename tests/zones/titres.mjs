#!/usr/bin/env node
// titres.mjs - The checks of the zone "the titles of the notes stay readable
// on the map" (live/page/titles.js, 2026-12-27): never over each other, the
// most important first, more and more of them as the person comes closer.
// Pure computation on invented notes: no view is opened, no brain is read.
//
//   node tests/zones/titres.mjs

import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PAGE = `${pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "live", "page")).href}/`;
// (state.js reads what the browser remembers: nothing here.)
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { placeTitles, titlesStrength } = await import(new URL("titles.js", PAGE));
const { TITLES_FROM } = await import(new URL("state.js", PAGE));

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

// 400 notes packed in a disc, the most important first.
const notes = Array.from({ length: 400 }, (_, i) => {
  const order = (i * 173) % 400;
  const r = 60 * Math.sqrt(order / 400);
  return { id: i, x: r * Math.cos(order * 2.4), y: r * Math.sin(order * 2.4), w: 60 + ((i * 53) % 150) };
});
const widthOf = (n) => n.w;
const at = (zoom, taken = []) => placeTitles(notes.map((n) => ({ note: n, x: n.x * zoom, y: n.y * zoom })), zoom, taken, widthOf);
// A title is about 14 pixels high.
const overlap = (a, b) => Math.abs(a.y - b.y) < 14 && a.x < b.x + b.w && b.x < a.x + a.w;
const boxes = (placed) => placed.map((p) => ({ x: p.x, y: p.y, w: p.note.w }));

const zooms = [TITLES_FROM, 3, 4, 6, 10, 15, 25, 40];
const counts = zooms.map((z) => at(z).length);
check("from afar, no title", at(TITLES_FROM * 0.99).length === 0 && titlesStrength(TITLES_FROM) === 0, counts);
check("they fade in, then are fully written", titlesStrength(TITLES_FROM * 1.1) > 0 && titlesStrength(TITLES_FROM * 1.1) < 1 && titlesStrength(TITLES_FROM * 1.3) === 1, titlesStrength(TITLES_FROM * 1.1));
const over = zooms.filter((z) => boxes(at(z)).some((a, i, all) => all.some((b, j) => j > i && overlap(a, b))));
check("at every zoom, no title over another", over.length === 0, over);
check("coming closer names more and more notes", counts[0] > 0 && counts.every((n, i) => !i || n >= counts[i - 1]) && counts.at(-1) > 4 * counts[0], counts);
check("the most important note is named at every zoom", zooms.every((z) => at(z)[0]?.note.id === 0), counts);
const kept = { x: notes[0].x * 10 - 20, y: notes[0].y * 10, w: 200 };
check("a place already taken (a bubble's name, the open note) stays free of titles", !boxes(at(10, [kept])).some((b) => overlap(b, kept)) && at(10, [kept]).length > 0, kept);

console.log(`\n${total - failures} ok, ${failures} FAIL (of ${total})\n`);
process.exit(failures ? 1 : 0);
