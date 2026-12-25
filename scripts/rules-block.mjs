#!/usr/bin/env node
// rules-block.mjs - The brain's rules for the person's AI, kept by the plugin
// in the file of instructions the AI platform reads (hosts.json: Claude Code's
// global CLAUDE.md, another platform's own AGENTS.md), between two marks. What
// must be there without being looked for: a rule so that a skill that writes
// data a source of the brain reads is never forgotten by the hub (P7, phase
// H), and, once the memory of the AI lives in the brain (memory.mjs lock on),
// a second one that says where to write it instead. Written by the MCP server
// at each start, once a brain exists (mcp.mjs, HVBRAIN_RULES_BLOCK=off stops
// it), and by memory.mjs lock; run by hand to refresh it.
//
// The block is the plugin's: between its marks it is rewritten as a whole.
// The person's own rules live outside it.
//
//   node scripts/rules-block.mjs [--lang fr|en] [--file <CLAUDE.md>] [--dry]

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { hostId, hostPath, memoryOf } from "./hosts.mjs";
import { HOME, PLUGIN_ROOT, userConfig, writeFileAtomic } from "./lib.mjs";
import { brainLang, osLang } from "./i18n.mjs";

export const OPEN = "<!-- hypervibe-brain:rules -->";
export const CLOSE = "<!-- /hypervibe-brain:rules -->";

const TEXT = {
  fr: [
    "## Règles du brain (Hypervibe Brain)",
    "",
    "Bloc tenu par le plugin du brain : il est réécrit à chaque mise à jour, vos propres règles vivent en dehors.",
    "",
    "- **Une skill qui écrit de la donnée que le brain lit se déclare à sa source.** Quand tu crées ou modifies une skill qui écrit dans une base, un dossier ou un outil qu'une source du brain lit, propose d'ajouter la skill au `after` de cette source (`sources/<nom>/source.json`, `\"after\": [\"skill:<nom de la skill>\"]`) : c'est ce qui fait tourner la source au moment où la donnée bouge. Sans cela, la source attend le passage du soir, et la lettre du dimanche signale l'oubli.",
  ],
  en: [
    "## The brain's rules (Hypervibe Brain)",
    "",
    "A block kept by the brain's plugin: rewritten at each update, your own rules live outside it.",
    "",
    "- **A skill that writes data the brain reads is declared to its source.** When you create or change a skill that writes into a database, a folder or a tool that a source of the brain reads, offer to add the skill to that source's `after` (`sources/<name>/source.json`, `\"after\": [\"skill:<skill name>\"]`): that is what runs the source when the data moves. Without it, the source waits for the evening, and the Sunday letter points out the miss.",
  ],
};

