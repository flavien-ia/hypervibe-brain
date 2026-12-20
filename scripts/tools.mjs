// tools.mjs - The seven tools of the brain and what every session is told
// about it: the same words for the MCP server on this computer (mcp.mjs) and
// for the cloud Worker (templates/cloud/worker.js, which serves six of them:
// every one but brain_fetch). Pure data, no import.

/**
 * What a session is told about the brain, through the MCP handshake: the
 * plugin never edits the person's CLAUDE.md, the server says it itself.
 * `name` is null when no brain is set up.
 */
export function instructionsFor(name, summary = "", { local = false } = {}) {
  if (!name) {
    return "Hypervibe Brain is installed but no second brain is set up on this computer yet. If the person talks about a second brain, notes to keep or ideas to remember, suggest /brain:start-brain (checks the prerequisites) then /brain:create.";
  }
  return [
    `${name} has a second brain: their ideas, projects, the people who matter to them, their publications and decisions, as linked notes.`,
    `Query it WITHOUT BEING ASKED whenever an answer depends on what ${name} thinks, has already written or decided, or on who they know: before writing in their voice, summarising one of their positions, or talking about one of their projects. One search is enough, as it is: by default it looks by words and by meaning at once, which finds a name as well as an idea; meaning alone (meaning: true) misses names, keep it for an idea that shares no word with the notes. Before a task, search its lessons (nature: "lesson"). Ask for few results (5 to 10), open only the notes that matter with brain_get, and prefer the brain to a database when the question is about what the person thinks, decided or learned.`,
    "Read it by its rules: a `trusted` note (`fiable` in a French brain) can be quoted as it is; a `seed` (`graine`) was written by a machine and not validated yet, handle it with care and say so; follow the `source` before asserting anything important.",
    "Write to it ONLY through the /brain:capture skill (capture), never by writing a file by hand.",
    // WHICH TOOL FOR WHICH QUESTION (2026-12-20, this computer's server): an assistant asked for
    // "the talks of March" searched, got the closest notes, and missed one in five.
    ...(local
      ? [
          'Which tool: brain_search gives the notes CLOSEST to a question (a few, never all of them). brain_timeline gives EVERY note that passes filters, with their `total`: use it for "all the...", "which... in March", a count; `by` names the date to go by (a field of the notes, such as the day an event took place, not only the day a note was written), `where` filters on the fields of the notes. To read several notes, one call: brain_get with `slugs`, or `show: "text"` on a search or a list. A list that comes back empty means there is none; a search whose results are all `found: ["meaning"]` with a low `closeness` means the brain may hold nothing on it.',
        ]
      : []),
    // The table of contents (summary.mjs): what the brain holds, so that the AI
    // sees when it has something to say. Empty in the cloud copy for now.
    ...(summary ? [`\n\nTHE BRAIN AT A GLANCE (titles, then [slug] for brain_get):\n${summary}`] : []),
  ].join(" ");
}

export const TOOLS = [
  {
    name: "brain_search",
    description: "Search the person's second brain (notes, ideas, projects, people, publications). Hybrid by default: by words (accents ignored) and by meaning, fused, so a question in plain language and an exact name both work in one call: keep this default; `found` says how each result was found. Open a result with brain_get and its slug. Results may end with CATALOGUE entries (catalogue: true): data the brain finds again without keeping it (a post, an artwork...), with an address instead of a slug, read in full by brain_fetch.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "What to look for" },
        meaning: { type: "boolean", description: "By meaning only: for an idea that shares no word with the notes, never for a name (meaning alone misses names)" },
        words: { type: "boolean", description: "By words only: every word must appear (an exact name, a number, a code)" },
        limit: { type: "number", description: "How many results (default 10)" },
        type: { type: "string", description: "Only this type, or its folder (brain_stats lists the brain's types)" },
        domain: { type: "string", description: "Only this domain, by its id or its label" },
        nature: { type: "string", description: "Only notes of this nature: lesson, decision, feedback (also understood in French: lecon, retour)" },
        entries: { type: "boolean", description: "false for notes only, without the catalogue" },
        everything: { type: "boolean", description: "Also the folders this brain keeps out of search by default (its contacts' notes, for instance)" },
      },
      required: ["query"],
    },
  },
  {
    name: "brain_get",
    description: "Open one note: its text, its source, its status (seed, or graine in a French brain = written by a machine, not validated yet; trusted, or fiable = validated), its nature when it has one, its links and backlinks. `data` lists the addresses of the data it routes to (brain_fetch reads them). `next` proposes the linked notes closest to the question being asked, with the sentence that links them: follow them to build a synthesis or a context, not for a single fact. A long note comes cut, and its links stop at 20 each way: `omitted` says what was left out and how to get it.",
    inputSchema: { type: "object", properties: { slug: { type: "string" }, full: { type: "boolean", description: "The whole text and every link (default: cut past 6,000 characters and 20 links)" } }, required: ["slug"] },
  },
  {
    name: "brain_fetch",
    description: "Read the data at an address (scheme://path), where it lives, read only: an address from a note's `data`, or from a catalogue entry found by brain_search. Use it after brain_get, when the answer needs a figure, a record or a full text the note does not hold.",
    inputSchema: { type: "object", properties: { address: { type: "string", description: "For instance crm://post/1624 or neon://hypervibe/participant. A database that can be explored also answers <scheme>://[project/]tables, <scheme>://[project/]<table> (columns and latest rows, ?column=value to filter) and <scheme>://[project/]<table>/<id> (one row)." } }, required: ["address"] },
  },
  {
    name: "brain_neighbors",
    description: "What surrounds a note: the notes it links to, the notes that link to it, and the closest notes by meaning. Use it to understand a context rather than a single fact.",
    inputSchema: { type: "object", properties: { slug: { type: "string" }, limit: { type: "number" }, everything: { type: "boolean", description: "Also the folders hidden from search by default" } }, required: ["slug"] },
  },
  {
    name: "brain_timeline",
    description: "The notes in the order of time (most recent first), optionally between two dates (YYYY, YYYY-MM or YYYY-MM-DD) or of one type.",
    inputSchema: { type: "object", properties: { since: { type: "string" }, until: { type: "string" }, type: { type: "string" }, limit: { type: "number" } } },
  },
  {
    name: "brain_contact",
    description: "Search the person's contacts directory: the people they exchange with by email, with how much, since when, about what, and what is known of them. Every word must appear, anywhere (name, address, organisation, subjects, what is known), accents ignored: \"accountant\", \"Dupont Acme\". Tier 2 = the core, 1 = matters, 0 = the rest. A contact with a `note` has a note in the brain (brain_get).",
    inputSchema: { type: "object", properties: { query: { type: "string" }, limit: { type: "number" } }, required: ["query"] },
  },
  {
    name: "brain_stats",
    description: "The state of the second brain: how many notes, by type, domain and status, its own types (with their folders) and the language of its format, and whether search by meaning is available. Read it before capturing a note.",
    inputSchema: { type: "object", properties: {} },
  },
];

