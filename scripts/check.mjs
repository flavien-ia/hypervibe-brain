#!/usr/bin/env node
// check.mjs - Every control of a harness, one code per gap.
//
//   node scripts/check.mjs [--dir <harness>] [--json] [--only structure,hygiene,access]
//   node scripts/check.mjs --audit [--dir <plugin>] [--json]
//
// Three families of controls: structure, hygiene, access. In the structure
// family, a job skill without its two rules of use (the source of truth, a
// result with its proof) is a warning: a plugin's CLAUDE.md is not loaded for
// the people who install it, so a harness has none and its skills carry what
// must hold at use time. A gap is an error (it blocks an export) or a warning
// (it is said, it does not block). The codes are those of the Harness Creator
// Enterprise when the control is the same.
//
// --audit reads a plugin that was not born from this Creator, and may have no
// manifest, without writing anything: it lists its gaps to the conventions.
// It knows the names the common skills often bear in such a plugin
// (start-<name>, update-<name>), and says what an adoption would add
// (scaffold.mjs adopt, through the adopt skill).
//
// Exit codes: 0 no error, 1 at least one error, 2 usage.

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { listOption, parseArgs, usage } from "./lib/args.mjs";
import { testGaps } from "./lib/archive.mjs";
import { isTextFile, listFiles, listWorkingCopies, readIgnore, readJson, readText, sizeOf, WORKING_COPIES } from "./lib/fs.mjs";
import { guardsWithoutFallback, hasNodeAlert } from "./lib/node-alert.mjs";
import { keepsHooksJson, needsPathGuard, pathGuardState } from "./lib/path-guard.mjs";
import { inspect, isManifestText, manifestPath, PENDING_HEADING } from "./lib/manifest.mjs";
import { knowledgeGaps, knowledgeSkillName, knowledgeSkillState } from "./lib/knowledge.mjs";

/** True when version a comes before version b (three numbers each). */
const olderVersion = (a, b) => {
  const [x, y] = [a, b].map((s) => String(s).split(".").map(Number));
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i];
  return false;
};
import { findPersonalPaths, findSecrets } from "./lib/scan.mjs";
import { findVersionCopies, PLUGIN_FILE, readVersion } from "./lib/version.mjs";
import { commonSkillName, docProblems, frontmatterProblems, keepsSkill, leftOut, listSkills, MAX_PLUGIN_DESCRIPTION, missingUseRules, NAMED_SKILLS, needsUseRules } from "./lib/skills.mjs";
import { findLongDashes, findUnicodeEscapes } from "./lib/words.mjs";

const args = parseArgs(process.argv.slice(2), { flags: ["json", "audit"] });
const dir = resolve(args.dir ?? args._[0] ?? process.cwd());
const audit = !!args.audit;
const only = new Set(listOption(args.only));
const FAMILIES = ["structure", "hygiene", "access"];
for (const f of only) if (!FAMILIES.includes(f)) usage(`--only : ${FAMILIES.join(", ")}.`);
const wants = (f) => !only.size || only.has(f);

// No CLAUDE.md is required: the CLAUDE.md of a plugin is not loaded for the
// people who install it, and the one who builds a harness gets every rule
// from the skills and the guards of the Creator.
export const REQUIRED_FILES = ["CHANGELOG.md", "README.md", ".claude-plugin/plugin.json"];
// No export skill: the one export skill is the Creator's, on its author's side, and it
// takes the harness as its argument. The people who install a harness never publish it.
// The two required skills carry the name of the harness: `start-<id>`, `update-<id>`.
export const REQUIRED_SKILLS = ["start", "update"];
/** How each common skill is said to the person. */
const ROLE_LABEL = { start: "de démarrage", update: "de mise à jour" };
const OWN_EXPORT_TITLE = /^# Export the harness\s*$/m;

const findings = [];
const notes = [];
const add = (family, code, message, { file = null, line = null, level = "erreur", fix = null } = {}) =>
  findings.push({ family, code, level, file, line, message, fix });

const files = listFiles(dir).filter(isTextFile);
const read = (rel) => readText(join(dir, rel));
const ignored = readIgnore(dir);
// The vault module a harness carries is checked by the module's own tool, against its source.
const vendored = (f) => f.startsWith("scripts/vault/") || f.startsWith("scripts/port-engine/");
// A test of a plugin holds made-up paths of a computer on purpose: said, not blocking.
const isTest = (f) => /(?:^|\/)(?:tests?|recettes?)\//.test(f) || /(?:^|\/)test-[^/]+$|\.test\.[cm]?js$/.test(f);
// The markers of the template live in its texts (Markdown, JSON), never in code, where braces are the code's own.
const isCode = (f) => /\.(?:[cm]?js|ts|tsx|jsx|py|sh|ps1)$/.test(f);

