#!/usr/bin/env node
// forgetting.mjs - The brain forgets, as a memory does: a note that is never
// used fades, and the weekly letter proposes to archive the ones that faded
// most. Decided on 2026-11-30 by the brain's author, after a look at the
// literature (Bjork's New Theory of Disuse, ACT-R's base-level activation,
// the FSRS scheduler of Anki, the memories of LLM agents).
//
// TWO NUMBERS A NOTE (FSRS's words):
//   durability (S, in days): how long the note holds. It starts higher for a
//     note woven into the others (Bjork's storage strength: what is connected
//     to much is lost slowly), doubles for a note the person validated, and
//     grows at each use: more when the note was nearly forgotten (Bjork's
//     prediction, the desirable difficulty), less when it was fresh;
//   vividness (R, 0 to 1): its chance of being what the person needs today,
//     R = 1 / (1 + t / (9 S)), t the days since its last use. A power law, not
//     an exponential (Anderson and Schooler: the needs of the world fade that
//     way): quick at first, then very slow. R is 0.9 when t = S, 0.5 at 9 S.
//
// WHAT IS A USE (at most one a day and a note, so that a session that opens a
// note ten times is one use):
//   - the AI opened it (brain_get, brain_fetch: the reads the weight already
//     counts; a note merely listed in results is not a use);
//   - a newer note links to it (it was needed to think the newer one);
//   - the person said "keep it" to the letter (a strong use: its durability
//     doubles on top of the use).
//
// EVERY NOTE STARTS FULL on the day the mechanism is switched on (meta
// "forgetting_since" of the index, as the weight's use starts flat): without
// this, hundreds of notes never opened by an AI would be proposed on the
// first Sunday.
//
// NEVER PROPOSED FOR DISUSE:
//   - an eternal note (`eternal: true` in its front matter, set by the person);
//   - a decision or a lesson: it is archived when a newer one replaces it, not
//     because it went unused (a lesson serves once a year, and that day it
//     saves hours); the weekly review proposes those, by reading;
//   - the notes that are records of the past (an intervention, a publication,
//     an event, a talk) and the domains: they are history and structure;
//   - the folders the brain keeps out of search (the contacts' notes): data;
//   - an archived note, already set aside.
//
// ARCHIVED IS SET ASIDE, NEVER DELETED: out of the default search and of the
// neighbours, found again with `everything`, and back by itself when it is
// used again (`revive`, run by the weekly review).
//
//   node scripts/forgetting.mjs candidates [--limit 10] [--json] [--mark]
//        the notes that faded most, never one proposed in the last four weeks;
//        --mark remembers them as proposed (reviews/forgetting-proposed.json)
//   node scripts/forgetting.mjs state --note <slug>
//        a note's durability, vividness and last use
//   node scripts/forgetting.mjs archive --note <slug>      the person: archive it
//   node scripts/forgetting.mjs keep --note <slug>         the person: keep it (a strong use)
//   node scripts/forgetting.mjs eternal --note <slug> [--off]   the person: never forgotten
//   node scripts/forgetting.mjs revive [--apply]
//        the archived notes used again since their archive: back to what they were
//
// The writes go through the brain's journal and undo.mjs takes them back, as
// promote.mjs does. Prints ONE line of JSON.

import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, relative } from "node:path";

/** Days a note holds with no link nor use: an isolated seed is proposed after about five months (9 S). */
export const BASE_DAYS = 17;
/** How much being woven in multiplies it (connections 1: six times). */
export const WOVEN = 5;
/** A note the person validated holds twice as long. */
export const TRUSTED = 2;
/** Below this vividness a note can be proposed. */
export const THRESHOLD = 0.5;
/** The letter proposes at most this many a week (the author: "between 5 and 10 at most"). */
export const PER_WEEK = 10;
/** A proposal left without an answer is not made again before this many days. */
export const QUIET_DAYS = 28;
/** Kept this many times: the answer to the next "keep" proposes to make it eternal. */
export const KEEPS_FOR_ETERNAL = 2;

const DAY = 86_400_000;
/** The types that are records of the past, or structure: never proposed for disuse. */
export const RECORDS = new Set(["intervention", "publication", "event", "evenement", "talk", "conference", "domain", "domaine"]);
/** The natures archived by replacement, never by disuse. */
export const BY_REPLACEMENT = new Set(["decision", "lesson", "lecon"]);

