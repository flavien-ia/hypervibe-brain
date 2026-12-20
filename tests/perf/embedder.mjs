// tests/perf/embedder.mjs - A local stand-in for an embeddings API, for the
// performance bench. No key, no network beyond this computer, no cost.
//
//   node tests/perf/embedder.mjs <concepts.json> [--delay <ms>]
//
// It prints its port on its first line. GET /count: how many calls it
// answered, how many of them were questions (one text), and how many
// questions at most were waiting for their answer at the same time.
//
// A text's vector is a stable function of its words. The words of one idea
// (concepts.json: word => number of its idea, written by brains.mjs) all fall
// on the same dimension: a question about an idea is then close to the notes
// about it without sharing a word with them, which is what a real model does
// and a count of words cannot. Every other word falls on a dimension of its
// own, by its letters.
// `--delay`: how long a QUESTION (a call of one text) waits before its answer,
// to stand for the time a real API takes (a few hundred milliseconds); the
// batches of a build are answered at once.

import { createServer } from "node:http";
import { readFileSync } from "node:fs";

const concepts = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], "utf8")) : {};
const at = process.argv.indexOf("--delay");
const DELAY = at > 0 ? Number(process.argv[at + 1]) || 0 : 0;
const IDEAS = 64; // the first dimensions belong to the ideas
const SMALL = new Set("le la de des une pour avec dans sur et qui que au du par the of and for with in on a to from that which by at as".split(" "));

let calls = 0;
let questions = 0;
let waiting = 0;
let together = 0;
const vectorOf = (text, dims) => {
  const v = new Array(dims).fill(0);
  for (const w of String(text).toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "").match(/[a-z0-9]+/g) ?? []) {
    if (SMALL.has(w)) continue;
    if (concepts[w] !== undefined) {
      v[concepts[w] % IDEAS] += 3;
      continue;
    }
    let h = 0;
    for (const ch of w) h = (h * 31 + ch.charCodeAt(0)) % (dims - IDEAS);
    v[IDEAS + h] += 1;
  }
  return v;
};

const server = createServer((req, res) => {
  if (req.method === "GET") {
    res.end(JSON.stringify({ calls, questions, together }));
    return;
  }
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    calls++;
    const { input, dimensions } = JSON.parse(body);
    const one = input.length === 1;
    if (one) questions++;
    if (one) together = Math.max(together, ++waiting);
    const answer = () => {
      if (one) waiting--;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ data: input.map((t, index) => ({ index, embedding: vectorOf(t, dimensions) })) }));
    };
    if (one && DELAY > 0) setTimeout(answer, DELAY);
    else answer();
  });
});
server.keepAliveTimeout = 0;
server.listen(0, "127.0.0.1", () => console.log(server.address().port));
