#!/usr/bin/env node
// week.mjs - What the week did by itself, kept as data: the new seeds, what
// the machine wrote, the promotions and the collisions.
//
// WHY (2026-12-13). The weekly letter listed all of it, and grew to three
// hundred numbered lines: what asked for the person's decision was at the
// bottom of a mail nobody reads to its end. The letter now opens with what
// waits for an answer, says the rest in three figures, and links to a page of
// the live view (live/page/week.html) that shows the three lists, a tab each.
// The lists are this file: reviews/<day>-week.json, written by review.mjs,
// numbered once, so that "undo 3" means the same thing on the page, in the
// report and in a conversation.
//
//   echo '[{"kind":"collision","text":"...","notes":["a","b"]}]' | node scripts/week.mjs add [--day <day>]
//        what only the review's reading gives: the collision of the week, the
//        ripe ideas ("kind": "collision" or "idea"), numbered after the promotions;
//        said again, they replace the ones of before
//   node scripts/week.mjs summary [--day <day>]
//        the section of the letter, in the brain's language: the figures and the link

import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT, requireBrain, today, userConfig, writeFileAtomic } from "./lib.mjs";
import { brainLang } from "./i18n.mjs";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const weekFile = (day = today()) => join(ROOT, "reviews", `${day}-week.json`);

/** The week kept for a day, or null. */
export function readWeek(day = today()) {
  try {
    return DAY.test(day) ? JSON.parse(readFileSync(weekFile(day), "utf8")) : null;
  } catch {
    return null;
  }
}

function keep(week) {
  mkdirSync(join(ROOT, "reviews"), { recursive: true });
  writeFileAtomic(weekFile(week.day), `${JSON.stringify(week, null, 1)}\n`);
  return week;
}

/**
 * The lists of the report, kept (review.mjs). A review run twice the same day
 * promotes nothing the second time: what the first one promoted stays, and so
 * does what the reading added.
 */
export function saveWeek({ day = today(), seeds, writes, bulk, promotions }) {
  const before = readWeek(day);
  const had = before?.promotions ?? [];
  const known = new Set(had.map((p) => p.note));
  return keep({
    day,
    seeds: seeds.map((s, i) => ({ n: i + 1, ...s })),
    writes: writes.map((w, i) => ({ n: i + 1, ...w })),
    bulk,
    promotions: [...had, ...promotions.filter((p) => !known.has(p.note))].map((p, i) => ({ ...p, n: i + 1 })),
    extras: before?.extras ?? [],
  });
}

const WORDS = {
  fr: {
    title: "## Fait sans vous",
    seeds: (n, d, l) => `- **${n} nouvelle${n > 1 ? "s" : ""} graine${n > 1 ? "s" : ""}**${d || l ? `, dont ${[d ? `${d} décision${d > 1 ? "s" : ""}` : "", l ? `${l} leçon${l > 1 ? "s" : ""}` : ""].filter(Boolean).join(" et ")}` : ""}.`,
    writes: (facts, created, bulk) => `- **${facts} fait${facts > 1 ? "s" : ""} ajouté${facts > 1 ? "s" : ""}** à vos fiches et ${created} fiche${created > 1 ? "s" : ""} créée${created > 1 ? "s" : ""} par la machine${bulk ? `, plus ${bulk} mise${bulk > 1 ? "s" : ""} à jour automatique${bulk > 1 ? "s" : ""}` : ""}.`,
    promotions: (n, c, i) => `- **${n} graine${n > 1 ? "s" : ""} passée${n > 1 ? "s" : ""} en fiable**${c || i ? `, ${[c ? `${c} collision${c > 1 ? "s" : ""}` : "", i ? `${i} idée${i > 1 ? "s" : ""} mûre${i > 1 ? "s" : ""}` : ""].filter(Boolean).join(" et ")}` : ""}.`,
    link: (url) => `[Ouvrir les trois listes dans le brain](${url})`,
    where: "> Le lien s'ouvre sur l'ordinateur où vit votre brain. Tout est déjà en place : sans réponse, rien ne change.",
    noView: (file) => `> Le détail est dans \`${file}\`, dans votre brain. Tout est déjà en place : sans réponse, rien ne change.`,
  },
  en: {
    title: "## Done without you",
    seeds: (n, d, l) => `- **${n} new seed${n === 1 ? "" : "s"}**${d || l ? `, of which ${[d ? `${d} decision${d === 1 ? "" : "s"}` : "", l ? `${l} lesson${l === 1 ? "" : "s"}` : ""].filter(Boolean).join(" and ")}` : ""}.`,
    writes: (facts, created, bulk) => `- **${facts} fact${facts === 1 ? "" : "s"} added** to your notes and ${created} note${created === 1 ? "" : "s"} created by the machine${bulk ? `, plus ${bulk} automatic update${bulk === 1 ? "" : "s"}` : ""}.`,
    promotions: (n, c, i) => `- **${n} seed${n === 1 ? "" : "s"} became trusted**${c || i ? `, ${[c ? `${c} collision${c === 1 ? "" : "s"}` : "", i ? `${i} ripe idea${i === 1 ? "" : "s"}` : ""].filter(Boolean).join(" and ")}` : ""}.`,
    link: (url) => `[Open the three lists in the brain](${url})`,
    where: "> The link opens on the computer where your brain lives. All of it is in place already: saying nothing changes nothing.",
    noView: (file) => `> The details are in \`${file}\`, in your brain. All of it is in place already: saying nothing changes nothing.`,
  },
};

