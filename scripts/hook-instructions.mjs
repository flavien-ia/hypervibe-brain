#!/usr/bin/env node
// hook-instructions.mjs - PreToolUse: once the person's instructions to their
// AI live in their brain (instructions.mjs link), the AI no longer writes in
// the global CLAUDE.md of Claude Code (~/.claude/CLAUDE.md) outside the blocks
// the plugins keep there. The refusal says where to write instead.
//
// WHY (2026-12-04). The instructions moved to the brain so that they follow
// the person to their other computers and to another AI: what is about them
// in <brain>/executive/AGENTS.md, what is about one computer in
// <brain>/executive/computers/<computer>.md, and the global CLAUDE.md keeps
// only the lines that bring those two in and the plugins' blocks. A rule the
// AI went on adding to the CLAUDE.md, out of habit, would stay on one
// computer and be lost with it: the very thing the move was for. A sentence
// asking the AI to write elsewhere is context it may not follow; a hook holds
// (the lesson of the memory's lock, hook-memory.mjs).
//
// What it lets through: a change that touches nothing outside the plugins'
// blocks (a rule of a harness edited inside its block stays possible), any
// reading, and every program of a plugin that rewrites its own block or lays
// the lines (a program is not this tool call). What it refuses: Write, Edit
// and MultiEdit on that file when the text outside the blocks, or the list of
// the blocks, would change; a terminal command that names the file and is not
// one plain reading. It does not lock the two files of the brain: they are
// written by the person and their AI, as the CLAUDE.md was (the author's
// choice, 2026-12-02).
//
// WHATEVER THE PLATFORM (2026-12-05, hosts.json). The file is the one the
// platform this plugin runs in reads: Claude Code's CLAUDE.md, where the brain
// is brought in by a line, or another platform's AGENTS.md, where it is given
// as a copy in a block. That copy is closed too: a change in it would be lost
// at the next save, which writes the block again from the brain. A platform
// whose tools this hook does not see is not guarded here; the note at the head
// of the copy still says where to write.
//
// Inert until the line (or the copy) is laid: a person who keeps their file as
// it is sees no difference. It imports nothing of the plugin but the shared reading
// of paths and of a CLAUDE.md, to start fast. Run by hook-locks.mjs with the
// other locks.

import { readFileSync } from "node:fs";
import { hostname } from "node:os";
import { join } from "node:path";
import { blockNames, brainBlock, holdsImport, importLineOf, outsideBlocks } from "./claude-md.mjs";
import { host, hostPath } from "./hosts.mjs";
import { FILE_TOOL, HOME, commandOf, commandPaths, isShell, pathsOf, plainRead, spellings } from "./lock-paths.mjs";

const fwd = (p) => String(p).replaceAll("\\", "/");

/** The text the file would hold after this tool call, or null when it cannot be told. */
function after(tool, args, before) {
  if (tool === "Write") return typeof args?.content === "string" ? args.content : null;
  const edits = tool === "MultiEdit" ? args?.edits : [args];
  if (!Array.isArray(edits)) return null;
  let text = before;
  for (const e of edits) {
    if (typeof e?.old_string !== "string" || typeof e?.new_string !== "string") return null;
    if (!text.includes(e.old_string)) return null;
    text = e.replace_all ? text.split(e.old_string).join(e.new_string) : text.replace(e.old_string, () => e.new_string);
  }
  return text;
}

/**
 * The refusal for a write in the global CLAUDE.md outside the plugins' blocks, or null.
 * @param {{ tool_name?: string, tool_input?: any, cwd?: string }} input what Claude Code hands the hook
 * @param {any} settings the computer's settings of the brain
 * @returns {string | null}
 */
export function instructionsRefusal(input, settings) {
  const brain = process.env.HVBRAIN_DIR || String(settings?.brain ?? "");
  if (!brain) return null;
  const tool = String(input?.tool_name ?? "");
  const args = input?.tool_input ?? {};
  const cwd = typeof input?.cwd === "string" && input.cwd ? input.cwd : undefined;
  const file = hostPath("instructions") ?? join(HOME, ".claude", "CLAUDE.md");
  const byLine = host().instructions?.imports === true;
  const target = spellings(file);
  const isFile = (list) => list.some((p) => target.includes(p));
  const command = commandOf(input);
  const byTool = !isShell(tool) && pathsOf(input).some((p) => isFile(spellings(p, cwd)));
  let byCommand = false;
  if (!byTool && command) {
    const { paths } = commandPaths(command, cwd);
    byCommand = paths.some(isFile) && !plainRead(command, (to) => !isFile(spellings(to, cwd)), cwd);
  }
  if (!byTool && !byCommand) return null;
  // Only once the person's instructions live in the brain: the line is laid.
  let before = "";
  try {
    before = readFileSync(file, "utf8");
  } catch {
    return null;
  }
  const agents = join(brain, "executive", "AGENTS.md");
  if (byLine ? !holdsImport(before, importLineOf(agents)) : brainBlock(before) === null) return null;
  // What may not change: the text outside the plugins' blocks, and where the brain is given as a copy, that copy.
  const guarded = (text) => `${outsideBlocks(text)}\n${byLine ? "" : brainBlock(text) ?? ""}`;
  if (byTool) {
    // A tool that names the file without writing a text in it (another server's): refused as a command is.
    if (FILE_TOOL.test(tool) && tool !== "NotebookEdit") {
      const then = after(tool, args, before);
      // (An edit that cannot apply fails by itself: nothing to refuse.)
      if (then === null && tool !== "Write") return null;
      if (then !== null && guarded(then) === guarded(before) && blockNames(then).join("\n") === blockNames(before).join("\n")) return null;
    }
  }
  const computer = String(settings?.computer ?? (process.env.HVBRAIN_COMPUTER || hostname())).trim().toLowerCase();
  return (
    "Refused: this person's instructions to their AI live in their brain, no longer in this file. " +
    `What is about the person (who they are, their rules, their conventions, how they like to work) is written in ${fwd(agents)}. ` +
    `What is about this computer (its tools, its paths, its installed programs) is written in ${fwd(join(brain, "executive", "computers", `${computer}.md`))}. ` +
    (byLine
      ? "This file keeps only the lines that bring those two in and the blocks the plugins rewrite themselves (a change inside one of those blocks goes through). "
      : "This file keeps a copy of those two, written again from the brain at each save (a change in it would be lost), and the blocks other plugins rewrite themselves. ") +
    "Do not look for another way to write this file."
  );
}
