#!/usr/bin/env node
// logo.mjs - The logo of what a source reads (2026-12-24).
//
// Around the map of the live view, each service a source reads has its circle:
// its logo, or its initials when nobody gave one. Nothing said where a logo
// comes from, so a new source had its initials for good. Now whoever adds a
// source (the skill /brain:_own-source) looks for its logo with this command.
//
//   node scripts/logo.mjs find "<the service>" [--icon <its name in the libraries>]
//        looks, and writes nothing
//   node scripts/logo.mjs set <source> --tool "<the service>" [--id <id>]
//        [--icon <its name in the libraries>] [--image <a .png, .svg or .ico> [--round]]
//        [--family <family>] [--role "<one sentence>"] [--replace]
//        writes the service and its logo in the `tools` of the source
//   node scripts/logo.mjs state
//        the services the brain's own sources name, and which have no logo
//
// WHERE IT LOOKS. Two free libraries, by the name of the service and nothing
// else of the brain: Simple Icons (CC0), with the colour of the brand, then
// Lobe Icons (MIT), which has the AI services the first one lacks. `title` is
// the name the library gives to what was found: two services may share a name,
// whoever asked checks that it is the right one.
// Not found: the icon the service shows on its own site, saved as a file and
// given with --image, is copied beside the source. A logo is never drawn by
// hand, nor taken from another service: the initials are honest.
//
// NOTHING OF WHAT IS FETCHED IS TRUSTED. Of a library's drawing, only the
// outline is kept, letters and numbers of an SVG path and nothing else. An SVG
// given as an image is refused if it holds a script, an event or an address:
// the live view serves it from its own address.

import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { ROOT, readJsonFile, requireBrain, writeJsonAtomic } from "./lib.mjs";

requireBrain();
const args = process.argv.slice(2);
const [command, name] = args;
const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const out = (o) => console.log(JSON.stringify(o));
const fail = (error) => {
  out({ ok: false, error });
  process.exit(1);
};

const DIR = join(ROOT, "sources");
const MAX_PATH = 20_000;
const MAX_IMAGE = 200 * 1024;
const NOT_FOUND = "no logo of that name in the two libraries. Try --icon with another name of the service, or save the icon its own site shows (.png, .svg or .ico) and give it with --image. None to be found: it keeps its initials, never draw one.";

