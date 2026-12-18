// manifest.mjs - The harness manifest: one Markdown file, MANIFEST.md, with
// fixed headings and fixed tables, readable by a person and read here.
//
// This module is the only reader and the only writer of the manifest. The
// scripts and the hooks go through it, never through their own regular
// expressions. `render(parse(text))` gives back the canonical form: a file
// that would not come back identical was edited by hand.
//
// A manifest of this Creator has three sections: identity, tools, forbidden.
// Everything a harness knows, the person who builds it said it. The technical
// values (lecture, ecriture, mcp, api, compte, coffre, bloquer, demander, the
// names of the guards) are the same as in the Harness Creator Enterprise (but the way `cli` and the
// access `projet`, added here on 2026-12-10, which the Enterprise does not know yet), word
// for word: a harness may move to the Enterprise one day without its rows
// being translated. A manifest of the Enterprise (it has sections this one has
// not) is not read here, and the guards of this Creator leave it alone.
//
// The displayed labels follow the language of the harness (fr or en). The
// technical values are the same in both languages.
//
// The version number is not in the manifest (decision of 2026-12-14): it lives in
// .claude-plugin/plugin.json alone, read through lib/version.mjs. A manifest written
// before still holds a "Version" row in its identity: it is read without error (the row
// is ignored, kept aside as `legacyVersion`, not enumerable) and is gone at the next write.

import { join } from "node:path";
import { readText, writeText } from "./fs.mjs";

export const MANIFEST_FILE = "MANIFEST.md";
/** The heading of a changelog section that holds what the next version will bring. */
export const PENDING_HEADING = /^##\s+\[?(?:à venir|a venir|prochaine version|unreleased|to come|next version)\]?\s*$/i;

export const RIGHTS = ["lecture", "ecriture"];
// `cli`: the command line of the service itself, signed in by the person (a forge, a host).
export const WAYS = ["mcp", "api", "graphql", "sql", "export", "fichiers", "cli"];
// `projet`: a key that lives in the project the harness works on (its own environment file), never
// in the vault of the computer: the manifest names no item for it.
export const ACCESSES = ["compte", "coffre", "projet"];
export const TARGETS = ["commande", "chemin"];
export const RESPONSES = ["bloquer", "demander"];
export const LANGUAGES = ["fr", "en"];

export const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const TOOL_RE = /^[a-z0-9][a-z0-9._-]*$/;
// Sections a manifest may lack: one written before them is still read, and stays canonical.
// Knowledge (2026-12-15): absent, the harness has not said what it knows (a warning of the control);
// present without a row, it has no knowledge of its own.
const OPTIONAL_SECTIONS = ["knowledge"];
/** The folder of the knowledge of a harness, at its root, apart from its skills. */
export const KNOWLEDGE_ROOT = "knowledge";
/** The entry sheet of a topic, when none is given: knowledge/<topic>/<topic>.md. */
export const defaultEntry = (topic) => `${KNOWLEDGE_ROOT}/${topic}/${topic}.md`;