// THE MEMORY LIVES IN THE BRAIN (2026-11-20): said only once the person chose
// it (memory.mjs lock on). The hook refuses the write; this rule says where
// the thing goes instead, and that the brain is read before a task.
const MEMORY = {
  fr: "- **La mémoire vit dans le brain.** Ce que tu apprends de la personne, de ses projets, de ses décisions et de tes propres erreurs ne s'écrit plus dans les dossiers de mémoire de Claude (`~/.claude/projects/<projet>/memory/`), que le plugin garde fermés : écris-le dans le brain avec `/brain:capture` (une règle ou un piège appris est une leçon, un choix de la personne une décision, ce qu'un client ou un lecteur a dit de son travail un retour). Avant une tâche, cherche dans le brain les leçons qui la concernent.",
  en: "- **The memory lives in the brain.** What you learn of the person, of their projects, of their decisions and of your own mistakes is no longer written in Claude's memory folders (`~/.claude/projects/<project>/memory/`), which the plugin keeps closed: write it in the brain with `/brain:capture` (a rule or a trap learnt is a lesson, a choice of theirs a decision, what a client or a reader said of their work a feedback). Before a task, look in the brain for the lessons that apply to it.",
};
// (Each AI is told of its own memory: Codex's is one folder, switched off whole;
// of one whose memory the plugin does not know, nothing is named.)
const MEMORY_CODEX = {
  fr: "- **La mémoire vit dans le brain.** Ce que tu apprends de la personne, de ses projets, de ses décisions et de tes propres erreurs ne s'écrit plus dans la mémoire de Codex (`~/.codex/memories`), que le plugin garde éteinte : écris-le dans le brain avec `/brain:capture` (une règle ou un piège appris est une leçon, un choix de la personne une décision, ce qu'un client ou un lecteur a dit de son travail un retour). Avant une tâche, cherche dans le brain les leçons qui la concernent.",
  en: "- **The memory lives in the brain.** What you learn of the person, of their projects, of their decisions and of your own mistakes is no longer written in Codex's own memory (`~/.codex/memories`), which the plugin keeps switched off: write it in the brain with `/brain:capture` (a rule or a trap learnt is a lesson, a choice of theirs a decision, what a client or a reader said of their work a feedback). Before a task, look in the brain for the lessons that apply to it.",
};
const MEMORY_OPENCODE = {
  fr: MEMORY_CODEX.fr.replace("la mémoire de Codex (`~/.codex/memories`)", "la mémoire d'OpenCode (`~/.local/share/opencode/files/memory`)"),
  en: MEMORY_CODEX.en.replace("Codex's own memory (`~/.codex/memories`)", "OpenCode's own memory (`~/.local/share/opencode/files/memory`)"),
};
// (Antigravity has no switch: what the app writes there by itself is brought in as it comes.)
const MEMORY_ANTIGRAVITY = {
  fr: MEMORY_CODEX.fr.replace("la mémoire de Codex (`~/.codex/memories`), que le plugin garde éteinte :", "les Knowledge Items d'Antigravity (`~/.gemini/antigravity/knowledge`) :"),
  en: MEMORY_CODEX.en.replace("Codex's own memory (`~/.codex/memories`), which the plugin keeps switched off:", "Antigravity's Knowledge Items (`~/.gemini/antigravity/knowledge`):"),
};
const MEMORY_OTHER = {
  fr: "- **La mémoire vit dans le brain.** Ce que tu apprends de la personne, de ses projets, de ses décisions et de tes propres erreurs ne s'écrit plus dans ta propre mémoire : écris-le dans le brain avec `/brain:capture` (une règle ou un piège appris est une leçon, un choix de la personne une décision, ce qu'un client ou un lecteur a dit de son travail un retour). Avant une tâche, cherche dans le brain les leçons qui la concernent.",
  en: "- **The memory lives in the brain.** What you learn of the person, of their projects, of their decisions and of your own mistakes is no longer written in a memory of your own: write it in the brain with `/brain:capture` (a rule or a trap learnt is a lesson, a choice of theirs a decision, what a client or a reader said of their work a feedback). Before a task, look in the brain for the lessons that apply to it.",
};
const memoryLines = (/** @type {string} */ l) => {
  if (memoryOf(userConfig()).lock !== true) return [];
  const text = { claude: MEMORY, codex: MEMORY_CODEX, opencode: MEMORY_OPENCODE, antigravity: MEMORY_ANTIGRAVITY }[hostId()] ?? MEMORY_OTHER;
  return [l === "fr" ? text.fr : text.en];
};

// THE KEYS ARE LISTED IN THE BRAIN (2026-11-28): said once the brain holds a
// list of them (keys.mjs sync). Where the plugin is, written whole: the block
// is written again at each update of the plugin, so the path follows it.
// APPROVING WHAT WAITS (2026-11-29): the sentence the person is told to say
// (the alert, the weekly letter) must lead any AI to the one command that asks
// them in the conversation. Where the plugin is, written whole.
const approvalRule = (/** @type {string} */ l) => {
  const cmd = `node "${PLUGIN_ROOT.replaceAll("\\", "/")}/scripts/trust.mjs" chat`;
  return l === "fr"
    ? `- **Quand la personne demande d'approuver ce qui attend dans son brain** (« approuve ce qui attend dans mon brain »), lance \`${cmd}\`, seule sur sa ligne : la plateforme lui montre ce qui a changé et c'est elle qui clique sur Autoriser. Tu ne réponds jamais à cette confirmation à sa place. Si la commande est refusée faute de confirmation possible, lance \`trust.mjs window\` (une fenêtre où elle tape oui ou non).`
    : `- **When the person asks to approve what waits in their brain** ("approve what waits in my brain"), run \`${cmd}\`, alone on its line: the platform shows them what changed and they click Allow. You never answer that confirmation for them. If the command is refused because no confirmation can be shown, run \`trust.mjs window\` (a window where they type yes or no).`;
};
const keysRule = (/** @type {string} */ l) => {
  const cmd = `node "${PLUGIN_ROOT.replaceAll("\\", "/")}/scripts/keys.mjs" state --name <ITEM>`;
  return l === "fr"
    ? `- **Les clés de l'IA sont listées dans le brain**, avec à quoi sert chacune, comment s'en servir et les skills qui la nomment, jamais une valeur : \`${cmd}\` (sans \`--name\`, toutes). Avant de dire « je n'ai pas accès à X » ou de chercher comment appeler un service, regarde là. Une clé ajoutée au coffre se relève (\`keys.mjs sync\`, le coffre ouvert) et se décrit (\`keys.mjs describe <ITEM> --what "..." --how "..."\`).`
    : `- **The AI's keys are listed in the brain**, with what each is for, how to use it and the skills that name it, never a value: \`${cmd}\` (without \`--name\`, all of them). Before saying "I have no access to X" or looking for how to call a service, look there. A key added to the vault is read in (\`keys.mjs sync\`, the vault open) and described (\`keys.mjs describe <ITEM> --what "..." --how "..."\`).`;
};
/**
 * The keys in the vault, by service, in one line: the AI knows what it has at
 * hand without reading the list (2026-11-28, the person's wish: a list of the
 * tools' names stays in sight). "Brevo (BREVO, BREVO_TEST), Neon, ..."; a key
 * gone from the vault is left out. Empty when the brain holds no list.
 */
