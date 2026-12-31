#!/usr/bin/env node
// at-start.mjs - What the AI has at hand, said at the start of a conversation
// (hook-at-start.mjs): the services plugged into it and what each allows, the
// notes that say how a tool is used, and the lessons and decisions of the
// project whose folder is open.
//
// WHY (2026-12-31). Before the brain, an AI's memory began with a page loaded
// whole in every conversation: a line per tool, per trap, per habit. The brain
// closed that memory and gave a glance in its place (summary.mjs): the domains,
// the projects, how many lessons there are, not one title of a lesson. So the
// AI no longer knew that a tool had its how-to, and searched for what it was
// never told existed. The suggestions made at each message (suggest.mjs) help,
// but they follow the words of the message: nobody writes "remember that you
// have a mailbox".
//
// SHORT ON PURPOSE: every conversation pays for it. Titles and slugs, never a
// text; each part has its share, and the whole stays under CAP characters
// (some 1,800 tokens). What does not fit is counted, with how to find it.
//
// WHAT IT NEVER SAYS AS THE PERSON'S: a lesson a background reader drew from
// what it read is not a rule of theirs until they validate it
// (suggest.mjs, ruleOfThePerson): it is left out.
//
//   node scripts/at-start.mjs show [--cwd <folder>]        what a conversation opened there is told
//   node scripts/at-start.mjs pin <slug>...                always say these notes (how a tool is used, an access)
//   node scripts/at-start.mjs unpin <slug>...
//   node scripts/at-start.mjs connectors                   the services plugged in, and which have no description
//   node scripts/at-start.mjs describe <name> --what "<what it allows>"
//
// In brain.json, `atStart`: false says nothing; { "notes": [slugs] } holds the
// pinned notes (docs/reglages.md). What a service allows is kept in
// executive/connectors-uses.json: words, never a key (secret-scan.mjs).

import { readFileSync, realpathSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HOME, PLUGIN_ROOT, ROOT, config, isFrench, readJsonFile, requireBrain, slugify, writeFileAtomic, writeJsonAtomic } from "./lib.mjs";
import { connectorsHere } from "./platform-lists.mjs";
import { natureOf } from "./pure.mjs";
import { sayFindings, scanSecrets } from "./secret-scan.mjs";
import { ruleOfThePerson } from "./suggest.mjs";

/** Characters, for the whole text and for each part of it. */
export const CAP = 6400;
const SHARE = { connectors: 2200, tools: 1700, folder: 2100 };
const TITLE = 120;
const PINS = 20;

const fwd = (p) => String(p).replaceAll("\\", "/");
/** A text in one line, short, with nothing that would open a block of its own. */
const line = (s, max) => {
  const t = String(s ?? "").replace(/[\s<>]+/g, " ").trim();
  return t.length > max ? `${t.slice(0, t.lastIndexOf(" ", max) > max / 2 ? t.lastIndexOf(" ", max) : max)}...` : t;
};

// ---------------------------------------------------------------- the services

