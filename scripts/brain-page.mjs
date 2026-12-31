// brain-page.mjs - What BRAIN.md says of the brain's components, kept true.
//
// WHY (2026-12-31). BRAIN.md is written once, when the brain is created, and
// every AI reads it. A component added weeks later (a backup, the search by
// meaning) left it as it was: the page went on saying "search by meaning: off",
// and the AI believed it. The state now stands in a block of its own, in the
// section of the components, written by the program that changes them
// (components.mjs) and looked at by each save. What the person or their AI
// wrote around it is never touched; a change made on purpose also gets its
// line in the decision log.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, isFrench, today, writeFileAtomic } from "./lib.mjs";

const OPEN = "<!-- hypervibe-brain:components -->";
const CLOSE = "<!-- /hypervibe-brain:components -->";
const SECTION = /^##\s+(les composantes choisies|the chosen components)\s*$/i;
const LOG = /^##\s+(journal des décisions|decision log)\s*$/i;

const NAMES = {
  fr: { backup: "Copie en ligne privée", save: "Sauvegarde du soir", review: "Revue de la semaine", meaning: "Recherche par le sens" },
  en: { backup: "Private online copy", save: "Evening save", review: "Weekly review", meaning: "Search by meaning" },
};
/** The words that speak of a component in the text around the block. */
const SPEAKS = { backup: /copie en ligne|sauvegarde en ligne|github|online copy|backup/i, save: /sauvegarde du soir|evening save/i, review: /revue|weekly review/i, meaning: /par le sens|by meaning|embedding/i };

/**
 * Brings the block up to date. `now`: { backup, save, review, meaning }, true or false.
 * `moved`: the component just switched, which gets its line in the decision log.
 * Answers `check`: the lines of the section, outside the block, that speak of
 * the component switched, for the AI to put right when they say otherwise.
 * @param {{ backup: boolean, save: boolean, review: boolean, meaning: boolean }} now
 * @param {{ cfg?: any, moved?: string | null }} [o]
 */
export function writeComponents(now, { cfg, moved = null } = {}) {
  const file = join(ROOT, "BRAIN.md");
  if (!existsSync(file)) return { changed: false, why: "no BRAIN.md" };
  const raw = readFileSync(file, "utf8");
  const nl = raw.includes("\r\n") ? "\r\n" : "\n";
  // (The brain is being created: /brain:create writes this section itself.)
  if (raw.includes("{{")) return { changed: false, why: "not written yet" };
  const lines = raw.split(/\r?\n/);
  const at = lines.findIndex((l) => SECTION.test(l));
  if (at < 0) return { changed: false, why: "no section of the components" };
  const l = isFrench(cfg) ? "fr" : "en";
  const block = [
    OPEN,
    l === "fr" ? "Tenu à jour par le plugin. En cas de désaccord avec le texte qui suit, c'est ceci qui est vrai :" : "Kept up to date by the plugin. Where the text below says otherwise, this is what is true:",
    "",
    ...Object.entries(NAMES[l]).map(([k, name]) => (l === "fr" ? `- ${name} : ${now[k] ? "oui" : "non"}` : `- ${name}: ${now[k] ? "on" : "off"}`)),
    CLOSE,
  ];
  let end = lines.findIndex((x, i) => i > at && /^##\s/.test(x));
  if (end < 0) end = lines.length;
  const from = lines.findIndex((x, i) => i > at && i < end && x.trim() === OPEN);
  const to = from < 0 ? -1 : lines.findIndex((x, i) => i > from && i < end && x.trim() === CLOSE);
  // (An opening mark without its end: somebody edited it. Nothing is guessed, nothing is removed.)
  if (from >= 0 && to < 0) return { changed: false, why: "the block has lost its end" };
  if (from >= 0) lines.splice(from, to - from + 1, ...block);
  else lines.splice(at + 1, 0, "", ...block);
  if (moved && NAMES[l][moved]) {
    const log = lines.findIndex((x) => LOG.test(x));
    if (log >= 0) {
      let last = lines.findIndex((x, i) => i > log && /^##\s/.test(x));
      if (last < 0) last = lines.length;
      while (last > log + 1 && !lines[last - 1].trim()) last--;
      const said = l === "fr" ? `- ${today()} : ${NAMES.fr[moved].toLowerCase()}, ${now[moved] ? "mise en place" : "retirée"}.` : `- ${today()}: ${NAMES.en[moved].toLowerCase()}, ${now[moved] ? "set up" : "taken out"}.`;
      if (lines[last - 1] !== said) lines.splice(last, 0, ...(last === log + 1 ? [""] : []), said);
    }
  }
  const next = lines.join(nl);
  const changed = next !== raw;
  if (changed) writeFileAtomic(file, next);
  let inside = false;
  let here = false;
  const check = [];
  if (moved && SPEAKS[moved]) {
    lines.forEach((x, i) => {
      if (/^##\s/.test(x)) here = SECTION.test(x);
      if (x.trim() === OPEN) inside = true;
      if (here && !inside && SPEAKS[moved].test(x)) check.push({ line: i + 1, text: x.trim().slice(0, 200) });
      if (x.trim() === CLOSE) inside = false;
    });
  }
  return { changed, ...(check.length ? { check } : {}) };
}