const LABELS = {
  fr: {
    title: "Manifest du harnais",
    notice: "> Ce fichier est tenu par l'IA. On ne le modifie pas à la main : on demande le changement à Claude dans le harnais.",
    about:
      "Ce que ce harnais est, les outils qu'il touche avec les droits qu'il se donne, et ce qu'il ne fait jamais. Les titres et les colonnes sont fixes : les contrôles du harnais les lisent, et une retouche à la main est signalée.",
    sections: {
      identity: "Identité",
      tools: "Outils",
      knowledge: "Connaissances",
      forbidden: "Interdits",
    },
    intros: {
      identity: "L'identifiant est aussi le nom du plugin.",
      tools:
        "Les outils que le harnais touche, le droit qu'il se donne sur chacun et par où il passe. Un outil en lecture n'est jamais écrit : les hôtes et les commandes gardés sont ce que le garde-fou du plafond surveille. Un accès par le coffre nomme son item, jamais sa valeur.",
      knowledge:
        "Ce que le harnais sait de son métier, rangé dans son dossier knowledge et lu au besoin. Un thème par ligne : sa fiche d'entrée et quand la lire. Sans ligne : le harnais n'a pas de connaissance propre.",
      forbidden: "Ce que le harnais ne fait jamais, même si un accès le permettait. Chaque ligne a son garde-fou.",
    },
    kv: ["Champ", "Valeur"],
    fields: { identity: { id: "Identifiant", name: "Nom", language: "Langue" } },
    headers: {
      tools: ["Outil", "Droit", "Voie", "Accès", "Item du coffre", "Hôtes gardés", "Commandes gardées"],
      knowledge: ["Thème", "Fiche d'entrée", "Quand la lire"],
      forbidden: ["Interdit", "Hook", "Cible", "Motif", "Réponse"],
    },
  },
  en: {
    title: "Harness manifest",
    notice: "> This file is kept by the AI. Do not edit it by hand: ask Claude for the change inside the harness.",
    about:
      "What this harness is, the tools it touches with the rights it gives itself, and what it never does. Headings and columns are fixed: the harness controls read them, and a hand edit is reported.",
    sections: {
      identity: "Identity",
      tools: "Tools",
      knowledge: "Knowledge",
      forbidden: "Forbidden",
    },
    intros: {
      identity: "The identifier is also the plugin name.",
      tools:
        "The tools the harness touches, the right it gives itself on each and the way it goes through. A read-only tool is never written: guarded hosts and commands are what the ceiling guard watches. An access through the vault names its item, never its value.",
      knowledge:
        "What the harness knows of its job, kept in its knowledge folder and read when needed. One topic per row: its entry sheet and when to read it. No row: the harness has no knowledge of its own.",
      forbidden: "What the harness never does, even if an access allowed it. Each row has its guard.",
    },
    kv: ["Field", "Value"],
    fields: { identity: { id: "Identifier", name: "Name", language: "Language" } },
    headers: {
      tools: ["Tool", "Right", "Way", "Access", "Vault item", "Guarded hosts", "Guarded commands"],
      knowledge: ["Topic", "Entry sheet", "When to read it"],
      forbidden: ["Forbidden", "Hook", "Target", "Pattern", "Response"],
    },
  },
};

const SECTION_ORDER = ["identity", "tools", "knowledge", "forbidden"];
/** The row of the identity an older manifest still holds, the same word in both languages: read, never written. */
const LEGACY_VERSION_LABEL = "Version";
// The headings only a manifest of the Harness Creator Enterprise has: such a manifest is not this Creator's.
// The one line of this plugin allowed to name them (the bench that looks for them knows it by its mark).
const ENTERPRISE_SECTIONS = new Set(["Carte", "Map", "Objets", "Objects", "Coffre", "Vault", "Propositions à la carte", "Proposals to the map"]); // enterprise-manifest

export class ManifestError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/** An empty manifest model. The version number is not part of it: it lives in plugin.json. */
export function emptyManifest({ id = "", name = "", language = "fr" } = {}) {
  return {
    identity: { id, name, language },
    tools: [],
    knowledge: [],
    forbidden: [],
  };
}

// ── Cells ──────────────────────────────────────────────────────────────

const EMPTY = "-";

function escapeCell(v) {
  return String(v).replace(/\n/g, " ").replace(/\|/g, "\\|");
}

function splitRow(line) {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  const cells = [];
  let cur = "";
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === "\\" && s[i + 1] === "|") {
      cur += "\\|";
      i += 1;
    } else if (s[i] === "|") {
      cells.push(cur);
      cur = "";
    } else cur += s[i];
  }
  cells.push(cur);
  return cells.map((c) => c.trim().replace(/\\\|/g, "|"));
}

const cellText = (v) => (v === "" || v === null || v === undefined ? EMPTY : escapeCell(v));
const cellList = (l) => (l && l.length ? escapeCell(l.join(", ")) : EMPTY);
const cellCode = (v) => (v ? `\`${escapeCell(v)}\`` : EMPTY);
const readCell = (c) => (c === EMPTY ? "" : c);
const readList = (c) =>
  c === EMPTY || c === ""
    ? []
    : c
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
const readCode = (c) => {
  const v = readCell(c);
  return v.startsWith("`") && v.endsWith("`") && v.length >= 2 ? v.slice(1, -1) : v;
};

function table(headers, rows) {
  const out = [`| ${headers.join(" | ")} |`, `|${headers.map(() => "---").join("|")}|`];
  for (const r of rows) out.push(`| ${r.join(" | ")} |`);
  return out.join("\n");
}

// ── Render ─────────────────────────────────────────────────────────────

/**
 * The canonical Markdown of a manifest model. `legacyVersion`: the form an older manifest had,
 * with its "Version" row after the name (only to tell such a file from a hand edit; never written).
 */
