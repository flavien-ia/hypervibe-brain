#!/usr/bin/env node
// instructions.mjs - The person's instructions to their AI live in the brain
// (2026-12-02). Who they are, their standing rules, their conventions, how
// they like to work: written once, kept in the brain like their skills and
// their guards, carried to their other computers with it, and kept if they
// change AI. The file is <brain>/executive/AGENTS.md, the name several AI
// tools read.
//
// WHAT IS ONE COMPUTER'S OWN HAS ITS FILE TOO (2026-12-04). Its paths, its
// installed tools, what runs on it: <brain>/executive/computers/<computer>.md,
// one file per computer (the name is the one the brain knows the computer by,
// lib.mjs computerName).
//
// EACH AI PLATFORM READS THEM ITS OWN WAY (2026-12-05, hosts.json). The
// platform's own file of global instructions keeps nothing of the person's any
// more, only what brings the two files of the brain in:
//   - BY A LINE, where the platform follows one (Claude Code): `@<file>`, an
//     import it follows at the start of every conversation, whatever its
//     folder, without a question (checked on 2026-12-02: an import of a file
//     outside a project from a project's own CLAUDE.md waits for an approval;
//     from the global one it does not). One line per file.
//   - BY A COPY, where it follows none (Codex, OpenCode, Antigravity, Mistral
//     Vibe read an AGENTS.md of their own and nothing it points to): the text
//     of the two files, in a block of the platform's file that this script
//     rewrites from the brain (`link`, then `refresh` at each save). The block
//     says so in its first line: it is a copy, the brain is where one writes.
// What the platform's file held of the person's own stays outside, untouched,
// as do the blocks other plugins keep there; and the AI no longer writes
// outside those blocks (hook-instructions.mjs).
//
// No lock on the two files of the brain (the author's choice, 2026-12-02):
// they are written by the person and their AI as the CLAUDE.md was. What brings
// a person's own instructions into them (which part is theirs, which is the
// computer's) is a judgement: the /brain:executive skill makes it with the
// person; this script only says where things stand, and lays, refreshes or
// takes off what brings them in.
//
//   node scripts/instructions.mjs state     where the files are, how this platform reads them, whether it does
//   node scripts/instructions.mjs link      lays what brings them in, in the platform's own file (once)
//   node scripts/instructions.mjs refresh   where the platform reads a copy: brings the copy up to date (the save does it)
//   node scripts/instructions.mjs unlink    takes it off
//
// Prints one JSON object. Exit 0, or 1 on a refusal.

import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { blockNames, brainBlock, holdsImport, importLineOf, outsideBlocks, withBrainBlock, withoutBrainBlock } from "./claude-md.mjs";
import { host, hostPath } from "./hosts.mjs";
import { HOME, ROOT, computerName, hasBrain } from "./lib.mjs";
import { brainLang } from "./i18n.mjs";

const fwd = (p) => String(p).replaceAll("\\", "/");
/** Where the person's instructions live in the brain. */
export const AGENTS_FILE = () => join(ROOT, "executive", "AGENTS.md");
/** Where what is this computer's own lives in the brain. */
export const COMPUTER_FILE = () => join(ROOT, "executive", "computers", `${computerName().replace(/[^\w.-]+/g, "-") || "computer"}.md`);
/** The file of global instructions of the platform this plugin runs in, on this computer. */
export const HOST_FILE = () => hostPath("instructions") ?? join(HOME, ".claude", "CLAUDE.md");
/** (Its name before the plugin knew several platforms.) */
export const CLAUDE_FILE = HOST_FILE;
/** Whether this platform follows a line that names a file, or is given a copy of its text. */
const byLine = () => host().instructions?.imports === true;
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
/** The first line of a copy: what it is, and where the text is written. */
const COPY_NOTES = {
  en: (agents) => `<!-- A copy, kept by Hypervibe Brain: your instructions to your AI live in your brain (${agents}), and what is this computer's own beside it (computers/). Write there, never here: this block is written again from your brain at each save. -->`,
  fr: (agents) => `<!-- Une copie, tenue par Hypervibe Brain : tes consignes à ton IA vivent dans ton brain (${agents}), et ce qui est propre à cet ordinateur à côté (computers/). Écris là-bas, jamais ici : ce bloc est réécrit depuis ton brain à chaque sauvegarde. -->`,
};
const lang = () => {
  try {
    return brainLang(ROOT) === "fr" ? "fr" : "en";
  } catch {
    return "en";
  }
};
const isNote = (line) => [...Object.values(NOTES), ...Object.values(COMPUTER_NOTES)].includes(line.trim());
const read = (file) => (existsSync(file) ? readFileSync(file, "utf8") : "");
const bare = (text) => (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text).replaceAll("\r\n", "\n").trim();

