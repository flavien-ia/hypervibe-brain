---
name: _mail-calendar
description: Internal - connects a person's mail and calendar to their second brain as a source: every week through the connectors of their Claude, and the mail the same day through a key of its own when they want it. Tunes it to their taste. Called by /brain:sources when the person chooses the mail and calendar source. Not meant to be invoked directly by users.
user-invocable: false
---

# Mail and calendar

## Communication
- Reply in the person's language. Say what the source brings and what it implies, never how it works inside.

## What it is

Every week, during the weekly review, Claude reads the week's mail and calendar and writes a note for each new person who matters, each meeting worth remembering and each decision taken. Say what it implies before turning it on: it is read through the connectors of their Claude (Gmail, Google Calendar, Outlook); the text of an email is never copied, at most a sentence of summary; newsletters and notifications are ignored.

## The connectors

**Mail and calendar need the connectors**: check whether this session has Gmail / Google Calendar / Outlook tools. If not, tell them where to connect them in their Claude app (Settings, Connectors), and that the source will only start once they are connected.

## Turn it on

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/components.mjs" source mail on
```

`source mail off` stops it.

## Their mail, the same day

Once the weekly source is on, offer it once, in these words (translated):

> Your mail can also be read as it comes. Every half hour, a small program of your computer looks at your mailbox, without any AI. When an exchange that concerns you has been quiet for half an hour, a Claude in the background reads it and keeps what matters: a decision, a commitment, a new person. It only reads: nothing is sent, moved, deleted or marked as read, and the text of a mail is never kept. It uses your Claude plan, only when there is something to read. It needs an "app password" of your mailbox, which you create in two minutes and can take back whenever you like.

**Why their connector is not enough** (say it if they ask): the connector of their Claude app works only inside a conversation, so for the weekly review. The Claude of the background has no access to it, and waking one every half hour to see whether something came would use their plan for nothing.

- **Outlook, Hotmail or Microsoft 365**: those no longer accept such a password. Say plainly that their mail stays with the weekly review. An account of a company (Google Workspace included) may refuse them too: its administrator decides.
- **On a yes**, guide them as `${CLAUDE_SKILL_DIR}/../start-brain/KEYS.md` says: read it once. Ask for the address first, and say what it will look like at their service: an "app password" is a second password, made by the service for one program alone, which opens the mail and nothing else.
  - **Gmail**: a page of Google opens. At the top right, they check it is the right account. In the box "App name", they write `Brain`, then click "Create". A small window shows sixteen letters in four groups: that is it, and it is shown only once. The page says the setting is not available: the verification in two steps is off; they turn it on at https://myaccount.google.com/signinoptions/twosv (their phone at hand, two minutes), then come back.
  - **iCloud**: account.apple.com, "Sign-In and Security", "App-Specific Passwords", then "Generate an app-specific password".
  - **Yahoo**: the security page of the account, at the bottom, "External connections", "Create app password".
  - **Another mailbox**: its settings, "Security" or "Password". No app password there: the password of the mailbox itself.

  Then ask whether you can open the window, and on their answer: `node "${CLAUDE_SKILL_DIR}/../../scripts/mailbox.mjs" window`. It asks for their address, opens the right page, repeats the gestures, shows stars when they paste, and tries the password at once. They paste it **there, never in the conversation**: if they paste it to you, do not use it, and tell them to delete it and create another. `opened: false`: give them the line `byHand` to paste in their own terminal. Wait for them to say it is done, then `mailbox.mjs state`: their address is in `mailboxes`. A second mailbox: the same window again.
- **Then**: `node "${CLAUDE_SKILL_DIR}/../../scripts/sources.mjs" install mail` (the last two days come first; `--days <N>`, up to thirty, for more). `exchanges.put` says how many wait; `remains` is done with them as `/brain:_live-sources` says, and so are its cap for the day and what it must never read (`sources.mjs exclude mail add "*@acme.com"` leaves out everyone of that address: ask once whether some correspondents should stay out).
- The weekly review then reads the calendar only: leave the weekly source on.
- **To stop**: `sources.mjs disable mail` and `sources.mjs disable mail-watch`, then `mailbox.mjs forget <address>`; tell them to delete the password in their mailbox's settings too.
- **It stopped reading**, with an error that says the key was refused: they changed their password or took this one back. The same window connects it again.

## Their taste

Look at them together once: read the last week's meetings and ask which kind of meeting deserves a note, so that the weekly review follows their taste. Write what they say in the brain's `BRAIN.md`, in one or two sentences, in their language: the review reads it.

## What goes with it

- **The calendar is weekly**, and so is the mail until they connect their mailbox (above).
- **The weekly reading needs no key.** It goes through the connectors of their Claude, so a closed vault never puts it on hold. The mailbox's key is not in a vault either: it is kept in a file of this computer that their account alone reads, since a vault closes itself after a few hours. A source of their own that reads the mail by itself with a key of their Hypervibe vault is different: it waits while the vault is closed and runs by itself once it is open (the live view shows a small key beside it). It is a wait, not a breakdown.
- **It is read by the weekly review.** If the review is not set up, say so and offer `/brain:add-routines`; until then, the source is read when the person says "review my brain".
- **A capture address**: a thought sent by email to an address of theirs becomes a seed. Offer it now; on a yes, invoke `/brain:_own-source`, which defines it with them.
- **The contacts directory** (who they exchange with, searchable in every conversation) is read from the same mail: `/brain:contacts` sets it up.

## End

One line: the source is on (or waits for the connectors), and when it is next read.