/** The page of the week, when this computer keeps the live view; null otherwise. */
export function weekUrl(day) {
  const live = userConfig().routines?.live;
  if (!live?.on) return null;
  return `http://127.0.0.1:${Number(process.env.BRAIN_LIVE_PORT || live.port || 47615)}/week.html#${day}`;
}

export function summary(week) {
  const w = WORDS[brainLang(ROOT) === "fr" ? "fr" : "en"];
  const nature = (x) => week.seeds.filter((s) => s.nature === x).length;
  const kind = (x) => week.extras.filter((e) => e.kind === x).length;
  const facts = week.writes.filter((e) => e.what === "fact").length;
  const bulk = week.bulk.reduce((n, b) => n + b.zones + b.updated, 0);
  const url = weekUrl(week.day);
  return [
    w.title, "",
    w.seeds(week.seeds.length, nature("decision"), nature("lesson")),
    w.writes(facts, week.writes.length - facts, bulk),
    w.promotions(week.promotions.length, kind("collision"), kind("idea")), "",
    ...(url ? [w.link(url), "", w.where] : [w.noView(`reviews/${week.day}.md`)]),
  ].join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  requireBrain();
  const args = process.argv.slice(2);
  const day = args.includes("--day") ? String(args[args.indexOf("--day") + 1]) : today();
  const fail = (error) => {
    console.log(JSON.stringify({ ok: false, error }));
    process.exit(1);
  };
  if (!["add", "summary"].includes(args[0])) fail("usage: week.mjs add | summary [--day <YYYY-MM-DD>]");
  const week = readWeek(day);
  if (!week) fail(existsSync(weekFile(day)) ? `the lists of ${day} cannot be read` : `no lists for ${day}: review.mjs writes them`);
  if (args[0] === "summary") console.log(summary(week));
  else {
    let given;
    try {
      given = JSON.parse(readFileSync(0, "utf8"));
    } catch {
      fail("a JSON array is expected on stdin");
    }
    const good = (e) => ["collision", "idea"].includes(e?.kind) && typeof e.text === "string" && e.text.trim() && (e.notes ?? []).every((n) => typeof n === "string");
    if (!Array.isArray(given) || !given.every(good)) fail('each entry is {"kind":"collision"|"idea","text":"...","notes":["<slug>"]}');
    week.extras = given.map((e, i) => ({ n: week.promotions.length + i + 1, kind: e.kind, text: e.text.trim(), notes: e.notes ?? [] }));
    keep(week);
    console.log(JSON.stringify({ ok: true, day, numbers: week.extras.map((e) => e.n) }));
  }
}
