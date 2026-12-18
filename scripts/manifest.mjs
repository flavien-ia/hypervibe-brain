#!/usr/bin/env node
// manifest.mjs - The only writer of MANIFEST.md.
//
// Every change goes through here: the file is read, changed, checked, then
// written again in full, in its canonical form. Nobody edits it by hand,
// nor the AI with a free-form write.
//
// The version number is not in the manifest: it lives in .claude-plugin/plugin.json alone
// (lib/version.mjs). `get version` and `set version` read and write it there, and `bump`
// writes the new number there and the changelog entry, nowhere else. `bump` also takes away
// the copies an older harness still holds (the "Version" row of its manifest, the version of
// its entry in marketplace.json, a README line that only says the version).
//
//   node scripts/manifest.mjs init --id <id> --name "<name>" [--language fr|en] [--force]
//   node scripts/manifest.mjs get [--json] [field]          (field: id, name, version, language, tools, forbidden)
//   node scripts/manifest.mjs set id|name|version|language <value>
//   node scripts/manifest.mjs add-tool <tool> --right lecture|ecriture --way <way> --access compte|coffre|projet [--item "<vault item>"] [--hosts a,b] [--commands a,b]
//   node scripts/manifest.mjs add-forbidden "<text>" [--hook guard-forbidden] [--target commande|chemin] [--pattern "<regex>"] [--response bloquer|demander]
//   node scripts/manifest.mjs remove-tool <tool>   remove-forbidden "<text>"
//   node scripts/manifest.mjs add-knowledge <topic> --when "<when to read it>" [--entry knowledge/<topic>/<file>.md]
//   node scripts/manifest.mjs remove-knowledge <topic>
//   node scripts/manifest.mjs no-knowledge          (the harness has no knowledge of its own: the section is written, empty)
//   node scripts/manifest.mjs sync-knowledge        (the knowledge skill, skills/knowledge-<id>, written again from the section)
//   Each change of the section writes the knowledge skill again: its description tells Claude the topics.
//   node scripts/manifest.mjs validate [--json]
//   node scripts/manifest.mjs bump patch|minor|major|<x.y.z> --notes-file <file> [--date AAAA-MM-JJ]
//
// Every command takes --dir <harness folder> (default: the current folder).
// Exit codes: 0 good, 1 a gap (invalid, refused), 2 usage.

import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { listOption, parseArgs, usage } from "./lib/args.mjs";
import { reconcilePathGuard } from "./lib/path-guard.mjs";
import { readText, writeText } from "./lib/fs.mjs";
import { PENDING_HEADING } from "./lib/manifest.mjs";
import {
  defaultEntry,
  emptyManifest,
  ID_RE,
  inspect,
  ManifestError,
  manifestPath,
  saveManifest,
  validateModel,
  WAYS,
  ACCESSES,
} from "./lib/manifest.mjs";
import { readVersion, removeVersionCopies, VERSION_RE, writeVersion } from "./lib/version.mjs";
import { knowledgeSkill, syncKnowledgeSkill } from "./lib/knowledge.mjs";

// Git Bash on Windows rewrites an argument that looks like a POSIX path
// ("/exports/" becomes "C:/Program Files/Git/exports/"): a pattern or a
// value would be stored wrong without anyone noticing. Refuse it clearly.
for (const a of process.argv.slice(2)) {
  if (/[A-Za-z]:\/Program Files\/Git\//.test(a)) {
    process.stderr.write(
      "Un argument a été réécrit par Git Bash (il contient « Program Files/Git/ ») : rien n'est écrit. Relancez la même commande précédée de MSYS_NO_PATHCONV=1.\n",
    );
    process.exit(2);
  }
}

const args = parseArgs(process.argv.slice(2), { flags: ["json", "force"] });
const [command, ...rest] = args._;
const dir = resolve(args.dir ?? process.cwd());

