#!/usr/bin/env node
// live.mjs - A chapter of the journey of a brain (tests/banc.mjs): the routines and the live view.
// It starts from a new brain and plays the scenes that need one another, so
// that the chapters run side by side (tests/run-all.mjs). A scene belongs to
// one chapter; the ones played again before it are only there to set its stage.
//
//   node tests/parcours/live.mjs [--keep]
process.argv.push("--scenes", "creation,routines,live-view");
await import("../banc.mjs");
