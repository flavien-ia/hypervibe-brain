// reload-reminder.mjs - A plugin switched while a conversation is open
// (2026-11-28). Claude Code reads the plugins when a session starts, and again
// only when the person types /reload-plugins: a plugin switched off from the
// live view or by another session still runs in the conversations already
// open, and the person, who saw the switch move, believes it gone. Nothing can
// type that command for them (the platform documents no way: neither a hook,
// nor a program, nor the model). So the next message they type in such a
// conversation carries a line for the AI: tell them to type it.
//
// The changes are kept in ~/.hypervibe-brain/reload-plugins.json, with, for
// each conversation told, the moment of the last change it was told about.
// A conversation that started after a change has it already: it is not told.
// Light on purpose: read on every message the person types (hook-suggest.mjs).
//
// ONLY A REAL CHANGE (2026-12-01). The person switched a plugin off, then on
// again a minute later: every conversation opened before, a dozen of them, was
// told to type /reload-plugins for a plugin that, for them, had not changed.
// Each switch is now kept in a short history (`history`), and a conversation
// is told only when the state at its last message differs from the state at
// its start. And a conversation's very first message comes before its
// transcript is written: it was taken for a conversation of unknown age, and
// told of every change of the last two days. It is now a conversation that
// starts now.

import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const FILE = () => join(process.env.HVBRAIN_HOME || homedir(), ".hypervibe-brain", "reload-plugins.json");
/** Two days: a conversation left open longer than that is told by its next start, as any other. */
const KEEP_MS = 2 * 86400_000;

/** @typedef {{ to: "on" | "off", at: string }} Switch */
/** @returns {{ changes: Record<string, Switch>, history: Record<string, Switch[]>, told: Record<string, string> }} */
function readKept() {
  try {
    const j = JSON.parse(readFileSync(FILE(), "utf8"));
    const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
    const changes = obj(j?.changes);
    const history = obj(j?.history);
    // A file written before the history: its last change is the history.
    for (const [k, c] of Object.entries(changes)) if (!Array.isArray(history[k])) history[k] = [c];
    return { changes, history, told: obj(j?.told) };
  } catch {
    return { changes: {}, history: {}, told: {} };
  }
}
/** @param {{ changes: object, told: object }} kept */
function writeKept(kept) {
  const file = FILE();
  mkdirSync(join(file, ".."), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(kept, null, 2)}\n`, "utf8");
  renameSync(tmp, file);
}

/**
 * A plugin was switched on this computer (executive.mjs switch harness).
 * @param {string} key the plugin, <plugin>@<marketplace>
 * @param {"on" | "off"} to
 */
export function noteSwitch(key, to) {
  try {
    const kept = readKept();
    const now = Date.now();
    const change = { to, at: new Date(now).toISOString() };
    kept.changes[key] = change;
    kept.history[key] = [...(kept.history[key] ?? []), change];
    for (const [k, c] of Object.entries(kept.changes)) if (now - Date.parse(c.at) > KEEP_MS) delete kept.changes[k];
    for (const [k, list] of Object.entries(kept.history)) {
      const recent = list.filter((c) => now - Date.parse(c.at) <= KEEP_MS);
      if (recent.length) kept.history[k] = recent;
      else delete kept.history[k];
    }
    for (const [s, at] of Object.entries(kept.told)) if (now - Date.parse(at) > KEEP_MS) delete kept.told[s];
    writeKept(kept);
  } catch {
    // Not kept: the conversations open are not told, the switch itself holds.
  }
}

/**
 * The line the AI reads with the person's message when a plugin was switched
 * since this conversation started and it was not told yet, or "".
 * @param {{ session_id?: string, transcript_path?: string }} input what Claude Code hands the hook
 */
export function reloadReminder(input) {
  try {
    const kept = readKept();
    const session = String(input?.session_id ?? "").slice(0, 64);
    const list = Object.entries(kept.changes);
    if (!list.length || !session) return "";
    // When the conversation started: its transcript was made then. A path
    // given but no file yet: its very first message, it starts now. No path
    // at all: unknown, every change counts.
    let started = 0;
    const path = String(input?.transcript_path ?? "");
    if (path) {
      try {
        const st = statSync(path);
        started = st.birthtimeMs > 0 ? st.birthtimeMs : 0;
      } catch {
        started = Date.now();
      }
    }
    const toldAt = Date.parse(kept.told[session] ?? "") || 0;
    const since = Math.max(started, toldAt);
    // A plugin counts when its state now differs from its state then: switched
    // off then on again since, it has not changed for this conversation.
    const fresh = list.filter(([k, c]) => {
      if (Date.parse(c.at) <= since) return false;
      const after = (kept.history[k] ?? [c]).filter((x) => Date.parse(x.at) > since);
      if (!after.length) return true;
      const before = after[0].to === "on" ? "off" : "on";
      return after[after.length - 1].to !== before;
    });
    if (!fresh.length) return "";
    kept.told[session] = fresh.map(([, c]) => c.at).sort().at(-1) ?? new Date().toISOString();
    writeKept(kept);
    const what = fresh.map(([k, c]) => `${k.split("@")[0]} ${c.to === "off" ? "switched off" : "switched on"}`).join(", ");
    return `Since this conversation started, the person switched a plugin of Claude Code from their brain (${what}). Claude Code applies it in this conversation only once they type /reload-plugins (a new conversation has it already); nobody else can type it for them. Tell them so in one short line, in their language, before your answer.`;
  } catch {
    return "";
  }
}