const keysInSight = () => {
  try {
    const brain = userConfig().brain;
    if (!brain) return "";
    const j = JSON.parse(readFileSync(join(String(brain), "executive", "keys.json"), "utf8"));
    /** @type {Map<string, string[]>} */
    const by = new Map();
    for (const [name, k] of Object.entries(j?.keys ?? {})) {
      if (k?.gone) continue;
      const service = String(k?.service || name).replace(/[\s,()]+/g, " ").trim().slice(0, 40);
      if (!by.has(service)) by.set(service, []);
      by.get(service)?.push(name);
    }
    return [...by]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([service, names]) => (names.length === 1 && names[0] === service ? service : `${service} (${names.sort().join(", ")})`))
      .join(", ");
  } catch {
    return "";
  }
};
const keysLines = (/** @type {string} */ l) => {
  const list = keysInSight();
  if (!list) return [];
  return [keysRule(l), l === "fr" ? `  Au coffre, par service : ${list}.` : `  In the vault, by service: ${list}.`];
};

// A SKILL IS CHANGED WHERE IT LIVES (2026-12-06): said once the brain keeps the
// person's skills or scripts (executive.mjs). The platform's own folder holds
// only a link to each, and the platform protects that folder: a change made
// through the link is asked to the person each time, where the same change at
// the skill's address in the brain is a change in a folder the AI works in
// (access.mjs). The brain's folder is written whole.
const skillsLines = (/** @type {string} */ l) => {
  try {
    const brain = userConfig().brain;
    if (!brain) return [];
    const floor = join(String(brain), "executive");
    if (!existsSync(join(floor, "skills")) && !existsSync(join(floor, "scripts"))) return [];
    const at = String(brain).replaceAll("\\", "/").replace(/\/+$/, "");
    const linked = hostPath("skills");
    const platform = linked ? `~/${linked.slice(HOME.length).replaceAll("\\", "/").replace(/^\/+/, "")}` : "~/.claude/skills";
    return [
      l === "fr"
        ? `- **Une skill ou un script de la personne se modifie à son adresse dans le brain** (\`${at}/executive/skills/<nom>/\`, \`${at}/executive/scripts/\`), jamais par le dossier de la plateforme (\`${platform}/<nom>\`), qui n'est qu'un lien vers elle : la plateforme protège son propre dossier et ferait confirmer chaque modification.`
        : `- **A skill or a script of the person's is changed at its address in the brain** (\`${at}/executive/skills/<name>/\`, \`${at}/executive/scripts/\`), never through the platform's folder (\`${platform}/<name>\`), which is only a link to it: the platform protects its own folder and would have each change confirmed.`,
    ];
  } catch {
    return [];
  }
};

