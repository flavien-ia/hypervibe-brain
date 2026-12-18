// knowledge.mjs - What a harness knows of its job, kept apart from its skills.
//
// A harness keeps in its `knowledge` folder what only it needs to know: one folder per topic,
// knowledge/<topic>/, with an entry sheet that says what the topic holds and when to read it.
// The manifest declares each topic (section Knowledge). The test that decides whether a fact
// stays: if it changes, how many harnesses must be corrected? One, it stays here. Several, it
// leaves (to the harness expert of the subject or of a tool, to the person's own notes).
//
// Claude learns that the knowledge exists, even when no skill of the job runs, through one skill of
// the harness, knowledge-<id>, whose description lists the topics and when to read them. Measured on
// 2026-12-15: without it a question outside the skills never reads the entry sheet (0 of 24); with
// it, 24 of 24, and never a wrong read. It is written here from the section Knowledge of the
// manifest, at each change of the section, never by hand: the control says when it drifts.
//
// This module also reads the gaps between the folder and the manifest.

import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { listFiles, normalizeText, readText, writeText } from "./fs.mjs";
import { KNOWLEDGE_ROOT } from "./manifest.mjs";
import { MAX_NAME, MAX_SKILL_DESCRIPTION } from "./skills.mjs";

/**
 * The files of the knowledge folder and the topics of the manifest, side by side.
 * `knowledge` is the section of the manifest: an array, or null when it has none.
 * Returns { files, missing: [{ topic, entry }], undeclared: [file] }.
 */
export function knowledgeGaps(dir, knowledge) {
  const root = join(dir, KNOWLEDGE_ROOT);
  const files = existsSync(root) ? listFiles(root).map((f) => `${KNOWLEDGE_ROOT}/${f}`) : [];
  const topics = Array.isArray(knowledge) ? knowledge : [];
  const missing = topics.filter((k) => !existsSync(join(dir, k.entry))).map((k) => ({ topic: k.topic, entry: k.entry }));
  const undeclared = files.filter((f) => !topics.some((k) => f.startsWith(`${KNOWLEDGE_ROOT}/${k.topic}/`)));
  return { files, missing, undeclared };
}

// ── The knowledge skill ───────────────────────────────────────────────

/** The name of the knowledge skill of a harness. */
export const knowledgeSkillName = (id) => `knowledge-${id}`;
/** The line that marks the knowledge skill as written by the script. */
export const KNOWLEDGE_SKILL_MARK = "<!-- Written by the manifest script from the section Knowledge of the manifest. Never edited by hand. -->";

const DOC = {
  fr: (name, skill) => `# /${skill}

Dit à Claude ce que le harnais ${name} sait de son métier, pour qu'il lise la bonne fiche même quand aucune autre skill du harnais ne sert.

## Quand l'utiliser

Vous n'avez pas à la lancer : Claude la prend de lui-même dès qu'une question touche l'un des thèmes du harnais. Vous pouvez aussi la taper pour voir ce que le harnais sait.

## Comment ça se passe

1. Claude reconnaît le thème de la question.
2. Il lit la fiche d'entrée de ce thème, dans le dossier knowledge du harnais.
3. Il répond à partir d'elle, jamais de mémoire.

## Ce que ça crée pour vous

- Rien : elle lit, elle n'écrit pas
- Elle est réécrite par le Creator à chaque thème déclaré ou retiré, jamais à la main

## Prérequis

Au moins un thème déclaré au manifest du harnais.
`,
  en: (name, skill) => `# /${skill}

Tells Claude what the harness ${name} knows of its job, so that it reads the right sheet even when no other skill of the harness runs.

## When to use it

You do not have to run it: Claude takes it on its own as soon as a question touches one of the topics of the harness. You may also type it to see what the harness knows.

## How it works

1. Claude recognises the topic of the question.
2. It reads the entry sheet of that topic, in the knowledge folder of the harness.
3. It answers from it, never from memory.

## What it creates for you

- Nothing: it reads, it does not write
- It is written again by the Creator each time a topic is declared or removed, never by hand

## Prerequisites

At least one topic declared in the manifest of the harness.
`,
};