const plain = (s) => String(s).normalize("NFD").replace(/[\u{300}-\u{36f}]/gu, "").toLowerCase();
/** The name of a service as an id: "Google Agenda" -> "google-agenda". */
const idOf = (s) => plain(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
/** Its name as Simple Icons writes its files: "Node.js" -> "nodedotjs". */
const simpleName = (s) => plain(s).replace(/\+/g, "plus").replace(/\./g, "dot").replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
const lobeName = (s) => plain(s).replace(/[^a-z0-9]/g, "");

const LIBRARIES = [
  { id: "simple-icons", name: simpleName, url: (n) => `https://cdn.simpleicons.org/${n}` },
  { id: "lobe-icons", name: lobeName, url: (n) => `https://unpkg.com/@lobehub/icons-static-svg@latest/icons/${n}.svg` },
];

/** One drawing of a library: its text, null when it has none of that name. Throws when it cannot be reached. */
async function drawing(library, n) {
  // (The tests read the libraries from a folder: they never go online.)
  if (process.env.HVBRAIN_LOGOS_DIR) {
    const f = join(process.env.HVBRAIN_LOGOS_DIR, library.id, `${n}.svg`);
    return existsSync(f) ? readFileSync(f, "utf8") : null;
  }
  const r = await fetch(library.url(n), { signal: AbortSignal.timeout(8000) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return (await r.text()).slice(0, 200_000);
}

/** The outline and the colour of a drawing on 24 units, or null when it is anything else than filled paths. */
function logoOf(svg) {
  const root = /<svg\b[^>]*>/i.exec(svg)?.[0] ?? "";
  if (!/viewBox="0 0 24 24"/.test(root)) return null;
  if (/<(?!\/?(?:svg|title|path)\b)[a-z]/i.test(svg) || /\btransform=/i.test(svg)) return null;
  const paths = [...svg.matchAll(/<path\b[^>]*?\sd="([^"]*)"/gi)].map((m) => m[1].trim());
  const path = paths.join("");
  if (!path || path.length > MAX_PATH || paths.some((d) => !/^[Mm][MmZzLlHhVvCcSsQqTtAa0-9eE\s,.+-]*$/.test(d))) return null;
  const hex = /\sfill="#([0-9a-f]{6})"/i.exec(root)?.[1] ?? "000000"; // (black is painted in cream: live/page/theme.js)
  return { path, hex: hex.toUpperCase(), ...(/fill-rule="evenodd"/i.test(svg) ? { evenodd: true } : {}) };
}

/** Looks for the logo of a service: { logo, title, library }, { found: false } or { unreachable }. */
async function find(...names) {
  const down = [];
  for (const library of LIBRARIES) {
    for (const n of new Set(names.filter(Boolean).map(library.name).filter(Boolean))) {
      try {
        const svg = await drawing(library, n);
        const logo = svg && logoOf(svg);
        if (logo) return { found: true, library: library.id, title: (/<title>([^<]{1,80})<\/title>/.exec(svg)?.[1] ?? n).trim(), logo };
      } catch (e) {
        down.push(`${library.id}: ${String(e?.message ?? e).slice(0, 100)}`);
        break;
      }
    }
  }
  return down.length ? { found: false, unreachable: down } : { found: false };
}

/** An image given for a logo: its text or its bytes, or why it is refused. */
function imageOf(file) {
  const ext = extname(file).toLowerCase();
  if (![".png", ".svg", ".ico"].includes(ext)) return { error: "--image: a .png, a .svg or a .ico" };
  if (!existsSync(file)) return { error: `--image: no such file: ${file}` };
  const bytes = readFileSync(file);
  if (!bytes.length || bytes.length > MAX_IMAGE) return { error: `--image: an icon of at most ${MAX_IMAGE / 1024} KB` };
  if (ext === ".png" && bytes.readUInt32BE(0) !== 0x89504e47) return { error: "--image: this file is not a PNG image" };
  if (ext === ".ico" && bytes.readUInt32BE(0) !== 0x00000100) return { error: "--image: this file is not an ICO image" };
  if (ext === ".svg") {
    const text = bytes.toString("utf8");
    const addresses = text.replace(/\sxmlns(?::\w+)?="[^"]*"/gi, "");
    if (!/<svg\b/i.test(text)) return { error: "--image: this file is not an SVG image" };
    if (/<script|<foreignObject|<!ENTITY|\son\w+\s*=|javascript:/i.test(text) || /(?:href\s*=\s*["']?|url\(\s*["']?)(?!#)[^\s"')]/i.test(addresses)) return { error: "--image: this SVG holds a script, an event or an address: take a plain one, or a PNG" };
  }
  return { ext, bytes };
}

const sourceNames = () => (existsSync(DIR) ? readdirSync(DIR).filter((n) => existsSync(join(DIR, n, "source.json"))) : []);
const toolsOf = (n) => {
  const d = readJsonFile(join(DIR, n, "source.json"), null).value;
  return d && typeof d === "object" && Array.isArray(d.tools) ? d.tools.map((t) => (typeof t === "string" ? { id: t } : t)).filter((t) => t && typeof t.id === "string") : [];
};
// Those the plugin draws by itself (live/tools.mjs).
const BUILT_IN = new Set(["claude-code", "codex", "opencode", "antigravity", "folders", "dossiers"]);

if (command === "find") {
  if (!name || name.startsWith("--")) fail('find "<the service>"');
  const r = await find(opt("--icon"), name);
  out({ ok: true, ...r, ...(r.found ? {} : { next: r.unreachable ? "a library could not be reached: try again later" : NOT_FOUND }) });
} else if (command === "set") {
  const file = join(DIR, String(name), "source.json");
  if (!name || !sourceNames().includes(name)) fail(`no source named "${name ?? ""}"`);
  const label = String(opt("--tool") ?? "").trim();
  if (!label || label.startsWith("--")) fail('--tool "<the service this source reads>"');
  const id = opt("--id") ?? idOf(label);
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(id)) fail("--id: lowercase letters, digits and dashes");
  const family = opt("--family");
  if (family !== undefined && !/^[a-z][a-z0-9_-]*$/.test(family)) fail("--family: lowercase letters, digits and dashes");
  if (BUILT_IN.has(id)) fail(`"${id}" is drawn by the plugin, with its own logo: name it in the source's tools, it needs nothing here`);

  const read = readJsonFile(file, null);
  if (read.unreadable || !read.value || typeof read.value !== "object" || Array.isArray(read.value)) fail(`sources/${name}/source.json cannot be read: nothing was written`);
  const source = read.value;
  const tools = Array.isArray(source.tools) ? [...source.tools] : [];
  const at = tools.findIndex((t) => t === id || t?.id === id);
  const mine = at >= 0 && typeof tools[at] === "object" ? tools[at] : null;
  // The same service already described by another source: one circle, one logo.
  const elsewhere = sourceNames().filter((n) => n !== name).find((n) => toolsOf(n).some((t) => t.id === id && t.logo));
  if (!args.includes("--replace") && (mine?.logo || elsewhere)) {
    if (at < 0) {
      tools.push(id);
      writeJsonAtomic(file, { ...source, tools });
    }
    out({ ok: true, source: name, tool: id, kept: true, ...(elsewhere ? { describedBy: elsewhere } : {}) });
    process.exit(0);
  }

  let logo = null;
  let from = {};
  if (args.includes("--image")) {
    const image = imageOf(String(opt("--image") ?? ""));
    if (image.error) fail(image.error);
    const kept = `logo-${id}${image.ext}`;
    writeFileSync(join(DIR, name, kept), image.bytes);
    logo = { image: kept, ...(args.includes("--round") ? { round: true } : {}) };
    from = { found: true, image: `sources/${name}/${kept}` };
  } else {
    const r = await find(opt("--icon"), label, id);
    logo = r.logo ?? null;
    from = r.found ? { found: true, library: r.library, title: r.title } : { ...r, next: r.unreachable ? "a library could not be reached: run this again later" : NOT_FOUND };
  }
  // Without a logo the service still has its circle, its name and its initials.
  const role = opt("--role");
  const tool = { ...(mine ?? {}), id, name: label, ...(family ? { family } : {}), ...(role ? { role } : {}), ...(logo ? { logo } : {}) };
  if (at >= 0) tools[at] = tool;
  else tools.push(tool);
  writeJsonAtomic(file, { ...source, tools });
  out({ ok: true, source: name, tool: id, ...from });
} else if (command === "state") {
  const known = new Map();
  for (const n of sourceNames()) {
    for (const t of toolsOf(n)) {
      if (BUILT_IN.has(t.id)) continue;
      const e = known.get(t.id) ?? { tool: t.id, name: t.name ?? t.id, logo: false, sources: [] };
      if (t.name) e.name = t.name;
      if (t.logo?.path || t.logo?.image) e.logo = true;
      e.sources.push(n);
      known.set(t.id, e);
    }
  }
  const tools = [...known.values()];
  out({ ok: true, tools: tools.length, without: tools.filter((t) => !t.logo), noTool: sourceNames().filter((n) => !toolsOf(n).length) });
} else fail('logo.mjs find "<the service>" | set <source> --tool "<the service>" | state');