export function render(m, { legacyVersion = null } = {}) {
  const lang = LANGUAGES.includes(m.identity.language) ? m.identity.language : "fr";
  const L = LABELS[lang];
  const parts = [L.notice, "", `# ${L.title}`, "", L.about, ""];
  const section = (key, body) => {
    parts.push(`## ${L.sections[key]}`, "", L.intros[key], "", body, "");
  };
  const f = L.fields.identity;
  section(
    "identity",
    table(L.kv, [
      [f.id, cellText(m.identity.id)],
      [f.name, cellText(m.identity.name)],
      ...(legacyVersion === null ? [] : [[LEGACY_VERSION_LABEL, cellText(legacyVersion)]]),
      [f.language, cellText(m.identity.language)],
    ]),
  );
  section(
    "tools",
    table(
      L.headers.tools,
      m.tools.map((t) => [cellText(t.id), cellText(t.right), cellText(t.way), cellText(t.access), cellText(t.item), cellList(t.hosts), cellList(t.commands)]),
    ),
  );
  // Written only when the harness has said what it knows, even that it knows nothing of its own.
  if (Array.isArray(m.knowledge)) section("knowledge", table(L.headers.knowledge, m.knowledge.map((k) => [cellText(k.topic), cellText(k.entry), cellText(k.when)])));
  section(
    "forbidden",
    table(
      L.headers.forbidden,
      m.forbidden.map((x) => [cellText(x.text), cellText(x.hook), cellText(x.target), cellCode(x.pattern), cellText(x.response)]),
    ),
  );
  return `${parts.join("\n").replace(/\n+$/, "")}\n`;
}

// ── Parse ──────────────────────────────────────────────────────────────

function detectLanguage(text) {
  for (const lang of LANGUAGES) {
    if (new RegExp(`^# ${LABELS[lang].title}\\s*$`, "m").test(text)) return lang;
  }
  return null;
}

/** True when a text is a harness manifest (starts with the notice), of this Creator or not. */
export function isManifestText(text) {
  if (typeof text !== "string") return false;
  const first = text.replace(/^\s+/, "").split("\n")[0] ?? "";
  return LANGUAGES.some((l) => first.startsWith(LABELS[l].notice.slice(0, 30)));
}

/**
 * Parses a manifest. Throws a ManifestError (code M01) when the structure
 * cannot be read: unknown title, missing or unknown section, wrong columns.
 * A manifest of the Harness Creator Enterprise is refused with its own message.
 */