const say = (msg) => process.stdout.write(`${msg}\n`);
const fail = (msg, code = 1) => {
  process.stderr.write(`${msg}\n`);
  process.exit(code);
};
// The local date: the person reads it in their own day, not in UTC (a release after midnight bore the day before).
const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function load() {
  const text = readText(manifestPath(dir));
  if (text === null) fail(`Aucun MANIFEST.md dans ${dir}. Créez-le avec « init ».`);
  const r = inspect(text);
  if (!r.model) fail(`Le manifest ne se lit pas : ${r.errors.map((e) => e.message).join(" ")}`);
  if (!r.canonical) process.stderr.write("Le manifest avait été retouché à la main : il est réécrit dans sa forme canonique.\n");
  return r.model;
}

/**
 * A section the harness's own copy of the manifest module does not read would make its guards
 * fail to read its manifest: they would then ask before everything. The section waits for the
 * harness to be brought in step (scaffold.mjs refresh). A folder without that copy (the Creator
 * itself) reads what this module writes.
 */
/**
 * Saves a change of the section Knowledge, then writes the knowledge skill again from it
 * (skills/knowledge-<id>): what Claude reads to know the topics exist. Checked before anything is
 * written, so a section and its skill never part.
 */
function saveKnowledge(m, message) {
  try {
    knowledgeSkill(m);
  } catch (e) {
    fail(`Refusé, rien n'est écrit : ${e.message}`);
  }
  save(m, message);
  const s = syncKnowledgeSkill(dir, m);
  if (s.state === "written") say(`Skill de connaissance écrite : skills/${s.name}/ (sa description dit les thèmes à Claude, même quand aucune autre skill ne sert).`);
  if (s.state === "removed") say(`Skill de connaissance retirée : skills/${s.name}/ (plus aucun thème déclaré).`);
}

function harnessReadsKnowledge() {
  const own = readText(join(dir, "scripts", "lib", "manifest.mjs"));
  return own === null || own.includes("KNOWLEDGE_ROOT");
}

function save(model, message) {
  try {
    saveManifest(dir, model);
  } catch (e) {
    if (e instanceof ManifestError) fail(`Refusé, rien n'est écrit :\n${e.message}`);
    throw e;
  }
  if (message) say(message);
  // A forbidden row on a path needs the guard of the forbidden rows before a file is read: the wiring follows the manifest.
  const wiring = reconcilePathGuard(dir, model);
  if (wiring.state === "laid") say("Branchement : le garde-fou des interdits se lance aussi avant la lecture d'un fichier (Read, Grep, Glob) et avant un connecteur, pour l'interdit sur un chemin (hooks/hooks.json).");
  if (wiring.state === "taken") say("Branchement : plus aucun interdit sur un chemin ; le garde-fou des interdits ne se lance plus avant la lecture d'un fichier ni avant un connecteur (hooks/hooks.json).");
  if (wiring.state === "kept") process.stderr.write("Attention : ce harnais garde son hooks.json comme le sien. Pour qu'un interdit sur un chemin vaille à la lecture, son auteur y lance le garde-fou des interdits avant Read, Grep, Glob et les connecteurs (le contrôle le signale).\n");
}

const FIELDS = {
  id: (m, v) => (m.identity.id = v),
  name: (m, v) => (m.identity.name = v),
  language: (m, v) => (m.identity.language = v),
};

function getField(m, field) {
  if (field in m.identity) return m.identity[field];
  return m[field];
}

/** The version number of the harness, read in its plugin.json; stops with its message when it cannot be read. */
function currentVersion() {
  const v = readVersion(dir);
  if (!v.ok) fail(v.message);
  return v.version;
}

function nextVersion(current, how) {
  if (VERSION_RE.test(how)) return how;
  const [x, y, z] = current.split(".").map(Number);
  if (how === "patch") return `${x}.${y}.${z + 1}`;
  if (how === "minor") return `${x}.${y + 1}.0`;
  if (how === "major") return `${x + 1}.0.0`;
  return usage("bump : patch, minor, major ou une version x.y.z.");
}

