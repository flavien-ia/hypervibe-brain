#!/usr/bin/env node
// notes.mjs - A chapter of the journey of a brain (tests/banc.mjs): the notes: capture, search, a note edited by hand, the save, the vectors, the MCP server, the person's own sources, the hub, the facts, a second brain adopted, the start's page.
// It starts from a new brain and plays the scenes that need one another, so
// that the chapters run side by side (tests/run-all.mjs). A scene belongs to
// one chapter; the ones played again before it are only there to set its stage.
//
//   node tests/parcours/notes.mjs [--keep]
process.argv.push("--scenes", "creation,captures,search,hand-edit,broken-note,save,vectors,mcp,own-sources,hub,facts,letter-off,adopt,start-page");
await import("../banc.mjs");