/** What the copy holds: the person's instructions, then this computer's file when the brain has one. */
function copyBody() {
  const parts = [COPY_NOTES[lang()](fwd(AGENTS_FILE())), "", bare(read(AGENTS_FILE()))];
  if (existsSync(COMPUTER_FILE()) && bare(read(COMPUTER_FILE()))) parts.push("", bare(read(COMPUTER_FILE())));
  return parts.join("\n");
}

/** Whether a text holds the import of this brain's AGENTS.md (as a line of its own). */
export const linkedIn = (text) => holdsImport(text, importLine());
/** Whether a text holds the import of this computer's file. */
export const computerLinkedIn = (text) => holdsImport(text, computerLine());

/** The lines of a platform's file that are the person's own: the blocks the plugins keep (<!-- name --> ... <!-- /name -->) and the lines of the brain left out. */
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
  const file = HOST_FILE();
  const h = host();
  const global = read(file);
  const line = byLine();
  const copy = line ? null : brainBlock(global);
  const fresh = line ? null : copy !== null && copy === copyBody();
  // (A platform may read another file first when it is there: said, the copy would not be read.)
  const shadow = Array.isArray(h.instructions?.shadowedBy) ? join(HOME, ...h.instructions.shadowedBy) : null;
  const shadowed = shadow && existsSync(shadow) && bare(read(shadow)) ? fwd(shadow) : null;
  const bytes = existsSync(file) ? statSync(file).size : 0;
  return {
    host: h.id,
    hostName: h.name,
    mode: line ? "line" : "copy",
    file: fwd(agents),
    exists: existsSync(agents),
    lines: linesOf(agents),
    computer: computerName(),
    computerFile: fwd(computer),
    computerFileExists: existsSync(computer),
    computerFileLines: linesOf(computer),
    // (The platform's own file: named claudeMd since the first platform was Claude Code.)
    hostFile: fwd(file),
    claudeMd: fwd(file),
    claudeMdExists: existsSync(file),
    claudeMdLines: global.split(/\r?\n/).filter((l) => l.trim()).length,
    claudeMdOwnLines: ownLines(global),
    linked: line ? linkedIn(global) : copy !== null,
    line: importLine(),
    computerLinked: line ? computerLinkedIn(global) : copy !== null && (fresh === true || !existsSync(computer)),
    computerLine: computerLine(),
    ...(line ? {} : { fresh }),
    ...(shadowed ? { shadowedBy: shadowed } : {}),
    ...(h.instructions?.warnBytes && bytes > h.instructions.warnBytes ? { large: { bytes, above: h.instructions.warnBytes } } : {}),
  };
}

/** A copy of the platform's file before it is changed, beside the brain's other backups. */
function keepCopy(file) {
  if (!existsSync(file)) return null;
  const dir = join(HOME, ".hypervibe-brain", "backups");
  mkdirSync(dir, { recursive: true });
  const copy = join(dir, `${basename(file)}.${new Date().toISOString().replace(/[:.]/g, "-")}`);
  copyFileSync(file, copy);
  return fwd(copy);
}

/** Where the platform reads a copy: writes the block from the brain. Says whether anything changed. */
function writeCopy({ backup }) {
  const file = HOST_FILE();
  const before = read(file);
  const after = withBrainBlock(before, copyBody());
  if (after === before) return { changed: false };
  const copy = backup ? keepCopy(file) : null;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, after, "utf8");
  return { changed: true, ...(copy ? { copy } : {}) };
}

/**
 * Lays what brings the brain's files in, in the platform's own file of
 * instructions. By a line: the one of the person's instructions at the top,
 * then the one of this computer's file when the brain holds one, each once.
 * By a copy: the block, with the text of both. What the file held stays as it
 * was.
 */