export function parse(text) {
  const t = String(text).replace(/\r\n?/g, "\n");
  const lang = detectLanguage(t);
  if (!lang) throw new ManifestError("M01", `Titre du manifest introuvable (attendu « # ${LABELS.fr.title} » ou « # ${LABELS.en.title} »).`);
  const L = LABELS[lang];
  const lines = t.split("\n");
  const sections = {};
  let current = null;
  for (const line of lines) {
    const h = /^##\s+(.+?)\s*$/.exec(line);
    if (h) {
      if (ENTERPRISE_SECTIONS.has(h[1])) {
        // `foreign`: not a broken manifest of this Creator, the manifest of another one. Its guards are not ours.
        throw Object.assign(new ManifestError("M01", `Ce manifest a une section « ${h[1]} » : c'est celui d'un harnais du Harness Creator Enterprise, que ce Creator ne tient pas.`), { foreign: true });
      }
      const key = SECTION_ORDER.find((k) => L.sections[k] === h[1]);
      if (!key) throw new ManifestError("M01", `Section inconnue : « ${h[1]} ».`);
      if (sections[key]) throw new ManifestError("M01", `Section en double : « ${h[1]} ».`);
      sections[key] = [];
      current = key;
      continue;
    }
    if (current && line.trim().startsWith("|")) sections[current].push(splitRow(line));
  }
  for (const key of SECTION_ORDER) {
    if (!sections[key] && !OPTIONAL_SECTIONS.includes(key)) throw new ManifestError("M01", `Section manquante : « ${L.sections[key]} ».`);
  }
  const rowsOf = (key, headers) => {
    const rows = sections[key];
    if (!rows.length) throw new ManifestError("M01", `Section « ${L.sections[key]} » : tableau manquant.`);
    const head = rows[0];
    if (head.join("|") !== headers.join("|")) {
      throw new ManifestError("M01", `Section « ${L.sections[key]} » : colonnes attendues ${headers.join(", ")}, trouvées ${head.join(", ")}.`);
    }
    const body = rows.slice(1).filter((r) => !r.every((c) => /^:?-{3,}:?$/.test(c)));
    for (const r of body) {
      if (r.length !== headers.length) {
        throw new ManifestError("M01", `Section « ${L.sections[key]} » : une ligne a ${r.length} colonnes au lieu de ${headers.length}.`);
      }
    }
    return body;
  };
  const identity = (() => {
    const body = rowsOf("identity", L.kv);
    const fields = L.fields.identity;
    const out = {};
    const byLabel = Object.fromEntries(Object.entries(fields).map(([k, v]) => [v, k]));
    for (const [label, value] of body) {
      // An older manifest: its version row is read and set aside, never an error.
      if (label === LEGACY_VERSION_LABEL) {
        if ("legacyVersion" in out) throw new ManifestError("M01", `Section « ${L.sections.identity} » : champ en double « ${label} ».`);
        out.legacyVersion = value;
        continue;
      }
      const k = byLabel[label];
      if (!k) throw new ManifestError("M01", `Section « ${L.sections.identity} » : champ inconnu « ${label} ».`);
      if (k in out) throw new ManifestError("M01", `Section « ${L.sections.identity} » : champ en double « ${label} ».`);
      out[k] = value;
    }
    for (const [k, label] of Object.entries(fields)) {
      if (!(k in out)) throw new ManifestError("M01", `Section « ${L.sections.identity} » : champ manquant « ${label} ».`);
    }
    return out;
  })();
  const model = {
    identity: {
      id: readCell(identity.id),
      name: readCell(identity.name),
      language: readCell(identity.language),
    },
    tools: rowsOf("tools", L.headers.tools).map(([idc, right, way, access, item, hosts, commands]) => ({
      id: readCell(idc),
      right: readCell(right),
      way: readCell(way),
      access: readCell(access),
      item: readCell(item),
      hosts: readList(hosts),
      commands: readList(commands),
    })),
    knowledge: sections.knowledge ? rowsOf("knowledge", L.headers.knowledge).map(([topic, entry, when]) => ({ topic: readCell(topic), entry: readCell(entry), when: readCell(when) })) : null,
    forbidden: rowsOf("forbidden", L.headers.forbidden).map(([text, hook, target, pattern, response]) => ({
      text: readCell(text),
      hook: readCell(hook),
      target: readCell(target),
      pattern: readCode(pattern),
      response: readCell(response),
    })),
  };
  // Not enumerable: a model written out (JSON, a copy) never carries it.
  if ("legacyVersion" in identity) Object.defineProperty(model, "legacyVersion", { value: readCell(identity.legacyVersion), enumerable: false });
  return model;
}

// ── Validate ───────────────────────────────────────────────────────────

/**
 * Checks the values of a manifest model. Returns a list of
 * { code, message }: M02 a value out of what is allowed, M03 a duplicate.
 */
