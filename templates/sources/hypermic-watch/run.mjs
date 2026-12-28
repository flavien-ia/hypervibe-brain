// hypermic-watch: the meetings HyperMic transcribed, on the pile of their judge.
//
// A STEP of the brain: it writes no note. At each tick of its rhythm ("every"
// in source.json: the half hour, at :00 and :30) it looks at the folder where
// HyperMic writes its transcriptions and puts on the pile of the judge named
// in source.json ("judge") each meeting that is new, once its transcription
// has been left alone for "settle" minutes. A meeting is given ONCE: naming a
// voice, choosing a project or renaming its folder afterwards does not bring
// it back. No AI here, and no cost: the judge reads. Nothing of HyperMic's is
// ever changed.
//
// The work itself is the plugin's (scripts/watch.mjs): an update of the plugin
// improves it without this file changing, so without a new approval. What it
// prints is its report; a non-zero exit code says something went wrong.
//
// source.json: "judge" (the judge's name), "settle" (minutes without a change,
// 15), "cap" (how many at most in one pass, 25), "from" (never a meeting that
// began and was transcribed before this date), "place" (the address of the folder, for a computer
// where HyperMic is not installed). What the judge must never read is in the
// JUDGE's own source.json ("exclude").

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// The plugin that runs this step says where it lives: an update can move it.
const plugin = process.env.HVBRAIN_PLUGIN;
if (!plugin) {
  console.error("this step is run by Hypervibe Brain (sources.mjs run), which says where the plugin lives");
  process.exit(1);
}
// The plugin's code must look at the brain this step belongs to, even when
// another brain is the active one on this computer.
process.env.HVBRAIN_DIR = process.env.HVBRAIN_BRAIN_DIR;
const { watchMeetings } = await import(pathToFileURL(join(plugin, "scripts", "watch.mjs")).href);
console.log(watchMeetings(JSON.parse(readFileSync("source.json", "utf8"))).report);
