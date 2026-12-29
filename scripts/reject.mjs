#!/usr/bin/env node
// reject.mjs - "I do not want this note in my brain" (2026-12-29): the person
// takes a note out, whoever wrote it, validated or not.
//
// THREE WAYS A NOTE LEAVES, and they do not say the same thing:
//   archived   (forgetting.mjs) it no longer serves: set aside, still read,
//              back by itself the day it serves again
//   undone     (undo.mjs) one write of the machine is taken back
//   rejected   (here) the person does not want it: it leaves the brain, and
//              nothing writes it again by itself (rejected.mjs)
//
//   node scripts/reject.mjs --note <slug> [--who person|ai]
//   node scripts/reject.mjs list
//
// The file leaves the vault. Its text is kept sixty days on this computer
// (before.mjs), and in the saves of the brain once one has seen it. It is
// taken back by undo.mjs, from the button that follows the removal, or later
// with the `event` that `list` gives.
//
// Only the person does this: an AI that says it is one, and a background
// Claude of the brain (HVBRAIN_WHO=ai:<source>), are refused.
//
// Prints ONE line of JSON:
//   { "ok": true, "note": "<slug>", "title": "...", "event": "<id>", "linked": <notes that link to it> }
//   { "ok": false, "error": "<why>" }     and exits with 1

import { randomBytes } from "node:crypto";
import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { relative } from "node:path";
import { ROOT, hasBrain, parseFiche, readVault, vocab } from "./lib.mjs";
import { keepRemoved } from "./before.mjs";
import { tryGit } from "./git.mjs";
import { logEvent } from "./journal.mjs";
import { slugIndex } from "./notes.mjs";
import { rejectedNotes } from "./rejected.mjs";

const args = process.argv.slice(2);
const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const out = (o) => console.log(JSON.stringify(o));
const fail = (error) => {
  out({ ok: false, error });
  process.exit(1);
};

if (!hasBrain()) fail("no brain set up on this computer yet");
if (args[0] === "list") {
  out({ ok: true, notes: rejectedNotes().map((r) => ({ note: r.note, title: r.title, on: r.at.slice(0, 10), event: r.id })) });
  process.exit(0);
}
const slug = opt("--note");
if (!slug) fail("usage: reject.mjs --note <slug> [--who person|ai] | list");
// Who asks, as promote.mjs reads it: a background Claude cannot pass for the person.
const env = String(process.env.HVBRAIN_WHO ?? "");
const who = /^ai(:|$)/.test(env) ? env : String(opt("--who") ?? "person");
if (who !== "person") fail("only the person takes a note out of their brain: the machine proposes it");

const abs = slugIndex().get(slug);
if (!abs) fail(`no note named ${slug}`);
const rel = relative(ROOT, abs).replaceAll("\\", "/");
const text = readFileSync(abs, "utf8");
let title = slug;
let source = "";
let type = "";
try {
  const { fm } = parseFiche(abs, vocab());
  title = String(fm.title ?? slug);
  source = String([fm.source].flat()[0] ?? "");
  type = String(fm.type ?? "");
} catch {
  // a note that cannot be read is one more reason to let it leave: its name says enough
}
// (The map and every note of the domain stand on it: it is not a thought one takes out.)
if (type === "domain" || type === "domaine") fail("this is the note of a domain of the brain: the other notes of the domain stand on it, it is not taken out here");

// WHAT LEAVES IS KEPT FIRST. Its text on this computer, or a save that holds
// the note as it is: without one of the two, nothing is removed.
const kept = randomBytes(5).toString("hex");
if (!keepRemoved(kept, rel, text)) {
  const held = tryGit(["status", "--porcelain", "--", rel]);
  if (!held.ok || held.out.trim() || !tryGit(["ls-files", "--error-unmatch", "--", rel]).ok) fail("the text of the note could not be kept on this computer, and no save holds it: it was not taken out");
}
const linked = readVault().fiches.filter((f) => f.slug !== slug && f.links.includes(slug)).length;
try {
  unlinkSync(abs);
} catch (e) {
  fail(`the file of the note could not be removed (${e.code ?? e.message}): it is open somewhere, or protected`);
}
const event = logEvent({ act: "write", who, note: slug, what: "rejected", title: title.replace(/\s+/g, " ").trim().slice(0, 200), source, file: rel, kept });
if (!event) {
  // Without its line in the journal, the note would come back, and could not be given back: it stays.
  writeFileSync(abs, text, "utf8");
  fail("the brain's journal could not be written: the note was left where it is");
}
out({ ok: true, note: slug, title, event, linked });
