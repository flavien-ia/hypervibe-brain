#!/usr/bin/env node
// build.mjs - Turns the vault into a searchable index (index/brain.sqlite).
//
// The notes are the only truth; the index is rebuilt from them in a second
// and can be deleted at any time. The one expensive part, the vectors that
// power "search by meaning", is kept in git as one small file per note under
// index/embeddings/: a clone of the brain gets its semantic search back
// without a single API call, and a vector is only recomputed when its note's
// text changed.
//
//   node scripts/build.mjs              build (only what changed: notes, catalogue, vectors)
//   node scripts/build.mjs --if-stale   do nothing if the vault has not moved
//   node scripts/build.mjs --full       write every note again, whatever the index holds
//   node scripts/build.mjs --quiet
//
// ONLY WHAT CHANGED (2026-11-21). Every note was written again each time one
// of them moved, by each program that asked a question (1.2 seconds of notes
// and 0.5 to 0.7 of catalogue on a brain of 2,300 notes, measured), and two
// programs could do it at the same moment. Now a build compares each note's
// hash with the one the index keeps and writes the notes that differ, removes
// those that left, and skips the catalogue when its files did not move. One
// program builds at a time (a lock file beside the index, with the builder's
// number and a date): a question that finds it taken answers from the index
// as it is. The lock is held while the text is written, never while the
// embeddings API is asked: the vectors have a lock of their own. A note that is not valid no longer stops the others: it is left
// out (the index keeps what it knew of it), and the build says so.

import { DatabaseSync } from "node:sqlite";
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, realpathSync, statSync, unlinkSync, writeFileSync, writeSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DB_PATH, EMB_DIR, INDEX, ROOT, config, embText, isRunner, listFiches, loadEnv, readVault, requireBrain, sha256, toPosix, validate, vocab } from "./lib.mjs";
import { embed, embeddingsAvailable } from "./embeddings.mjs";
import { computeWeights } from "./weights.mjs";
import { keptDays, truthy } from "./forgetting.mjs";
import { CATALOGUE_VEC_DIR, addressKey, catalogueFingerprint, catalogueStamp, readCatalogue, readPending, readVector, setPending, writeVector } from "./catalogue.mjs";
import { unligature } from "./pure.mjs";
import { describeFields, fieldRows } from "./fields.mjs";
import { watch as watchFolder } from "node:fs";

// THE VERSION OF WHAT THE INDEX HOLDS. An index written by another version
// (or in the other language of the format) is written again whole, once.
//   2 (2026-11-21): the full text stores œ and æ written out (pure.mjs), and
//     its rows carry the number of their note's row, to be removed one by one.
//   3 (2026-11-21): a private note's text is in the full text and has a
//     vector, like any other (see below): an index of before held them empty.
//   4 (2026-12-20): the fields of a note beyond the format's own are indexed
//     (fields.mjs, the table `field`): an index of before held none of them.
const SCHEMA_VERSION = 4;
const schemaKey = (cfg) => `${SCHEMA_VERSION}|${cfg.format}`;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS fiche (slug TEXT PRIMARY KEY, rel TEXT, type TEXT, title TEXT, domains TEXT, status TEXT,
  visibility TEXT, created TEXT, updated TEXT, source TEXT, body TEXT, hash TEXT);
