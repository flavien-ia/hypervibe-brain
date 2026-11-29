// new-password.mjs - A password its owner CHOOSES in the masked window, asked twice.
//
// Decision of 20/11/2026: the admin's password of a site is chosen by the person, in the window,
// instead of being generated and written in a file of their downloads folder for them to copy.
// A hidden entry cannot be read back, so a typo would lock its author out of their own site: the
// password is asked twice, and both entries must be the same. Three tries, like the vault's own
// password; a password under the minimum length is refused before the second entry is asked.
//
// Kept apart from the window (interactive.mjs) so that its rule is held by a recette without a
// terminal: the window gives the two questions and the sentences, this file decides.

/** The shortest password the window accepts when its caller names no other length. */
export const PASSWORD_MIN = 12;
/** How many times the two entries are asked before the window gives up. */
export const PASSWORD_TRIES = 3;

/**
 * @param {{askFirst: () => Promise<string>, askAgain: () => Promise<string>,
 *          say: (what: "passwordTooShort"|"passwordMismatch") => void,
 *          min?: number, tries?: number}} io
 * @returns {Promise<string|null>} the password, entered twice the same; null after `tries` tries
 */
export async function chooseNewPassword({ askFirst, askAgain, say, min = PASSWORD_MIN, tries = PASSWORD_TRIES }) {
  for (let attempt = 1; attempt <= tries; attempt += 1) {
    const first = String((await askFirst()) ?? "");
    // Counted in characters as a person counts them, not in UTF-16 units.
    if ([...first].length < min) {
      say("passwordTooShort");
      continue;
    }
    const second = String((await askAgain()) ?? "");
    if (second === first) return first;
    say("passwordMismatch");
  }
  return null;
}
