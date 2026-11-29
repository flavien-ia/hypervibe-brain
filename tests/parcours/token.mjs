#!/usr/bin/env node
// token.mjs - A chapter of the journey of a brain (tests/banc.mjs): the judge's token, and a brain in French.
// It starts from a new brain and plays the scenes that need one another, so
// that the chapters run side by side (tests/run-all.mjs). A scene belongs to
// one chapter; the ones played again before it are only there to set its stage.
//
//   node tests/parcours/token.mjs [--keep]
process.argv.push("--scenes", "creation,letter,judge-token,french");
await import("../banc.mjs");
