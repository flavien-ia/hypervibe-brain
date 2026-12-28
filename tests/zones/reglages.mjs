#!/usr/bin/env node
// reglages.mjs - The checks of the zone "what each reading is called, and where
// it is set" (2026-12-28): a watched folder that bears the name of a source
// takes nothing from it, and a person reads words, not the name of a folder of
// the brain. On a throwaway home and brain; no AI, no window.
//
//   node tests/zones/reglages.mjs

import { cpSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = mkdtempSync(join(tmpdir(), "brain-reglages-"));
const HOME = join(BASE, "home");
const BRAIN = join(BASE, "brain");
const WORK = join(BASE, "Claude Code");
for (const d of [join(HOME, ".hypervibe-brain"), join(BRAIN, "sources"), WORK]) mkdirSync(d, { recursive: true });
let failures = 0;
let total = 0;
const check = (name, cond, detail = "") => {
  total++;
  if (!cond) failures++;
  console.log(cond ? `  ok    ${name}` : `  FAIL  ${name}\n        ${JSON.stringify(detail).slice(0, 900)}`);
};
const env = { ...process.env, HVBRAIN_HOME: HOME, HVBRAIN_DIR: BRAIN, HVBRAIN_NO_WINDOW: "1" };
const mod = (code) => {
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", code], { env, encoding: "utf8", windowsHide: true });
  try {
    return JSON.parse(r.stdout);
  } catch {
    return { raw: r.stdout + r.stderr };
  }
};
const at = (...p) => JSON.stringify(pathToFileURL(join(ROOT, ...p)).href);
const settings = (sourceRoots) => writeFileSync(join(HOME, ".hypervibe-brain", "config.json"), JSON.stringify({ brainDir: BRAIN, sourceRoots }), "utf8");
const source = (name, declared) => {
  mkdirSync(join(BRAIN, "sources", name), { recursive: true });
  writeFileSync(join(BRAIN, "sources", name, "source.json"), JSON.stringify({ name, enabled: true, every: "day", kind: "script", ...declared }), "utf8");
};

console.log("\nA watched folder that bears the name of a source");
writeFileSync(join(BRAIN, "brain.json"), JSON.stringify({ name: "Tom", lang: "en", sources: { watch: [WORK] } }), "utf8");
for (const name of readdirSync(join(ROOT, "templates", "sources"))) cpSync(join(ROOT, "templates", "sources", name), join(BRAIN, "sources", name), { recursive: true });
source("garmin", { tools: [{ id: "garmin", name: "Garmin", family: "other" }] });
source("archive", { tools: [{ id: "dropbox", name: "Dropbox", family: "files" }], folders: ["dropbox://Archive/"] });
settings({ "claude-code": WORK, codex: join(BASE, "codex"), mail: join(BASE, "mail"), hypermic: join(BASE, "hypermic"), garmin: join(BASE, "garmin"), dropbox: join(BASE, "Dropbox") });
const ring = mod(`import { connectedTools } from ${at("live", "tools.mjs")}; const r = connectedTools(${JSON.stringify(BRAIN)}, { fresh: true }); console.log(JSON.stringify({ by: Object.fromEntries(r.bySource), tools: r.tools.map((t) => t.id) }));`);
const by = ring.by ?? {};
check("the conversations stay with Claude Code, their judge too", by["conversations-watch"]?.join() === "claude-code" && by.conversations?.join() === "claude-code", ring);
check("the documents, and they alone, are the folders'", by["documents-watch"]?.join() === "folders" && by.documents?.join() === "folders", ring);
check("the mail, the meetings and a source of the person's keep their own circle", by["mail-watch"]?.join() === "mail" && by["hypermic-watch"]?.join() === "hypermic" && by.garmin?.join() === "garmin" && ["mail", "hypermic", "garmin"].every((id) => ring.tools.includes(id)), ring);
check("a tool that is only folders of the computer is still shown as folders", !ring.tools?.includes("dropbox") && by.archive?.every((id) => id.startsWith("folder")), ring);
settings({});
const made = mod(`import { ensureRoot } from ${at("scripts", "roots.mjs")}; console.log(JSON.stringify(ensureRoot(${JSON.stringify(WORK)})));`);
check("a folder watched from now on does not take that name", made.created === true && made.scheme === "claude-code-2", made);

console.log("\nWhat a person reads");
const words = (lang) => mod(`globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; globalThis.document = { documentElement: {}, querySelectorAll: () => [] };
const { setLanguage } = await import(${at("live", "page", "lang.js")}); setLanguage(${JSON.stringify(lang)});
const { judgeTitle, sourceTitle } = await import(${at("live", "page", "source-names.js")});
console.log(JSON.stringify({ watch: ["conversations-watch", "documents-watch", "hypermic-watch", "mail-watch"].map(sourceTitle), judges: ["conversations", "documents", "hypermic", "mail"].map(judgeTitle), own: [sourceTitle("garmin-activities"), judgeTitle("press-review")], card: sourceTitle("documents") }));`);
const en = words("en");
const fr = words("fr");
check("each standard source and each judge has its words, all different, in both languages", [en, fr].every((w) => w.watch && new Set([...w.watch, ...w.judges]).size === 8 && ![...w.watch, ...w.judges].some((x) => /-watch|undefined|hypermic/i.test(x))), { en, fr });
check("two judges are told apart by what they read", en.judges?.[0] === "Judge of the conversations" && fr.judges?.[1] === "Juge des documents", { en, fr });
check("a source or a judge of the person's is called by its own name, made readable", en.own?.join() === "Garmin activities,Judge Press review" && fr.own?.join() === "Garmin activities,Juge Press review", { en, fr });

console.log(`\n${total - failures} ok, ${failures} FAIL (of ${total})\n`);
process.exit(failures ? 1 : 0);
