#!/usr/bin/env node
// instructions.mjs - The person's instructions to their AI live in the brain
// (2026-12-02). Who they are, their standing rules, their conventions, how
// they like to work: written once, kept in the brain like their skills and
// their guards, carried to their other computers with it, and kept if they
// change AI. The file is <brain>/executive/AGENTS.md, the name several AI
// tools read.
//
// Claude Code reads it through one line of the person's global CLAUDE.md
// (~/.claude/CLAUDE.md): `@<brain>/executive/AGENTS.md`, an import Claude Code
// follows at the start of every conversation, whatever its folder, without a
// question (checked on 2026-12-02: an import of a file outside a project from
// a project's own CLAUDE.md waits for an approval; from the global one it does
// not). What is the computer's own (its paths, its installed tools, its
// scripts) stays in that CLAUDE.md, and so do the blocks the plugins keep
// there (rules-block.mjs and the harnesses' own).
//
// No lock on it (the author's choice, 2026-12-02): the AGENTS.md is written by
// the person and their AI as the CLAUDE.md was, at the same level. What brings
// a person's CLAUDE.md into it (which part is theirs, which is the computer's)
// is a judgement: the /brain:executive skill makes it with the person; this
// script only says where things stand, and lays or takes off the line.
//
//   node scripts/instructions.mjs state     where the file is, whether it holds anything, whether the line is laid
//   node scripts/instructions.mjs link      lays the line at the top of the global CLAUDE.md (once)
//   node scripts/instructions.mjs unlink    takes the line off
//
// Prints one JSON object. Exit 0, or 1 on a refusal.

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { HOME, ROOT, hasBrain } from "./lib.mjs";
import { brainLang } from "./i18n.mjs";

const fwd = (p) => String(p).replaceAll("\\", "/");
/** Where the person's instructions live in the brain. */
export const AGENTS_FILE = () => join(ROOT, "executive", "AGENTS.md");
/** The global instructions file of Claude Code on this computer. */
export const CLAUDE_FILE = () => join(HOME, ".claude", "CLAUDE.md");
/** The line Claude Code follows: a space in the path is written with a backslash before it. */
export const importLine = () => `@${fwd(AGENTS_FILE()).replaceAll(" ", "\\ ")}`;
/** The comment that says what the line is, laid above it, in the brain's language. */
const NOTES = {
  en: "<!-- Your instructions to your AI live in your brain (Hypervibe Brain, /brain:executive): -->",
  fr: "<!-- Tes consignes à ton IA vivent dans ton brain (Hypervibe Brain, /brain:executive) : -->",
};
const noteFor = () => {
  try {
    return NOTES[brainLang(ROOT)] ?? NOTES.en;
  } catch {
    return NOTES.en;
  }
};
const isNote = (line) => Object.values(NOTES).includes(line.trim());

/** Whether a text holds the import of this brain's AGENTS.md (as a line of its own). */
export function linkedIn(text) {
  const want = importLine().toLowerCase();
  return String(text ?? "").split(/\r?\n/).some((l) => l.trim().toLowerCase() === want);
}

/** The lines of a CLAUDE.md that are the person's own: the blocks the plugins keep (<!-- name --> ... <!-- /name -->) and the line of the brain left out. */
export function ownLines(text) {
  const bare = String(text ?? "").replace(/<!--\s*([\w:.-]+)\s*-->[\s\S]*?<!--\s*\/\1\s*-->/g, "");
  const want = importLine().toLowerCase();
  return bare.split(/\r?\n/).filter((l) => l.trim() && l.trim().toLowerCase() !== want && !isNote(l)).length;
}

/** Where things stand. */
export function instructionsState() {
  const agents = AGENTS_FILE();
  const claude = CLAUDE_FILE();
  const text = existsSync(agents) ? readFileSync(agents, "utf8") : "";
  const global = existsSync(claude) ? readFileSync(claude, "utf8") : "";
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).length;
  return {
    file: fwd(agents),
    exists: existsSync(agents),
    lines,
    claudeMd: fwd(claude),
    claudeMdExists: existsSync(claude),
    claudeMdLines: global.split(/\r?\n/).filter((l) => l.trim()).length,
    claudeMdOwnLines: ownLines(global),
    linked: linkedIn(global),
    line: importLine(),
  };
}

/** A copy of the global CLAUDE.md before it is changed, beside the brain's other backups. */
function keepCopy(file) {
  if (!existsSync(file)) return null;
  const dir = join(HOME, ".hypervibe-brain", "backups");
  mkdirSync(dir, { recursive: true });
  const copy = join(dir, `CLAUDE.md.${new Date().toISOString().replace(/[:.]/g, "-")}`);
  copyFileSync(file, copy);
  return fwd(copy);
}

/** Lays the line at the top of the global CLAUDE.md, once. */
export function link() {
  const claude = CLAUDE_FILE();
  if (!existsSync(AGENTS_FILE())) return { ok: false, error: `no instructions in the brain yet (${fwd(AGENTS_FILE())}): write them first` };
  const before = existsSync(claude) ? readFileSync(claude, "utf8") : "";
  if (linkedIn(before)) return { ok: true, linked: true, unchanged: true, line: importLine() };
  const nl = before.includes("\r\n") ? "\r\n" : "\n";
  const bom = before.charCodeAt(0) === 0xfeff ? before[0] : "";
  const body = before.slice(bom.length);
  const copy = keepCopy(claude);
  mkdirSync(dirname(claude), { recursive: true });
  writeFileSync(claude, `${bom}${noteFor()}${nl}${importLine()}${nl}${body ? `${nl}${body}` : ""}`, "utf8");
  return { ok: true, linked: true, line: importLine(), ...(copy ? { copy } : {}) };
}

/** Takes the line (and its comment) off the global CLAUDE.md. */
export function unlink() {
  const claude = CLAUDE_FILE();
  const before = existsSync(claude) ? readFileSync(claude, "utf8") : "";
  if (!linkedIn(before)) return { ok: true, linked: false, unchanged: true };
  const want = importLine().toLowerCase();
  const nl = before.includes("\r\n") ? "\r\n" : "\n";
  const lines = before.split(/\r?\n/);
  const kept = lines.filter((l) => l.trim().toLowerCase() !== want && !isNote(l));
  // The blank line the link left at the top goes with it.
  while (kept.length && !kept[0].replace(/^﻿/, "").trim()) kept.shift();
  const copy = keepCopy(claude);
  writeFileSync(claude, kept.join(nl), "utf8");
  return { ok: true, linked: false, ...(copy ? { copy } : {}) };
}

const isMain = process.argv[1] && process.argv[1].replaceAll("\\", "/").endsWith("/scripts/instructions.mjs");
if (isMain) {
  const out = (o) => console.log(JSON.stringify(o));
  const command = process.argv[2];
  if (!hasBrain()) {
    out({ ok: false, error: "no brain set up on this computer yet" });
    process.exit(1);
  }
  const r = command === "state" ? { ok: true, ...instructionsState() } : command === "link" ? link() : command === "unlink" ? unlink() : { ok: false, error: "usage: instructions.mjs state | link | unlink" };
  out(r);
  process.exit(r.ok ? 0 : 1);
}
