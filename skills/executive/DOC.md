# /executive

Keeps in your brain **what your AI knows how to do**: your own skills, the scripts they call, the guards that frame them, and your instructions to your AI. It is the executive floor of the brain, beside the floor of knowledge (your notes). Claude Code finds them where it always looks for them, and another AI plugged into your brain finds them too.

## When to use it

- You wrote skills of your own and want them to live in your brain, saved and synchronised with it
- You have guards (hooks that ask or refuse before a risky step) and want no change of them to run without your yes
- You set your brain up on a new computer and want your skills and guards there
- You want to know where the executive floor stands: what is in, what is left in Claude Code's folders, what is no longer in place
- You want your instructions to your AI (who you are, your rules, how you work) to live in your brain, and to follow you to another computer or another AI
- You are about to change computer and want nothing of your AI's setup to stay behind: your scripts, your scheduled tasks, the list of your plugins
- You want to switch off a skill of yours, or a whole plugin, without losing it: "switch off the skill X", "switch the harness Y off", and later "switch X on again"

## How it works

1. **Where it stands**: Claude tells you how many skills and guards already live in your brain, what is left in Claude Code's folders, and what is not in place.
2. **The choice**: Claude offers to bring in what is left, and you answer yes or no: everything comes in, or nothing moves.
3. **Bringing in**: each skill chosen moves into your brain, a copy is kept first, and a link stays in its place: you call it by its /command as before.
4. **The guards**: Claude asks them a few harmless cases before and after the move, to check they answer the same. A guard that calls a file beside it (a confirmation window) moves with that file.
5. **Your scripts**: the programs your skills call move into your brain in one go, and stay reachable where they were. You are asked nothing when a script runs; only once, on another computer that receives them.
6. **On a new computer**: Claude puts back the links of your skills and of your scripts, wires your guards again, writes your scheduled tasks back, and reads you the list of your plugins with where to install each one from. Your skills are there at the next session. What you switched off stays off.
7. **Your instructions**: Claude reads Claude Code's global instructions and sorts them with you. What is about you (who you are, your rules, your conventions) moves into your brain; what is this computer's own (its paths, its installed tools) moves into a file of your brain that bears this computer's name; the blocks the plugins keep stay where they are. Two lines link them: Claude Code reads both from your brain in every conversation. A copy is kept first.
8. **Switching off and on**: you say what to switch off, Claude does it and tells you when it takes effect. A skill of yours leaves Claude Code at once and stays in your brain; a plugin goes off at your next session. If the plugin checks some actions before they happen, Claude asks you first, since that protection goes with it.

## What it creates for you

- An `executive/` folder in your brain: your skills, your guards, and how each is wired
- Your skills, called as before, but each improvement of them is an improvement of your brain
- Guards that never change behind your back: a new version runs only once you approved it, and removing one is asked to you
- Your instructions to your AI in `executive/AGENTS.md`, and what is each computer's own in `executive/computers/`, which you and your AI change freely, as before
- Your scripts in `executive/scripts/`, saved with your brain
- At each save, a copy of what cannot be moved: Claude Code's settings on this computer (for reference), the instructions of your scheduled tasks, and the list of your plugins with where each one comes from
- In the live view, the **Harnesses** layer: your skills and your plugins as a crown around the tools, a skill lighting up when the AI uses it. It appears once you said yes to this floor; the box in the filters shows or hides it at any time
- A copy of everything moved, in the backups of your computer
- The list of what you switched off, kept in your brain: it follows you to another computer, and another AI plugged into your brain leaves those skills out too
- A warning when one of your skills seems to hold a key or a password (where it is, never its value), so that you can move it to a safer place

## Prerequisites

- A brain already created (`/brain:create`)
- Claude Code, with its skills and hooks in its usual folders

## Tips

- The plugins you install are not moved: each is a product, with its own repository. The view shows them beside your skills.
- Once you agreed that your skills live in your brain, one your AI makes later comes in by itself, at the next save. If you said no, none moves.
- To change a guard, ask your AI or open its file yourself: either way the new version waits for your approval.
- A guard you changed waits for your approval, but blocks nothing: meanwhile, the version you approved runs. A guard that came with the brain and was never approved on this computer does not run, and blocks nothing either.
- Once your instructions live in your brain, your AI no longer writes in Claude Code's global instructions: a new rule goes into your brain, where it follows you. The plugins still keep their own blocks there.
- Settings that seem to hold a key are not copied into your brain: the save tells you which variable, never its value. Move the key to a vault and the copy goes through.
- None of this goes to your brain's online copy: it describes a computer and what runs on it.
- `/brain:status` tells you when a skill or a guard is no longer in place.
- Three words: a **skill** is know-how written down, which your AI follows when you call it; a **harness** is a plugin you installed, a set of skills with sometimes its own checks; a **guard** is a check of your own that frames your AI.
- In the live view, the switch is in the card of each of your skills and of each harness (click the name of its arc). What is off stays drawn, faint.
- One skill of a plugin cannot be switched off alone: Claude Code has no setting for it. The whole plugin can.
- A guard has no switch in the live view: to pause one, ask your AI, and Claude asks you to confirm. Your brain's own plugin cannot be switched off from the brain either, it carries the locks.
- Another AI plugged into your brain (Codex, Cursor, Claude Desktop...) gets your skills from the brain itself, translated for it. Your guards cannot stop its steps: it receives them as rules, and asks you first.
