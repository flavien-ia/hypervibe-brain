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
// not).
//
// WHAT IS ONE COMPUTER'S OWN HAS ITS FILE TOO (2026-12-04). Its paths, its
// installed tools, what runs on it: <brain>/executive/computers/<computer>.md,
// one file per computer, read through a second line of the same CLAUDE.md, on
// that computer only (the name is the one the brain knows the computer by,
// lib.mjs computerName). It was left in the CLAUDE.md at first: it was then
// the one part of the AI's instructions the brain did not keep, lost with the
// computer. The global CLAUDE.md now keeps only the two lines and the blocks
// the plugins keep there (rules-block.mjs and the harnesses' own), and the AI
// no longer writes outside those blocks (hook-instructions.mjs).
//
// No lock on the two files (the author's choice, 2026-12-02): they are written
// by the person and their AI as the CLAUDE.md was, at the same level. What
// brings a person's CLAUDE.md into them (which part is theirs, which is the
// computer's) is a judgement: the /brain:executive skill makes it with the
// person; this script only says where things stand, and lays or takes off the
// lines.
//
//   node scripts/instructions.mjs state     where the files are, whether they hold anything, whether the lines are laid
//   node scripts/instructions.mjs link      lays the lines at the top of the global CLAUDE.md (each once, each for a file that exists)
//   node scripts/instructions.mjs unlink    takes the lines off
//
// Prints one JSON object. Exit 0, or 1 on a refusal.

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { blockNames, holdsImport, importLineOf, outsideBlocks } from "./claude-md.mjs";
import { HOME, ROOT, computerName, hasBrain } from "./lib.mjs";
import { brainLang } from "./i18n.mjs";

const fwd = (p) => String(p).replaceAll("\\", "/");
/** Where the person's instructions live in the brain. */
export const AGENTS_FILE = () => join(ROOT, "executive", "AGENTS.md");
/** Where what is this computer's own lives in the brain. */
export const COMPUTER_FILE = () => join(ROOT, "executive", "computers", `${computerName().replace(/[^\w.-]+/g, "-") || "computer"}.md`);
/** The global instructions file of Claude Code on this computer. */
export const CLAUDE_FILE = () => join(HOME, ".claude", "CLAUDE.md");
/** The line Claude Code follows: a space in the path is written with a backslash before it. */
export const importLine = () => importLineOf(AGENTS_FILE());
/** The same for the computer's file. */
export const computerLine = () => importLineOf(COMPUTER_FILE());
/** The comments that say what each line is, laid above it, in the brain's language. */
const NOTES = {
  en: "<!-- Your instructions to your AI live in your brain (Hypervibe Brain, /brain:executive): -->",
  fr: "<!-- Tes consignes à ton IA vivent dans ton brain (Hypervibe Brain, /brain:executive) : -->",
};
const COMPUTER_NOTES = {
  en: "<!-- What is this computer's own (its tools, its paths) lives in your brain too: -->",
  fr: "<!-- Ce qui est propre à cet ordinateur (ses outils, ses chemins) vit aussi dans ton brain : -->",
};
const inLang = (notes) => {
  try {
    return notes[brainLang(ROOT)] ?? notes.en;
  } catch {
    return notes.en;
  }
};
const isNote = (line) => [...Object.values(NOTES), ...Object.values(COMPUTER_NOTES)].includes(line.trim());

/** Whether a text holds the import of this brain's AGENTS.md (as a line of its own). */
export const linkedIn = (text) => holdsImport(text, importLine());
/** Whether a text holds the import of this computer's file. */
export const computerLinkedIn = (text) => holdsImport(text, computerLine());

/** The lines of a CLAUDE.md that are the person's own: the blocks the plugins keep (<!-- name --> ... <!-- /name -->) and the lines of the brain left out. */
export function ownLines(text) {
  const names = new Set(blockNames(text).map((n) => `<!-- ${n} -->`));
  const wants = [importLine().toLowerCase(), computerLine().toLowerCase()];
  return outsideBlocks(text).split("\n").filter((l) => l.trim() && !names.has(l.trim()) && !wants.includes(l.trim().toLowerCase()) && !isNote(l)).length;
}

