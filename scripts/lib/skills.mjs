// skills.mjs - Reads the skills of a plugin and checks what the upload
// dialog of Claude Desktop and the documentation format require.
//
// Known limits of the "Upload a plugin" dialog: a plugin description of 500
// characters at most, a skill description of 1024 at most and without any
// chevron, a skill name of 64 characters at most in lowercase letters,
// digits and hyphens, equal to its folder. Internal skills start with `_`.

import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseFrontmatter } from "./frontmatter.mjs";
import { readText } from "./fs.mjs";

export const MAX_PLUGIN_DESCRIPTION = 500;
export const MAX_SKILL_DESCRIPTION = 1024;
export const MAX_NAME = 64;
export const SKILL_NAME_RE = /^_?[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const DOC_SECTIONS = {
  "DOC.fr.md": ["Quand l'utiliser", "Comment ça se passe", "Ce que ça crée pour vous", "Prérequis"],
  "DOC.md": ["When to use it", "How it works", "What it creates for you", "Prerequisites"],
};

/** The skills of a plugin folder: [{ name (folder), dir, file, text, fm, internal }]. */
export function listSkills(root) {
  const base = join(root, "skills");
  if (!existsSync(base)) return [];
  return readdirSync(base)
    .filter((n) => statSync(join(base, n)).isDirectory())
    .sort()
    .map((name) => {
      const dir = join(base, name);
      const file = join(dir, "SKILL.md");
      const text = readText(file);
      return { name, dir, file, text, fm: text === null ? null : parseFrontmatter(text), internal: name.startsWith("_") };
    });
}

/** Problems of a skill's frontmatter: [message]. */
export function frontmatterProblems(skill) {
  const p = [];
  if (skill.text === null) return ["SKILL.md manquant."];
  if (!skill.fm) return ["SKILL.md sans en-tête (frontmatter) : name et description manquent."];
  const { name, description } = skill.fm;
  if (!name) p.push("name manquant dans l'en-tête.");
  else {
    if (name !== skill.name) p.push(`name « ${name} » différent du dossier « ${skill.name} ».`);
    if (name.length > MAX_NAME) p.push(`name de ${name.length} caractères (au plus ${MAX_NAME}).`);
    if (!SKILL_NAME_RE.test(name)) p.push(`name « ${name} » : minuscules, chiffres et tirets seulement.`);
  }
  if (!description) p.push("description manquante dans l'en-tête.");
  else {
    if (description.length > MAX_SKILL_DESCRIPTION) p.push(`description de ${description.length} caractères (au plus ${MAX_SKILL_DESCRIPTION}).`);
    if (/[<>]/.test(description)) p.push("description avec un chevron (< ou >) : Claude Desktop refuse alors tout le plugin.");
  }
  return p;
}

const CURLY = new RegExp(`[${String.fromCharCode(0x2018, 0x2019)}]`, "g");
const apostrophes = (s) => s.replace(CURLY, "'");

/** Problems of the user documentation of a visible skill: [message]. */
export function docProblems(skill) {
  if (skill.internal) return [];
  const p = [];
  for (const [file, sections] of Object.entries(DOC_SECTIONS)) {
    const t = readText(join(skill.dir, file));
    if (t === null) {
      p.push(`${file} manquant.`);
      continue;
    }
    const first = t.split("\n").find((l) => l.trim()) ?? "";
    if (first.trim() !== `# /${skill.name}`) p.push(`${file} : le titre doit être « # /${skill.name} ».`);
    const heads = new Set(
      t
        .split("\n")
        .filter((l) => /^##\s/.test(l))
        .map((l) => apostrophes(l.replace(/^##\s+/, "").trim())),
    );
    for (const s of sections) if (!heads.has(s)) p.push(`${file} : section « ${s} » manquante.`);
  }
  return p;
}

// ── The rules of use of a job skill ──────────────────────────────────
// The CLAUDE.md of a harness is not loaded for the people who install it:
// Claude Code loads a CLAUDE.md only as project instructions, for whoever
// works in the harness folder (the one who builds it). What must hold at use
// time therefore lives in the skills themselves. Two rules go in every job
// skill, as a fixed block the control recognises by their two leads.

export const USE_RULES_HEADING = "## Rules of use";
export const USE_RULES = [
  {
    label: "la source de vérité",
    lead: "The source of truth.",
    text: "For each piece of data, say which tool holds the reference and read it there, never in a copy and never from memory. When that tool cannot be reached, say so and stop instead of answering from elsewhere.",
  },
  {
    label: "un résultat avec sa preuve",
    lead: "A result with its proof.",
    text: "Announce a result with what proves it: where it was read, when, and the figure or the line itself. Never say that something is done or checked without it.",
  },
];

const ruleLine = (r) => `- **${r.lead}** ${r.text}`;

/** The block as the Creator writes it in a job skill. */
export const useRulesBlock = () => [USE_RULES_HEADING, "", ...USE_RULES.map(ruleLine)].join("\n");

/** True for a skill of the job: visible, and not one of the standard skills of every harness. */
export const needsUseRules = (skill, standard = []) => !skill.internal && !standard.includes(skill.name) && skill.text !== null;

/** The rules of use a skill's text does not carry (recognised by their lead in bold). */
export function missingUseRules(text) {
  const t = String(text ?? "").toLowerCase();
  return USE_RULES.filter((r) => !t.includes(`**${r.lead.toLowerCase()}**`));
}

/**
 * The text of a skill with the rules of use it lacks: under the heading when
 * it is there, otherwise as a new block right after the Communication block
 * (before the next section), or at the end.
 */
export function addUseRules(text) {
  const missing = missingUseRules(text);
  if (!missing.length) return text;
  const crlf = String(text).includes("\r\n");
  const lines = String(text).split(/\r?\n/);
  const at = lines.findIndex((l) => l.trim().toLowerCase() === USE_RULES_HEADING.toLowerCase());
  if (at !== -1) {
    let i = at + 1;
    while (i < lines.length && !lines[i].trim()) i += 1;
    lines.splice(i, 0, ...missing.map(ruleLine));
    if (i === at + 1) lines.splice(i, 0, "");
  } else {
    const block = [USE_RULES_HEADING, "", ...USE_RULES.map(ruleLine), ""];
    const isHead = (l) => /^##\s/.test(l);
    const comm = lines.findIndex((l) => /^##\s+Communication\s*$/i.test(l));
    let fence = false;
    let target = -1;
    for (let i = comm === -1 ? 0 : comm + 1; i < lines.length; i += 1) {
      if (/^\s*(```|~~~)/.test(lines[i])) fence = !fence;
      if (!fence && isHead(lines[i])) {
        target = i;
        break;
      }
    }
    if (target === -1) {
      while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
      lines.push("", ...block);
    } else lines.splice(target, 0, ...block);
  }
  return lines.join(crlf ? "\r\n" : "\n");
}

// ── The common skills that carry the harness's name ──────────────────
//
// The start skill and the update skill of a harness carry the harness's name: `start-<id>`,
// `update-<id>`. Typed alone, `start` or `update` would be the same word in every harness a
// person has installed: on Codex, OpenCode and Antigravity a skill is called by its name alone,
// without the plugin's (decisions of 2026-12-10). The Creator is a harness too: the rule holds
// for its own skills. A harness born before holds `start` and `update`: they are still read,
// and the Creator offers to rename them.

/** The common skills that carry the harness's name. Their role is also the name they bore before. */
export const NAMED_SKILLS = ["start", "update"];

/** The longest identifier of a harness: `update-<id>`, the longest of the two names, holds in a skill name. */
// `knowledge-<id>`, the skill the Creator writes when the harness declares a topic of knowledge, is the longest (2026-12-15).
export const MAX_ID = MAX_NAME - Math.max(...[...NAMED_SKILLS, "knowledge"].map((role) => role.length + 1));

/** The name of a common skill in the harness of this identifier: `<role>-<id>` for the two that carry it, the role itself for any other. */
export const commonSkillName = (role, id) => (id && NAMED_SKILLS.includes(role) ? `${role}-${id}` : role);

/** The folder of a common skill in this harness: its own name when it is there, the older one otherwise. */
export function commonSkillFolder(root, role, id) {
  const own = commonSkillName(role, id);
  if (own !== role && !existsSync(join(root, "skills", own, "SKILL.md")) && existsSync(join(root, "skills", role, "SKILL.md"))) return role;
  return own;
}

/** The roles whose skill still bears its older name in this harness. */
export const skillsToRename = (root, id) => NAMED_SKILLS.filter((role) => commonSkillName(role, id) !== role && commonSkillFolder(root, role, id) === role);

// ── What an adopted plugin keeps as its own, and what it leaves out ──
//
// A plugin written by hand, then adopted, is not a harness born from the template. It already
// has its start skill and its update skill: they are its author's, never the template's. And it
// does not carry everything a job harness carries: only the guard its manifest needs unless its
// author asked for the others, no archiver when it has its own build script, no update script
// when it keeps its own update. Both are noted in one small file at the root of the harness,
// one path per line (`#` for a comment):
//   skills/start-<id>/         a common skill kept as its author wrote it: the Creator does not
//                              compare it with its template, and never replaces it;
//   !hooks/guard-secrets.mjs   a guard, a script or a text of the Creator (the text that sets the
//                              vault up, next to the start skill) this harness chose not to carry:
//                              the Creator does not ask for it, and never lays it again.
// The file ships with the harness: its own controls read it, wherever it is installed.

export const KEEP_FILE = ".harnesskeep";

const KEEP_NOTICE = {
  fr: [
    "# Ce que ce harnais garde à lui, et ce qu'il a choisi de ne pas porter. Un chemin par ligne.",
    "# Une skill listée ici est celle de son auteur : le Harness Creator ne la compare pas à son gabarit et ne la remplace jamais.",
    "# Une ligne qui commence par ! nomme un garde-fou, un script ou un texte du Creator que ce harnais ne porte pas : le Creator ne le réclame pas et ne le repose pas.",
  ],
  en: [
    "# What this harness keeps as its own, and what it chose not to carry. One path per line.",
    "# A skill listed here is its author's: the Harness Creator does not compare it with its template and never replaces it.",
    "# A line starting with ! names a guard, a script or a text of the Creator this harness does not carry: the Creator does not ask for it and never lays it again.",
  ],
};

const keepLines = (root) =>
  (readText(join(root, KEEP_FILE)) ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
const cleanPath = (l) => l.replace(/^\.\//, "").replace(/\/+$/, "");

/** The paths a harness keeps as its own, with forward slashes and without an ending slash. */
export const keptPaths = (root) => keepLines(root).filter((l) => !l.startsWith("!")).map(cleanPath);

/** The files of the Creator a harness chose not to carry (the lines starting with `!`). */
export const leftOut = (root) => keepLines(root).filter((l) => l.startsWith("!")).map((l) => cleanPath(l.slice(1).trim()));

/** True when the harness keeps this skill folder as its own. */
export const keepsSkill = (root, folder) => keptPaths(root).includes(`skills/${folder}`);

/**
 * The text of the file once these skill folders are kept and these files left out too: what
 * was there stays, nothing is listed twice. `why`: a comment to write just before a line it adds,
 * keyed by its path as written (`skills/<folder>/` or the path left out, without its `!`).
 */
export function keepText(root, folders, language = "fr", left = [], why = {}) {
  const before = readText(join(root, KEEP_FILE));
  const lines = before === null ? [...(KEEP_NOTICE[language] ?? KEEP_NOTICE.fr)] : before.replace(/\n+$/, "").split("\n");
  const kept = new Set(keptPaths(root));
  const out = new Set(leftOut(root));
  const add = (key, line) => {
    if (why[key]) lines.push(`# ${why[key]}`);
    lines.push(line);
  };
  for (const f of folders) if (!kept.has(`skills/${f}`)) add(`skills/${f}/`, `skills/${f}/`);
  for (const f of left) if (!out.has(f)) add(f, `!${f}`);
  return `${lines.join("\n")}\n`;
}
