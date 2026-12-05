// claude-md.mjs - How a global CLAUDE.md is read once the person's
// instructions live in their brain: the blocks the plugins keep there, the
// lines that bring in the brain's files, and what is left, which is the
// person's own. Shared by instructions.mjs (which lays the lines) and by the
// lock that keeps the AI from writing there (hook-instructions.mjs). It
// imports nothing: a lock starts fast.

/** A block a plugin keeps: `<!-- name -->` ... `<!-- /name -->`, rewritten by its plugin. */
const BLOCK = /<!--\s*([\w:.-]+)\s*-->[\s\S]*?<!--\s*\/\1\s*-->/g;

/** A text without the mark some editors lay at the very start of a file. */
const bare = (text) => {
  const s = String(text ?? "");
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
};

/** The names of the blocks a text holds, in order. */
export const blockNames = (text) => [...String(text ?? "").matchAll(BLOCK)].map((m) => m[1]);

/**
 * A text without its plugins' blocks: what is the person's own in it, the
 * lines that bring in the brain's files among it. Each block leaves a mark
 * where it stood, so that a block moved is a change.
 */
export const outsideBlocks = (text) => bare(text).replaceAll("\r\n", "\n").replace(BLOCK, (_, name) => `<!-- ${name} -->`);

// ------------------------------------------------------------------ the brain's own block
// A platform that follows no import line (2026-12-05) is given the TEXT of the
// person's instructions, in a block of its own file that the plugin rewrites
// from the brain: the block is a copy, the brain is where it is written.
const BRAIN_OPEN = "<!-- hypervibe-brain:instructions -->";
const BRAIN_CLOSE = "<!-- /hypervibe-brain:instructions -->";
const BRAIN_BLOCK = /<!--\s*hypervibe-brain:instructions\s*-->\r?\n?([\s\S]*?)\r?\n?<!--\s*\/hypervibe-brain:instructions\s*-->/;

/** What the brain's block of a text holds, or null when the text has no such block. */
export function brainBlock(text) {
  const m = BRAIN_BLOCK.exec(String(text ?? ""));
  return m ? m[1].replaceAll("\r\n", "\n") : null;
}

/** A text with the brain's block set to this body: replaced where it stands, else laid at the top. */
export function withBrainBlock(text, body) {
  const s = String(text ?? "");
  const nl = s.includes("\r\n") ? "\r\n" : "\n";
  const block = [BRAIN_OPEN, ...String(body).replaceAll("\r\n", "\n").split("\n"), BRAIN_CLOSE].join(nl);
  if (BRAIN_BLOCK.test(s)) return s.replace(BRAIN_BLOCK, () => block);
  const bom = s.charCodeAt(0) === 0xfeff ? s[0] : "";
  const rest = s.slice(bom.length);
  return `${bom}${block}${nl}${rest ? `${nl}${rest}` : ""}`;
}

/** A text without the brain's block (and the blank line it left at the top). */
export function withoutBrainBlock(text) {
  const s = String(text ?? "");
  if (!BRAIN_BLOCK.test(s)) return s;
  const bom = s.charCodeAt(0) === 0xfeff ? s[0] : "";
  return bom + s.slice(bom.length).replace(BRAIN_BLOCK, "").replace(/^(\r?\n)+/, "");
}

/** The line Claude Code follows for a file: a space in the path is written with a backslash before it. */
export const importLineOf = (file) => `@${String(file).replaceAll("\\", "/").replaceAll(" ", "\\ ")}`;

/** Whether a text holds this import, as a line of its own (whatever the case: a disk without case). */
export function holdsImport(text, line) {
  const want = String(line).toLowerCase();
  return String(text ?? "").split(/\r?\n/).some((l) => l.trim().toLowerCase() === want);
}
