# Asking a person for a key

Read by every skill of the brain that needs something the person creates on a site: a key, an app password, a pass, an account. Most of them have never made one. They do not know what a key is, where the button is, nor whether what they see is normal. **Take them by the hand, one gesture after the other**, in their language. (The commands below are those of the plugin: its `scripts` folder is two levels above the folder of this file.)

## Before

1. **What it is for, then what it is.** One sentence each: what they gain, then what they are about to create ("a key is a long password that a service gives to one program").
2. **What it costs, where it is kept, and that they can take it back** at any time on the same site.
3. **What is going to happen**: "I open a page of <the service> in your browser, and a small window on your computer. The page is where you create the key, the window is where you paste it." Say of the window that it is expected, often black, that nothing in it can break, that it repeats every gesture, and where it is if it opens behind this one (the taskbar at the bottom of the screen on Windows, the Dock on a Mac).
4. **Ask "shall I open it?", and wait for the answer.** Never open a window in the same message as its explanation: it covers the words they were reading.

## During

- **Say where to look before saying what to do**: the area of the screen ("at the top right", "in the menu on the left"), then the exact label of the button, then what to do.
- **One line, one gesture**, numbered. What is long or unusual (creating an account, turning on the verification in two steps, a payment) is a step of its own: wait until they say it is done.
- **Give the value to type** when a box asks for one ("in the box 'Name', write: My brain"), and what the key looks like (its first letters, its length), so that they recognise it.
- **Say the trap before they meet it**: a key shown only once, a button that is not there and why.
- **Labels in the language of their screen.** Sites translate their pages and move their buttons. When something differs, believe their screen, not this text: ask what they see, or for a screenshot.
- **Every time**, this sentence, in their language: "If the page does not look like what I describe, take a screenshot (without the key on it) and paste it here: I will tell you where to click."

## The window

A key never goes through the conversation. It is pasted in a window of the person's own, which opens the page of the service, repeats the gestures, and shows **a star for each character: the stars are the sign it was pasted**. Say so beforehand.

- **A key the brain itself uses** (search by meaning, the emails):

  ```bash
  node "${CLAUDE_SKILL_DIR}/../../scripts/brain-key.mjs" window --name <NAME_OF_THE_KEY>
  ```

  `EMBEDDINGS_API_KEY`, `BREVO_API_KEY` and `RESEND_API_KEY` come with their page and their gestures. Any other name (the key of a source of theirs) works too, with the gestures you give yourself, as above. It comes back at once. `opened: false`: no window could open from here; have them open a terminal (Windows: the Start menu, "Terminal"; Mac: Spotlight, "Terminal") and paste the line `byHand`.
- **A key of their Hypervibe vault**: the vault's own window (`/brain:_vault`).

Then wait for them to say it is done, and look, without ever showing the value: `brain-key.mjs state --name <NAME>` answers `has: true`.

**If they paste a key in the conversation**: do not use it, do not repeat it. Say that it is now written there, have them delete it on the site, and create another, in the window this time.

## After

Try the key at once, and say in one sentence that it works. A key refused is said in their words, with the one gesture that repairs it, never with the raw error.