/** Vividness after `days` without use, for a durability `s`. */
export const vividness = (days, s) => 1 / (1 + Math.max(0, days) / (9 * Math.max(0.1, s)));

/** What a use does to the durability: more when the note was nearly forgotten. */
export const grown = (s, r) => s * (1.2 + 1.8 * (1 - r));

const dayOf = (iso) => String(iso ?? "").slice(0, 10);
const ms = (day) => Date.parse(`${day}T12:00:00Z`);

/**
 * The memory of every note: { s, r, last, uses, exempt } by slug.
 *   notes: [{ slug, type, status, nature, created, eternal, kept: [days], hidden }]
 *   connections: Map slug -> 0..1 (the weight's)
 *   uses: [{ slug, at }] (reads, links from newer notes)
 *   since: the day the mechanism was switched on; now: Date.now() by default
 */
export function memoryOf({ notes, connections = new Map(), uses = [], since, now = Date.now() }) {
  const start = dayOf(since) || dayOf(new Date(now).toISOString());
  const today = dayOf(new Date(now).toISOString());
  const byNote = new Map();
  for (const u of uses) {
    const d = dayOf(u.at);
    if (!d) continue;
    (byNote.get(u.slug) ?? byNote.set(u.slug, new Map()).get(u.slug)).set(d, "use");
  }
  for (const n of notes) for (const d of n.kept ?? []) (byNote.get(n.slug) ?? byNote.set(n.slug, new Map()).get(n.slug)).set(dayOf(d), "keep");
  const out = new Map();
  for (const n of notes) {
    const born = dayOf(n.created);
    const from = born && born > start ? born : start;
    let s = BASE_DAYS * (1 + WOVEN * Math.min(1, Math.max(0, connections.get(n.slug) ?? 0))) * (n.status === "trusted" ? TRUSTED : 1);
    let last = from;
    let count = 0;
    for (const [d, kind] of [...(byNote.get(n.slug) ?? [])].sort(([a], [b]) => a.localeCompare(b))) {
      if (d <= from || d > today) continue;
      const r = vividness((ms(d) - ms(last)) / DAY, s);
      s = grown(s, r) * (kind === "keep" ? 2 : 1);
      last = d;
      count++;
    }
    const r = n.eternal ? 1 : vividness((ms(today) - ms(last)) / DAY, s);
    const exempt = n.eternal ? "eternal" : n.status === "archived" ? "archived" : BY_REPLACEMENT.has(n.nature) ? "replaced, not forgotten" : RECORDS.has(n.type) ? "a record" : n.hidden ? "data" : null;
    out.set(n.slug, { s: Math.round(s * 10) / 10, r: Math.round(r * 1000) / 1000, last, uses: count, exempt });
  }
  return out;
}

/** True for the words a front matter may use for yes. */
export const truthy = (v) => v === true || /^(true|yes|oui|1)$/i.test(String(v ?? "").trim());
/** The days a note was kept, from its front matter (a list, or one day). */
export function keptDays(v) {
  if (Array.isArray(v)) return v.map(dayOf).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d));
  const d = dayOf(v);
  return /^\d{4}-\d\d-\d\d$/.test(d) ? [d] : [];
}

// ------------------------------------------------------------------ the command

// Not awaited at the top: the command imports the engine, which imports
// weights.mjs, which imports this module; awaited here, that cycle never settles.
const isMain = process.argv[1] && process.argv[1].replaceAll("\\", "/").endsWith("/scripts/forgetting.mjs");
if (isMain) {
  main().catch((e) => {
    console.log(JSON.stringify({ ok: false, error: String(e?.message ?? e).slice(0, 300) }));
    process.exit(1);
  });
}

