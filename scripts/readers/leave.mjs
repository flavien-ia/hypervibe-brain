// readers/leave.mjs - Says an answer in full, then leaves.
//
// A PROGRAM THAT CLOSES RIGHT AFTER SPEAKING LOSES THE END OF ITS SENTENCE
// (2026-12-28). To another program, what is said goes through a pipe. Windows
// waits until it has all gone; a Mac and Linux take the first 64 KB and send
// the rest a moment later, and process.exit() does not wait for it. On a Mac
// with several hundred conversations, their list arrived cut, and none of the
// old ones could be handed to the judge. So: what may be long is said through
// here (or the program sets process.exitCode and ends by itself).

/**
 * @param {string} text what is said, whole
 * @param {number} [code] the exit code
 * @returns {Promise<never>} to be awaited: nothing after it runs
 */
export async function sayAndLeave(text, code = 0) {
  await new Promise((done) => process.stdout.write(`${text}\n`, () => done(undefined)));
  return process.exit(code);
}
