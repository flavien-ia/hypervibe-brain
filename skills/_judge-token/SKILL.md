---
name: _judge-token
description: Internal - gives the background Claude of a second brain (a judge) its lasting token, without the token ever passing through the conversation. Opens a terminal window where the person creates it and stores it themselves, then checks that it is found. Called by /brain:start-brain, /brain:_live-sources and /brain:_repair-judge. Not meant to be invoked directly by users.
user-invocable: false
---

# The judge's token

## Communication
- Reply in the person's language. **Say what it is for before you name it**: they must know why they are asked before they are asked. Call it a pass (in French, « un laissez-passer »), and say once that Claude's own screens call it a "token". Never "OAuth", never "the judge".
- **The word "token" already means something else to them**: what a reading uses of their plan. Never use it for both: here, "the pass"; for the plan, "credits" or "what it uses of your plan".
- **The token never passes through this conversation.** You never ask for it, never read it, never run a command that would print it. The person creates it and stores it themselves, in a terminal window of their own. This is not a formality: a conversation is kept on the computer, and conversations are exactly what the background Claude reads.

## Where things stand

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/judge-token.mjs" state
```

One line, never the token itself: `found` says where one is found (`env`: set in the computer's environment; `file`: in a file of the plugin's own on this computer, which their account alone reads; `vault`: in their Hypervibe vault; `null`: nowhere), and `places` each place (`env` and `file` true or false; `vault`: `none`, `locked`, `has` or `empty`).

**The token's place is the file, outside any vault.** A vault closes itself after a few hours, and every reader that works in the background would stop with it: the access of the judges must not depend on a door that shuts by itself. The keys of their own sources are another matter and stay in the vault.

- **`found` is `file` or `env`**: it is where it must be. Say so in their words, and go to "Check it".
- **`found` is `vault`** (it is in their Hypervibe vault, and `places.file` is false): it works only while the vault is open. Say why in one sentence (the one above), then recopy it outside, without ever showing it:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/judge-token.mjs" keep-outside
```

  The token is copied from the vault into the plugin's file; nothing is printed but where it went (`ok: true`, `from: "vault"`, `to: "file"`). `ok: false` says why: `vault-locked` (have the vault opened once, then run it again), `not-in-vault` or `no-vault` (there is none to copy: go on below and create one). Look at the state again: `places.file` must be true. The copy left in the vault is theirs to keep or to remove there.
- **`places.vault` is `unresponsive`** and nothing else is found: their vault's tool did not answer in time, which says nothing of whether it is open. Ask for no password: look again in a few minutes.
- **`places.vault` is `locked`** and nothing else is found: they have a Hypervibe vault, it is closed, and the token may well be in it. Have it opened once (with Hypervibe, its unlock window), look again, and if it is there, recopy it outside as above: from then on the vault can close without stopping anything. Do not create a second token for nothing.
- **Nothing is found**: go on below.

## What to say before

> **What it is for.** You chose to have your conversations and your documents read the same day. I am not the one who does it: another Claude starts by itself, several times a day, even when no conversation is open. It needs a pass to use your Claude account.
>
> **Why your own sign-in is not enough.** You are signed in here, in your conversations. That sign-in ends after a while, and a program that starts alone has nobody in front of it to sign in again. The pass lasts one year.
>
> **What it changes.** With it, what you decide today is in your brain today. Without it, your brain works all the same, but nothing is read during the day: what arrives waits.
>
> **What it costs.** Nothing more: that Claude uses the plan you already pay for, up to the cap for the day. It is not a paid API key.
>
> You create it yourself, once, in two minutes: I open a window, your browser asks you to sign in to Claude, and you paste in the window what it shows (Claude calls it a "token"). It stays on this computer, in a file your account alone can read. I never see it, and you must never paste it here, in our conversation. Shall we do it now, or later?

Say all of it the first time, in their words; shorten the wording, never drop one of the four points. Only if they ask why it is not in their vault: a vault closes itself after a few hours, and the reading would stop with it. **Wait for their answer before opening anything**: "later" is a real choice ("If it cannot be done now", below). When this skill is called because the pass expired or was refused, one sentence is enough: it lasted its year, or was revoked, and a new one is made the same way.

## The program

