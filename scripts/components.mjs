#!/usr/bin/env node
// components.mjs - What feeds this brain (its SOURCES) and what it does beyond
// its notes (its MODULES), as the person chose them. Kept in brain.json.
//
// SOURCES, the heart of the brain: what builds and enriches it, week after week.
//   mail       the week's mail and calendar, read through the person's own
//              Claude connectors (Gmail, Google Calendar, Outlook...): new
//              people, meetings, decisions
//   journal    the work done with Claude: which projects, and their commits
//   watch      folders whose new and changed files are looked at every week
//              (and during the day, once the standard documents source is
//              installed: sources.mjs install documents). A watched folder
//              gets a name on this computer (roots.mjs), so that what is
//              found in it has an address that holds on every computer.
// (The person's existing writings are sources too, but they come in once,
// through /brain:ingest, and are listed in SOURCES.md.)
//
// MODULES, added by the add-* skills:
//   backup     an online, private copy on GitHub (the brain's git remote)
//   coldCopy   a weekly archive of the whole history, in a chosen folder
//   save       the evening save, in the computer's scheduler
//   review     the weekly review by Claude
//   meaning    search by meaning (an embeddings key in the brain's .env)
//
//   node scripts/components.mjs show [--json]
//   node scripts/components.mjs source <mail|journal> on|off
//   node scripts/components.mjs watch add|remove <folder>
//   node scripts/components.mjs set <backup|save|review|meaning> on|off
//   node scripts/components.mjs cold-copy <folder> | off

import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { HOME, ROOT, requireBrain } from "./lib.mjs";
import { ensureRoot } from "./roots.mjs";
import { holds as lies, hyperMicFolder, hyperMicSource } from "./hypermic.mjs";
import { approveWatch } from "./trust.mjs";
import { writeComponents } from "./brain-page.mjs";
import { meaningAgreed } from "./embeddings.mjs";

requireBrain();
const FILE = join(ROOT, "brain.json");
const LIVE_SOURCES = ["mail", "journal"];
const MODULES = ["backup", "save", "review", "meaning"];
const args = process.argv.slice(2);
const cfg = JSON.parse(readFileSync(FILE, "utf8"));
cfg.sources ??= {};
cfg.components ??= {};
const src = cfg.sources;
const c = cfg.components;
const write = () => writeFileSync(FILE, `${JSON.stringify(cfg, null, 2)}\n`, "utf8");
const fail = (error) => {
  console.log(JSON.stringify({ ok: false, error }));
  process.exit(1);
};
// "~/folder" in quotes reaches us unexpanded: expand it ourselves.
const fwd = (p) => resolve(String(p).replace(/^~(?=[\\/]|$)/, HOME)).replace(/\\/g, "/");

