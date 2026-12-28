// ask-hidden.mjs - Asks for a secret in a terminal: a star shows for each
// character, never the character itself (2026-12-28).
//
// STARS, NOT NOTHING. Until then nothing at all showed, as Unix does: people
// who pasted their pass did not know whether it had been pasted, pasted it
// again, or closed the window. The vault's windows already showed stars.
//
// A TEXT PASTED IN TWO LINES IS ONE TEXT. A long token shown by another
// program is often cut by the edge of the window, and copied with a line break
// in the middle: the first half was taken for the whole. A line break followed
// at once by more text is therefore glue; the real Enter is the one nothing
// follows.

const ENTER = /[\r\n]/;
const SHOWN = 40; // stars at most: a longer line would wrap, and could not be erased
const SETTLES = 80; // milliseconds without anything after a line break: it was Enter
const TWICE = 1500; // milliseconds between two Ctrl+C that mean "leave"

/**
 * What the text becomes once a piece of keyboard input arrived.
 * @param {string} text what was typed so far
 * @param {string} chunk
 * @returns {{ text: string, enter: boolean, stop: boolean }} enter: the piece ends with a line break
 */
export function typed(text, chunk) {
  let enter = false;
  // (A terminal that pastes "between brackets" leaves its marks around the text.)
  for (const ch of String(chunk).replace(/\x1b?\[20[01]~/g, "")) {
    const code = ch.charCodeAt(0);
    if (code === 3) return { text, enter: false, stop: true };
    if (ENTER.test(ch)) enter = true;
    else if (enter && (ch === " " || ch === "\t")) continue; // (the margin of the next line)
    else if (code === 8 || code === 127) text = text.slice(0, -1);
    else if (code >= 32) {
      text += ch;
      enter = false;
    }
  }
  return { text, enter, stop: false };
}

/** What to write so that the stars on the screen follow the text. @param {number} before @param {number} after lengths of the text */
export function stars(before, after) {
  const a = Math.min(before, SHOWN);
  const b = Math.min(after, SHOWN);
  return b >= a ? "*".repeat(b - a) : "\b \b".repeat(a - b);
}

/**
 * Asks for a line, shown as stars. `silent`: nothing shows at all ("press Enter to close").
 * @param {string} question @param {{ silent?: boolean }} [how]
 * @returns {Promise<string>}
 */
export function askHidden(question, { silent = false } = {}) {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    if (typeof stdin.setRawMode !== "function") return reject(new Error("no terminal"));
    process.stdout.write(question);
    let text = "";
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let settling;
    let stopped = 0;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const leave = () => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener("data", onData);
      process.stdout.write("\n");
    };
    /** @param {string} chunk */
    const onData = (chunk) => {
      clearTimeout(settling);
      const now = typed(text, chunk);
      if (now.stop) {
        // Ctrl+C is also "copy": pressed with nothing selected, it closed the
        // window on someone who was only copying. Twice in a row means it.
        if (Date.now() - stopped > TWICE) {
          stopped = Date.now();
          return;
        }
        leave();
        process.exit(130);
      }
      if (!silent) process.stdout.write(stars(text.length, now.text.length));
      text = now.text;
      if (now.enter) settling = setTimeout(() => { leave(); resolve(text); }, SETTLES);
    };
    stdin.on("data", onData);
  });
}

/** How a person copies and pastes in the terminal of this computer, in their words. @param {"fr" | "en"} lang */
export function gestures(lang, os = process.platform) {
  if (os === "darwin") return lang === "fr" ? { copy: "sélectionnez-le à la souris du début à la fin, puis Cmd+C", paste: "Cmd+V" } : { copy: "select it with the mouse from its first to its last character, then Cmd+C", paste: "Cmd+V" };
  if (os === "win32") return lang === "fr" ? { copy: "sélectionnez-le à la souris du début à la fin, puis Ctrl+C", paste: "clic droit dans la fenêtre, ou Ctrl+V" } : { copy: "select it with the mouse from its first to its last character, then Ctrl+C", paste: "right click in the window, or Ctrl+V" };
  return lang === "fr" ? { copy: "sélectionnez-le à la souris du début à la fin, puis Ctrl+Maj+C", paste: "Ctrl+Maj+V" } : { copy: "select it with the mouse from its first to its last character, then Ctrl+Shift+C", paste: "Ctrl+Shift+V" };
}
