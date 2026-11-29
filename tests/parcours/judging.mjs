#!/usr/bin/env node
// judging.mjs - A chapter of the journey of a brain (tests/banc.mjs): the judges: the letter's channel, what a judge reads and writes.
// It starts from a new brain and plays the scenes that need one another, so
// that the chapters run side by side (tests/run-all.mjs). A scene belongs to
// one chapter; the ones played again before it are only there to set its stage.
//
//   node tests/parcours/judging.mjs [--keep]
process.argv.push("--scenes", "creation,letter,judges");
await import("../banc.mjs");
