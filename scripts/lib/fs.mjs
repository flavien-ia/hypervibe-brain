// fs.mjs - Safe file reading and writing for the harness scripts.
//
// Every text file a harness holds is read and written the same way, on
// Windows and on macOS: UTF-8, no byte order mark, LF line endings. A file
// written by these helpers never depends on the editor or the system that
// touched it before.

import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";

const BOM = String.fromCharCode(0xfeff);

/** A text with LF line endings and without its byte order mark. */
export function normalizeText(text) {
  let t = String(text);
  if (t.startsWith(BOM)) t = t.slice(1);
  return t.replace(/\r\n?/g, "\n");
}

/** Reads a text file as UTF-8, LF line endings. Returns null when absent. */
export function readText(path) {
  if (!existsSync(path)) return null;
  return normalizeText(readFileSync(path, "utf8"));
}

/** Writes a text file atomically: UTF-8, LF, a final newline. */
export function writeText(path, text) {
  let t = normalizeText(text);
  if (!t.endsWith("\n")) t += "\n";
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp-${process.pid}`;
  writeFileSync(tmp, t, "utf8");
  renameSync(tmp, path);
}

/** Reads a JSON file, or null when absent. Throws on invalid JSON. */
export function readJson(path) {
  const t = readText(path);
  if (t === null) return null;
  return JSON.parse(t);
}

/** Writes JSON with two-space indentation and a final newline. */
export function writeJson(path, value) {
  writeText(path, `${JSON.stringify(value, null, 2)}\n`);
}

/** Folders never walked: version control, dependencies, built archives. */
export const SKIPPED_DIRS = new Set([".git", "node_modules", "dist"]);

/**
 * Where Claude Code keeps the working copies of a repository (git worktrees). Each is another
 * copy of the repository, often behind: it is not the harness, and nothing of it goes into an
 * archive. The controls never read its files; they say when one holds work the harness lacks.
 */
export const WORKING_COPIES = ".claude/worktrees";

/** The working copies kept under `root`, as folder names. */
export function listWorkingCopies(root) {
  try {
    return readdirSync(join(root, WORKING_COPIES), { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort();
  } catch {
    return [];
  }
}

/** Extensions read as text by the controls. Everything else is skipped. */
export const TEXT_EXTENSIONS = new Set([
  ".md", ".mjs", ".js", ".cjs", ".ts", ".json", ".txt", ".yaml", ".yml", ".toml", ".sh", ".ps1", ".py", ".sql", ".csv", ".html", ".css", ".env", ".ini", ".cfg", ".xml",
]);

/**
 * Lists every file under `root`, sorted, as paths relative to `root` with
 * forward slashes. `skip` adds folder names to leave out.
 */
export function listFiles(root, { skip = [] } = {}) {
  const skipped = new Set([...SKIPPED_DIRS, ...skip]);
  const out = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const e of entries) {
      const p = join(dir, e.name);
      if (e.isDirectory()) {
        if (!skipped.has(e.name) && relative(root, p).split(sep).join("/") !== WORKING_COPIES) walk(p);
      } else if (e.isFile()) {
        out.push(relative(root, p).split(sep).join("/"));
      }
    }
  };
  walk(root);
  return out;
}

/** True when the file is one the controls read as text. */
export function isTextFile(relPath) {
  const name = relPath.split("/").pop();
  if (name.startsWith(".env")) return true;
  if (["LICENSE", "NOTICE", ".gitignore"].includes(name)) return true;
  const dot = name.lastIndexOf(".");
  return dot >= 0 && TEXT_EXTENSIONS.has(name.slice(dot).toLowerCase());
}

/** File size in bytes, 0 when unreadable. */
export function sizeOf(path) {
  try {
    return statSync(path).size;
  } catch {
    return 0;
  }
}

/**
 * The working files a harness keeps out of its archive, listed in
 * `.harnessignore` (one path or folder per line, `#` for a comment). They are
 * still scanned for secrets: an ignored file is still in the repository.
 */
export function readIgnore(root) {
  const t = readText(join(root, ".harnessignore"));
  const entries = (t ?? "")
    .split("\n")
    .map((l) => l.trim().replace(/^\.\//, ""))
    .filter((l) => l && !l.startsWith("#"));
  return (rel) => entries.some((e) => rel === e || rel.startsWith(e.endsWith("/") ? e : `${e}/`));
}
