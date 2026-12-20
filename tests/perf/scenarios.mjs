// tests/perf/scenarios.mjs - The questions of the bench, and how an assistant
// gets their answers out of the brain.
//
// No model is called here. A scenario is the sequence of tool calls a careful
// assistant makes for one question, written down once: the bench then counts
// what that path costs (calls, milliseconds, characters the assistant has to
// read) and what it finds (recall and precision against the truth planted in
// the brain, brains.mjs). Two paths for each question:
//   baseline: with the seven tools as they were before the performance work
//             (the path a real assistant took on 2026-12-20, generalised);
//   next:     with the tools as they are now.
// A path that cannot answer says so (`impossible`): that is a result too.
//
// `call(name, args)` is given by the harness: it answers what the tool
// answers (already parsed), in this process or through a real MCP server.

const list = (r) => (Array.isArray(r) ? r : Array.isArray(r?.result) ? r.result : Array.isArray(r?.notes) ? r.notes : []);
const slugs = (r) => list(r).map((x) => x.slug).filter(Boolean);
const uniq = (xs) => [...new Set(xs)];
const MONTH = { fr: ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"], en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] };

/** The questions every brain is asked, when it has what they are about. */
export const QUESTIONS = ["exact", "person", "eventsMonth", "chrono", "concept", "synthesis", "relations", "multi", "absent", "fresh"];

/** In words, for the report. */
export const SAID = {
  exact: "an exact reference",
  person: "a person, among homonyms",
  eventsMonth: "every event of one month, and with whom",
  chrono: "the events of a quarter, in order",
  concept: "an idea, with no word in common",
  synthesis: "a project, its decisions and its lessons",
  relations: "what links to a note",
  multi: "several filters at once (a year, a domain, a number, a flag)",
  absent: "a question nothing answers",
  fresh: "a note changed a moment ago",
};

// ------------------------------------------------------------------ baseline
export const BASELINE = {
  async exact(call, t) {
    const found = slugs(await call("brain_search", { query: t.exact.query, limit: 5 }));
    if (found[0]) await call("brain_get", { slug: found[0] });
    return { found: found.slice(0, 1) };
  },
  async person(call, t) {
    const found = slugs(await call("brain_search", { query: t.person.query, limit: 5 }));
    if (found[0]) await call("brain_get", { slug: found[0] });
    return { found: found.slice(0, 1) };
  },
  // The path of 2026-12-20: a search in plain words, the timeline of the month, the month as a word, then each note.
  async eventsMonth(call, t) {
    const q = t.eventsMonth;
    const [y, m] = q.month.split("-");
    const a = list(await call("brain_search", { query: `${q.word} ${MONTH[t.lang][Number(m) - 1]} ${y}`, limit: 10 })).filter((x) => x.type === q.type).map((x) => x.slug);
    const b = slugs(await call("brain_timeline", { since: q.since, until: q.until, type: q.type }));
    const c = slugs(await call("brain_search", { query: q.month, words: true, type: q.type, limit: 20 }));
    // Each one is opened: its text says with whom. Only those whose text says the month are kept.
    const kept = [];
    const withWhom = [];
    for (const slug of uniq([...a, ...b, ...c]).slice(0, 12)) {
      const note = await call("brain_get", { slug });
      const month = MONTH[t.lang][Number(m) - 1].toLowerCase();
      if (!note?.body || !(note.body.includes(q.month) || note.body.toLowerCase().includes(month))) continue;
      kept.push(slug);
      withWhom.push(...(note.links ?? []).map((l) => l.slug));
    }
    return { found: kept, extra: { with: uniq(withWhom) } };
  },
  async chrono(call, t) {
    const q = t.chrono;
    const a = slugs(await call("brain_timeline", { since: q.since, until: q.until, type: q.type, limit: 200 }));
    const months = [];
    for (let d = new Date(`${q.since}T00:00:00Z`); d.toISOString().slice(0, 10) <= q.until; d.setUTCMonth(d.getUTCMonth() + 1)) months.push(d.toISOString().slice(0, 7));
    const b = [];
    for (const month of months) b.push(...slugs(await call("brain_search", { query: month, words: true, type: q.type, limit: 50 })));
    // (The timeline goes by the day a note was created: what it gives is not what was asked. Kept: what the month's word found.)
    return { found: uniq(b), extra: { timelineGave: a.length } };
  },
  async concept(call, t) {
    const found = slugs(await call("brain_search", { query: t.concept.query, limit: 5 }));
    for (const slug of found.slice(0, 3)) await call("brain_get", { slug });
    return { found: found.slice(0, 3) };
  },
  async synthesis(call, t) {
    const q = t.synthesis;
    const first = slugs(await call("brain_search", { query: q.query, limit: 5 }));
    if (!first.includes(q.project)) return { found: [] };
    const project = await call("brain_get", { slug: q.project });
    const around = (project?.backlinks ?? []).map((l) => l.slug);
    const read = [q.project];
    for (const slug of around.slice(0, 10)) {
      const note = await call("brain_get", { slug });
      if (note?.nature) read.push(slug);
    }
    return { found: read };
  },
  async relations(call, t) {
    const n = await call("brain_neighbors", { slug: t.relations.hub });
    return { found: (n?.backlinks ?? []).map((l) => l.slug) };
  },
  // The fields of a note's front matter beyond the format's own are not shown by any tool: nothing to filter on.
  async multi() {
    return { found: [], impossible: "the tools show no field of a note beyond the format's own (a number, a flag, the day of an event)" };
  },
  async absent(call, t) {
    const r = list(await call("brain_search", { query: t.absent.query, limit: 5 }));
    return { found: r.map((x) => x.slug ?? x.address) };
  },
  async fresh(call, t) {
    return { found: slugs(await call("brain_search", { query: t.fresh.token, words: true, limit: 5 })) };
  },
};

// ------------------------------------------------------------------ next
// The same questions with the tools of 2026-12-20: the notes' own fields filtered and ordered
// by, every note that passes listed with its total, the texts brought by the call that found them.
export const NEXT = {
  async exact(call, t) {
    return { found: slugs(await call("brain_search", { query: t.exact.query, limit: 3, show: "text" })).slice(0, 1) };
  },
  async person(call, t) {
    return { found: slugs(await call("brain_search", { query: t.person.query, limit: 3, show: "text" })).slice(0, 1) };
  },
  // One call: every event of the month, by the field that says when it took place, with its text and its links.
  async eventsMonth(call, t) {
    const q = t.eventsMonth;
    const r = await call("brain_timeline", { type: q.type, by: q.field, since: q.since, until: q.until, show: "text", limit: 50 });
    return { found: slugs(r), extra: { with: uniq(list(r).flatMap((n) => (n.links ?? []).map((l) => l.slug))), total: r?.total } };
  },
  async chrono(call, t) {
    const q = t.chrono;
    const found = [];
    for (let offset = 0; offset !== undefined; ) {
      const r = await call("brain_timeline", { type: q.type, by: q.field, since: q.since, until: q.until, order: "asc", limit: 200, offset });
      found.push(...slugs(r));
      offset = r?.next;
    }
    return { found };
  },
  async concept(call, t) {
    return { found: slugs(await call("brain_search", { query: t.concept.query, limit: 5, show: "text" })).slice(0, 3) };
  },
  // Two calls: the project, then every note that links to it and has a nature, with its text.
  async synthesis(call, t) {
    const q = t.synthesis;
    const first = slugs(await call("brain_search", { query: q.query, limit: 3, show: "text" }));
    if (!first.includes(q.project)) return { found: [] };
    const around = list(await call("brain_timeline", { where: { links: q.project }, show: "text", limit: 30 }));
    return { found: [q.project, ...around.map((n) => n.slug)] };
  },
  async relations(call, t) {
    return { found: slugs(await call("brain_timeline", { where: { links: t.relations.hub }, limit: 50 })) };
  },
  async multi(call, t) {
    const q = t.multi;
    const r = await call("brain_timeline", { type: q.type, domain: q.domain, by: q.field, since: q.since, until: q.until, where: { [q.number]: { gte: q.min }, [q.flag]: true }, limit: 200 });
    return { found: slugs(r) };
  },
  // Found by meaning alone and far: the assistant is told it is only the least far, and keeps none.
  async absent(call, t) {
    const r = list(await call("brain_search", { query: t.absent.query, limit: 5 }));
    return { found: r.filter((x) => (x.found ?? []).includes("words") || (x.closeness ?? 0) >= 0.5).map((x) => x.slug ?? x.address) };
  },
  async fresh(call, t) {
    return { found: slugs(await call("brain_search", { query: t.fresh.token, words: true, limit: 5 })) };
  },
};

/** How well a path answered: what it found against what was planted. */
export function judge(expect, found) {
  const want = new Set(expect);
  const got = uniq(found);
  const hit = got.filter((s) => want.has(s)).length;
  return {
    expected: want.size,
    found: got.length,
    recall: want.size ? hit / want.size : got.length ? 0 : 1,
    precision: got.length ? hit / got.length : 1,
  };
}

/**
 * Plays every question a brain can be asked, by one path.
 * @param {Record<string, Function>} path BASELINE, or NEXT
 * @param {(name: string, args: object) => Promise<any>} rawCall what answers a tool call: { result, chars, ms }
 * @param {object} truth @param {{ before?: Record<string, () => Promise<void>> }} [o]
 */
export async function play(path, rawCall, truth, { before = {} } = {}) {
  const out = {};
  for (const q of QUESTIONS) {
    if (!truth[q] || !path[q]) continue;
    if (before[q]) await before[q](truth);
    let calls = 0;
    let chars = 0;
    let server = 0;
    const call = async (name, args) => {
      calls++;
      const r = await rawCall(name, args);
      chars += r.chars;
      server += r.ms ?? 0;
      return r.result;
    };
    const t0 = performance.now();
    let res;
    try {
      res = await path[q](call, truth);
    } catch (e) {
      res = { found: [], error: String(e?.message ?? e).slice(0, 200) };
    }
    const ms = performance.now() - t0;
    const expect = truth[q].expect ?? [truth[q].slug];
    out[q] = { calls, ms: Math.round(ms * 10) / 10, chars, tokens: Math.round(chars / 3.5), ...judge(expect, res.found), ...(res.impossible ? { impossible: res.impossible } : {}), ...(res.error ? { error: res.error } : {}), ...(res.extra ? { extra: res.extra } : {}) };
  }
  return out;
}