// WHAT ONLY THIS COMPUTER'S SERVER DOES (2026-11-21): a long note read in
// pieces. The cloud Worker does not have it yet, so it is not in the words
// both share: mcp.mjs serves LOCAL_TOOLS, the Worker serves TOOLS.
//
// ONE CALL FOR A WHOLE ANSWER (2026-12-20). What an assistant waits for is its own round trips far
// more than the brain (the protocol adds under a millisecond a call, each round trip of a model
// seconds): the notes' own fields can be filtered and ordered by, every note that passes can be
// listed, and a search or a list can bring the texts with it. `description` here replaces the
// shared one; `required` too.
const WHERE = 'Only the notes whose fields pass: {"<field>": value} or {"<field>": {"gte": a, "lt": b}} (also gt, lte, ne, in, prefix, exists). A date as YYYY-MM-DD; a month (YYYY-MM) is the whole month. Fields: those of the notes (brain_stats lists them by type), and created, updated, status, title; {"links": "<slug>"}: the notes that link to that note';
const SHOW = '"text": each note with its text, its fields and its links, so that no brain_get is needed after; "fields": with its fields only';
const LOCAL = {
  brain_search: {
    properties: {
      where: { type: "object", description: WHERE },
      show: { type: "string", description: SHOW },
    },
  },
  brain_get: {
    description:
      "Open one note, or several at once (`slugs`): its text, its source, its status (seed, or graine in a French brain = written by a machine, not validated yet; trusted, or fiable = validated), its nature when it has one, its own `fields` (the day of an event, a number...), its links and backlinks. `data` lists the addresses of the data it routes to (brain_fetch reads them). `next` proposes the linked notes closest to the question being asked, with the sentence that links them: follow them to build a synthesis or a context, not for a single fact. A long note comes cut, and its links stop at 20 each way: `omitted` says what was left out and how to get it.",
    required: [],
    properties: {
      slugs: { type: "array", items: { type: "string" }, description: "Several notes in one call (at most 50) instead of one call each; `missing` names those that do not exist" },
      budget: { type: "number", description: "With slugs: how many characters in all (default 40,000); the texts are cut to fit" },
      full: { type: "boolean", description: "A longer piece of the text (30,000 characters) and up to 200 links each way (default: cut past 6,000 characters and 20 links)" },
      offset: { type: "number", description: "Read the text from this character on: `omitted.body.next` of the piece before gives it" },
    },
  },
  brain_timeline: {
    description:
      'EVERY note that passes, in order (most recent first), a page at a time: `total` says how many there are, `next` where the following page starts. For "all the...", "which... in March 2025", a count: a search gives the closest notes, never all of them. `by` is the date the notes are ordered by and that since/until narrow: the day the note was written by default (created), or a field of the notes, such as the day an event took place (the fields of each type are in the summary of the brain and in brain_stats); asked by a field, only the notes that carry it come. `also` names the other dates of the notes that fall between since and until.',
    properties: {
      since: { type: "string", description: "From this date on (YYYY, YYYY-MM or YYYY-MM-DD)" },
      until: { type: "string", description: "Up to this date, included (a month is the whole month)" },
      by: { type: "string", description: 'The date to go by: "created" (default), "updated", or a field of the notes; a number field orders by it' },
      order: { type: "string", description: '"asc": the oldest first' },
      domain: { type: "string" },
      nature: { type: "string" },
      where: { type: "object", description: WHERE },
      show: { type: "string", description: SHOW },
      offset: { type: "number", description: "Where the page starts (`next` of the page before)" },
    },
  },
};
export const LOCAL_TOOLS = TOOLS.map((t) => {
  const more = LOCAL[t.name];
  if (!more) return t;
  return { ...t, ...(more.description ? { description: more.description } : {}), inputSchema: { ...t.inputSchema, ...(more.required ? { required: more.required } : {}), properties: { ...t.inputSchema.properties, ...more.properties } } };
});
