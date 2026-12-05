#!/usr/bin/env node
// hook-tasks.mjs - PostToolUse: when the AI has just created, changed, deleted
// or listed scheduled tasks with the platform's own tools, the planning of
// those tasks is noted in the brain (executive/scheduled-tasks.json,
// platform-lists.mjs), so that the tasks can be rebuilt on another computer
// or for another AI.
//
// WHY A HOOK (2026-12-05). The planning of a scheduled task lives in the
// platform's application and nowhere a program should read. The one moment it
// is known for sure is when a tool that changes it has just answered: the hook
// reads what was asked and what was answered, and writes it down. A listing is
// the best of them: it carries the whole planning, and whatever was done by
// hand in the application since is caught up with at once.
//
// It never blocks and never fails: it says nothing, whatever happens (a task
// tool the platform renamed, an answer it cannot read, no brain on this
// computer). It writes one small file of the brain, which the next save takes.

import { hasBrain } from "./lib.mjs";
import { isTaskTool, noteToolCall } from "./platform-lists.mjs";

try {
  let raw = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) raw += chunk;
  const input = JSON.parse(raw || "{}");
  if (hasBrain() && isTaskTool(input?.tool_name)) noteToolCall(input);
} catch {
  // nothing to say: the planning is caught up with at the next listing
}