const USES = () => join(ROOT, "executive", "connectors-uses.json");
/** What the brain knows of each service: { "<name>": { what, at } }. */
export function connectorUses() {
  const j = readJsonFile(USES(), null).value;
  return j && typeof j.uses === "object" && j.uses ? j.uses : {};
}
/** The services plugged into this AI on this computer, each with what it allows when the brain knows it. */
export function connectorsAtHand() {
  const here = connectorsHere();
  const uses = connectorUses();
  const known = new Map(Object.entries(uses).map(([n, u]) => [n.toLowerCase(), u]));
  const seen = new Set();
  const out = [];
  for (const name of [...here.servers.map((s) => s.name), ...here.account]) {
    const k = String(name).toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    const what = known.get(k)?.what;
    out.push({ name: String(name), what: typeof what === "string" && what.trim() ? what.trim() : null });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
/** Writes what a service allows. Refused when the text seems to hold a secret, or for a service that is not plugged in here. */
export function describeConnector(name, what) {
  const given = String(what ?? "").replace(/\s+/g, " ").trim();
  if (!given) return { ok: false, error: 'say what it allows: --what "<...>"' };
  const it = connectorsAtHand().find((c) => c.name.toLowerCase() === String(name ?? "").trim().toLowerCase());
  if (!it) return { ok: false, error: `no service named "${String(name ?? "").slice(0, 80)}" is plugged in on this computer`, names: connectorsAtHand().map((c) => c.name) };
  const found = scanSecrets(given);
  if (found.length) return { ok: false, error: `the description seems to hold a secret (${sayFindings(found)}): never a value, only what the service allows` };
  const file = USES();
  const kept = readJsonFile(file, null);
  if (kept.unreadable) return { ok: false, error: `${fwd(file)} cannot be read: left as it is` };
  const uses = { ...connectorUses(), [it.name]: { what: given.slice(0, 300), at: new Date().toISOString().slice(0, 10) } };
  writeJsonAtomic(file, { what: "What each service plugged into the AI allows, in words, never a key (at-start.mjs)", uses: Object.fromEntries(Object.entries(uses).sort(([a], [b]) => a.localeCompare(b))) });
  return { ok: true, name: it.name, what: uses[it.name].what };
}

// ------------------------------------------------------------------- the notes

/** The notes the person wants said at every start (brain.json, atStart.notes). */
export const pinned = (cfg) => (Array.isArray(cfg?.atStart?.notes) ? cfg.atStart.notes.map(String).slice(0, PINS) : []);

const NOTE = "SELECT f.slug, f.title, f.body, f.type, f.status, f.source, f.updated, x.nature FROM fiche f LEFT JOIN facet x ON x.slug = f.slug";
const kindOf = (r) => (r.nature ? natureOf(r.nature) : null);
const mayBeSaid = (r) => r.status !== "archived" && ruleOfThePerson(r);
const words = (s) => ` ${slugify(s, Infinity).replaceAll("-", " ")} `;

/**
 * The project notes of an open folder: the note that writes its path, or that
 * bears its name; the folder itself first, then the ones above it, up to the
 * person's own folder. A folder many projects name (the one that holds them
 * all) is nobody's.
 */
export function projectsOf(db, cwd, cfg = config()) {
  const type = Object.keys(cfg.types ?? {}).find((t) => /^proj/.test(t));
  if (!type || !cwd) return [];
  const rows = db.prepare(`${NOTE} WHERE f.type = ? AND f.status != 'archived'`).all(type);
  const low = (p) => fwd(p).replace(/\/+$/, "").toLowerCase();
  const home = low(HOME);
  let at = resolve(String(cwd));
  for (let i = 0; i < 6; i++) {
    const path = low(at);
    if (path === home || home.startsWith(`${path}/`) || dirname(at) === at) break;
    // Its name with the one of the folder above first ("acme/site" is "Acme site"), then its own.
    const name = slugify(basename(at), Infinity);
    const named = (n) => rows.filter((r) => n && (r.slug === n || slugify(r.title, Infinity) === n));
    const longer = named(slugify(`${basename(dirname(at))} ${basename(at)}`, Infinity));
    const byName = longer.length ? longer : named(name);
    const short = path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : null;
    const says = (body) => {
      const b = fwd(body ?? "").toLowerCase();
      return [path, short].filter(Boolean).some((p) => {
        for (let j = b.indexOf(p); j >= 0; j = b.indexOf(p, j + 1)) if (!/[\w/.-]/.test(b[j + p.length] ?? " ") || /^[/.]?(\s|$|[)`"',;])/.test(b.slice(j + p.length))) return true;
        return false;
      });
    };
    const byPath = rows.filter((r) => !byName.includes(r) && says(r.body));
    const found = [...byName, ...(byPath.length <= 3 ? byPath : [])];
    if (found.length) return found.slice(0, 3);
    at = dirname(at);
  }
  return [];
}

/** The most useful first: how much the note counts in the brain, then the latest. */
const ranked = (rows, weights) => rows.sort((a, b) => (weights?.get(b.slug) ?? 0) - (weights?.get(a.slug) ?? 0) || String(b.updated).localeCompare(String(a.updated)));

/** The lessons and decisions linked, either way, to these projects. */
function lessonsOf(db, projects, weights) {
  const got = new Map();
  const near = db.prepare(`${NOTE} WHERE f.slug IN (SELECT src FROM link WHERE dst = ?1 UNION SELECT dst FROM link WHERE src = ?1)`);
  for (const p of projects) for (const r of near.all(p.slug)) if (["lesson", "decision"].includes(kindOf(r)) && mayBeSaid(r)) got.set(r.slug, r);
  const all = ranked([...got.values()], weights);
  return { lessons: all.filter((r) => kindOf(r) === "lesson"), decisions: all.filter((r) => kindOf(r) === "decision") };
}

/** The lessons whose title names a tool the AI has: a service plugged in, or a key of the vault. */
function howTos(db, tools, weights) {
  const names = [...new Set(tools.map((t) => words(t)).filter((w) => w.trim().length >= 4))];
  if (!names.length) return [];
  const rows = db.prepare(`${NOTE} WHERE x.nature IS NOT NULL AND f.status != 'archived'`).all();
  return ranked(rows.filter((r) => kindOf(r) === "lesson" && mayBeSaid(r) && names.some((n) => words(r.title).includes(n))), weights);
}

// -------------------------------------------------------------------- the text

const T = {
  fr: {
    head: "CE QUE TU AS SOUS LA MAIN (dit par le second brain au début de la conversation ; une fiche s'ouvre avec brain_get et son [slug]) :",
    connectors: "Services connus de toi sur cet ordinateur (certains ont pu être débranchés : regarde tes outils avant de dire que tu y as accès, ou non) :",
    undescribed: (names, more, cmd) => `Sans description : ${names}${more ? ` et ${more} autre(s)` : ""}. Quand tu te sers de l'un d'eux, note ce qu'il permet, sans rien demander : ${cmd} describe "<nom>" --what "<ce qu'il permet, en une phrase>"`,
    tools: "Modes d'emploi et pièges des outils, à ouvrir avant de s'en servir :",
    folder: (names) => `Le dossier ouvert est celui de ${names}. Ses leçons, à ouvrir avant d'y travailler :`,
    decisions: "Ses décisions :",
    more: (n) => `(et ${n} autre(s) : brain_search avec les mots de la tâche)`,
    down: (why, since) => `La recherche par le sens est en panne depuis le ${since} : ${why}. Les recherches se font par les mots seuls. Dis-le à la personne en une phrase, une fois.`,
  },
  en: {
    head: "WHAT YOU HAVE AT HAND (said by the second brain at the start of the conversation; a note opens with brain_get and its [slug]):",
    connectors: "Services known to you on this computer (some may have been unplugged since: look at your tools before saying you have access, or not):",
    undescribed: (names, more, cmd) => `Not described yet: ${names}${more ? ` and ${more} more` : ""}. When you use one of them, note what it allows, without asking: ${cmd} describe "<name>" --what "<what it allows, in one sentence>"`,
    tools: "How the tools are used and their traps, to open before using them:",
    folder: (names) => `The open folder is the one of ${names}. Its lessons, to open before working there:`,
    decisions: "Its decisions:",
    more: (n) => `(and ${n} more: brain_search with the words of the task)`,
    down: (why, since) => `Search by meaning has been failing since ${since}: ${why}. Searches go by words alone. Tell the person in one sentence, once.`,
  },
};

/** Lines under a heading, as many as its share holds; what is left out is counted. */
function part(head, lines, share, more) {
  if (!lines.length) return "";
  const out = [head];
  let size = head.length;
  let n = 0;
  for (const l of lines) {
    if (size + l.length + 1 > share - 80) break;
    out.push(l);
    size += l.length + 1;
    n++;
  }
  if (!n) return "";
  if (n < lines.length) out.push(more(lines.length - n));
  return out.join("\n");
}
const noteLine = (r) => `- ${line(r.title, TITLE)} [${r.slug}]`;

/**
 * The text a conversation opened in `cwd` is told, or "". `db`: an index
 * opened by the caller, or null when there is none yet (the services are said
 * all the same). `down`: a search by meaning that fails (embeddings.mjs, meaningHealth).
 * @param {{ cwd?: string, db?: any, cfg?: any, weights?: Map<string, number> | null, down?: { why: string, since: string } | null }} o
 */
export function atStart({ cwd = "", db = null, cfg = config(), weights = null, down = null } = {}) {
  if (cfg.atStart === false) return "";
  const t = isFrench(cfg) ? T.fr : T.en;
  const attempt = (f, otherwise) => {
    try {
      return f();
    } catch {
      return otherwise; // one part that cannot be read never takes the others away
    }
  };
  const services = attempt(connectorsAtHand, []);
  const parts = [];
  if (down) parts.push(t.down(down.why, String(down.since).slice(0, 10)));

  const described = services.filter((s) => s.what).map((s) => `- ${line(s.name, 60)}${isFrench(cfg) ? " : " : ": "}${line(s.what, 200)}`);
  const bare = services.filter((s) => !s.what).map((s) => line(s.name, 60));
  const cmd = `node "${fwd(PLUGIN_ROOT)}/scripts/at-start.mjs"`;
  const undescribed = bare.length ? t.undescribed(bare.slice(0, 15).join(", "), Math.max(0, bare.length - 15), cmd) : "";
  const listed = part(t.connectors, described, SHARE.connectors - undescribed.length, t.more);
  if (listed || undescribed) parts.push([listed || t.connectors, undescribed].filter(Boolean).join("\n"));

  if (db) {
    const pins = attempt(() => {
      const one = db.prepare(`${NOTE} WHERE f.slug = ?`);
      return pinned(cfg).map((s) => one.get(s)).filter((r) => r && r.status !== "archived");
    }, []);
    const said = new Set(pins.map((r) => r.slug));
    const keys = attempt(() => Object.entries(readJsonFile(join(ROOT, "executive", "keys.json"), {}).value?.keys ?? {}).filter(([, k]) => !k?.gone).map(([n, k]) => String(k?.service || n)), []);
    const projects = attempt(() => projectsOf(db, cwd, cfg), []);
    const own = attempt(() => lessonsOf(db, projects, weights), { lessons: [], decisions: [] });
    const lessons = own.lessons.filter((r) => !said.has(r.slug));
    for (const r of lessons) said.add(r.slug);
    const tools = [...pins, ...attempt(() => howTos(db, [...services.map((s) => s.name), ...keys], weights), []).filter((r) => !said.has(r.slug))];
    parts.push(part(t.tools, tools.map(noteLine), SHARE.tools, t.more));
    if (projects.length) {
      const names = projects.map((p) => `${line(p.title, 80)} [${p.slug}]`).join(", ");
      parts.push(part(t.folder(names), lessons.map(noteLine), own.decisions.length ? SHARE.folder * 0.7 : SHARE.folder, t.more));
      parts.push(part(t.decisions, own.decisions.map(noteLine), SHARE.folder * 0.3, t.more));
    }
  }
  const all = parts.filter(Boolean);
  if (!all.length) return "";
  const text = [t.head, ...all].join("\n\n");
  return text.length > CAP ? `${text.slice(0, text.lastIndexOf("\n", CAP))}\n...` : text;
}

/** The text for a folder, with what this computer holds: its index as it is (nothing is built), its weights. */
export async function sayAtStart(cwd) {
  const cfg = config();
  if (cfg.atStart === false) return "";
  let db = null;
  let weights = null;
  let down = null;
  try {
    const { currentDb, weightsOf } = await import("./engine.mjs");
    db = currentDb();
    weights = weightsOf(db);
  } catch {
    // no index yet, or one being built: the services are said all the same
  }
  try {
    const { meaningHealth, sayMeaning } = await import("./embeddings.mjs");
    const h = meaningHealth();
    if (h?.lasting) down = { why: sayMeaning(h.kind, isFrench(cfg)), since: h.since };
  } catch {
    down = null;
  }
  try {
    return atStart({ cwd, db, cfg, weights, down });
  } finally {
    db?.close();
  }
}

// ----------------------------------------------------------------- the program

const real = (p) => {
  try {
    return realpathSync(p);
  } catch {
    return resolve(p);
  }
};
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) {
  requireBrain();
  const [command, ...a] = process.argv.slice(2);
  const opt = (n) => (a.includes(n) ? a[a.indexOf(n) + 1] : undefined);
  const out = (o) => {
    console.log(JSON.stringify(o));
    process.exitCode = o.ok === false ? 1 : 0;
  };
  if (command === "show") console.log((await sayAtStart(opt("--cwd") ?? process.cwd())) || "(nothing)");
  else if (command === "connectors") out({ ok: true, connectors: connectorsAtHand(), undescribed: connectorsAtHand().filter((c) => !c.what).map((c) => c.name) });
  else if (command === "describe") out(describeConnector(a[0], opt("--what")));
  else if ((command === "pin" || command === "unpin") && a.length) {
    const file = join(ROOT, "brain.json");
    const cfg = JSON.parse(readFileSync(file, "utf8"));
    const before = pinned(cfg);
    let unknown = [];
    if (command === "pin") {
      const { freshDb } = await import("./engine.mjs");
      const { db } = await freshDb({ vectors: false });
      const one = db.prepare("SELECT slug FROM fiche WHERE slug = ?");
      unknown = a.filter((s) => !one.get(s));
      db.close();
    }
    const after = command === "pin" ? [...new Set([...before, ...a])] : before.filter((s) => !a.includes(s));
    if (unknown.length) out({ ok: false, error: `no such note: ${unknown.join(", ")}` });
    else if (after.length > PINS) out({ ok: false, error: `${PINS} notes at most: every conversation pays for them. Take one out first (unpin)`, notes: before });
    else {
      cfg.atStart = { ...(cfg.atStart && typeof cfg.atStart === "object" ? cfg.atStart : {}), notes: after };
      writeFileAtomic(file, `${JSON.stringify(cfg, null, 2)}\n`);
      out({ ok: true, notes: after });
    }
  } else {
    console.log('usage: at-start.mjs show [--cwd <folder>] | pin <slug>... | unpin <slug>... | connectors | describe <name> --what "<what it allows>"');
    process.exitCode = 2;
  }
}