const linesOf = (file) => (existsSync(file) ? readFileSync(file, "utf8").split(/\r?\n/).filter((l) => l.trim()).length : 0);

/** Where things stand. */
export function instructionsState() {
  const agents = AGENTS_FILE();
  const computer = COMPUTER_FILE();
  const claude = CLAUDE_FILE();
  const global = existsSync(claude) ? readFileSync(claude, "utf8") : "";
  return {
    file: fwd(agents),
    exists: existsSync(agents),
    lines: linesOf(agents),
    computer: computerName(),
    computerFile: fwd(computer),
    computerFileExists: existsSync(computer),
    computerFileLines: linesOf(computer),
    claudeMd: fwd(claude),
    claudeMdExists: existsSync(claude),
    claudeMdLines: global.split(/\r?\n/).filter((l) => l.trim()).length,
    claudeMdOwnLines: ownLines(global),
    linked: linkedIn(global),
    line: importLine(),
    computerLinked: computerLinkedIn(global),
    computerLine: computerLine(),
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

/**
 * Lays the lines at the top of the global CLAUDE.md: the one of the person's
 * instructions, then the one of this computer's file when the brain holds
 * one. Each once; what the file held stays below, as it was.
 */
export function link() {
  const claude = CLAUDE_FILE();
  if (!existsSync(AGENTS_FILE())) return { ok: false, error: `no instructions in the brain yet (${fwd(AGENTS_FILE())}): write them first` };
  const before = existsSync(claude) ? readFileSync(claude, "utf8") : "";
  const withComputer = existsSync(COMPUTER_FILE());
  const hasAgents = linkedIn(before);
  const hasComputer = computerLinkedIn(before);
  if (hasAgents && (hasComputer || !withComputer)) return { ok: true, linked: true, computerLinked: hasComputer, unchanged: true, line: importLine(), ...(withComputer ? { computerLine: computerLine() } : {}) };
  const nl = before.includes("\r\n") ? "\r\n" : "\n";
  const bom = before.charCodeAt(0) === 0xfeff ? before[0] : "";
  const body = before.slice(bom.length);
  const copy = keepCopy(claude);
  mkdirSync(dirname(claude), { recursive: true });
  let text;
  if (!hasAgents) {
    // Both lines at the top; a computer's line already there is left where it stands.
    const top = [inLang(NOTES), importLine(), ...(withComputer && !hasComputer ? [inLang(COMPUTER_NOTES), computerLine()] : [])];
    text = `${bom}${top.join(nl)}${nl}${body ? `${nl}${body}` : ""}`;
  } else {
    // The person's line is there: the computer's goes right under it.
    const lines = body.split(/\r?\n/);
    const at = lines.findIndex((l) => l.trim().toLowerCase() === importLine().toLowerCase());
    lines.splice(at + 1, 0, inLang(COMPUTER_NOTES), computerLine());
    text = `${bom}${lines.join(nl)}`;
  }
  writeFileSync(claude, text, "utf8");
  return { ok: true, linked: true, computerLinked: withComputer, line: importLine(), ...(withComputer ? { computerLine: computerLine() } : {}), ...(copy ? { copy } : {}) };
}

/** Takes the lines (and their comments) off the global CLAUDE.md. */
export function unlink() {
  const claude = CLAUDE_FILE();
  const before = existsSync(claude) ? readFileSync(claude, "utf8") : "";
  if (!linkedIn(before) && !computerLinkedIn(before)) return { ok: true, linked: false, unchanged: true };
  const wants = [importLine().toLowerCase(), computerLine().toLowerCase()];
  const nl = before.includes("\r\n") ? "\r\n" : "\n";
  const lines = before.split(/\r?\n/);
  const kept = lines.filter((l) => !wants.includes(l.trim().toLowerCase()) && !isNote(l));
  // The blank line the link left at the top goes with it.
  while (kept.length && !(kept[0].charCodeAt(0) === 0xfeff ? kept[0].slice(1) : kept[0]).trim()) kept.shift();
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