/** True when the file holds this text, whatever its line endings (git may lay them the Windows way). */
const sameText = (file, text) => {
  const t = readText(file);
  return t !== null && normalizeText(t) === normalizeText(text);
};

const plain = (s) => String(s).replace(/"/g, "'").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();

/**
 * The files of the knowledge skill of a manifest model: { name, files: { "SKILL.md", "DOC.md", "DOC.fr.md" } },
 * or null when the harness declares no topic. Throws when the name or the description would not
 * hold in a skill (the message says what to shorten).
 */
export function knowledgeSkill(m) {
  const topics = Array.isArray(m?.knowledge) ? m.knowledge : [];
  if (!topics.length) return null;
  const id = m.identity.id;
  const name = knowledgeSkillName(id);
  if (name.length > MAX_NAME) throw new Error(`Le nom de la skill de connaissance, ${name}, dépasse ${MAX_NAME} caractères : l'identifiant du harnais est trop long pour elle.`);
  const harness = plain(m.identity.name || id);
  const listed = topics.map((k) => `${k.topic} (${plain(k.when)})`).join("; ");
  const description = `What the harness ${harness} knows of its job, apart from its skills: ${listed}. Use as soon as a question touches these subjects, even outside a skill of the harness.`;
  if (description.length > MAX_SKILL_DESCRIPTION) {
    throw new Error(`La description de la skill de connaissance ferait ${description.length} caractères (au plus ${MAX_SKILL_DESCRIPTION}) : raccourcissez les « quand la lire » des thèmes, ou regroupez des thèmes.`);
  }
  const rows = topics.map((k) => `| ${k.topic} | \${CLAUDE_SKILL_DIR}/../../${k.entry} | ${plain(k.when).replace(/\|/g, "/")} |`).join("\n");
  const skill = `---
name: ${name}
description: "${description}"
---

${KNOWLEDGE_SKILL_MARK}

# What the harness ${harness} knows

Read the entry sheet of the topic the question touches, then answer from it, never from memory. Each entry sheet says what else its folder holds. When the question touches no topic below, this skill has nothing to add.

| Topic | Entry sheet | When to read it |
|---|---|---|
${rows}
`;
  // Every skill of this Creator carries its documentation in French and in English.
  return { name, files: { "SKILL.md": skill, "DOC.md": DOC.en(harness, name), "DOC.fr.md": DOC.fr(harness, name) } };
}

/**
 * Puts the knowledge skill of a harness in step with its manifest: written when a topic is
 * declared, rewritten when a topic changes, removed when none is left. Returns
 * { state: "written" | "same" | "removed" | "none", name }.
 */
export function syncKnowledgeSkill(dir, m) {
  const name = knowledgeSkillName(m.identity.id);
  const folder = join(dir, "skills", name);
  const wanted = knowledgeSkill(m);
  if (!wanted) {
    if (!existsSync(folder)) return { state: "none", name };
    rmSync(folder, { recursive: true, force: true });
    return { state: "removed", name };
  }
  const same = Object.entries(wanted.files).every(([f, text]) => sameText(join(folder, f), text));
  if (same) return { state: "same", name };
  for (const [f, text] of Object.entries(wanted.files)) writeText(join(folder, f), text);
  return { state: "written", name };
}

/**
 * How the knowledge skill of a harness stands against its manifest: { name, expected (boolean),
 * present (boolean), current (boolean: its files are what the script writes) }.
 */
export function knowledgeSkillState(dir, m) {
  const name = knowledgeSkillName(m.identity.id);
  const folder = join(dir, "skills", name);
  let wanted = null;
  try {
    wanted = knowledgeSkill(m);
  } catch {
    wanted = null;
  }
  const present = existsSync(join(folder, "SKILL.md"));
  const current = wanted ? Object.entries(wanted.files).every(([f, text]) => sameText(join(folder, f), text)) : !present;
  return { name, expected: !!wanted, present, current };
}
