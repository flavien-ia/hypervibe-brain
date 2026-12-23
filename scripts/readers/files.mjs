// readers/files.mjs - The files of conversations, read a piece at a time, and
// what the list keeps of them (2026-12-23).
//
// WHY. A conversation file was read whole, as one text. Node holds no text of
// more than half a gigabyte: on a real computer, a long conversation with Codex
// weighed two and a half (the outputs of its tools), so it was never read, and
// nothing said so. A file is now read by pieces, a line at a time, whatever
// its size; a line that holds nothing of what was said is not even decoded.

import { closeSync, mkdirSync, openSync, readFileSync, readSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const PIECE = 4 * 1024 * 1024;
/** A line above this size is passed over: no message is that long, and it could not be held. */
const LONGEST = 256 * 1024 * 1024;

/**
 * Hands each line of a file to `onLine`, from the byte `from`: its bytes (good
 * for the time of the call only) and where it starts. A last line still being
 * written is left for the next time.
 * @param {string} path
 * @param {(bytes: Buffer, at: number) => void} onLine
 * @param {{ from?: number, deadline?: number }} [o] `deadline`: the time (ms) past which it stops, between two pieces
 * @returns {{ to: number, done: boolean }} the byte up to which the file was read, and whether that is its end
 */
export function eachLine(path, onLine, { from = 0, deadline = Infinity } = {}) {
  const fd = openSync(path, "r");
  try {
    const piece = Buffer.allocUnsafe(PIECE);
    /** @type {Buffer[]} The start of a line that goes on in the next piece. */
    let begun = [];
    let held = 0;
    let start = from;
    let pos = from;
    for (;;) {
      if (Date.now() > deadline) return { to: start, done: false };
      const n = readSync(fd, piece, 0, PIECE, pos);
      if (!n) break;
      pos += n;
      const got = piece.subarray(0, n);
      let a = 0;
      for (let i = got.indexOf(10); i !== -1; i = got.indexOf(10, a)) {
        const size = held + i - a;
        if (size && size <= LONGEST) onLine(begun.length ? Buffer.concat([...begun, got.subarray(a, i)]) : got.subarray(a, i), start);
        begun = [];
        held = 0;
        start += size + 1;
        a = i + 1;
      }
      if (a < n) {
        held += n - a;
        if (held <= LONGEST) begun.push(Buffer.from(got.subarray(a)));
        else begun = [];
      }
    }
    if (held && held <= LONGEST) {
      const last = Buffer.concat(begun);
      if (parsed(last)) {
        onLine(last, start);
        start += held;
      }
    }
    return { to: start, done: true };
  } finally {
    closeSync(fd);
  }
}

/**
 * What a conversation shows of one message. Whole up to `whole` characters; of
 * a longer one, its beginning and its END (2026-12-23): it was cut after 3 000
 * characters, which took away the questions an AI asks last, and the "1) yes"
 * that answered them said nothing any more.
 * @param {string} s @param {{ whole: number, start: number, end: number }} o
 */
export function shown(s, { whole, start, end }) {
  if (s.length <= whole) return s;
  return `${s.slice(0, start)}\n[... ${s.length - start - end} characters left out ...]\n${s.slice(-end)}`;
}

/** The object a line holds, or null. @param {Buffer} bytes */
export function parsed(bytes) {
  try {
    const e = JSON.parse(bytes.toString("utf8"));
    return e && typeof e === "object" ? e : null;
  } catch {
    return null;
  }
}

/** `length` bytes of a file, from the byte `at` (fewer at its end). */
export function bytesAt(path, at, length) {
  const fd = openSync(path, "r");
  try {
    const b = Buffer.alloc(length);
    return b.subarray(0, readSync(fd, b, 0, length, at));
  } finally {
    closeSync(fd);
  }
}

const USED = process.env.HVBRAIN_NOTES_CACHE !== "off";
const fileOf = (name) => join(process.env.HVBRAIN_HOME || homedir(), ".hypervibe-brain", "cache", name);

/** What is kept of each file, by its path (empty without a cache, or with one that cannot be read). @returns {Record<string, any>} */
export function keptFiles(name) {
  if (!USED) return {};
  try {
    const c = JSON.parse(readFileSync(fileOf(name), "utf8"));
    return c.v === 1 && c.files && typeof c.files === "object" ? c.files : {};
  } catch {
    return {};
  }
}

/** Keeps it. A comfort, not a guarantee: when it cannot, the next pass reads what it must. */
export function keepFiles(name, files) {
  if (!USED) return;
  try {
    const file = fileOf(name);
    mkdirSync(join(file, ".."), { recursive: true });
    // Written beside, then renamed: another program never reads half a file.
    const tmp = `${file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify({ v: 1, files }), "utf8");
    renameSync(tmp, file);
  } catch {
    // see above
  }
}
