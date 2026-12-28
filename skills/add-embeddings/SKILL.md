---
name: add-embeddings
description: Let your second brain find a note even when you search with other words than its own - search by meaning, for a few cents. Sets up the key without it ever going through the conversation.
---

# /brain:add-embeddings - Search by meaning

## Communication
- Reply in the person's language. Plain words: "search by meaning", never "embeddings" or "vectors" unless they ask.

## Step 1 - What it is, and what it implies

> Today your brain finds a note when you use its words. With search by meaning, it also finds it when you use other words: "the book I want to write" finds your note titled "Novel project".
> What it implies: an account at OpenAI and a key made for this alone, which can do nothing else and stops at $5 a month; a few cents for thousands of notes, then only the changed notes; the text of your notes, private ones included, is sent to OpenAI to be turned into numbers.

Ask whether they want it. Check first: `node "${CLAUDE_SKILL_DIR}/../../scripts/status.mjs" --json` (`searchByMeaning` already true: say so and stop).

## Step 2 - The key, never through the conversation

**A key for this alone**, even if they already have an OpenAI key: it can only turn text into numbers, and it stops by itself at a few dollars a month. If it ever leaked, there would be nothing else to do with it. How to guide them: read `${CLAUDE_SKILL_DIR}/../start-brain/KEYS.md` once, and follow it. Give these steps one at a time, and wait for each. OpenAI moves its pages now and then: if a name differs on their screen, ask what they see and find the closest one, never let them fall back on a key with every right.

1. **The account**: open https://platform.openai.com for them (`node "${CLAUDE_SKILL_DIR}/../../scripts/open-url.mjs" "<address>"`). They sign in, or sign up. It is not their ChatGPT subscription: the same address works, but this account is paid apart.
2. **The credit**: open https://platform.openai.com/settings/organization/billing. In the middle of the page, "Add payment details" the first time (or "Add to credit balance"), then **$5**, which lasts for years. If the page offers to top it up automatically ("auto recharge"), they leave that off.
3. **The key.** Say the gestures, ask whether you can open, then open the window, which opens the page and repeats them:

   > On the page of the keys, at the top right, click "Create new secret key". In the box "Name", write: My brain. Under "Permissions", choose **Restricted**: a list appears, everything in it is on "None". Find **Model capabilities**, open it, and set **Embeddings** to "Request" (or "Write"). Touch nothing else. At the bottom, "Create secret key", then "Copy": the key starts with `sk-` and is shown only once. Then come back to the small window and paste it: stars appear, that is the sign it was pasted. Press Enter.

   ```bash
   node "${CLAUDE_SKILL_DIR}/../../scripts/brain-key.mjs" window --name EMBEDDINGS_API_KEY
   ```

   The window tries the key with one word and says at once what is wrong (copied in part, "Embeddings" not allowed, no credit). It writes the key in `<brain folder>/.env`, kept out of the history and of every copy. When they say it is done: `brain-key.mjs state --name EMBEDDINGS_API_KEY` answers `has: true`. **Never ask them to paste it in the conversation.** If they do anyway, tell them to create a new key and delete that one.
4. **The limit**: back on the page of the keys, at the end of the line of this key, the pencil (edit), "Monthly spend limit", "Set hard limit", **$5**, then save. A hard limit stops the key; a plain budget or an alert only warns. If their page has no limit on a key, set one on the project ("Limits", "Spend", with "Enforce a hard limit" on), after saying that it then holds for everything in that project. Recommended, not required: if they would rather not, go on.

Another OpenAI-compatible service works too: write `EMBEDDINGS_BASE_URL=<its address>` in the brain's `.env` first, then its key through the same window.

## Step 3 - First computation, and proof

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/components.mjs" set meaning on
node "${CLAUDE_SKILL_DIR}/../../scripts/build.mjs"
```

(The first line records their yes. Without it, or without a key in the brain's own `.env`, no text ever leaves, even when an OpenAI key lies elsewhere on the computer. `set meaning off` turns it off.)

The `vectors` line says how many were computed. "vectors not computed" gives OpenAI's answer: 401 or 403, the key was pasted wrong, or "Embeddings" is not allowed on it (edit the key, no need for a new one); 429, there is no credit left, or the month's limit is reached. Search by words goes on meanwhile, and the notes left out are done at the next build.

Then show it: `brain_search` with `meaning: true` and words that appear in none of their notes, and let them see the right note come up.

## End

One line: search by meaning is on, and what it cost (the number of notes; a few thousand cost a few cents).