const [command, a1, a2] = args;
let watchedRoot = null;
/** @type {{ included?: string, replaces?: string[], hyperMic?: { folder: string, source: string | null } } | null} what adding a folder did to the others */
let watchNote = null;
/** What the page of the brain (BRAIN.md) says of its components, once one was switched. */
let page = null;
if (command === "source") {
  if (!LIVE_SOURCES.includes(a1) || !["on", "off"].includes(a2)) fail(`usage: source <${LIVE_SOURCES.join("|")}> on|off`);
  src[a1] = a2 === "on";
  write();
} else if (command === "watch") {
  if (!["add", "remove"].includes(a1) || !a2) fail("usage: watch add|remove <folder>");
  const dir = fwd(a2);
  if (a1 === "add" && !existsSync(dir)) fail(`${dir} does not exist`);
  // NEVER THE BRAIN, THE PLUGIN'S SETTINGS, NOR A FOLDER OF KEYS (2026-11-27):
  // a watched folder is read by a background reader, and what it reads may end
  // in a note.
  if (a1 === "add") {
    // AS WRITTEN, AND AS THE DISK KNOWS THEM (2026-11-27): the two folders
    // were compared by their text alone, so a link to the brain, its short
    // name on Windows, or the other spelling of a folder reached through a
    // link (/var and /private/var on a Mac) was not the brain. Another case
    // is the same folder only where the disk has none.
    const low = (p) => {
      const k = fwd(p).replace(/\/+$/, "");
      return process.platform === "linux" ? k : k.toLowerCase();
    };
    const real = (p) => {
      try {
        return realpathSync.native(resolve(String(p)));
      } catch {
        return p;
      }
    };
    const within = (outer, inner) => low(inner) === low(outer) || low(inner).startsWith(`${low(outer)}/`);
    const inside = (outer, inner) => within(outer, inner) || within(real(outer), real(inner));
    for (const kept of [ROOT, join(HOME, ".hypervibe-brain")]) if (inside(kept, dir) || inside(dir, kept)) fail(`${dir} holds, or is inside, the brain or the plugin's settings: it cannot be watched`);
    if ([dir, fwd(real(dir))].some((d) => /(^|\/)\.(ssh|aws|gnupg|kube|docker|azure|config)(\/|$)/i.test(d))) fail(`${dir} is a folder where keys are kept: it cannot be watched`);
  }
  // HYPERMIC IS A SOURCE OF ITS OWN (hypermic.mjs, 2026-12-27), never one more
  // watched folder. A wider folder that holds it is watched as any other.
  if (a1 === "add") {
    const mic = hyperMicFolder();
    const reader = mic ? hyperMicSource()?.name ?? null : null;
    if (mic && lies(mic, dir)) fail(reader ? `${dir} is where HyperMic writes its transcriptions, and the source "${reader}" already reads them: nothing to watch here` : `${dir} is where HyperMic writes its transcriptions: they are a source of their own, not a watched folder. Offer it to the person, then: sources.mjs install hypermic`);
    if (mic && lies(dir, mic)) watchNote = { hyperMic: { folder: mic, source: reader } };
  }
  // ONLY THE WIDEST FOLDERS (2026-11-20). A watched folder is read with all
  // that is under it: a folder inside one already watched adds nothing (it is
  // said, and the list does not change), and a folder that holds some already
  // watched takes their place.
  const key = (p) => {
    const k = fwd(p).replace(/\/+$/, "");
    return process.platform === "linux" ? k : k.toLowerCase();
  };
  const holds = (outer, inner) => key(inner).startsWith(`${key(outer)}/`);
  const others = (src.watch ?? []).filter((d) => key(d) !== key(dir));
  if (a1 === "remove") src.watch = others;
  else {
    const holder = others.find((d) => holds(d, dir));
    if (holder) watchNote = { ...watchNote, included: holder };
    else {
      const taken = others.filter((d) => holds(dir, d));
      if (taken.length) watchNote = { ...watchNote, replaces: taken };
      src.watch = [...others.filter((d) => !taken.includes(d)), dir];
    }
  }
  if (!src.watch.length) delete src.watch;
  write();
  // The folder the person has just asked to watch, on this computer, is
  // approved here (trust.mjs); the others keep what they had. One that
  // arrives with the brain on another computer waits for its approval there.
  approveWatch(a1 === "add" && !watchNote?.included ? [dir] : [], "watched");
  if (a1 === "add") watchedRoot = ensureRoot(dir);
} else if (command === "set") {
  if (!MODULES.includes(a1) || !["on", "off"].includes(a2)) fail(`usage: set <${MODULES.join("|")}> on|off`);
  c[a1] = a2 === "on";
  write();
  // BRAIN.md says it too (brain-page.mjs): it went on saying "off" after a component was added.
  try {
    page = writeComponents({ ...Object.fromEntries(MODULES.map((m) => [m, c[m] === true])), meaning: c.meaning ?? meaningAgreed() }, { cfg, moved: a1 });
  } catch (e) {
    page = { changed: false, why: String(e?.message ?? e).slice(0, 160) };
  }
} else if (command === "cold-copy") {
  if (!a1) fail("usage: cold-copy <folder> | off");
  if (a1 === "off") delete c.coldCopy;
  else {
    const dir = fwd(a1);
    if (dir.startsWith(`${fwd(ROOT)}/`) || dir === fwd(ROOT)) fail("the cold copy cannot live inside the brain itself");
    c.coldCopy = { dir };
  }
  write();
} else if (command !== "show") fail("usage: show | source | watch | set | cold-copy (see the top of scripts/components.mjs)");

const result = {
  ok: true,
  sources: { ...Object.fromEntries(LIVE_SOURCES.map((s) => [s, src[s] === true])), watch: src.watch ?? [] },
  modules: { ...Object.fromEntries(MODULES.map((m) => [m, c[m] === true])), coldCopy: c.coldCopy?.dir ?? null },
  // The name the folder just watched has on this computer ("writing://...").
  ...(watchedRoot ? { root: watchedRoot } : {}),
  // The folder just named was already read (the watched folder that holds
  // it), or takes the place of the folders it holds.
  ...(watchNote ?? {}),
  ...(page ? { page } : {}),
};
if (args.includes("--json") || command !== "show") console.log(JSON.stringify(result));
else {
  console.log("  sources:");
  for (const s of LIVE_SOURCES) console.log(`    ${result.sources[s] ? "on " : "off"}  ${s}`);
  console.log(`    watch: ${result.sources.watch.length ? result.sources.watch.join(", ") : "none"}`);
  console.log("  modules:");
  for (const m of MODULES) console.log(`    ${result.modules[m] ? "on " : "off"}  ${m}`);
  console.log(`    cold copy: ${result.modules.coldCopy ?? "none"}`);
}