// ── The manifest, read once ──────────────────────────────────────────
const mtext = readText(manifestPath(dir));
let manifest = null;
if (mtext === null) {
  if (audit) {
    add("structure", "S01", "Pas de MANIFEST.md : rien ne dit quels outils ce plugin touche, avec quel droit, ni ce qu'il ne fait jamais.", {
      file: "MANIFEST.md",
      level: "avertissement",
      fix: "L'adoption par le Harness Creator (skill adopt) lui en écrit un : son identité d'abord, puis ses outils et ses interdits, décidés avec son auteur.",
    });
  } else add("structure", "S01", "MANIFEST.md manquant.", { file: "MANIFEST.md", fix: "Créer le manifest (skill new-harness, ou script du manifest, commande init)." });
} else {
  const r = inspect(mtext);
  manifest = r.model;
  if (!r.model && audit && !isManifestText(mtext)) {
    add("structure", "S01", "Ce MANIFEST.md n'est pas un manifest de harnais (il ne commence pas par l'avertissement « tenu par l'IA »).", { file: "MANIFEST.md", level: "avertissement" });
  } else for (const e of r.errors) add("structure", "S01", `Manifest : ${e.message}`, { file: "MANIFEST.md" });
  if (r.model && !r.canonical) {
    add("structure", "S02", "Le manifest a été retouché à la main : le script ne le réécrirait pas à l'identique.", {
      file: "MANIFEST.md",
      fix: "Refaire le changement par le script du manifest (il réécrit le fichier dans sa forme canonique).",
    });
  }
}

const skills = listSkills(dir);
const plugin = readJson(join(dir, ".claude-plugin", "plugin.json"));
const id = manifest?.identity.id ?? plugin?.name ?? null;
// The version number lives in plugin.json alone (2026-12-14).
const version = readVersion(dir);
// The Creator is a harness too, whose skills build harnesses: they hold no data of a job,
// so the rules of use are not asked of them. It is known by its template.
const isCreator = existsSync(join(dir, "template", "plugin.tmpl.json"));

/** The name a common skill carries here: the harness's own (`start-<id>`, `update-<id>`), in the Creator as in any harness. */
const ownName = (role) => commonSkillName(role, id);
/** The skill that plays a common role: under its own name, under the older one (`start`, `update`),
 *  or in an audit under any `<role>-<name>`. */
const commonSkill = (role) => skills.find((k) => k.name === ownName(role)) ?? skills.find((k) => k.name === role) ?? (audit ? skills.find((k) => k.name.startsWith(`${role}-`)) : undefined);
// The knowledge skill is written by the Creator from the manifest: not a skill of the job either.
const standardNames = new Set([...REQUIRED_SKILLS.map(commonSkill).filter(Boolean).map((k) => k.name), ...(id ? [knowledgeSkillName(id)] : [])]);