The token is made by Claude's own command-line program, and the background Claude runs with the same. The Claude desktop app alone does not bring it, so put it there, **without asking**, before opening the window (it does nothing when the program is already there):

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/claude-program.mjs" ensure
```

It takes a minute or two (give the command ten): Anthropic's own installer, in the person's folder, without an administrator. `installed: true`: say it in one sentence ("I installed the small program your background reading needs"), and go on. `ok: false` says `why`:
- `network`: the installer could not be reached. Try once more; still nothing, say it, and go on as in "If it cannot be done now".
- `refused`: it was reached and did not finish (`said` holds its last words): often a computer managed by a company, or an antivirus. Say it plainly; the page to hand to whoever looks after the computer is https://code.claude.com/docs/en/setup. Never work around the refusal.

## Open the window

How to guide them, whatever the site: read `${CLAUDE_SKILL_DIR}/../start-brain/KEYS.md` once, and follow it. Say the gestures below **before** opening, ask whether you can open, and wait for their answer.

> A window with text in it, often black, is going to open: it is expected, and nothing in it can break. If you do not see it, it is behind this one: look in the taskbar at the bottom of the screen (Windows) or in the Dock (Mac). It tells you each gesture:
> 1. Your browser opens on Claude. Sign in if the page asks for it, then click the button "Authorize".
> 2. If the page shows you a code instead of saying it is finished, copy it, and paste it in the window, which asks for it.
> 3. Go back to the window: a long text that starts with `sk-ant-oat` is written there. That is the pass. Select it with the mouse, from its first to its last character, and copy it (Ctrl+C, or Cmd+C on a Mac).
> 4. The window asks for it just below: paste it (right click or Ctrl+V; Cmd+V on a Mac). **Stars appear: that is the sign it was pasted.** Then press Enter.
> 5. It says "Done". Close the window and tell me.
>
> Something does not look like this? Tell me what you see, in your words. A screenshot of the page of the browser helps too, never one of the window: the pass is written in it.

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/judge-token.mjs" window
```

It comes back at once.

- **`opened: true`**: the window is on their screen, and it repeats these gestures. One line is enough: "it is open, take your time".
- **`opened: false`**: no window could be opened from here. Have them open a terminal themselves (Windows: the Start menu, "Terminal"; Mac: Spotlight, "Terminal"; Linux: their usual terminal) and paste the two lines of `byHand`, one after the other. The first creates the token and shows it; the second asks for it and shows stars in its place.

Then wait for them to say it is done. If something goes wrong in the window, they tell you what they see in their own words: never ask them to copy what the window shows.

## If it cannot be done now

They may not be able to create the token right away (no time, Claude's command-line program to install first, a browser that is not theirs). It is theirs to postpone: say in one sentence what waits meanwhile (the background Claude reads nothing, and what arrives stays on its pile: nothing is lost), then pause the readers so that they wait without failing and without sending an alert, and record the postponement, so that `/brain:start-brain` goes on to its next step:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/sources.mjs" pause conversations
node "${CLAUDE_SKILL_DIR}/../../scripts/sources.mjs" pause documents
node "${CLAUDE_SKILL_DIR}/../../scripts/start.mjs" mark token later
```

Pause only the readers that are installed. The day the token is there, `sources.mjs resume <judge>` starts them again, and the start reads the token from the facts; until then `/brain:start-brain` brings the step back by itself once nothing else is left to do. A person who decides they want no token at all is giving up the reading during the day: leave the readers paused, say so in one sentence, and record `start.mjs mark token declined` instead (`mark token todo` brings it back).

## Check it

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/judge-token.mjs" state
node "${CLAUDE_SKILL_DIR}/../../scripts/judge-token.mjs" check
```

`found` must be `file` (or `env`, for someone who set it in the computer's environment themselves). `check` verifies that the token is found and has the shape of one (`shape`: `oauth` is the usual one; `unusual` is kept and may still work; `bad` is not a token). It makes no call to Claude.

**A real check, with their agreement.** One real question to Claude with the token, a few dozen tokens of their plan, says for certain that it works:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/judge-token.mjs" check --live
```

Ask first ("shall I try it for real? It uses a few tokens of your plan"). `works: true`: it is settled. `works: false` comes with a `cause`: `token` (it is refused: create another), `no-claude` (the background program does not find the `claude` command), `limit` (their plan's limit is reached: the token itself may be fine, try later), `network` (no connection at that moment). Say it plainly and act on it.

If their Hypervibe vault also holds a token (`places.vault` is `has` while `places.file` is true), say it once: the one in the file is the one the background Claude runs with, and an older one left in the vault is theirs to remove there.

## If the token is pasted in the conversation

Stop. Do not use it, do not store it, do not repeat it, not even in part. Tell them plainly: it is now written in this conversation, which is kept on the computer, so it must be considered exposed. They **revoke it and create another**: the revoking is done in their Claude account's settings on claude.ai, where the accesses given to Claude Code are listed (Anthropic documents no command for it: look for the place with them, and never say a token is revoked unless they saw it removed). Then open the window again for a new one.

## Forget it

`node "${CLAUDE_SKILL_DIR}/../../scripts/judge-token.mjs" forget` removes the plugin's own file. A token kept in their vault or in the computer's environment is theirs to remove there; the answer says where one is still found.

## End

One line: a token is in place and where it is kept (never its value), that it was postponed and the readers wait, or what still stands in the way. Then hand back to the skill that called you.