export function writeRulesBlock({ lang, file = hostPath("instructions") ?? join(HOME, ".claude", "CLAUDE.md"), dry = false } = {}) {
  // (The person uninstalled: nothing is put back until they come back, uninstall.mjs.)
  if (userConfig().left) return { ok: true, file, changed: false, left: true };
  const l = lang ?? (userConfig().brain ? brainLang(userConfig().brain) : osLang());
  const block = [OPEN, ...(TEXT[l] ?? TEXT.en), ...memoryLines(l), ...skillsLines(l), approvalRule(l), ...keysLines(l), CLOSE].join("\n");
  const before = existsSync(file) ? readFileSync(file, "utf8") : "";
  const nl = before.includes("\r\n") ? "\r\n" : "\n";
  const t = before.replace(/\r\n/g, "\n");
  // AN OPENING MARK WHOSE END IS GONE (2026-11-21). With the closing mark
  // removed by an edit, a second block was added at the end of the file; at
  // the next pass, everything between the old opening mark and the new end was
  // taken for the block and deleted: the person's own rules, without a copy.
  // Such a mark is now taken away with the lines after it that are the block's
  // own, and nothing else: what the plugin did not write is never removed.
  const own = new Set([...Object.values(TEXT).flat(), ...[MEMORY, MEMORY_CODEX, MEMORY_OTHER].flatMap((o) => Object.values(o)), ...skillsLines("fr"), ...skillsLines("en"), ...keysLines("fr"), ...keysLines("en"), keysRule("fr"), keysRule("en"), approvalRule("fr"), approvalRule("en")]);
  let text = t;
  for (;;) {
    const i = text.indexOf(OPEN);
    if (i < 0) break;
    const j = text.indexOf(CLOSE, i);
    const other = text.indexOf(OPEN, i + OPEN.length);
    if (j >= 0 && (other < 0 || other > j)) break; // a whole block: replaced below
    const after = text.slice(i + OPEN.length).split("\n");
    let n = 1;
    while (n < after.length && (!after[n].trim() || own.has(after[n].trimEnd()))) n++;
    text = `${text.slice(0, i)}${after[0]}${n < after.length ? `\n${after.slice(n).join("\n")}` : ""}`;
  }
  const i = text.indexOf(OPEN);
  const j = i >= 0 ? text.indexOf(CLOSE, i) : -1;
  const next = i >= 0 && j > i ? text.slice(0, i) + block + text.slice(j + CLOSE.length) : `${text.trimEnd()}${text.trim() ? "\n\n" : ""}${block}\n`;
  if (next === t) return { ok: true, file, changed: false };
  // Written beside, then renamed: the person's global instructions are never half a file.
  if (!dry) writeFileAtomic(file, next.replace(/\n/g, nl));
  return { ok: true, file, changed: true, dry: dry || undefined };
}

const instructionsFile = () => hostPath("instructions") ?? join(HOME, ".claude", "CLAUDE.md");
/** Whether the block is in the person's global instructions. */
export function rulesBlockThere(file = instructionsFile()) {
  try {
    return readFileSync(file, "utf8").includes(OPEN);
  } catch {
    return false;
  }
}
/**
 * Takes the block away, and nothing else (uninstall.mjs, 2026-12-22). A block
 * whose closing mark is gone is left as it is and said: what follows may be
 * the person's.
 */
export function removeRulesBlock(file = instructionsFile()) {
  if (!rulesBlockThere(file)) return { ok: true, file, changed: false };
  const before = readFileSync(file, "utf8");
  const i = before.indexOf(OPEN);
  const j = before.indexOf(CLOSE, i);
  if (j < 0) return { ok: false, file, changed: false, error: `the brain's block in ${file.replaceAll("\\", "/")} has no closing mark: take it away by hand, from ${OPEN} to the end of the brain's rules` };
  const nl = before.includes("\r\n") ? "\r\n" : "\n";
  const head = before.slice(0, i).trimEnd();
  const tail = before.slice(j + CLOSE.length).trim();
  writeFileAtomic(file, [head, tail].filter(Boolean).join(nl + nl) + (head || tail ? nl : ""));
  return { ok: true, file, changed: true };
}

const isMain = process.argv[1] && process.argv[1].replaceAll("\\", "/").endsWith("/scripts/rules-block.mjs");
if (isMain) {
  const a = process.argv.slice(2);
  const opt = (n) => (a.includes(n) ? a[a.indexOf(n) + 1] : undefined);
  console.log(JSON.stringify(writeRulesBlock({ lang: opt("--lang"), file: opt("--file"), dry: a.includes("--dry") })));
}