// ── Structure ────────────────────────────────────────────────────────
if (wants("structure")) {
  for (const f of REQUIRED_FILES) if (!existsSync(join(dir, f))) add("structure", "S03", `Fichier obligatoire manquant : ${f}.`, { file: f });
  for (const s of REQUIRED_SKILLS) {
    if (commonSkill(s)) continue;
    // A skill of its own its .harnesskeep keeps under this name, still bearing another (adopt --own-update): renamed, never laid.
    if (manifest && keepsSkill(dir, ownName(s))) {
      add("structure", "S04", `La skill ${ROLE_LABEL[s]} de ce harnais est la sienne, et ne porte pas encore son nom : « ${ownName(s)} ».`, {
        file: `skills/${ownName(s)}/SKILL.md`,
        fix: "Renommer sa skill (son dossier, le name de son en-tête, et ce qui la cite), avec son auteur : .harnesskeep dit laquelle.",
      });
    } else add("structure", "S04", `Skill obligatoire manquante : ${ownName(s)}.`, { file: `skills/${ownName(s)}/SKILL.md` });
  }
  // One warning per common skill that still bears its older name.
  for (const role of NAMED_SKILLS) {
    if (!manifest || audit || ownName(role) === role || commonSkill(role)?.name !== role) continue;
    add("structure", "S13", `La skill ${ROLE_LABEL[role]} s'appelle « ${role} » : dans un harnais elle porte son nom, « ${ownName(role)} », pour ne pas se confondre avec celle des autres harnais installés.`, {
      file: `skills/${role}/`,
      level: "avertissement",
      fix: "Le Creator la renomme (script du squelette, commande refresh --rename-skills).",
    });
  }
  for (const s of skills) {
    for (const p of frontmatterProblems(s)) add("structure", "S05", `Skill ${s.name} : ${p}`, { file: `skills/${s.name}/SKILL.md` });
    // In an audit, the documentation format is a convention the plugin may not follow yet: said, not blocking.
    for (const p of docProblems(s)) add("structure", "S06", `Skill ${s.name} : ${p}`, { file: `skills/${s.name}/`, level: audit ? "avertissement" : "erreur" });
    // A job skill carries its two rules of use itself: a harness has no
    // other place that reaches the people who install it.
    if ((manifest || audit) && !isCreator && needsUseRules(s, [...standardNames])) {
      const miss = missingUseRules(s.text);
      if (miss.length) {
        add("structure", "S10", `Skill ${s.name} : ${miss.length === 2 ? "elle ne porte pas ses deux règles d'usage" : "il lui manque une règle d'usage"} (${miss.map((r) => r.label).join(", ")}). C'est dans la skill qu'elles s'appliquent chez ceux qui installent le harnais.`, {
          file: `skills/${s.name}/SKILL.md`,
          level: "avertissement",
          fix: "Les ajouter à la skill (le Creator le propose, et son script les pose telles quelles).",
        });
      }
    }
  }
  if (!isCreator && skills.some((k) => k.name === "export" && OWN_EXPORT_TITLE.test(k.text ?? ""))) {
    add("structure", "S12", "Ce harnais porte sa propre skill export : l'export est une seule skill, celle du Harness Creator, et ceux qui installent le harnais n'ont pas à le publier.", {
      file: "skills/export/",
      level: "avertissement",
      fix: "Avec l'accord de son auteur, la retirer ; ce qu'elle faisait de plus après une publication va dans la fiche de publication.",
    });
  }
  // Hooks: one per forbidden row, plus the standard guards.
  const hooksJson = readJson(join(dir, "hooks", "hooks.json"));
  const commands = [];
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") {
      if (typeof v.command === "string") commands.push(v.command);
      Object.values(v).forEach(walk);
    }
  };
  walk(hooksJson);
  const wired = (name) => existsSync(join(dir, "hooks", `${name}.mjs`)) && commands.some((c) => c.includes(`hooks/${name}.mjs`));
  // The Harness Creator has no guard-forbidden of its own: its guard-harness applies the forbidden
  // rows of the harness the session works in, its own repository included.
  const hookOk = (name) => wired(name) || (name === "guard-forbidden" && wired("guard-harness"));
  if (manifest) {
    // An adopted plugin carries only the guards its author chose (.harnesskeep): the ones it left out are not asked for.
    const left = leftOut(dir);
    for (const x of manifest.forbidden) {
      if (!hookOk(x.hook)) {
        add("structure", "S07", `Interdit « ${x.text} » : son garde-fou « ${x.hook} » est absent de hooks/ ou n'est pas branché dans hooks/hooks.json.`, {
          file: "hooks/hooks.json",
          fix: left.includes("hooks/guard-forbidden.mjs")
            ? "Ce harnais a son propre garde-fou et ne porte pas celui des interdits (.harnesskeep) : rattacher l'interdit à son garde-fou à lui, celui qui l'applique."
            : "Créer le garde-fou (skill add-guard), ou rattacher l'interdit à guard-forbidden avec un motif.",
        });
      }
    }
    const standard = ["guard-secrets", "keep-manifest", ...(manifest.tools.length ? ["guard-ceiling"] : [])].filter((h) => !left.includes(`hooks/${h}.mjs`));
    for (const h of standard) {
      if (!hookOk(h)) add("structure", "S07", `Garde-fou « ${h} » absent de hooks/ ou non branché dans hooks/hooks.json.`, { file: "hooks/hooks.json" });
    }
  } else if (audit && !commands.length) {
    add("structure", "S07", "Aucun garde-fou : rien ne vérifie les actions de Claude dans ce plugin.", {
      file: "hooks/hooks.json",
      level: "avertissement",
      fix: "L'adoption pose le garde-fou des interdits du manifest ; les trois autres (plafond, secrets, manifest tenu par son script) ne se posent que sur demande.",
    });
  }
  // A forbidden row on a path holds for reading the file only if the guard of the forbidden rows
  // starts before Read, Grep, Glob and connectors (lib/path-guard.mjs): a row without it guards writes alone.
  if (manifest && needsPathGuard(manifest) && wired("guard-forbidden") && !pathGuardState(hooksJson).wired) {
    const own = keepsHooksJson(dir);
    add("structure", "S17", own
      ? "Un interdit sur un chemin, et le hooks.json que ce harnais garde comme le sien ne lance pas le garde-fou des interdits avant Read, Grep, Glob et les connecteurs : lire le fichier n'est pas gardé."
      : "Un interdit sur un chemin, et hooks/hooks.json ne lance pas le garde-fou des interdits avant Read, Grep, Glob et les connecteurs : lire le fichier n'est pas gardé.", {
      file: "hooks/hooks.json",
      level: own ? "avertissement" : "erreur",
      fix: own
        ? "Son auteur y branche guard-forbidden avant Read|Grep|Glob et mcp__.* : ce fichier est le sien, le Creator n'y écrit pas."
        : "Le Creator le branche (script du gabarit, commande refresh) ; le script du manifest le pose aussi quand il ajoute un interdit sur un chemin.",
    });
  }
  if (commands.length || !audit) {
    // Node is checked, and installed, by the start skill (its NODE.md). The line at the opening of
    // every conversation that said Node was missing is no longer laid (decision of 2026-12-16).
    const startDir = commonSkill("start")?.name ?? ownName("start");
    if (!existsSync(join(dir, "skills", startDir, "NODE.md"))) {
      add("structure", "S11", "Le texte qui installe Node manque à la skill de démarrage (NODE.md) : sans lui, elle ne sait pas installer Node sur un poste qui ne l'a pas.", {
        file: `skills/${startDir}/NODE.md`,
        level: "avertissement",
        fix: "Le Creator le pose (script du squelette, commande refresh).",
      });
    }
    if (hasNodeAlert(hooksJson)) {
      add("structure", "S11", "La ligne qui vérifie Node à l'ouverture de chaque conversation est encore là : elle tourne au début de toutes les sessions, partout, pour presque rien. La skill de démarrage vérifie Node et l'installe.", {
        file: "hooks/hooks.json",
        level: "avertissement",
        fix: "Le Creator la retire (script du squelette, commande refresh) sans toucher aux autres hooks du harnais.",
      });
    }
    // The guards of the template get their ending from the Creator; a guard of the harness's own may
    // decide through its exit code, which the ending would silence: its author decides.
    const bare = guardsWithoutFallback(hooksJson, { only: "creator" });
    if (bare.length) {
      add("structure", "S11", `${bare.length} garde-fou${bare.length > 1 ? "s" : ""} du gabarit sans « ; exit 0 » en fin de commande : sur un Windows sans Git ni Node, un garde-fou qui ne démarre pas refuse toutes les commandes, y compris celle qui installe Node.`, {
        file: "hooks/hooks.json",
        level: "avertissement",
        fix: "Le Creator corrige les commandes (script du squelette, commande refresh) sans rien changer à ce que les garde-fous décident.",
      });
    }
    const ownBare = guardsWithoutFallback(hooksJson, { only: "own" });
    if (ownBare.length) {
      add("structure", "S11", `${ownBare.length} garde-fou${ownBare.length > 1 ? "s" : ""} propre${ownBare.length > 1 ? "s" : ""} au harnais sans « ; exit 0 » en fin de commande : sur un Windows sans Git ni Node, un garde-fou qui ne démarre pas refuse toutes les commandes, y compris celle qui installe Node.`, {
        file: "hooks/hooks.json",
        level: "avertissement",
        fix: "Si ces garde-fous décident par ce qu'ils écrivent, et non par leur code de sortie, le Creator leur pose cette fin (script du squelette, commande refresh --guard-fallback). Un garde-fou qui bloque en sortant en erreur serait cassé par elle : il garde sa commande.",
      });
    }
  }
  if (plugin) {
    if (id && manifest && plugin.name !== id) add("structure", "S08", `plugin.json : le nom « ${plugin.name} » doit être l'identifiant du harnais « ${id} ».`, { file: ".claude-plugin/plugin.json" });
    const d = String(plugin.description ?? "");
    if (!d) add("structure", "S08", "plugin.json : description manquante.", { file: ".claude-plugin/plugin.json" });
    if (d.length > MAX_PLUGIN_DESCRIPTION) add("structure", "S08", `plugin.json : description de ${d.length} caractères (au plus ${MAX_PLUGIN_DESCRIPTION}).`, { file: ".claude-plugin/plugin.json" });
    if (/[<>]/.test(d)) add("structure", "S08", "plugin.json : description avec un chevron.", { file: ".claude-plugin/plugin.json" });
  }
  for (const f of files) {
    if (ignored(f) || vendored(f) || isCode(f) || f.startsWith("template/")) continue;
    const t = read(f);
    t.split("\n").forEach((l, i) => {
      if (/\{\{[a-z_]+\}\}/.test(l)) add("structure", "S09", "Marqueur du gabarit non remplacé.", { file: f, line: i + 1 });
    });
  }
  // The tests of a harness stay with its author: in the `tests` folder of its root, saved with
  // the rest, never in what people install (lib/archive.mjs says what is left out).
  {
    const gaps = testGaps(dir);
    for (const f of gaps.shipped)
      add("structure", "S14", `Fichier de test hors d'un dossier « tests » : ${f}. Il partirait dans l'archive et dans la copie posée sur un poste.`, {
        file: f,
        fix: "Le ranger dans le dossier tests, à la racine du harnais.",
      });
    for (const d of gaps.elsewhere)
      add("structure", "S15", `Des tests sont rangés ailleurs que dans le dossier « tests » de la racine : ${d}.`, {
        file: /\.[a-z0-9]+$/i.test(d) ? d : `${d}/`,
        level: "avertissement",
        fix: "Les remonter dans le dossier tests de la racine, avec l'accord de l'auteur : un seul endroit pour les tests d'un harnais.",
      });
    for (const c of gaps.cited)
      add("structure", "S16", `Ce fichier part avec le harnais et cite ${c.what}, qui est dans un dossier « tests » et ne part pas : chez la personne, il le chercherait en vain.`, {
        file: c.file,
        line: c.line,
        fix: "Sortir du dossier tests ce dont le harnais a besoin pour tourner, ou retirer la mention.",
      });
  }
  // What the harness knows of its job, apart from its skills (2026-12-15): declared in the manifest,
  // kept in knowledge/<topic>/. A harness written before has no section: said, never blocked.
  if (manifest) {
    const k = knowledgeGaps(dir, manifest.knowledge);
    if (manifest.knowledge === null) {
      add("structure", "S18", "Le manifest ne dit pas ce que le harnais sait de son métier (section Connaissances).", {
        file: "MANIFEST.md",
        level: "avertissement",
        fix: "Déclarer chaque thème rangé dans knowledge/ (script du manifest, add-knowledge), ou dire qu'il n'en a pas (no-knowledge).",
      });
    }
    for (const m of k.missing) {
      add("structure", "S19", `Thème « ${m.topic} » : sa fiche d'entrée ${m.entry} n'existe pas.`, {
        file: "MANIFEST.md",
        fix: "Écrire la fiche, ou retirer le thème du manifest (remove-knowledge).",
      });
    }
    const ks = knowledgeSkillState(dir, manifest);
    if (ks.expected !== ks.present || !ks.current) {
      add("structure", "S21", ks.expected && !ks.present ? `La skill de connaissance ${ks.name} manque : sans elle, Claude ne sait pas que le harnais garde ces thèmes quand aucune autre skill ne sert.` : ks.expected ? `La skill de connaissance ${ks.name} ne dit plus ce que dit la section Connaissances du manifest (retouchée à la main, ou écrite avant un changement).` : `La skill de connaissance ${ks.name} reste alors que le manifest ne déclare plus aucun thème.`, {
        file: `skills/${ks.name}/`,
        fix: "La réécrire depuis le manifest (script du manifest, sync-knowledge). Elle ne s'écrit jamais à la main.",
      });
    }
    for (const f of k.undeclared) {
      add("structure", "S20", "Fichier de connaissance hors d'un thème déclaré au manifest : la skill qui en a besoin ne le trouvera pas par lui.", {
        file: f,
        level: "avertissement",
        fix: "Le ranger dans le dossier d'un thème déclaré, ou déclarer son thème (add-knowledge).",
      });
    }
  }
}