export function link() {
  const file = HOST_FILE();
  if (!existsSync(AGENTS_FILE())) return { ok: false, error: `no instructions in the brain yet (${fwd(AGENTS_FILE())}): write them first` };
  if (!byLine()) {
    const was = brainBlock(read(file)) !== null;
    const w = writeCopy({ backup: !was });
    return { ok: true, linked: true, mode: "copy", computerLinked: existsSync(COMPUTER_FILE()), hostFile: fwd(file), ...(w.changed ? {} : { unchanged: true }), ...(w.copy ? { copy: w.copy } : {}) };
  }
  const before = read(file);
  const withComputer = existsSync(COMPUTER_FILE());
  const hasAgents = linkedIn(before);
  const hasComputer = computerLinkedIn(before);
  if (hasAgents && (hasComputer || !withComputer)) return { ok: true, linked: true, computerLinked: hasComputer, unchanged: true, line: importLine(), ...(withComputer ? { computerLine: computerLine() } : {}) };
  const nl = before.includes("\r\n") ? "\r\n" : "\n";
  const bom = before.charCodeAt(0) === 0xfeff ? before[0] : "";
  const body = before.slice(bom.length);
  const copy = keepCopy(file);
  mkdirSync(dirname(file), { recursive: true });
  let text;
  if (!hasAgents) {
    // Both lines at the top; a computer's line already there is left where it stands.
    const top = [NOTES[lang()], importLine(), ...(withComputer && !hasComputer ? [COMPUTER_NOTES[lang()], computerLine()] : [])];
    text = `${bom}${top.join(nl)}${nl}${body ? `${nl}${body}` : ""}`;
  } else {
    // The person's line is there: the computer's goes right under it.
    const lines = body.split(/\r?\n/);
    const at = lines.findIndex((l) => l.trim().toLowerCase() === importLine().toLowerCase());
    lines.splice(at + 1, 0, COMPUTER_NOTES[lang()], computerLine());
    text = `${bom}${lines.join(nl)}`;
  }
  writeFileSync(file, text, "utf8");
  return { ok: true, linked: true, computerLinked: withComputer, line: importLine(), ...(withComputer ? { computerLine: computerLine() } : {}), ...(copy ? { copy } : {}) };
}

/**
 * Where the platform reads a copy, brings it up to date with the brain (the
 * save calls it). Only a copy already laid is refreshed: laying it the first
 * time is `link`, the person's choice. Nothing to do where a line is followed.
 */
export function refresh() {
  if (byLine()) return { ok: true, mode: "line", refreshed: false };
  if (!existsSync(AGENTS_FILE()) || brainBlock(read(HOST_FILE())) === null) return { ok: true, mode: "copy", refreshed: false };
  return { ok: true, mode: "copy", refreshed: writeCopy({ backup: false }).changed };
}

/** Takes off what brings the brain's files in (the lines and their comments, or the copy). */
export function unlink() {
  const file = HOST_FILE();
  const before = read(file);
  if (!byLine()) {
    if (brainBlock(before) === null) return { ok: true, linked: false, unchanged: true };
    const copy = keepCopy(file);
    writeFileSync(file, withoutBrainBlock(before), "utf8");
    return { ok: true, linked: false, ...(copy ? { copy } : {}) };
  }
  if (!linkedIn(before) && !computerLinkedIn(before)) return { ok: true, linked: false, unchanged: true };
  const wants = [importLine().toLowerCase(), computerLine().toLowerCase()];
  const nl = before.includes("\r\n") ? "\r\n" : "\n";
  const lines = before.split(/\r?\n/);
  const kept = lines.filter((l) => !wants.includes(l.trim().toLowerCase()) && !isNote(l));
  // The blank line the link left at the top goes with it.
  while (kept.length && !(kept[0].charCodeAt(0) === 0xfeff ? kept[0].slice(1) : kept[0]).trim()) kept.shift();
  const copy = keepCopy(file);
  writeFileSync(file, kept.join(nl), "utf8");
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
  const r = command === "state" ? { ok: true, ...instructionsState() } : command === "link" ? link() : command === "refresh" ? refresh() : command === "unlink" ? unlink() : { ok: false, error: "usage: instructions.mjs state | link | refresh | unlink" };
  out(r);
  process.exit(r.ok ? 0 : 1);
}
