#!/usr/bin/env node
// hook-at-start.mjs - When a conversation starts, or goes on over a summary of
// itself (SessionStart), tells the AI what it has at hand (at-start.mjs): the
// services plugged in, how the tools are used, the lessons of the open folder.
//
// It reads the index as it is and builds nothing. It says nothing without a
// brain, for a background reader of the brain, nor when the person turned it
// off (brain.json, atStart: false). It never fails and never blocks: after
// three seconds it leaves without a word.

import { readFileSync } from "node:fs";
import { brainSettings } from "./reminders.mjs";

setTimeout(() => process.exit(0), 3000).unref();
try {
  let input = {};
  try {
    input = JSON.parse(readFileSync(0, "utf8") || "{}");
  } catch {
    input = {};
  }
  if (!/^ai:/.test(process.env.HVBRAIN_WHO ?? "") && brainSettings()) {
    const { sayAtStart } = await import("./at-start.mjs");
    const text = await sayAtStart(String(input.cwd || process.cwd()));
    if (text) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: text } }));
  }
} catch {
  // a comfort, never a failure
}