switch (command) {
  case "init": {
    if (existsSync(manifestPath(dir)) && !args.force) fail("Un MANIFEST.md existe déjà ici. Rien n'est écrit (--force pour le remplacer).");
    if (!args.id || !args.name) usage("init : --id et --name sont requis.");
    const m = emptyManifest({
      id: args.id,
      name: args.name,
      language: args.language ?? "fr",
    });
    save(m, `Manifest créé : ${manifestPath(dir)}`);
    break;
  }
  case "get": {
    // The version number is read where it lives, in plugin.json.
    if (rest[0] === "version") {
      const v = currentVersion();
      say(args.json ? JSON.stringify(v) : v);
      break;
    }
    const m = load();
    const field = rest[0];
    const value = field ? getField(m, field) : m;
    if (field && value === undefined) usage(`Champ inconnu : ${field}.`);
    say(args.json || typeof value === "object" ? JSON.stringify(value, null, 2) : String(value));
    break;
  }
  case "set": {
    const [field, value] = rest;
    if (!field || value === undefined) usage("set <champ> <valeur>");
    if (field === "version") {
      // Written in plugin.json, the one file that holds it. The manifest is not touched.
      try {
        writeVersion(dir, value);
      } catch (e) {
        fail(`Refusé, rien n'est écrit :\n${e.message}`);
      }
      say(`version = ${value} (.claude-plugin/plugin.json)`);
      break;
    }
    if (!FIELDS[field]) usage(`Champ inconnu : ${field}. Champs : ${[...Object.keys(FIELDS), "version"].join(", ")}.`);
    const m = load();
    FIELDS[field](m, value);
    save(m, `${field} = ${value}`);
    break;
  }
  case "add-tool": {
    const id = rest[0];
    if (!id) usage(`add-tool <outil> --right lecture|ecriture --way <${WAYS.join("|")}> --access ${ACCESSES.join("|")} [--item ...] [--hosts ...] [--commands ...]`);
    const m = load();
    const existing = m.tools.find((t) => t.id === id);
    const t = existing ?? { id, right: "lecture", way: "", access: "", item: "", hosts: [], commands: [] };
    if (args.right !== undefined) t.right = args.right;
    if (args.way !== undefined) t.way = args.way;
    if (args.access !== undefined) t.access = args.access;
    if (args.item !== undefined) t.item = args.item === true ? "" : args.item;
    if (args.hosts !== undefined) t.hosts = listOption(args.hosts);
    if (args.commands !== undefined) t.commands = listOption(args.commands);
    if (t.access === "compte" || t.access === "projet") t.item = "";
    if (t.right === "lecture" && !t.hosts.length && !t.commands.length) {
      process.stderr.write(
        `Attention : « ${id} » est ouvert en lecture sans hôte ni commande à surveiller : le garde-fou du plafond ne pourra rien bloquer. ` +
          "Donnez ses adresses (--hosts) ou ses commandes (--commands, ou le préfixe mcp__<serveur> d'un connecteur). Le contrôle le refusera sinon.\n",
      );
    }
    if (!existing) m.tools.push(t);
    m.tools.sort((a, b) => (a.id < b.id ? -1 : 1));
    save(m, `Outil ${existing ? "mis à jour" : "ajouté"} : ${id} (${t.right}, ${t.way}, ${t.access})`);
    break;
  }
  case "add-forbidden": {
    const text = rest[0];
    if (!text) usage('add-forbidden "<interdit>" [--hook guard-forbidden] [--target commande|chemin] [--pattern "<motif>"] [--response bloquer|demander]');
    const m = load();
    const hook = args.hook ?? "guard-forbidden";
    const row = {
      text,
      hook,
      target: args.target ?? (hook === "guard-forbidden" ? "commande" : ""),
      pattern: args.pattern ?? "",
      response: args.response ?? (hook === "guard-forbidden" ? "bloquer" : ""),
    };
    const i = m.forbidden.findIndex((x) => x.text === text);
    if (i >= 0) m.forbidden[i] = row;
    else m.forbidden.push(row);
    save(m, `Interdit ${i >= 0 ? "mis à jour" : "ajouté"} : ${text} (hook ${hook})`);
    break;
  }
  case "remove-tool":
  case "remove-forbidden": {
    const key = rest[0];
    if (!key) usage(`${command} <identifiant ou texte>`);
    const m = load();
    const list = { "remove-tool": "tools", "remove-forbidden": "forbidden" }[command];
    const field = list === "tools" ? "id" : "text";
    const before = m[list].length;
    m[list] = m[list].filter((x) => x[field] !== key);
    if (m[list].length === before) fail(`Rien à retirer : « ${key} » n'est pas dans le manifest.`);
    save(m, `Retiré : ${key}`);
    break;
  }
  case "add-knowledge": {
    const topic = rest[0];
    if (!topic || !args.when || args.when === true) usage('add-knowledge <thème> --when "<quand la lire>" [--entry knowledge/<thème>/<fichier>.md]');
    if (!ID_RE.test(topic)) fail(`Thème « ${topic} » : minuscules, chiffres et tirets. Rien n'est écrit.`);
    if (!harnessReadsKnowledge()) fail("Les scripts de ce harnais ne lisent pas encore la section Connaissances : remettez-le au pas d'abord (script du squelette, commande refresh), sinon ses garde-fous ne liraient plus son manifest. Rien n'est écrit.");
    const entry = args.entry && args.entry !== true ? String(args.entry).replace(/\\/g, "/") : defaultEntry(topic);
    if (!existsSync(join(dir, entry))) fail(`La fiche d'entrée ${entry} n'existe pas encore : écrivez-la d'abord, puis déclarez le thème. Rien n'est écrit.`);
    const m = load();
    const list = Array.isArray(m.knowledge) ? m.knowledge : [];
    const row = { topic, entry, when: String(args.when) };
    const i = list.findIndex((k) => k.topic === topic);
    if (i >= 0) list[i] = row;
    else list.push(row);
    list.sort((a, b) => (a.topic < b.topic ? -1 : 1));
    m.knowledge = list;
    saveKnowledge(m, `Thème ${i >= 0 ? "mis à jour" : "déclaré"} : ${topic} (${entry})`);
    break;
  }
  case "remove-knowledge": {
    const topic = rest[0];
    if (!topic) usage("remove-knowledge <thème>");
    const m = load();
    if (!Array.isArray(m.knowledge) || !m.knowledge.some((k) => k.topic === topic)) fail(`Rien à retirer : le thème « ${topic} » n'est pas au manifest.`);
    m.knowledge = m.knowledge.filter((k) => k.topic !== topic);
    saveKnowledge(m, `Thème retiré : ${topic}. Ses fichiers restent dans knowledge/${topic}/ : le contrôle les signalera tant qu'ils y sont.`);
    break;
  }
  case "no-knowledge": {
    if (!harnessReadsKnowledge()) fail("Les scripts de ce harnais ne lisent pas encore la section Connaissances : remettez-le au pas d'abord (script du squelette, commande refresh). Rien n'est écrit.");
    const m = load();
    if (Array.isArray(m.knowledge) && m.knowledge.length) fail(`Ce harnais déclare déjà ${m.knowledge.length} thème(s) : retirez-les d'abord s'il n'a plus de connaissance propre. Rien n'est écrit.`);
    m.knowledge = [];
    saveKnowledge(m, "Section Connaissances écrite, sans thème : le harnais n'a pas de connaissance propre.");
    break;
  }
  case "sync-knowledge": {
    // The knowledge skill written again from the manifest, as add-knowledge does: after a hand edit
    // the control reported, or in a harness whose section was written before the skill existed.
    const m = load();
    try {
      knowledgeSkill(m);
    } catch (e) {
      fail(`Refusé, rien n'est écrit : ${e.message}`);
    }
    const s = syncKnowledgeSkill(dir, m);
    say({ written: `Skill de connaissance écrite : skills/${s.name}/.`, removed: `Skill de connaissance retirée : skills/${s.name}/.`, same: `Skill de connaissance déjà à jour : skills/${s.name}/.`, none: "Aucun thème déclaré : pas de skill de connaissance." }[s.state]);
    break;
  }
  case "validate": {
    const text = readText(manifestPath(dir));
    if (text === null) fail(`Aucun MANIFEST.md dans ${dir}.`);
    const r = inspect(text);
    const errors = [...r.errors];
    if (r.model && !r.canonical) {
      errors.push({ code: "M04", message: "Le manifest a été retouché à la main : le script ne le réécrirait pas à l'identique." });
    }
    if (args.json) say(JSON.stringify({ ok: errors.length === 0, errors }, null, 2));
    else if (!errors.length) say("Manifest valide.");
    else for (const e of errors) say(`${e.code} ${e.message}`);
    process.exit(errors.length ? 1 : 0);
    break;
  }
  case "bump": {
    const how = rest[0];
    if (!how) usage("bump patch|minor|major|<x.y.z> --notes-file <fichier>");
    if (!args["notes-file"]) usage("bump : --notes-file <fichier> est requis (l'entrée du changelog, en langage clair).");
    const notes = readText(resolve(args["notes-file"]));
    if (notes === null || !notes.trim()) fail("Le fichier des notes est vide ou introuvable.");
    const m = load();
    const version = nextVersion(currentVersion(), how);
    const date = args.date ?? today();
    const errors = validateModel(m);
    if (errors.length) fail(errors.map((e) => e.message).join("\n"));
    // The number is written in plugin.json, and nowhere else.
    const changed = [];
    try {
      writeVersion(dir, version);
    } catch (e) {
      fail(`Refusé, rien n'est écrit :\n${e.message}`);
    }
    changed.push(".claude-plugin/plugin.json");
    const cp = join(dir, "CHANGELOG.md");
    const log = readText(cp) ?? "# Changelog\n";
    const lines = log.split("\n");
    const titleAt = lines.findIndex((l) => /^#\s/.test(l));
    const entry = ["", `## ${version} (${date})`, "", notes.trim(), ""];
    // The first export of a harness keeps its version (0.1.0): its entry,
    // written at creation, is replaced rather than doubled.
    const firstAt = lines.findIndex((l) => /^##\s.*\d+\.\d+\.\d+/.test(l));
    const firstIsSame = firstAt >= 0 && new RegExp(`^##\\s+\\[?${version.replace(/\./g, "\\.")}\\b`).test(lines[firstAt]);
    // A changelog may open with a section of what is to come, written as the changes were made
    // ("À venir", "Unreleased"): the new version takes its place, heading and text.
    const headAt = lines.findIndex((l) => /^##\s/.test(l));
    const pending = headAt >= 0 && PENDING_HEADING.test(lines[headAt]);
    const replaceAt = pending ? headAt : firstIsSame ? firstAt : -1;
    if (replaceAt >= 0) {
      let end = lines.findIndex((l, k) => k > replaceAt && /^##\s/.test(l));
      if (end < 0) end = lines.length;
      lines.splice(replaceAt, end - replaceAt, ...entry.slice(1));
    }
    // Otherwise the new entry goes before the first one: a few words of introduction under the title stay where they are.
    else lines.splice(headAt >= 0 ? headAt : titleAt >= 0 ? titleAt + 1 : 0, 0, ...(headAt >= 0 ? entry.slice(1) : entry));
    writeText(cp, lines.join("\n").replace(/\n{3,}/g, "\n\n"));
    changed.push("CHANGELOG.md");
    // The copies of the number an older harness still holds go: they would only fall behind.
    const removed = removeVersionCopies(dir, { id: m.identity.id });
    say(JSON.stringify({ ok: true, version, date, changed, removed }, null, 2));
    break;
  }
  default:
    usage(
      "Usage : node scripts/manifest.mjs <init|get|set|add-tool|add-forbidden|add-knowledge|remove-tool|remove-forbidden|remove-knowledge|no-knowledge|sync-knowledge|validate|bump> [--dir <dossier>]",
    );
}