CREATE TABLE IF NOT EXISTS link (src TEXT, dst TEXT);
CREATE INDEX IF NOT EXISTS link_dst ON link(dst);
CREATE INDEX IF NOT EXISTS link_src ON link(src);
CREATE VIRTUAL TABLE IF NOT EXISTS fts USING fts5(slug UNINDEXED, title, body, tokenize = 'unicode61 remove_diacritics 2');
CREATE TABLE IF NOT EXISTS vec (slug TEXT PRIMARY KEY, hash TEXT, dims INTEGER, vec BLOB);
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS facet (slug TEXT PRIMARY KEY, nature TEXT, data TEXT);
CREATE TABLE IF NOT EXISTS entry (address TEXT PRIMARY KEY, tool TEXT, title TEXT, date TEXT, url TEXT, domains TEXT, excerpt TEXT, source TEXT);
CREATE VIRTUAL TABLE IF NOT EXISTS entry_fts USING fts5(address UNINDEXED, title, excerpt, tokenize = 'unicode61 remove_diacritics 2');
CREATE TABLE IF NOT EXISTS entry_vec (address TEXT PRIMARY KEY, dims INTEGER, vec BLOB);
CREATE TABLE IF NOT EXISTS entry_vec_hash (address TEXT PRIMARY KEY, hash TEXT);
CREATE TABLE IF NOT EXISTS field (slug TEXT, key TEXT, kind TEXT, text TEXT, num REAL, many INTEGER);
CREATE INDEX IF NOT EXISTS field_slug ON field(slug);
CREATE INDEX IF NOT EXISTS field_key_text ON field(key, text);
CREATE INDEX IF NOT EXISTS field_key_num ON field(key, num);
CREATE INDEX IF NOT EXISTS fiche_type ON fiche(type, created, slug);
CREATE INDEX IF NOT EXISTS fiche_created ON fiche(created, slug);
CREATE INDEX IF NOT EXISTS fiche_status ON fiche(status, slug);
`;

export function openDb({ readonly = false } = {}) {
  if (!readonly) mkdirSync(INDEX, { recursive: true });
  if (readonly && !existsSync(DB_PATH)) return null;
  const db = new DatabaseSync(DB_PATH, { readOnly: readonly });
  db.exec("PRAGMA busy_timeout = 5000");
  if (!readonly) {
    db.exec("PRAGMA journal_mode = WAL");
    db.exec(SCHEMA);
  }
  return db;
}

const meta = (db, k) => db.prepare("SELECT v FROM meta WHERE k = ?").get(k)?.v;
const setMeta = (db, k, v) => db.prepare("INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").run(k, String(v));

/** What a vector depends on: the model, its size, and the text. Nothing else. */
const embHash = (f, cfg) => sha256(`${cfg.embeddings.model}|${cfg.embeddings.dims}|${embText(f)}`);

const toBlob = (arr) => Buffer.from(new Float32Array(arr).buffer);
const fromB64 = (b64) => Buffer.from(b64, "base64");

function readVectorFile(slug) {
  try {
    return JSON.parse(readFileSync(join(EMB_DIR, `${slug}.json`), "utf8"));
  } catch {
    return null;
  }
}

/**
 * THE VAULT AS THE DISK SHOWS IT (2026-11-21): the path, the date and the size
 * of every note, hashed. The fingerprint of before (lib.mjs: how many notes,
 * and the latest date) did not see a note renamed or moved to another folder,
 * nor an edit that kept the file's date: the index kept the old name until
 * another note moved. A note that leaves during the walk is simply not there.
 * `since`: when the question arrived (performance.now()). A look begun after
 * that saw all that was written before it: it is given back, so that questions
 * sent together walk the vault once. (Until 0.26.0 a look less than a second
 * old was given back: a note written in that second was missing, without a word.)
 */
let lastLook = { at: 0, began: 0, stamp: "" };

// THE VAULT IS WATCHED BY A PROGRAM THAT STAYS UP (2026-12-20). The look above
// reads the date of every note: 0.07 ms a note on a real computer, so 80 ms for
// a thousand notes and 600 to 900 ms for ten thousand, paid by EVERY call more
// than a second after the one before (measured, tests/perf): for a brain of ten
// thousand notes, nine tenths of what a call cost. The server of a conversation
// now asks the system to tell it when something moves in the vault's folders
// (fs.watch, one watcher a folder: a file added, removed, renamed or written
// in it), and looks again only then.
//   - A folder is watched from BEFORE it is read: what changes afterwards is
//     told, what changed before is read. A folder that appears is told by its
//     parent, and watched at the look that follows.
//   - What a watcher could miss (a disk that tells nothing: some network
//     drives; a burst the system dropped) is caught by a whole look every
//     SAFETY_MS, as before.
//   - A watcher that fails, a system that cannot watch, more folders than
//     MAX_WATCHED, or HVBRAIN_WATCH=off: the vault is looked at at every call.
//   - NEVER ON A MAC (2026-12-21). Windows and Linux keep what moved ready for
//     the program that asks; macOS tells it later, when it chooses to. A note
//     written just before a question was missing from its answer, without a
//     word (seen on GitHub's Macs). There, the vault is looked at at every call.
// A program that answers one question and leaves never watches: it looks.
const SAFETY_MS = 30_000;
const MAX_WATCHED = 2000;
/** What the bench and the tests read: how many whole looks were taken, and whether the vault is watched. */
export const looks = { walks: 0, watching: false };
const watch = { handles: new Map(), dirty: true, broken: process.env.HVBRAIN_WATCH === "off" || process.platform === "darwin" };
function watchDir(dir) {
  if (watch.broken || watch.handles.has(dir)) return;
  if (watch.handles.size >= MAX_WATCHED) return stopWatching();
  try {
    const h = watchFolder(dir, { persistent: false }, (_event, name) => {
      // (What a folder's own tools keep in it, .obsidian and the like, is not a note.)
      if (name && String(name).startsWith(".")) return;
      watch.dirty = true;
    });
    h.on("error", () => {
      // The folder left, or the system stopped telling: looked at again, and no longer watched.
      watch.dirty = true;
      try {
        h.close();
      } catch {
        // closed already
      }
      watch.handles.delete(dir);
    });
    watch.handles.set(dir, h);
  } catch {
    stopWatching();
  }
}
function stopWatching() {
  watch.broken = true;
  for (const h of watch.handles.values()) {
    try {
      h.close();
    } catch {
      // closed already
    }
  }
  watch.handles.clear();
  looks.watching = false;
}
/** Whether something moved in the vault since the last whole look (always true where it is not watched). */
export const vaultMoved = () => watch.broken || watch.dirty || !lastLook.stamp || Date.now() - lastLook.at >= SAFETY_MS;

/**
 * `watched`: the caller stays up (the server of a conversation); the vault is
 * then watched, and the look of before is given back while nothing moved.
 */
export function vaultStamp({ since = 0, watched = false } = {}) {
  if (watched && !watch.broken) {
    if (!vaultMoved()) return lastLook.stamp;
  } else if (since > 0 && lastLook.stamp && lastLook.began > since) return lastLook.stamp;
  const watching = watched && !watch.broken;
  // Lowered BEFORE the folders are read: what moves while they are read raises it again.
  if (watching) watch.dirty = false;
  looks.walks++;
  const began = performance.now();
  const lines = [];
  const seen = new Set();
  for (const abs of listFiches(watching ? { onDir: (dir) => (seen.add(dir), watchDir(dir)) } : {})) {
    try {
      const st = statSync(abs);
      lines.push(`${toPosix(relative(ROOT, abs))}|${Math.round(st.mtimeMs)}|${st.size}`);
    } catch {
      // moved or deleted during the walk: the next look sees where it went
    }
  }
  lines.sort();
  if (watching && !watch.broken) {
    // The folders that left are no longer watched.
    for (const [dir, h] of watch.handles) {
      if (seen.has(dir)) continue;
      try {
        h.close();
      } catch {
        // closed already
      }
      watch.handles.delete(dir);
    }
  }
  looks.watching = watching && !watch.broken && watch.handles.size > 0;
  lastLook = { at: Date.now(), began, stamp: `${lines.length}:${sha256(lines.join("\n")).slice(0, 24)}` };
  return lastLook.stamp;
}

/**
 * Whether the catalogue moved since the index took it. The files' dates and
 * sizes first, which open nothing; their content only when one of those moved
 * (a file written again with the same lines is then remembered as seen).
 */
let catalogueSeen = { stamp: "", print: "" };
function catalogueMoved(db) {
  const stamp = catalogueStamp();
  if (meta(db, "catalogue_stamp") === stamp) return false;
  // (Hashed once for one look of the files, by a program that stays up: an index opened
  // to be read only cannot note the look, and the files were hashed again at every call.)
  if (catalogueSeen.stamp !== stamp) catalogueSeen = { stamp, print: catalogueFingerprint() };
  if (meta(db, "catalogue") !== catalogueSeen.print) return true;
  try {
    setMeta(db, "catalogue_stamp", stamp);
  } catch {
    // an index opened to be read, or another program writing it: asked again at the next question
  }
  return false;
}

/**
 * Whether the index must be rebuilt. `text: true` asks only about the text
 * (the notes, the catalogue): the vectors still owed do not count, they are
 * computed apart (vectorsOwed).
 */
export function isStale(db, { text = false, since = 0, watched = false } = {}) {
  const moved = meta(db, "schema") !== schemaKey(config()) || meta(db, "vault") !== vaultStamp({ since, watched }) || catalogueMoved(db);
  return text ? moved : moved || readPending().length > 0 || vectorsOwed(db);
}

/** Vectors left for later by a build of the text alone (vectors: false). */
export const vectorsOwed = (db) => meta(db, "vectors_owed") === "1";

/** The notes the last build left out because they were not valid: [{ rel, msg }]. */
export function leftOut(db) {
  try {
    const list = JSON.parse(meta(db, "errors") || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

// ONE PROGRAM BUILDS AT A TIME (2026-11-21). Up to sixteen programs an hour
// (each conversation's server, the judges', the hub, the live view) saw the
// same note move and each rebuilt the index for itself, queueing behind one
// another's transactions until SQLite gave up (SQLITE_BUSY). The builder now
// holds a file beside the index, with its process number and the date. A dead
// builder does not keep it: a number no program has any more, or a date older
// than half an hour (a long build dates it again at each batch of vectors),
// and the next one takes it over.
//
// THE VECTORS HAVE A LOCK OF THEIR OWN (2026-12-20). A build with vectors used
// to hold the build's lock from its first reading to its last write: the wait
// for the embeddings API, the thousands of vector files read to repair a lost
// one. A question asked meanwhile read the index as it was, and missed the note
// written a moment before. The build's lock is now held only while the text is
// written, which is short; what is long is done under a second file,
// `vectors.lock`, which says one thing: a program is computing the vectors,
// another one need not pay for the same.
function lockAt(path) {
  let mine = false;
  const isDead = () => {
    let held;
    try {
      held = JSON.parse(readFileSync(path, "utf8"));
    } catch {
      // Being written this very instant, or cut by a crash: its age decides.
      try {
        return Date.now() - statSync(path).mtimeMs > 10_000;
      } catch {
        return false; // gone meanwhile: the next try takes it
      }
    }
    if (!Number.isInteger(held?.pid) || !(Date.now() - Date.parse(held.at) < LOCK_MAX_AGE)) return true;
    // This program's own number, while it does not hold it: a number given
    // again by the system to a new program.
    if (held.pid === process.pid) return true;
    try {
      process.kill(held.pid, 0);
      return false;
    } catch (e) {
      return e.code !== "EPERM"; // EPERM: it exists, under another account
    }
  };
  const take = () => {
    if (mine) return false;
    for (let tries = 0; tries < 2; tries++) {
      try {
        const fd = openSync(path, "wx");
        try {
          writeSync(fd, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
        } finally {
          closeSync(fd);
        }
        mine = true;
        return true;
      } catch (e) {
        // EPERM: on Windows, a file another program is deleting this instant.
        if (e.code !== "EEXIST" && e.code !== "EPERM") throw e;
        if (!isDead()) return false;
        try {
          unlinkSync(path);
        } catch {
          // taken over by another program meanwhile
        }
      }
    }
    return false;
  };
  /** Long work dates its lock again, so that its age does not hand it over while it works. */
  const keep = () => {
    if (!mine) return;
    try {
      writeFileSync(path, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
    } catch {
      // held for an instant by another program reading it: dated at the next batch
    }
  };
  const release = () => {
    mine = false;
    try {
      if (JSON.parse(readFileSync(path, "utf8")).pid === process.pid) unlinkSync(path);
    } catch {
      // already gone
    }
  };
  /** Waits its turn: two minutes at most. */
  const wait = async (ms = 120_000) => {
    const until = Date.now() + ms;
    for (;;) {
      if (take()) return true;
      if (Date.now() > until) return false;
      await new Promise((res) => setTimeout(res, 250));
    }
  };
  /** Held by another program, which is alive. */
  const elsewhere = () => !mine && existsSync(path) && !isDead();
  return { take, keep, release, wait, elsewhere };
}
const LOCK_MAX_AGE = 30 * 60_000;
const buildLock = lockAt(`${DB_PATH}.build.lock`);
const vectorsLock = lockAt(`${DB_PATH}.vectors.lock`);

/** Several writes, all or none: a reader never sees a half of them. */
function atomic(db, work) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const out = work();
    db.exec("COMMIT");
    return out;
  } catch (e) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // nothing was open any more
    }
    throw e;
  }
}

/**
 * The notes as the disk holds them, read and checked once. The look is taken
 * BEFORE the notes are read: a note written while a build runs makes the next
 * look differ, and the next build takes it.
 */
function readNotes(cfg, { watched = false } = {}) {
  const startedAt = new Date().toISOString();
  const stamp = vaultStamp({ watched });
  const { fiches: read, errors: parseErrors } = readVault();
  const { errors, warnings } = validate(read, cfg);
  return { startedAt, stamp, read, allErrors: [...parseErrors, ...errors], warnings };
}

/**
 * The day a note is dated by: an intervention's, a publication's, an event's. brain.json says
 * which field carries it (`activityDate`, one name or several, the first that holds a date wins).
 */
const dayOf = (fm, cfg) => {
  for (const k of cfg.activityDate) {
    const d = String(fm[k] ?? "").slice(0, 10);
    if (/^\d{4}/.test(d)) return d;
  }
  return "";
};

/**
 * ONE PASS OVER THE INDEX, UNDER THE BUILD'S LOCK: the text, the vectors the
 * disk already holds, the catalogue, the weights, and what the index says of
 * itself. It never asks the embeddings API: what is left for it comes back in
 * `toCompute` and `pending`.
 * `weigh`: "old" (the weights when they are more than an hour old), "always",
 * or "last" (always, unless something is left for the API: the pass that
 * follows the API then weighs).
 * `catalogueToo`: catalogue vectors were just computed, the catalogue is taken
 * again. `attempted`: what the API was just asked for, which is not owed again
 * (a build with vectors that could not reach the API owes nothing: its warning
 * says so, the evening retries).
 */
function pass(db, cfg, notes, { full = false, weigh = "old", catalogueToo = false, attempted = null, say = () => {} } = {}) {
  const { startedAt, stamp, read, allErrors } = notes;
  const warnings = [...notes.warnings];
  // A NOTE THAT IS NOT VALID IS LEFT OUT, THE OTHERS ARE INDEXED (2026-11-21).
  // One note written in the wrong folder or without a domain used to stop the
  // whole build: no new note could be found until someone repaired it (seen
  // twice in a real hub's log). What the index knew of such a note stays, a
  // version late; a note it never knew is simply not in it yet.
  const badRels = new Set(allErrors.map((e) => e.rel));
  const fiches = read.filter((f) => !badRels.has(f.rel));
  const validSlugs = new Set(fiches.map((f) => f.slug));
  const badSlugs = new Set([...badRels].map((rel) => basename(String(rel), ".md")).filter((s) => !validSlugs.has(s)));
  if (allErrors.length) {
    say(`\n${allErrors.length} error(s): what follows is left out of the index (the other notes are indexed):`);
    for (const e of allErrors) say(`  ${e.rel}: ${e.msg}`);
  }

  // THE NOTES, THEIR LINKS AND THE FULL TEXT: only what changed. A note whose
  // hash and place are those the index keeps is not touched.
  const fullMode = full || meta(db, "schema") !== schemaKey(cfg);
  // EVERY NOTE IS SEARCHED, PRIVATE ONES TOO (2026-11-21, the person's
  // decision): the brain is there to be read by their AI, and a private
  // note found by its title alone, without a vector, was a note the AI could
  // not use. `visibility` now says only what may leave this computer (the
  // cloud copy, a brain served to others), which is decided where it leaves.
  const wanted = new Map(fiches.map((f) => [f.slug, f]));
  const text = { written: 0, removed: 0, kept: 0 };
  let vecMoved = false;
  atomic(db, () => {
    const known = new Map(db.prepare("SELECT rowid AS id, slug, rel, hash FROM fiche").all().map((r) => [r.slug, r]));
    // The facets (nature, data) in their own table: an index built before
    // them keeps working, the table is simply added.
    const insX = db.prepare("INSERT INTO facet (slug, nature, data) VALUES (?, ?, ?)");
    const insF = db.prepare("INSERT INTO fiche (slug, rel, type, title, domains, status, visibility, created, updated, source, body, hash) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)");
    const insL = db.prepare("INSERT INTO link (src, dst) VALUES (?, ?)");
    // The full text's row carries the number of the note's row: its slug is
    // not indexed there, and removing by slug would read the whole table.
    const insT = db.prepare("INSERT INTO fts (rowid, slug, title, body) VALUES (?, ?, ?, ?)");
    const delT = db.prepare("DELETE FROM fts WHERE rowid = ?");
    const delF = db.prepare("DELETE FROM fiche WHERE slug = ?");
    const delL = db.prepare("DELETE FROM link WHERE src = ?");
    const delX = db.prepare("DELETE FROM facet WHERE slug = ?");
    // The fields beyond the format's own (fields.mjs): one row a value.
    const insD = db.prepare("INSERT INTO field (slug, key, kind, text, num, many) VALUES (?, ?, ?, ?, ?, ?)");
    const delD = db.prepare("DELETE FROM field WHERE slug = ?");
    const voc = vocab(cfg);
    const delV = db.prepare("DELETE FROM vec WHERE slug = ?");
    // An index of another version numbered its full text otherwise: emptied whole.
    if (fullMode) db.exec("DELETE FROM fts; DELETE FROM field;");
    const drop = (old) => {
      if (!fullMode) delT.run(old.id);
      delF.run(old.slug);
      delL.run(old.slug);
      delX.run(old.slug);
      if (!fullMode) delD.run(old.slug);
    };
    for (const f of fiches) {
      const old = known.get(f.slug);
      if (old && !fullMode && old.hash === f.hash && old.rel === f.rel) {
        text.kept++;
        continue;
      }
      if (old) drop(old);
      const domains = Array.isArray(f.fm.domains) ? f.fm.domains : [f.fm.domains];
      const { lastInsertRowid } = insF.run(f.slug, f.rel, f.fm.type, f.fm.title, JSON.stringify(domains), f.fm.status, f.fm.visibility,
        String(f.fm.created), String(f.fm.updated), String(f.fm.source ?? ""), f.body, f.hash);
      for (const l of f.links) insL.run(f.slug, l);
      const data = Array.isArray(f.fm.data) ? f.fm.data : f.fm.data ? [f.fm.data] : [];
      if (f.fm.nature || data.length) insX.run(f.slug, f.fm.nature ? String(f.fm.nature) : null, JSON.stringify(data.map(String)));
      insT.run(lastInsertRowid, f.slug, unligature(f.fm.title), unligature(f.body));
      for (const d of fieldRows(f.fm, voc)) insD.run(f.slug, d.key, d.kind, d.text, d.num, d.many);
      text.written++;
    }
    const again = db.prepare("SELECT rowid AS id, slug, title, body FROM fiche WHERE slug = ?");
    for (const old of known.values()) {
      if (validSlugs.has(old.slug)) continue;
      if (badSlugs.has(old.slug)) {
        // Not valid any more: what the index knew of it stays as it was.
        if (fullMode) {
          const r = again.get(old.slug);
          insT.run(r.id, r.slug, unligature(r.title), unligature(r.body));
        }
        continue;
      }
      drop(old);
      text.removed++;
    }
    // Notes gone: their vector leaves WITH them, in the
    // same transaction. Removed later, after the wait for the API, it left
    // a vector without its note, on which a search by meaning read at that
    // moment broke (2026-11-21).
    for (const r of db.prepare("SELECT slug FROM vec").all()) {
      if (wanted.has(r.slug) || badSlugs.has(r.slug)) continue;
      delV.run(r.slug);
      vecMoved = true;
    }
  });

  // The vectors: the index first, then the file in git. The API comes after
  // this pass, outside the build's lock (vectorWork).
  const vectors = { reused: 0, fromGit: 0 };
  const known = new Map(db.prepare("SELECT slug, hash FROM vec").all().map((r) => [r.slug, r.hash]));
  const toCompute = [];
  const have = [];
  const fromGit = [];
  for (const [slug, f] of wanted) {
    const h = embHash(f, cfg);
    // Reading 1,700 small files costs seconds on Windows: a vector already in
    // the index needs its file only to repair a lost one, which a build with
    // vectors does afterwards, outside the build's lock.
    if (known.get(slug) === h) {
      have.push({ slug, h });
      vectors.reused++;
      continue;
    }
    // Same text, vector already paid for: the file in git wins.
    const file = readVectorFile(slug);
    if (file?.hash === h && file.vec) fromGit.push({ slug, h, file });
    else toCompute.push({ slug, f, h });
  }
  if (fromGit.length) {
    const upsert = db.prepare("INSERT INTO vec (slug, hash, dims, vec) VALUES (?,?,?,?) ON CONFLICT(slug) DO UPDATE SET hash = excluded.hash, dims = excluded.dims, vec = excluded.vec");
    atomic(db, () => {
      for (const x of fromGit) upsert.run(x.slug, x.h, x.file.dims, fromB64(x.file.vec));
    });
    vectors.fromGit = fromGit.length;
    vecMoved = true;
  }

  // THE CATALOGUE (catalogue.mjs): its entries and their vectors, rebuilt
  // whole when the catalogue moved. The vectors waiting for their full text
  // (`pending`) are asked of the API after this pass.
  // THE CATALOGUE IS SKIPPED WHEN IT DID NOT MOVE (2026-11-21): its entries
  // and their 15 MB of vectors were written again at every note edited.
  const cat = { entries: 0, vectors: 0, computed: 0, skipped: false };
  const pending = readPending();
  const catPrint = catalogueFingerprint();
  const catStamp = catalogueStamp();
  const catMoved = fullMode || meta(db, "catalogue") !== catPrint || catalogueToo;
  let entries = null;
  if (!catMoved) {
    cat.skipped = true;
    cat.entries = db.prepare("SELECT COUNT(*) n FROM entry").get().n;
    cat.vectors = db.prepare("SELECT COUNT(*) n FROM entry_vec").get().n;
  } else {
    entries = readCatalogue();
    // THE CATALOGUE'S VECTORS ALREADY IN THE INDEX are kept when their entry
    // did not change: only a new or changed entry has its file read. Reading
    // the 7,300 files every time took 20 seconds, at every edit of a note.
    const kept = new Map();
    try {
      for (const r of db.prepare("SELECT v.address, v.dims, v.vec, h.hash FROM entry_vec v JOIN entry_vec_hash h ON h.address = v.address").all()) kept.set(r.address, r);
    } catch {
      // an index built before: every file is read once
    }
    // The files are read before the transaction opens, to keep it short.
    const vecs = new Map();
    for (const e of entries) {
      const old = kept.get(e.address);
      if (old && old.hash === e.hash) vecs.set(e.address, { dims: old.dims, vec: old.vec });
      else {
        const v = readVector(e.address);
        if (v && v.hash === e.hash && v.vec) vecs.set(e.address, { dims: v.dims, vec: fromB64(v.vec) });
      }
    }
    atomic(db, () => {
      db.exec("DELETE FROM entry; DELETE FROM entry_fts; DELETE FROM entry_vec; DELETE FROM entry_vec_hash;");
      const insEH = db.prepare("INSERT OR REPLACE INTO entry_vec_hash (address, hash) VALUES (?, ?)");
      const insE = db.prepare("INSERT OR REPLACE INTO entry (address, tool, title, date, url, domains, excerpt, source) VALUES (?,?,?,?,?,?,?,?)");
      const insEF = db.prepare("INSERT INTO entry_fts (address, title, excerpt) VALUES (?, ?, ?)");
      const insEV = db.prepare("INSERT OR REPLACE INTO entry_vec (address, dims, vec) VALUES (?, ?, ?)");
      for (const e of entries) {
        insE.run(e.address, e.tool ?? "", e.title ?? "", e.date ?? "", e.url ?? "", JSON.stringify(e.domains ?? []), e.excerpt ?? "", e.source ?? "");
        insEF.run(e.address, unligature(e.title ?? ""), unligature(e.excerpt ?? ""));
        const v = vecs.get(e.address);
        if (!v) continue;
        insEV.run(e.address, v.dims, v.vec);
        insEH.run(e.address, e.hash);
        cat.vectors++;
      }
    });
    cat.entries = entries.length;
  }

  // What is left for the API, and owed: what no build has asked it for yet.
  const key = embeddingsAvailable();
  const forApi = key && (toCompute.length > 0 || pending.length > 0);
  const owed = key && (toCompute.some((x) => !attempted?.has(`${x.slug}|${x.h}`)) || pending.some((p) => !attempted?.has(`${p.address}|${p.hash}`)));

  // How much each note counts (weights.mjs): connections, criticality, recent
  // use. Computed by every build with vectors (the evening's, the hub's, the
  // one that follows a question) and, for a build of the text alone, when the
  // weights are more than an hour old: they read every journal and every
  // vector, which a question does not have to wait for each time.
  const changed = text.written > 0 || text.removed > 0 || vecMoved || !cat.skipped;
  const weighedAt = Date.parse(meta(db, "weights_at") ?? "") || 0;
  let weighed = false;
  if (weigh === "always" || (weigh === "last" && !forApi) || fullMode || Date.now() - weighedAt > 3600_000) {
    try {
      // The dated notes (an intervention, a publication) date the activity around a note.
      const dates = new Map(fiches.map((f) => [f.slug, dayOf(f.fm, cfg)]).filter(([, d]) => d));
      // What the person said of a note's memory, in its front matter (forgetting.mjs):
      // eternal, and the days they kept it. Read in both languages of the format.
      const marks = new Map(fiches.map((f) => [f.slug, { eternal: truthy(f.fm.eternal ?? f.fm.eternelle), kept: keptDays(f.fm.kept ?? f.fm.gardee) }]).filter(([, m]) => m.eternal || m.kept.length));
      computeWeights(db, cfg, { dates, marks });
      weighed = true;
    } catch (e) {
      warnings.push({ rel: "index", msg: `weights not computed (${String(e.message).slice(0, 160)})` });
    }
  }
  // What the fields of each type are, worked out once here (fields.mjs): the AI is told at the
  // start of a conversation, without a question to the whole table.
  const fieldsMoved = text.written > 0 || text.removed > 0 || fullMode || meta(db, "fields") === undefined;
  const fieldsNow = fieldsMoved ? JSON.stringify(describeFields(db)) : null;
  atomic(db, () => {
    setMeta(db, "schema", schemaKey(cfg));
    setMeta(db, "vault", stamp);
    setMeta(db, "catalogue", catPrint);
    setMeta(db, "catalogue_stamp", catStamp);
    setMeta(db, "errors", JSON.stringify(allErrors.slice(0, 50).map((e) => ({ rel: e.rel, msg: String(e.msg).slice(0, 300) }))));
    // `built`: the moment the notes were read. A note changed since then is
    // ahead of the index (engine.mjs, getNow).
    setMeta(db, "built", startedAt);
    setMeta(db, "vectors_owed", owed ? "1" : "0");
    // What a program that stays up keeps in memory (the vectors, the
    // weights) is read again only when ITS part of the index moved.
    const rev = `${new Date().toISOString()}.${process.pid}`;
    if (vecMoved || meta(db, "rev_vec") === undefined) setMeta(db, "rev_vec", rev);
    if (!cat.skipped || meta(db, "rev_cat") === undefined) setMeta(db, "rev_cat", rev);
    if (fieldsNow !== null) {
      setMeta(db, "fields", fieldsNow);
      setMeta(db, "rev_field", rev);
    }
    // What a program that stays up keeps of the notes themselves (which are archived, which are
    // in a folder kept out of search): read again when a note was written or removed.
    if (text.written > 0 || text.removed > 0 || fullMode || meta(db, "rev_note") === undefined) setMeta(db, "rev_note", rev);
    if (weighed) {
      setMeta(db, "rev_weight", rev);
      setMeta(db, "weights_at", startedAt);
    }
  });
  return { allErrors, warnings, fiches, wanted, badSlugs, text, vectors, have, toCompute, pending, cat, entries, owed, forApi, changed };
}

/**
 * WHAT IS LONG, OUTSIDE THE BUILD'S LOCK (2026-12-20): the vector files in git
 * repaired, the embeddings API asked for the notes and for the catalogue, the
 * files of notes gone removed. The index is written in short transactions, one
 * a batch, while other programs go on writing its text: a vector is kept only
 * if its note is still there (a vector without its note broke a search by
 * meaning, 2026-11-21), and it carries the hash of the text it was computed
 * from, so that a note changed meanwhile is simply computed again.
 */
async function vectorWork(db, cfg, p) {
  const out = { computed: 0, removed: 0, catComputed: 0, attempted: new Set(), warnings: [] };
  // The vector files in git are the runner's: another computer reads them as a
  // cache, keeps what it computes in its own index, and never writes them.
  const writeGit = isRunner(cfg);
  if (writeGit) mkdirSync(EMB_DIR, { recursive: true });
  // A vector's file that cannot be written (held by an antivirus for an
  // instant) is a warning, never the end of the build: the next one writes it.
  let unwritten = 0;
  const writeFile = (slug, h, dims, blob) => {
    try {
      writeFileSync(join(EMB_DIR, `${slug}.json`), `${JSON.stringify({ hash: h, model: cfg.embeddings.model, dims, vec: Buffer.from(blob).toString("base64") })}\n`);
    } catch {
      unwritten++;
    }
  };
  // In the index already. Its file in git, if lost, is written back from it.
  if (writeGit) {
    const row = db.prepare("SELECT hash, dims, vec FROM vec WHERE slug = ?");
    let n = 0;
    for (const { slug, h } of p.have) {
      if (readVectorFile(slug)?.hash !== h) {
        const r = row.get(slug);
        if (r?.hash === h) writeFile(slug, h, r.dims, r.vec);
      }
      if (++n % 500 === 0) vectorsLock.keep();
    }
  }
  const key = embeddingsAvailable();
  if (p.toCompute.length && key) {
    for (const x of p.toCompute) out.attempted.add(`${x.slug}|${x.h}`);
    const upsert = db.prepare(
      "INSERT INTO vec (slug, hash, dims, vec) SELECT ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM fiche WHERE slug = ?) " +
        "ON CONFLICT(slug) DO UPDATE SET hash = excluded.hash, dims = excluded.dims, vec = excluded.vec",
    );
    // Each batch is kept as it comes back: a batch refused later no longer
    // throws away the vectors already paid for in this call.
    let done = 0;
    try {
      await embed(p.toCompute.map((x) => embText(x.f)), cfg, {
        onBatch: (start, batch) => {
          atomic(db, () => {
            batch.forEach((v, j) => upsert.run(p.toCompute[start + j].slug, p.toCompute[start + j].h, cfg.embeddings.dims, toBlob(v), p.toCompute[start + j].slug));
            // A program that stays up reads the vectors again from here on.
            setMeta(db, "rev_vec", `${new Date().toISOString()}.${process.pid}`);
          });
          if (writeGit) batch.forEach((v, j) => writeFile(p.toCompute[start + j].slug, p.toCompute[start + j].h, cfg.embeddings.dims, toBlob(v)));
          done = start + batch.length;
          vectorsLock.keep();
        },
      });
    } catch (e) {
      out.warnings.push({ rel: "index", msg: `vectors not computed (${String(e.message).slice(0, 160)}): search by meaning will miss ${p.toCompute.length - done} note(s) until the next build` });
    }
    out.computed = done;
  }
  // Notes gone: their vector's file in git goes too. (A note the index took
  // since this build read the vault keeps its file.)
  if (writeGit && existsSync(EMB_DIR)) {
    const there = db.prepare("SELECT 1 AS x FROM fiche WHERE slug = ?");
    for (const name of readdirSync(EMB_DIR)) {
      const slug = name.slice(0, -5);
      if (!name.endsWith(".json") || p.wanted.has(slug) || p.badSlugs.has(slug) || there.get(slug)) continue;
      try {
        unlinkSync(join(EMB_DIR, name));
        out.removed++;
      } catch {
        unwritten++;
      }
    }
  }
  if (unwritten) out.warnings.push({ rel: "index", msg: `${unwritten} vector file(s) could not be written or removed (in use by another program): the next build does it` });

  // The catalogue's vectors waiting for their full text, which leaves the
  // computer as soon as they are paid for.
  if (p.pending.length && key) {
    for (const x of p.pending) out.attempted.add(`${x.address}|${x.hash}`);
    const done = new Set();
    try {
      await embed(p.pending.map((x) => x.text), cfg, {
        onBatch: (start, batch) => {
          batch.forEach((v, j) => {
            const x = p.pending[start + j];
            writeVector(x.address, x.hash, cfg, v);
            done.add(`${x.address}|${x.hash}`);
          });
          vectorsLock.keep();
        },
      });
    } catch (e) {
      out.warnings.push({ rel: "catalogue", msg: `catalogue vectors not computed (${String(e.message).slice(0, 160)}): they will be at the next build` });
    }
    out.catComputed = done.size;
    // What is still waiting stays: the texts no batch brought back, and those
    // a source added while the API was answering.
    if (done.size) setPending(readPending().filter((x) => !done.has(`${x.address}|${x.hash}`)));
  }
  return out;
}

/**
 * THE VECTORS OF ENTRIES THAT LEFT THE CATALOGUE were never removed from git
 * (7,739 files for 7,542 entries on a real brain, 2026-11-21). Only the runner
 * removes them, in a build with vectors, and never more than a tenth of the
 * files at once: a catalogue read wrongly for an instant must not cost the
 * vectors already paid for.
 */
function dropCatalogueOrphans(entries) {
  let removed = 0;
  if (!entries?.length || !existsSync(CATALOGUE_VEC_DIR)) return removed;
  const wantedKeys = new Set(entries.map((e) => `${addressKey(e.address)}.json`));
  const files = readdirSync(CATALOGUE_VEC_DIR).filter((n) => n.endsWith(".json"));
  const orphans = files.filter((n) => !wantedKeys.has(n));
  if (orphans.length && orphans.length <= Math.max(20, Math.floor(files.length / 10))) {
    for (const n of orphans) {
      try {
        unlinkSync(join(CATALOGUE_VEC_DIR, n));
        removed++;
      } catch {
        // in use: the next build removes it
      }
    }
  }
  return removed;
}

/**
 * @returns {Promise<{ok: boolean, errors: object[], warnings: object[], fiches?: number, vectors?: object, skipped?: boolean, busy?: boolean, computing?: boolean, owed?: boolean}>}
 */
// `vectors: false` rebuilds the text only: what a question waits for. The
// vectors owed (notes whose text changed, catalogue entries waiting) are
// noted in the index and computed by the next build with vectors, which the
// one that answered starts right after, in a program of its own (engine.mjs,
// refreshVectors). Without it, a question asked after an edit waited for the
// embeddings API: 25 seconds measured on 2026-11-05.
// A build with vectors writes the text first, under the build's lock, lets it
// go, does what is long under the vectors' lock (vectorWork), then takes the
// build's lock again for a last pass over what that changed.
// `full`: every note is written again, whatever the index holds.
// `since`: see vaultStamp.
// `ok: false` with `errors`: notes that are not valid were left out, the
// others are indexed. `busy`: another program is building, nothing was done.
// `computing`: the text is up to date, another program is computing the vectors.
export async function buildIndex({ quiet = false, ifStale = false, vectors: withVectors = true, full = false, since = 0, watched = false } = {}) {
  const say = quiet ? () => {} : (l) => console.log(l);
  loadEnv();
  const cfg = config();
  const db = openDb();
  let locked = false;
  let computing = false;
  try {
    if (ifStale) {
      const moved = isStale(db, { text: true, since, watched });
      const more = withVectors && (readPending().length > 0 || vectorsOwed(db));
      if (!moved && !more) {
        // Nothing moved since a build that left notes out: they are still out,
        // and nothing is read again to say so (2026-11-21: one invalid note had
        // every question read and check the whole vault again, a second each).
        const errors = leftOut(db);
        return { ok: !errors.length, skipped: true, errors, warnings: [], owed: vectorsOwed(db) };
      }
      // The text is where it should be and another program is computing the
      // vectors: left to it, without reading the vault for nothing.
      if (!moved && vectorsLock.elsewhere()) {
        const errors = leftOut(db);
        return { ok: !errors.length, skipped: true, computing: true, errors, warnings: [], owed: true };
      }
    }
    // A question never waits for another program's build: it reads the index
    // as it is. A build asked for by name waits its turn.
    locked = ifStale ? buildLock.take() : await buildLock.wait();
    if (!locked) {
      say("\n  another program is building the index: left to it");
      return { ok: true, skipped: true, busy: true, errors: [], warnings: [], owed: false };
    }
    let notes = readNotes(cfg, { watched });
    const first = pass(db, cfg, notes, { full, weigh: withVectors ? "last" : "old", say });
    // The vectors' lock is taken BEFORE the build's is let go: while a build
    // with vectors runs, one of the two files is always there.
    if (withVectors) computing = vectorsLock.take();
    buildLock.release();
    locked = false;
    let last = first;
    let work = { computed: 0, removed: 0, catComputed: 0, attempted: new Set(), warnings: [] };
    let catRemoved = 0;
    let waited = null;
    if (withVectors) {
      if (!computing) {
        say("\n  another program is computing the vectors: left to it");
        return { ok: !first.allErrors.length, computing: true, errors: first.allErrors, warnings: first.warnings, fiches: first.fiches.length, owed: first.owed, text: first.text, changed: first.changed };
      }
      work = await vectorWork(db, cfg, first);
      // A last pass when the API was asked: what it brought is weighed, the
      // catalogue takes its new vectors, and what a failed call left is not
      // owed again. It reads the vault again only if something moved meanwhile.
      if (work.attempted.size) {
        locked = await buildLock.wait();
        if (locked) {
          if (vaultStamp({ watched }) !== notes.stamp) notes = readNotes(cfg, { watched });
          last = pass(db, cfg, notes, { weigh: "always", catalogueToo: work.catComputed > 0, attempted: work.attempted });
          buildLock.release();
          locked = false;
        } else waited = { rel: "index", msg: "the vectors are computed, but the index was held by another program for two minutes: the weights and the catalogue take them at the next build" };
      }
      if (isRunner(cfg)) catRemoved = dropCatalogueOrphans(last.entries ?? first.entries);
    }
    const vectors = { reused: first.vectors.reused, fromGit: first.vectors.fromGit, computed: work.computed, missing: first.toCompute.length - work.computed, removed: work.removed };
    const cat = { ...last.cat, computed: work.catComputed, ...(catRemoved ? { removed: catRemoved } : {}) };
    const warnings = [...last.warnings, ...work.warnings, ...(waited ? [waited] : [])];
    const text = last === first ? first.text : { written: first.text.written + last.text.written, removed: first.text.removed + last.text.removed, kept: last.text.kept };
    say(`\n  ${last.fiches.length} note(s) indexed, ${db.prepare("SELECT COUNT(*) n FROM link").get().n} link(s)`);
    if (cat.entries) say(`  catalogue: ${cat.entries} entr${cat.entries > 1 ? "ies" : "y"}, ${cat.vectors} with a vector${cat.computed ? ` (${cat.computed} computed)` : ""}`);
    say(`  vectors: ${vectors.reused + vectors.fromGit + vectors.computed} ready (${vectors.fromGit} taken from git, ${vectors.computed} computed)` +
      (vectors.missing ? `, ${vectors.missing} missing${embeddingsAvailable() ? "" : " (no embeddings key: search by meaning is off)"}` : ""));
    if (warnings.length) {
      say(`  ${warnings.length} warning(s):`);
      for (const w of warnings.slice(0, 15)) say(`    ${w.rel}: ${w.msg}`);
      if (warnings.length > 15) say(`    ... and ${warnings.length - 15} more (pnpm lint)`);
    }
    return { ok: !last.allErrors.length, errors: last.allErrors, warnings, fiches: last.fiches.length, vectors, catalogue: cat, owed: last.owed, text, changed: first.changed || last.changed || work.computed > 0 || work.catComputed > 0 };
  } finally {
    if (locked) buildLock.release();
    if (computing) vectorsLock.release();
    db.close();
  }
}

// Compared on real paths: through a symlinked folder (a linked ~/.claude,
// /tmp and /var on macOS) the two spellings differ and the build did nothing.
const real = (p) => {
  try {
    return realpathSync(p);
  } catch {
    return resolve(p);
  }
};
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) {
  requireBrain();
  const args = process.argv.slice(2);
  const r = await buildIndex({ quiet: args.includes("--quiet"), ifStale: args.includes("--if-stale"), full: args.includes("--full") });
  process.exitCode = r.ok ? 0 : 1;
}
