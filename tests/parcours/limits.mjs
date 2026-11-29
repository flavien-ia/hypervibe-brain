#!/usr/bin/env node
// limits.mjs - A chapter of the journey of a brain (tests/banc.mjs): a judge's limits, and the memory.
// It starts from a new brain and plays the scenes that need one another, so
// that the chapters run side by side (tests/run-all.mjs). A scene belongs to
// one chapter; the ones played again before it are only there to set its stage.
//
//   node tests/parcours/limits.mjs [--keep]
process.argv.push("--scenes", "creation,judge-limits,memory");
await import("../banc.mjs");
