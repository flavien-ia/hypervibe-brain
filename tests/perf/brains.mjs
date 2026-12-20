// tests/perf/brains.mjs - Synthetic brains for the performance bench.
//
// A brain made here is nobody's: its words are made of syllables, its people
// are drawn from a short list of first and last names, its ontology is one of
// the PROFILES below (other types, other fields, another language of the
// format). Everything comes from a seed: the same options give the same brain,
// to the byte, on every computer, and no API is ever called to make one.
//
// WHAT IS PLANTED. Among the filler notes, a few notes are written on purpose,
// and what a right answer to each question of the bench holds is known before
// any search runs (`truth`): an exact reference, a person and their
// homonyms, the events of one month whose notes were created another year,
// notes about one idea that share no word with the question about it, a
// project and its decisions, a hub and what links to it, events that pass
// several filters at once, a question nothing answers, a note to change.
//
// Pure: no import of the plugin. writeBrain() writes files, nothing else.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** A small seeded generator (mulberry32): the same seed, the same brain. */
export function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SYL = "ba ko ri tu me lo sa ni po da ve zu fi ga ho ji xa cy wu pe mo ra li te no su ki fa de bo gu va zi".split(" ");
const FIRST = "Marc Lea Noor Ivan Chloe Sami Olga Hugo Ines Remy Yuki Paul Maya Theo Lina Omar Zoe Luis Anna Kofi".split(" ");
const LAST = "Garnier Durand Okafor Lefort Petit Marini Kovac Tanaka Silva Brandt Haddad Moreau Novak Costa Jensen Ito Vidal Renard Blanc Faure".split(" ");
const CONNECT = {
  fr: "le la de des une pour avec dans sur et qui que au du par".split(" "),
  en: "the of and for with in on a to from that which by at as".split(" "),
};
const MONTHS_FR = "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split(" ");
const MONTHS_EN = "January February March April May June July August September October November December".split(" ");

/**
 * THE ONTOLOGIES. Each one names its own types, folders, domains and fields:
 * nothing of the engine may depend on any of these words.
 *   event.type / event.date: the type that describes something that happened,
 *   and the field of its front matter that says when (null: no such thing).
 */
export const PROFILES = {
  // A person who gives talks, in French: rich metadata.
  "speaker-fr": {
    lang: "fr",
    types: { note: "notes", personne: "personnes", organisation: "organisations", intervention: "interventions", projet: "projets", publication: "publications" },
    domains: ["tech", "affaires", "art"],
    weights: { note: 50, personne: 14, organisation: 8, intervention: 16, projet: 4, publication: 8 },
    person: "personne", project: "projet",
    event: { type: "intervention", date: "date_evenement", number: "audience", flag: "remuneree", choice: "forme", choices: ["conference", "atelier", "table-ronde"], word: "conférence" },
    sourced: true,
  },
  // A research lab, in English: other types, other fields.
  "lab-en": {
    lang: "en",
    types: { note: "notes", person: "people", lab: "labs", experiment: "experiments", project: "projects", paper: "papers" },
    domains: ["biology", "methods", "funding", "teaching"],
    weights: { note: 40, person: 12, lab: 5, experiment: 25, project: 5, paper: 13 },
    person: "person", project: "project",
    event: { type: "experiment", date: "ran_on", number: "score", flag: "passed", choice: "protocol", choices: ["blind", "open", "pilot"], word: "experiment" },
    sourced: true,
  },
  // Notes and nothing else, in English: poor metadata, no dated type.
  "plain-en": {
    lang: "en",
    types: { note: "notes", person: "people", place: "places" },
    domains: ["life", "work"],
    weights: { note: 85, person: 10, place: 5 },
    person: "person", project: null,
    event: null,
    sourced: false,
  },
};

const KEYS = {
  en: { title: "title", domains: "domains", status: "status", visibility: "visibility", created: "created", updated: "updated", source: "source", nature: "nature", seed: "seed", trusted: "trusted", internal: "internal", lesson: "lesson", decision: "decision" },
  fr: { title: "titre", domains: "domaines", status: "statut", visibility: "visibilite", created: "cree", updated: "touche", source: "source", nature: "nature", seed: "graine", trusted: "fiable", internal: "interne", lesson: "lecon", decision: "decision" },
};

