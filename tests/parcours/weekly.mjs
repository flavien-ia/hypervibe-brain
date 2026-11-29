#!/usr/bin/env node
// weekly.mjs - A chapter of the journey of a brain (tests/banc.mjs): the week: the components, the work journal, the review, the cold copy, the map, the contacts.
// It starts from a new brain and plays the scenes that need one another, so
// that the chapters run side by side (tests/run-all.mjs). A scene belongs to
// one chapter; the ones played again before it are only there to set its stage.
//
//   node tests/parcours/weekly.mjs [--keep]
process.argv.push("--scenes", "creation,captures,components,work-journal,review,cold-copy,viz,contacts");
await import("../banc.mjs");
