// mail-watch: the exchanges of the person's mailbox, on the pile of their judge.
//
// A STEP of the brain: it writes no note. At each tick of its rhythm ("every"
// in source.json: the half hour, at :00 and :30) it looks at the headers of
// the latest mail and puts on the pile of the judge named in source.json
// ("judge") each exchange that concerns the person, once it has been quiet for
// "settle" minutes. Never a newsletter, a notification nor a service. No AI
// here, and no cost: the judge reads. The mailbox is opened to read only, with
// the key the person gave in their own window (scripts/mailbox.mjs), which is
// neither here nor anywhere in the brain.
//
// The work itself is the plugin's (scripts/watch.mjs): an update of the plugin
// improves it without this file changing, so without a new approval. What it
// prints is its report; a non-zero exit code says something went wrong.
//
// source.json: "judge" (the judge's name), "settle" (minutes of quiet, 30),
// "from" (never an exchange that ended before this date). What the judge must
// never read is in the JUDGE's own source.json ("exclude"): "*@acme.com"
// leaves out every exchange somebody of that address takes part in.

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
const { watchMail } = await import(pathToFileURL(join(plugin, "scripts", "watch.mjs")).href);
try {
  console.log((await watchMail({ ...JSON.parse(readFileSync("source.json", "utf8")), since: process.env.HVBRAIN_SOURCE_SINCE })).report);
} catch (e) {
  console.error(e?.message ?? e);
  process.exit(1);
}