const day = (n) => new Date(Date.UTC(2021, 0, 1) + n * 86_400_000).toISOString().slice(0, 10);
const DAYS = 2160; // 2021-01-01 .. 2026-11-30
const slugOf = (s) => String(s).normalize("NFD").replace(/\p{Mn}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const cap = (w) => w[0].toUpperCase() + w.slice(1);

/**
 * A brain, in memory: { profile, config, notes, catalogue, concepts, truth }.
 * @param {{ size?: number, profile?: keyof typeof PROFILES, seed?: number, graph?: "sparse" | "dense", catalogue?: number }} [o]
 *   size: how many notes; graph: how many links a note carries; catalogue: how many entries (0: none)
 */
export function makeBrain({ size = 1000, profile = "speaker-fr", seed = 1, graph = "sparse", catalogue = 0 } = {}) {
  const P = PROFILES[profile];
  if (!P) throw new Error(`no profile "${profile}"`);
  const rnd = prng(seed * 7919 + size);
  const int = (n) => Math.floor(rnd() * n);
  const pick = (list) => list[int(list.length)];
  const K = KEYS[P.lang];

  // The words: a lexicon of made-up words, the commonest drawn far more often.
  const seenWords = new Set([...CONNECT.fr, ...CONNECT.en]);
  const word = (syl) => {
    // (Short words run out: after a few tries a word gets one more syllable.)
    for (let tries = 0; ; tries++) {
      let w = "";
      for (let i = 0; i < syl + Math.floor(tries / 4); i++) w += pick(SYL);
      if (!seenWords.has(w)) {
        seenWords.add(w);
        return w;
      }
    }
  };
  const lexicon = Array.from({ length: Math.min(6000, 600 + size) }, () => word(2 + int(3)));
  const common = () => lexicon[Math.floor(lexicon.length * rnd() ** 3)];
  // The ideas: each has words the notes use (A) and words only a question uses (B).
  // The bench's embedder puts both on the same dimension: close by meaning, no word shared.
  const topics = Array.from({ length: 40 }, (_, i) => ({ i, a: Array.from({ length: 6 }, () => word(3)), b: Array.from({ length: 4 }, () => word(3)) }));
  // (The last idea is kept for the planted question: no filler note speaks of it.)
  const fillerTopics = topics.slice(0, 39);
  const concepts = {};
  for (const t of topics) for (const w of [...t.a, ...t.b]) concepts[w] = t.i;

  const notes = [];
  const bySlug = new Set();
  const uniqueSlug = (base) => {
    let s = slugOf(base) || "note";
    for (let n = 2; bySlug.has(s); n++) s = `${slugOf(base)}-${n}`;
    bySlug.add(s);
    return s;
  };
  const sentence = (n, topic) => {
    const out = [];
    for (let i = 0; i < n; i++) out.push(rnd() < 0.28 ? pick(CONNECT[P.lang]) : topic && rnd() < 0.18 ? pick(topic.a) : common());
    return `${cap(out.join(" "))}.`;
  };
  const text = (words, topic) => {
    const parts = [];
    for (let left = words; left > 0; ) {
      const n = Math.min(left, 8 + int(14));
      parts.push(sentence(n, topic));
      left -= n;
    }
    // Paragraphs of three to five sentences.
    const paras = [];
    for (let i = 0; i < parts.length; i += 3 + int(3)) paras.push(parts.slice(i, i + 5).join(" "));
    return paras.join("\n\n");
  };
  const typeBag = Object.entries(P.weights).flatMap(([t, w]) => Array(w).fill(t));
  const linksFor = () => (graph === "dense" ? 4 + int(7) : int(3));

  /** One note. `fm` holds the fields beyond the format's own; `links` are slugs. */
  const add = ({ type, title, body, slug, created, updated, status, nature, fm = {}, links = [], domains }) => {
    const c = created ?? day(365 + int(DAYS - 365));
    const note = {
      slug: slug ?? uniqueSlug(title),
      type,
      folder: P.types[type],
      title,
      domains: domains ?? [pick(P.domains)],
      status: status ?? (rnd() < 0.35 ? "trusted" : "seed"),
      created: c,
      updated: updated ?? (rnd() < 0.5 ? c : day(Math.min(DAYS - 1, Math.round((Date.parse(c) - Date.UTC(2021, 0, 1)) / 86_400_000) + int(300)))),
      nature: nature ?? null,
      fm,
      links,
      body,
    };
    if (slug) bySlug.add(slug);
    notes.push(note);
    return note;
  };

  // ------------------------------------------------------------ the filler
  const E = P.event;
  const planted = 60;
  const people = [];
  for (let i = 0; i < Math.max(0, size - planted); i++) {
    const type = pick(typeBag);
    const topic = rnd() < 0.7 ? pick(fillerTopics) : null;
    const others = () => Array.from({ length: Math.min(notes.length, linksFor()) }, () => notes[Math.floor(notes.length * rnd() ** 2)].slug);
    if (type === P.person) {
      // (Never the name of the person the bench plants.)
      let name = `${pick(FIRST)} ${pick(LAST)}`;
      while (name === "Marc Garnier") name = `${pick(FIRST)} ${pick(LAST)}`;
      people.push(add({ type, title: name, slug: uniqueSlug(name), body: text(30 + int(60), topic), links: others() }));
      continue;
    }
    const title = cap(Array.from({ length: 2 + int(4) }, common).join(" "));
    const fm = {};
    if (E && type === E.type) {
      // An event happened one day; its note was written another (often much later).
      let when = day(int(DAYS));
      // (None in the month the bench plants its own: the truth stays exact.)
      while (when.startsWith("2025-03")) when = day(int(DAYS));
      fm[E.date] = when;
      fm[E.number] = 10 + int(490);
      fm[E.flag] = rnd() < 0.5;
      fm[E.choice] = pick(E.choices);
    }
    const links = others();
    if (E && type === E.type && people.length && rnd() < 0.8) links.push(pick(people).slug);
    add({ type, title, body: text(60 + int(180), topic), fm, links });
  }

  // ------------------------------------------------------------ what is planted
  const truth = { profile, lang: P.lang, size, graph };
  const source = P.sourced ? "bench://planted" : "";

  // 1. An exact reference, found by its code and by nothing else.
  const ref = `REF-${10000 + int(89999)}`;
  const exact = add({ type: "note", title: `${cap(common())} ${ref}`, slug: uniqueSlug(`dossier ${ref}`), body: `${text(40)}\n\n${ref} ${text(20)}`, status: "trusted" });
  truth.exact = { query: ref, expect: [exact.slug] };

  // 2. A person, and three others who share the first name.
  const marc = add({ type: P.person, title: "Marc Garnier", slug: uniqueSlug("marc garnier"), body: `Marc Garnier. ${text(40)}`, status: "trusted" });
  for (const last of ["Durand", "Lefort", "Petit"]) add({ type: P.person, title: `Marc ${last}`, slug: uniqueSlug(`marc ${last}`), body: `Marc ${last}. ${text(30)}` });
  truth.person = { query: "Marc Garnier", expect: [marc.slug] };

  // 3. The events of one month (March 2025), their notes created in 2026, each with one person.
  //    One of them never writes its date as 2025-03 in its text: only its field says it.
  //    Around them: notes CREATED in March 2025 that are not events of that month.
  if (E) {
    const partners = [];
    const events = [];
    for (let i = 0; i < 5; i++) {
      const who = add({ type: P.person, title: `${FIRST[i + 3]} ${LAST[(i * 3 + 5) % LAST.length]} ${cap(word(2))}`, body: text(30), status: "trusted" });
      partners.push(who);
      const d = `2025-03-${String(4 + i * 5).padStart(2, "0")}`;
      const inWords = P.lang === "fr" ? `le ${4 + i * 5} ${MONTHS_FR[2]}` : `${MONTHS_EN[2]} ${4 + i * 5}`;
      const said = i === 3 ? inWords : d;
      events.push(
        add({
          type: E.type,
          title: `${cap(E.word)} ${cap(common())} ${cap(common())}`,
          created: `2026-0${1 + i}-1${i}`,
          body: `${cap(E.word)} ${said}. ${text(50, topics[i])}\n\n[[${who.slug}]]`,
          fm: { [E.date]: d, [E.number]: 100 + i * 50, [E.flag]: i % 2 === 0, [E.choice]: E.choices[i % E.choices.length] },
          links: [who.slug],
          status: "trusted",
        }),
      );
    }
    for (let i = 0; i < 6; i++) add({ type: "note", title: cap(`${common()} ${common()}`), created: `2025-03-${String(3 + i * 4).padStart(2, "0")}`, body: text(60) });
    truth.eventsMonth = { type: E.type, field: E.date, word: E.word, since: "2025-03-01", until: "2025-03-31", month: "2025-03", expect: events.map((e) => e.slug), with: partners.map((p) => p.slug) };
  }

  // 4. One idea, three notes, and a question that shares no word with them.
  const idea = topics[39];
  const ideaNotes = [0, 1, 2].map(() => add({ type: "note", title: cap(`${pick(idea.a)} ${pick(idea.a)}`), body: `${sentence(12, idea)} ${idea.a.join(" ")}. ${text(40, idea)}` }));
  truth.concept = { query: idea.b.join(" "), expect: ideaNotes.map((n) => n.slug) };

  // 5. A project, its four decisions and its two lessons.
  if (P.project) {
    const project = add({ type: P.project, title: `${cap(word(3))} ${cap(word(2))}`, body: text(80), status: "trusted" });
    const parts = [];
    for (let i = 0; i < 6; i++) {
      parts.push(add({ type: "note", title: cap(`${common()} ${common()} ${common()}`), nature: i < 4 ? K.decision : K.lesson, body: `${text(50)}\n\n[[${project.slug}]]`, links: [project.slug], status: i % 2 ? "seed" : "trusted" }));
    }
    truth.synthesis = { project: project.slug, query: project.title, expect: [project.slug, ...parts.map((n) => n.slug)] };
  }

  // 6. A hub: six notes link to one person.
  const hub = add({ type: P.person, title: `${FIRST[12]} ${LAST[17]} ${cap(word(2))}`, body: text(40), status: "trusted" });
  const around = Array.from({ length: 6 }, () => add({ type: "note", title: cap(`${common()} ${common()}`), body: `${text(40)}\n\n[[${hub.slug}]]`, links: [hub.slug] }));
  truth.relations = { hub: hub.slug, expect: around.map((n) => n.slug) };

  // 7. A question nothing answers.
  truth.absent = { query: `${word(4)}x ${word(4)}q`, expect: [] };

  // 8. A note to change during the bench: a word no note holds is added to it.
  const fresh = add({ type: "note", title: cap(`${common()} ${common()}`), body: text(60) });
  truth.fresh = { slug: fresh.slug, token: `${word(4)}z` };

  // What the dates and the fields of the events say, counted on the notes themselves.
  if (E) {
    const events = notes.filter((n) => n.type === E.type);
    const between = (a, b) => events.filter((n) => n.fm[E.date] >= a && n.fm[E.date] <= b).sort((x, y) => (x.fm[E.date] < y.fm[E.date] ? -1 : x.fm[E.date] > y.fm[E.date] ? 1 : x.slug < y.slug ? -1 : 1));
    // A quarter, in order.
    truth.chrono = { type: E.type, field: E.date, since: "2024-04-01", until: "2024-06-30", expect: between("2024-04-01", "2024-06-30").map((n) => n.slug) };
    // Several filters at once: a year, a domain, a number, a flag.
    const dom = P.domains[0];
    const multi = between("2023-01-01", "2023-12-31").filter((n) => n.domains.includes(dom) && n.fm[E.number] >= 300 && n.fm[E.flag] === true);
    truth.multi = { type: E.type, domain: dom, field: E.date, since: "2023-01-01", until: "2023-12-31", number: E.number, min: 300, flag: E.flag, expect: multi.map((n) => n.slug) };
  }

  // ------------------------------------------------------------ the catalogue
  const entries = [];
  for (let i = 0; i < catalogue; i++) {
    const topic = pick(fillerTopics);
    entries.push({ address: `posts://post/${i + 1}`, tool: "posts", title: cap(Array.from({ length: 3 + int(4) }, common).join(" ")), text: text(40 + int(60), topic), date: day(int(DAYS)), domains: [pick(P.domains)] });
  }

  const natures = P.lang === "fr" ? ["decision", "retour", "lecon"] : ["decision", "feedback", "lesson"];
  return { profile, P, K, notes, entries, concepts, truth, source, natures };
}

/** A note as a file of the vault, in the brain's own format. */
export function noteText(brain, n) {
  const { K } = brain;
  const q = (s) => `"${String(s).replace(/"/g, "'")}"`;
  const lines = [`type: ${n.type}`, `${K.title}: ${q(n.title)}`, `${K.domains}: [${n.domains.join(", ")}]`, `${K.status}: ${K[n.status]}`, `${K.visibility}: ${K.internal}`, `${K.created}: ${n.created}`, `${K.updated}: ${n.updated}`];
  if (brain.source) lines.push(`${K.source}: ${q(brain.source)}`);
  if (n.nature) lines.push(`${K.nature}: ${n.nature}`);
  for (const [k, v] of Object.entries(n.fm)) lines.push(`${k}: ${v}`);
  const links = n.links.filter((l) => !n.body.includes(`[[${l}]]`));
  return `---\n${lines.join("\n")}\n---\n\n${n.body}${links.length ? `\n\n${links.map((l) => `[[${l}]]`).join(" ")}` : ""}\n`;
}

/** Writes the notes of a brain into `dir/vault` (the brain itself is created by init.mjs before). */
export function writeNotes(brain, dir) {
  const made = new Set();
  for (const n of brain.notes) {
    const file = join(dir, "vault", n.folder, `${n.slug}.md`);
    if (!made.has(n.folder)) {
      mkdirSync(dirname(file), { recursive: true });
      made.add(n.folder);
    }
    writeFileSync(file, noteText(brain, n), "utf8");
  }
  return brain.notes.length;
}
