#!/usr/bin/env node
// run-limited-watch.mjs - Runs ONE command for run-limited.mjs and leaves nothing of it behind: at
// the time limit, or when the script that waits for it is gone, the command is ended with every
// program it started. Never called by hand.
//
// Why a process of its own. A script blocked in spawnSync cannot end a tree: at the limit
// spawnSync ends the shell it started, and once the shell is dead nothing links the tool to it
// any more. The tree has to be ended while its root is alive, which takes a process that waits
// without being blocked.
//
//   node run-limited-watch.mjs '{"file","args","timeout","parent"}'
//
// The command keeps this process's own input, outputs and environment: a secret reaches it on the
// standard input or in the environment, as it would without the watcher, and never through these
// arguments. Nothing is written anywhere but file descriptor 3, read by run-limited.mjs: what
// spawnSync would have said (the limit passed, a command that does not exist, a signal).

import { spawn, spawnSync } from "node:child_process";
import { writeSync } from "node:fs";
import { join } from "node:path";

const IS_WIN = process.platform === "win32";
const { file, args, timeout, parent } = JSON.parse(process.argv[2]);

/** Ends a process still alive and every program it started. */
function killTree(pid) {
  if (!pid) return;
  if (IS_WIN) {
    spawnSync(join(process.env.SystemRoot || "C:\\Windows", "System32", "taskkill.exe"), ["/PID", String(pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
    return;
  }
  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    // Already ended.
  }
}

let over = false;
function end(verdict, code) {
  if (over) return;
  over = true;
  try {
    writeSync(3, JSON.stringify(verdict));
  } catch {
    // The caller is gone: nobody left to tell.
  }
  process.exit(code);
}

// Outside Windows the command gets a process group of its own, so that the whole group is ended.
const child = spawn(file, args, { shell: true, stdio: ["inherit", "inherit", "inherit"], windowsHide: true, detached: !IS_WIN });
const stop = (verdict) => {
  if (over) return;
  killTree(child.pid);
  end(verdict, 1);
};
child.on("error", (e) => end({ error: e.code ?? "UNKNOWN", message: e.message }, 1));
child.on("exit", (code, signal) => end(signal ? { signal } : {}, code ?? 1));

setTimeout(() => stop({ timedOut: true }), timeout);
setInterval(() => {
  try {
    process.kill(parent, 0);
  } catch (e) {
    if (e.code === "ESRCH") stop({ abandoned: true });
  }
}, 1000);
for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(s, () => stop({ signal: s }));
