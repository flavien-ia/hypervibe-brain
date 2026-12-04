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

/** The line Claude Code follows for a file: a space in the path is written with a backslash before it. */
export const importLineOf = (file) => `@${String(file).replaceAll("\\", "/").replaceAll(" ", "\\ ")}`;

/** Whether a text holds this import, as a line of its own (whatever the case: a disk without case). */
export function holdsImport(text, line) {
  const want = String(line).toLowerCase();
  return String(text ?? "").split(/\r?\n/).some((l) => l.trim().toLowerCase() === want);
}