async function main() {
  const { ROOT, hasBrain, parseFiche, today, vocab, writeFileAtomic, config } = await import("./lib.mjs");
  const { logEvent } = await import("./journal.mjs");
  const { slugIndex } = await import("./notes.mjs");
  const { keepBefore } = await import("./before.mjs");
  const args = process.argv.slice(2);
  const command = args[0];
  const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
  const out = (o) => console.log(JSON.stringify(o));
  const fail = (error) => {
    out({ ok: false, error });
    process.exit(1);
  };
  if (!hasBrain()) fail("no brain set up on this computer yet");
  const voc = vocab();
  const K = voc.keys;
  // A background Claude of the brain says so in its environment: it cannot pass for the person.
  const env = String(process.env.HVBRAIN_WHO ?? "");
  const byAI = /^ai(:|$)/.test(env);
  const personOnly = () => {
    if (byAI) fail("only the person archives, keeps or makes a note eternal: the machine proposes");
  };

  /** The memory table of the index (weights.mjs writes it at each build). */
  async function memoryTable() {
    const { freshDb } = await import("./engine.mjs");
    const { db } = await freshDb({ vectors: false });
    try {
      return {
        rows: db.prepare("SELECT m.slug, m.s, m.r, m.last, m.uses, m.exempt, f.title, f.type, f.status, f.rel FROM memory m JOIN fiche f ON f.slug = m.slug").all(),
        since: db.prepare("SELECT v FROM meta WHERE k = 'forgetting_since'").get()?.v ?? null,
      };
    } catch {
      return { rows: [], since: null };
    } finally {
      db.close();
    }
  }

  const proposedFile = join(ROOT, "reviews", "forgetting-proposed.json");
  const proposed = () => {
    try {
      return JSON.parse(readFileSync(proposedFile, "utf8"));
    } catch {
      return {};
    }
  };

  /**
   * Changes lines of a note's front matter (a key set to a value, or removed
   * with null), and its date of last change; the rest of the file stays to the
   * letter. In the journal, and undone by undo.mjs.
   */
  function setFront(slug, changes, what, who) {
    const abs = slugIndex().get(slug);
    if (!abs) throw new Error(`no note named ${slug}`);
    const rel = relative(ROOT, abs).replaceAll("\\", "/");
    const before = readFileSync(abs, "utf8");
    const nl = before.includes("\r\n") ? "\r\n" : "\n";
    const bom = before.charCodeAt(0) === 0xfeff ? before[0] : "";
    const t = before.slice(bom.length).replace(/\r\n/g, "\n");
    const m = /^---\n([\s\S]*?)\n---[ \t]*(?:\n[\s\S]*)?$/.exec(t);
    if (!m) throw new Error("the note has no front matter");
    let fm = m[1];
    for (const [key, value] of Object.entries({ ...changes, [K.updated]: today() })) {
      const line = new RegExp(`^${key}:.*$`, "m");
      if (value === null) fm = fm.replace(new RegExp(`^${key}:.*(\\n|$)`, "m"), "");
      else if (line.test(fm)) fm = fm.replace(line, () => `${key}: ${value}`);
      else fm = `${fm.replace(/\n+$/, "")}\n${key}: ${value}`;
    }
    fm = fm.replace(/\n+$/, "");
    const after = `---\n${fm}${t.slice(4 + m[1].length)}`;
    const written = bom + after.replace(/\n/g, nl);
    writeFileAtomic(abs, written);
    try {
      parseFiche(abs, voc);
    } catch (e) {
      writeFileAtomic(abs, before);
      throw new Error(`the note could not be changed (${e.message}): it was left as it was`);
    }
    const id = logEvent({ act: "write", who, note: slug, what });
    keepBefore(id, rel, before, written);
    return id;
  }
  const frontOf = (slug) => {
    const abs = slugIndex().get(slug);
    if (!abs) fail(`no note named ${slug}`);
    try {
      return parseFiche(abs, voc).fm;
    } catch (e) {
      return fail(`the note cannot be read (${e.message}): repair it first`);
    }
  };
  const canon = (status) => Object.keys(voc.status).find((k) => voc.status[k] === status) ?? status;

  if (command === "candidates") {
    const limit = Math.max(1, Math.min(PER_WEEK, Number(opt("--limit") ?? PER_WEEK) || PER_WEEK));
    const { rows, since } = await memoryTable();
    const was = proposed();
    const quiet = Date.now() - QUIET_DAYS * DAY;
    const list = rows
      .filter((x) => !x.exempt && x.r < THRESHOLD && !(Date.parse(was[x.slug] ?? "") > quiet))
      .sort((a, b) => a.r - b.r)
      .slice(0, limit)
      .map((x) => ({ slug: x.slug, title: x.title, type: x.type, status: canon(x.status), vividness: x.r, durability: x.s, lastUse: x.last, uses: x.uses }));
    if (args.includes("--mark") && list.length) {
      const now = new Date().toISOString();
      const kept = Object.fromEntries(Object.entries(was).filter(([, d]) => Date.parse(d) > Date.now() - 365 * DAY));
      mkdirSync(join(ROOT, "reviews"), { recursive: true });
      writeFileSync(proposedFile, `${JSON.stringify({ ...kept, ...Object.fromEntries(list.map((x) => [x.slug, now])) }, null, 2)}\n`, "utf8");
    }
    out({ ok: true, since, threshold: THRESHOLD, candidates: list, ...(rows.length ? {} : { note: "the index has no memory yet: it is computed at the next build" }) });
    return;
  }

  const slug = opt("--note");
  if (command === "state") {
    if (!slug) fail("usage: forgetting.mjs state --note <slug>");
    const { rows, since } = await memoryTable();
    const x = rows.find((r) => r.slug === slug);
    if (!x) fail(`no memory for ${slug} (no such note, or the index has not computed it yet)`);
    out({ ok: true, note: slug, since, durability: x.s, vividness: x.r, lastUse: x.last, uses: x.uses, exempt: x.exempt ?? null, kept: keptDays(frontOf(slug)[K.kept]).length });
    return;
  }

  if (command === "archive") {
    if (!slug) fail("usage: forgetting.mjs archive --note <slug>");
    personOnly();
    const fm = frontOf(slug);
    const status = canon(String(fm[K.status] ?? ""));
    if (status === "archived") return out({ ok: true, note: slug, status: "archived", unchanged: true });
    try {
      const event = setFront(slug, { [K.status]: voc.status.archived, [K.archivedFrom]: voc.status[status] ?? status, [K.archivedOn]: today() }, "archived", "person");
      out({ ok: true, note: slug, status: "archived", was: status, event });
    } catch (e) {
      fail(e.message);
    }
    return;
  }

  if (command === "keep") {
    if (!slug) fail("usage: forgetting.mjs keep --note <slug>");
    personOnly();
    const fm = frontOf(slug);
    const days = [...new Set([...keptDays(fm[K.kept]), today()])].sort();
    try {
      const event = setFront(slug, { [K.kept]: `[${days.join(", ")}]` }, "kept", "person");
      out({ ok: true, note: slug, kept: days.length, event, ...(days.length >= KEEPS_FOR_ETERNAL && !truthy(fm[K.eternal]) ? { proposeEternal: true } : {}) });
    } catch (e) {
      fail(e.message);
    }
    return;
  }

  if (command === "eternal") {
    if (!slug) fail("usage: forgetting.mjs eternal --note <slug> [--off]");
    personOnly();
    const off = args.includes("--off");
    const fm = frontOf(slug);
    if (truthy(fm[K.eternal]) !== off) return out({ ok: true, note: slug, eternal: !off, unchanged: true });
    try {
      const event = setFront(slug, { [K.eternal]: off ? null : "true" }, off ? "mortal" : "eternal", "person");
      out({ ok: true, note: slug, eternal: !off, event });
    } catch (e) {
      fail(e.message);
    }
    return;
  }

  if (command === "revive") {
    // An archived note opened again by the AI since its archive comes back to
    // what it was. The machine may do it: it gives back the person's own state.
    const { readAllReads } = await import("./lib.mjs");
    const reads = readAllReads(config()).filter((r) => r.tool === "brain_get" || r.tool === "brain_fetch");
    const index = slugIndex();
    const back = [];
    for (const [s, abs] of index) {
      let fm;
      try {
        fm = parseFiche(abs, voc).fm;
      } catch {
        continue;
      }
      if (canon(String(fm[K.status] ?? "")) !== "archived") continue;
      const on = dayOf(fm[K.archivedOn]);
      if (!on) continue; // archived by hand, before this mechanism: left alone
      const used = reads.some((r) => r.slug === s && dayOf(r.at) > on);
      if (!used) continue;
      const to = canon(String(fm[K.archivedFrom] ?? "")) === "trusted" ? "trusted" : "seed";
      if (args.includes("--apply")) {
        try {
          setFront(s, { [K.status]: voc.status[to], [K.archivedFrom]: null, [K.archivedOn]: null }, "revived", byAI ? env : "ai:forgetting");
        } catch (e) {
          back.push({ note: s, error: e.message });
          continue;
        }
      }
      back.push({ note: s, to });
    }
    out({ ok: true, applied: args.includes("--apply"), revived: back });
    return;
  }

  fail("usage: forgetting.mjs candidates [--limit n] [--mark] | state --note <slug> | archive --note <slug> | keep --note <slug> | eternal --note <slug> [--off] | revive [--apply]");
}