// ── Hygiene ──────────────────────────────────────────────────────────
if (wants("hygiene")) {
  for (const f of files) {
    const name = f.split("/").pop();
    if (name.startsWith(".env") && !/\.(example|sample|template)$/.test(name)) {
      add("hygiene", "H02", "Fichier .env dans le harnais : les accès vont au coffre, jamais dans un fichier.", { file: f });
    }
    if (sizeOf(join(dir, f)) > 2_000_000) continue;
    const t = read(f);
    for (const s of findSecrets(t)) add("hygiene", "H01", `Secret probable (${s.kind}).`, { file: f, line: s.line, fix: "Le retirer du fichier et le ranger au coffre ; s'il a été partagé, le faire révoquer." });
    if (vendored(f)) continue;
    // The publication sheet names the author's archives folder, and never ships.
    if (!ignored(f) && f !== "PUBLICATION.md") for (const p of findPersonalPaths(t)) add("hygiene", "H03", `Chemin propre à un poste : ${p.path}.`, { file: f, line: p.line, level: isTest(f) ? "avertissement" : "erreur", fix: isTest(f) ? "Dans un essai, un chemin inventé : vérifier qu'il n'est pas celui d'un vrai poste." : "Un chemin relatif au harnais, ou une variable." });
    for (const l of findUnicodeEscapes(t)) add("hygiene", "H05", "Échappement \\uXXXX au lieu du vrai caractère.", { file: f, line: l });
    if (f.endsWith(".md") && !ignored(f)) for (const l of findLongDashes(t)) add("hygiene", "H06", "Tiret cadratin ou demi-cadratin.", { file: f, line: l, level: "avertissement" });
  }
  // A working copy of Claude Code is not read (it is another copy of the repository), but work it
  // alone holds would stay behind an export: files not committed, commits the harness lacks.
  for (const name of listWorkingCopies(dir)) {
    const copy = join(dir, WORKING_COPIES, name);
    const git = (where, ...args) => spawnSync("git", ["-C", where, ...args], { encoding: "utf8", windowsHide: true });
    const status = git(copy, "status", "--porcelain");
    if (status.error || status.status !== 0) continue;
    const pending = status.stdout.split("\n").filter(Boolean).length;
    const head = git(copy, "rev-parse", "--verify", "-q", "HEAD").stdout?.trim();
    const ahead = head ? Number(git(dir, "rev-list", "--count", `HEAD..${head}`).stdout?.trim() || 0) : 0;
    if (!pending && !ahead) continue;
    const what = [pending ? `${pending} fichier(s) non commité(s)` : null, ahead ? `${ahead} commit(s) absent(s) de la branche courante` : null].filter(Boolean).join(", ");
    add("hygiene", "H07", `Copie de travail ${name} : ${what}. Ce travail n'est pas dans le harnais et ne partirait pas avec lui.`, {
      file: `${WORKING_COPIES}/${name}/`,
      level: "avertissement",
      fix: "Le commiter et le fusionner d'abord, ou confirmer qu'il attend la version suivante.",
    });
  }
  // One version, in one file: plugin.json. A copy of the number anywhere else is said (the same
  // number) or blocks (another one); the changelog keeps one entry per version.
  if (plugin) {
    if (!version.ok) {
      add("hygiene", "H04", version.message, {
        file: PLUGIN_FILE,
        level: audit ? "avertissement" : "erreur",
        fix: audit ? "Écrire dans plugin.json un numéro en trois nombres (par exemple 0.1.0) : l'adoption le demande." : "Écrire le numéro dans plugin.json (script du manifest, commande set version).",
      });
    }
    const v = version.ok ? version.version : null;
    const outside = audit ? "Le retirer de ce fichier : le numéro de version vit dans plugin.json seul." : "La remise au pas du Creator la retire (script du squelette, commande refresh), comme la prochaine montée de version.";
    for (const c of v ? findVersionCopies(dir, { id }) : []) {
      if (c.version === v) {
        add("hygiene", "H04", `Le numéro de version est aussi écrit dans ${c.file} (${c.where}) : il vit dans plugin.json seul.`, { file: c.file, line: c.line ?? null, level: "avertissement", fix: outside });
      } else {
        add("hygiene", "H04", `Version ${c.version} dans ${c.file} (${c.where}), ${v} dans plugin.json : le numéro vit dans plugin.json seul, et cette copie le contredit.`, { file: c.file, line: c.line ?? null, fix: outside });
      }
    }
    const log = v ? read("CHANGELOG.md") : null;
    if (log !== null) {
      const lines = log.split("\n");
      const m = lines.find((l) => /^##\s.*\d+\.\d+\.\d+/.test(l));
      const x = m ? /(\d+\.\d+\.\d+)/.exec(m)[1] : "absente";
      // A changelog that opens with what is to come ("À venir", "Unreleased") has not written the
      // entry of the current version yet: the export turns that section into it. Its last
      // numbered entry may then be older than the version of plugin.json, never newer.
      const head = lines.find((l) => /^##\s/.test(l));
      const pending = head !== undefined && PENDING_HEADING.test(head.trimEnd());
      if (x !== v && !(pending && (x === "absente" || olderVersion(x, v)))) {
        add("hygiene", "H04", `Version ${x} dans CHANGELOG.md, ${v} dans plugin.json.`, { file: "CHANGELOG.md", fix: "Monter la version par le script du manifest (commande bump), qui écrit plugin.json et l'entrée du journal." });
      }
    }
  }
}

// ── Access ───────────────────────────────────────────────────────────
if (wants("access") && manifest) {
  for (const t of manifest.tools) {
    if (t.access === "coffre" && !t.item) add("access", "A01", `Outil « ${t.id} » en accès coffre sans item du coffre.`, { file: "MANIFEST.md", fix: "Nommer l'item (par exemple « <Outil> lecture ») avec add-connection." });
    if (t.access === "coffre" && !existsSync(join(dir, "scripts", "vault", "MODULE.json"))) {
      add("access", "A04", `Outil « ${t.id} » atteint par le coffre, et le harnais ne porte pas le coffre : sur un autre poste, sa clé ne pourrait pas être lue.`, {
        file: "MANIFEST.md",
        fix: "Le Creator lui donne le coffre (script du squelette, commande vault).",
      });
    }
    if (t.right === "lecture" && !t.hosts.length && !t.commands.length) {
      add("access", "A03", `Outil « ${t.id} » ouvert en lecture sans motif de garde : le garde-fou du plafond ne peut rien surveiller.`, {
        file: "MANIFEST.md",
        fix: "Donner ses hôtes ou ses commandes (add-connection).",
      });
    }
  }
} else if (wants("access") && audit) {
  notes.push("Sans manifest, les accès ne se contrôlent pas : rien ne dit quels outils ce plugin touche ni avec quel droit.");
}

// ── Output ───────────────────────────────────────────────────────────
const errors = findings.filter((f) => f.level === "erreur");
const warnings = findings.filter((f) => f.level === "avertissement");
const TITLES = { structure: "Structure", hygiene: "Hygiène", access: "Accès" };
if (args.json) {
  process.stdout.write(
    `${JSON.stringify({ ok: errors.length === 0, audit, harnais: id, version: version.ok ? version.version : (version.version ?? null), erreurs: errors.length, avertissements: warnings.length, notes, ecarts: findings }, null, 2)}\n`,
  );
} else {
  const what = audit ? "Audit du plugin" : "Contrôle du harnais";
  const out = [`${what} ${id ?? "(sans nom lisible)"}${version.version ? `, version ${version.version}` : ""}`, ""];
  if (audit) out.push("Lecture seule : rien n'a été modifié.", "");
  for (const fam of FAMILIES) {
    if (!wants(fam)) continue;
    const mine = findings.filter((f) => f.family === fam);
    out.push(`${TITLES[fam]} : ${mine.length ? `${mine.length} écart${mine.length > 1 ? "s" : ""}` : "rien à signaler"}`);
    for (const f of mine) {
      const where = f.file ? ` ${f.file}${f.line ? `:${f.line}` : ""}` : "";
      out.push(`  ${f.code}${f.level === "avertissement" ? " (avertissement)" : ""}${where} : ${f.message}`);
      if (f.fix) out.push(`      Piste : ${f.fix}`);
    }
  }
  if (notes.length) out.push("", ...notes.map((n) => `Note : ${n}`));
  out.push("", `Résultat : ${errors.length} écart${errors.length > 1 ? "s" : ""} bloquant${errors.length > 1 ? "s" : ""}, ${warnings.length} avertissement${warnings.length > 1 ? "s" : ""}.`);
  process.stdout.write(`${out.join("\n")}\n`);
}
process.exit(errors.length ? 1 : 0);
