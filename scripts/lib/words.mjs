// words.mjs - The text controls: long dashes and \uXXXX escapes, and the text
// without its code (a skill may quote anything in backticks).

/** The text without fenced code blocks and without inline code. */
export function stripCode(text) {
  const lines = String(text).split("\n");
  const kept = [];
  let fence = null;
  for (const line of lines) {
    const m = /^\s*(```+|~~~+)/.exec(line);
    if (m) {
      if (!fence) fence = m[1][0];
      else if (m[1][0] === fence) fence = null;
      kept.push("");
      continue;
    }
    kept.push(fence ? "" : line.replace(/`[^`\n]*`/g, " "));
  }
  return kept.join("\n");
}

const EM = String.fromCharCode(0x2014);
const EN = String.fromCharCode(0x2013);

/** Line numbers holding an em dash or an en dash. */
export function findLongDashes(text) {
  const out = [];
  String(text)
    .split("\n")
    .forEach((line, i) => {
      if (line.includes(EM) || line.includes(EN)) out.push(i + 1);
    });
  return out;
}

const UNICODE_ESCAPE = new RegExp(`${String.fromCharCode(92, 92)}u[0-9a-fA-F]{4}`);
// The two long dashes are the characters no text may hold: their escape is the only way a script
// can name them (a control that looks for them), never a real character written the wrong way.
const DASH_ESCAPE = new RegExp(`${String.fromCharCode(92, 92)}u201[34]`, "g");

// An escape that stands for a character nobody can write as itself is not a fault: a combining
// mark, a byte order mark, a zero-width or control character, a no-break space. Code that strips
// accents or a byte order mark has to name them by their number.
const ANY_ESCAPE = new RegExp(`${String.fromCharCode(92, 92)}u([0-9a-fA-F]{4})`, "g");
const INVISIBLE = [[0x0000, 0x001f], [0x007f, 0x00a0], [0x00ad, 0x00ad], [0x0300, 0x036f], [0x200b, 0x200f], [0x2028, 0x202f], [0x2060, 0x2064], [0xfeff, 0xfeff]];
const isInvisible = (code) => INVISIBLE.some(([a, b]) => code >= a && code <= b);

// A backslash that is itself escaped is a backslash the text must hold, followed by plain letters:
// code that writes an escape into what it produces (a `<` kept out of the JSON laid in a page).
// It is not a character written the wrong way.
const WRITTEN_ESCAPE = new RegExp(`(?<!${String.fromCharCode(92, 92)})(?:${String.fromCharCode(92, 92, 92, 92)})+u[0-9a-fA-F]{4}`, "g");

/** Line numbers holding a \\uXXXX escape instead of the real character. */
export function findUnicodeEscapes(text) {
  const out = [];
  String(text)
    .split("\n")
    .forEach((line, i) => {
      if (UNICODE_ESCAPE.test(line.replace(WRITTEN_ESCAPE, "").replace(DASH_ESCAPE, "").replace(ANY_ESCAPE, (m, hex) => (isInvisible(parseInt(hex, 16)) ? "" : m)))) out.push(i + 1);
    });
  return out;
}