export function validateModel(m) {
  const errors = [];
  const err = (code, message) => errors.push({ code, message });
  const i = m.identity;
  if (!ID_RE.test(i.id) || i.id.length > 60) err("M02", `Identifiant « ${i.id} » : minuscules, chiffres et tirets, 60 caractères au plus.`);
  if (!i.name) err("M02", "Nom manquant.");
  if (!LANGUAGES.includes(i.language)) err("M02", `Langue « ${i.language} » : fr ou en.`);
  for (const t of m.tools) {
    if (!TOOL_RE.test(t.id)) err("M02", `Outil « ${t.id} » : minuscules, chiffres, points et tirets.`);
    if (!RIGHTS.includes(t.right)) err("M02", `Outil « ${t.id} » : le droit vaut ${RIGHTS.join(" ou ")}.`);
    if (!WAYS.includes(t.way)) err("M02", `Outil « ${t.id} » : la voie vaut ${WAYS.join(", ")}.`);
    if (!ACCESSES.includes(t.access)) err("M02", `Outil « ${t.id} » : l'accès vaut ${ACCESSES.join(" ou ")}.`);
    if (t.access === "compte" && t.item) err("M02", `Outil « ${t.id} » : un accès par compte n'a pas d'item du coffre.`);
    if (t.access === "projet" && t.item) err("M02", `Outil « ${t.id} » : une clé qui vit dans le projet n'a pas d'item du coffre.`);
    for (const h of t.hosts) if (!/^[a-z0-9.*-]+(:\d+)?$/i.test(h)) err("M02", `Outil « ${t.id} » : hôte gardé « ${h} » invalide.`);
  }
  const ids = m.tools.map((x) => x.id);
  for (const d of new Set(ids.filter((x, k) => ids.indexOf(x) !== k))) err("M03", `Outil « ${d} » en double.`);
  if (Array.isArray(m.knowledge)) {
    for (const k of m.knowledge) {
      if (!ID_RE.test(k.topic)) err("M02", `Thème « ${k.topic} » : minuscules, chiffres et tirets.`);
      const prefix = `${KNOWLEDGE_ROOT}/${k.topic}/`;
      if (!k.entry.startsWith(prefix) || !k.entry.endsWith(".md") || k.entry.split("/").some((s) => s === ".." || s === "." || s === "")) {
        err("M02", `Thème « ${k.topic} » : la fiche d'entrée est un fichier .md de son dossier, ${prefix}.`);
      }
      if (!k.when) err("M02", `Thème « ${k.topic} » : dire quand la lire.`);
    }
    const topics = m.knowledge.map((k) => k.topic);
    for (const d of new Set(topics.filter((x, k) => topics.indexOf(x) !== k))) err("M03", `Thème « ${d} » en double.`);
  }
  const texts = m.forbidden.map((x) => x.text);
  for (const x of m.forbidden) {
    if (!x.text) err("M02", "Un interdit sans texte.");
    if (!ID_RE.test(x.hook)) err("M02", `Interdit « ${x.text} » : le garde-fou « ${x.hook} » doit être un nom de fichier de hooks/ (sans .mjs).`);
    if (x.hook === "guard-forbidden") {
      if (!TARGETS.includes(x.target)) err("M02", `Interdit « ${x.text} » : la cible vaut ${TARGETS.join(" ou ")}.`);
      if (!RESPONSES.includes(x.response)) err("M02", `Interdit « ${x.text} » : la réponse vaut ${RESPONSES.join(" ou ")}.`);
      if (!x.pattern) err("M02", `Interdit « ${x.text} » : un motif est attendu.`);
    }
    if (x.target && !TARGETS.includes(x.target)) err("M02", `Interdit « ${x.text} » : la cible vaut ${TARGETS.join(" ou ")}.`);
    if (x.response && !RESPONSES.includes(x.response)) err("M02", `Interdit « ${x.text} » : la réponse vaut ${RESPONSES.join(" ou ")}.`);
    if (x.pattern) {
      if (x.pattern.includes("`")) err("M02", `Interdit « ${x.text} » : le motif ne peut pas contenir d'accent grave.`);
      try {
        new RegExp(x.pattern, "i");
      } catch {
        err("M02", `Interdit « ${x.text} » : le motif n'est pas une expression valide.`);
      }
    }
  }
  for (const d of new Set(texts.filter((x, k) => texts.indexOf(x) !== k))) err("M03", `Interdit « ${d} » en double.`);
  return errors;
}

/**
 * Reads and checks a manifest text. Returns { model, errors, canonical, legacyVersion }:
 * `canonical` is false when the file is not what the script would write. An older manifest
 * with its "Version" row is canonical when it is what the script wrote then: the row alone is
 * not a hand edit. `legacyVersion`: the number that row says, or null.
 */
export function inspect(text) {
  let model;
  try {
    model = parse(text);
  } catch (e) {
    if (e instanceof ManifestError) return { model: null, errors: [{ code: e.code, message: e.message }], canonical: false };
    throw e;
  }
  const errors = validateModel(model);
  const normalized = String(text).replace(/\r\n?/g, "\n");
  const legacyVersion = model.legacyVersion ?? null;
  const canonical = (legacyVersion === null ? render(model) : render(model, { legacyVersion })) === normalized;
  return { model, errors, canonical, legacyVersion };
}

/** Path of the manifest of a harness folder. */
export const manifestPath = (dir) => join(dir, MANIFEST_FILE);

/** Reads the manifest of a harness folder, or null when absent. */
export function loadManifest(dir) {
  const text = readText(manifestPath(dir));
  if (text === null) return null;
  return parse(text);
}

/** Writes a manifest model after checking it. Throws on invalid values. */
export function saveManifest(dir, model) {
  const errors = validateModel(model);
  if (errors.length) {
    const e = new ManifestError(errors[0].code, errors.map((x) => x.message).join("\n"));
    e.errors = errors;
    throw e;
  }
  writeText(manifestPath(dir), render(model));
}
