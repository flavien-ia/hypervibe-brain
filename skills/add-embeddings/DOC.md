# /add-embeddings

Turns on **search by meaning**: your brain finds a note even when you look for it with other words than its own. It needs an OpenAI key and costs a few cents for thousands of notes. The key never goes through the conversation.

## When to use it

- You often look for a note without remembering the exact words it contains
- Your brain is growing and searching by words is no longer enough
- You want Claude to find by itself the notes close to a subject, even when it is phrased differently

## How it works

1. **The explanation**: Claude tells you what search by meaning changes and what it implies. Example: "the book I want to write" finds your note titled "Novel project".
2. **The check**: if search by meaning is already on, Claude says so and stops there. Otherwise, it asks whether you want it.
3. **The account and the key**: if you do not have them yet, Claude guides you on OpenAI's website to create an account, add a small credit ($5 lasts for years), and create a key **for this alone**: "Restricted" permissions, with only "Embeddings" allowed, under "Model capabilities".
4. **The key outside the conversation**: Claude opens OpenAI's page and a small window that repeats each gesture. You paste the key in the window: stars show in its place, and it is tried at once. Claude then invites you to **limit the key to $5 a month**: beyond that, it stops.
5. **The first computation**: Claude has all your notes processed, and tells you how many were.
6. **The proof**: Claude runs a search with words that appear in none of your notes, and you see the right note come up.

## What it creates for you

- **Search by meaning**, usable by Claude in all your conversations
- A **private file** in your brain, which holds the key and stays out of the history and of every copy
- One closing line: the search is on, and what it cost (the number of notes processed)

## Prerequisites

- A brain already created (`/brain:create`)
- An OpenAI account with a key and a small credit (Claude guides you to create them, even if you already have a key for something else)
- Another OpenAI-compatible service works too: tell Claude, and it records that service's address and key instead

## Tips

{{callout:warning|Never paste the key in the conversation}}
The key is pasted only into the window that Claude opens for you. If you paste it in the conversation anyway, Claude will ask you to create a new one and delete that one.
{{/callout}}

{{callout:info|What goes to OpenAI}}
The text of your notes, private ones included, is sent to OpenAI to be turned into numbers.
{{/callout}}

{{callout:tip|Almost nothing to pay}}
A few thousand notes cost a few cents at the first computation. After that, only the notes that changed are computed again. The $5 limit is only a safety: you should never come near it. If it were reached, search by words would go on as before.
{{/callout}}
