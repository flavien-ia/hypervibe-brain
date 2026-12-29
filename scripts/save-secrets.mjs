// save-secrets.mjs - No secret leaves with a save (2026-12-04). The save takes
// the whole brain (lib.mjs NEVER_SAVED), the person's skills and scripts
// included, and a brain is pushed to a host and pulled on other computers:
// before each commit, what the commit ADDS is read by the plugin's scan of
// secrets (secret-scan.mjs). A file with a suspect line stays out of the
// commit, the others go in; the save says which file, which line and which
// kind, never the value, and ends in failure, so that the evening's alert
// tells the person.
//
// ONLY WHAT IS ADDED: a new file whole, a modified file by the lines its
// change adds. A line already in git is not read again: it left long ago, and
// holding the file back would not bring it back.
//
// NOT READ: what programs write as data (the catalogue of the person's posts,
// the index, the journals: addresses with their parameters, vectors, lines by
// the thousand, where the scan sees keys that are none), a file that is not
// text, a file over two megabytes.
//
// A LINE WRONGLY HELD BACK is allowed by the person, once: brain.json keeps
// its fingerprint under `save.allowed` (the path, and a hash of the line, so
// that another suspect line of the same file is still held back):
//
//   node scripts/save-secrets.mjs check             what the next save would hold back
//   node scripts/save-secrets.mjs allow <path>      the suspect lines of that file are fine: the save takes it
//
// Both speak for Gitleaks too, on a computer where it checks every commit
// (gitleaks.mjs): what it refuses is in `check` (`by: "gitleaks"`), and `allow`
// writes the line where it reads it, the brain's .gitleaksignore.
//
// `allow` is the person's word: a background Claude of the brain is refused.

import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { ROOT, config, sha256 } from "./lib.mjs";
import { tryGit } from "./git.mjs";
import { scanSecrets } from "./secret-scan.mjs";

/** What programs write as data: never read by the scan. */
const DATA = [/^index\//, /^catalogue\//, /^journal\//, /^reviews\/[^/]+\.json$/, /^sources\/[^/]+\/(seen|state)\.json$/];
const MAX_BYTES = 2 * 1024 * 1024;
const norm = (p) => String(p).replace(/\\/g, "/");
/** The fingerprint of a line: what `allow` keeps. */
export const lineMark = (text) => sha256(String(text).trim()).slice(0, 16);

/** The lines a change adds to files git already knows: Map path -> [{ line, text }]. One question to git for all of them. */
function addedLines(paths) {
  const out = new Map();
  if (!paths.length) return out;
  // (No path is named: a save of hundreds of notes would not fit a command line. Everything that changed is asked, the data folders left out, and the names are read as they are written.)
  const r = tryGit(["-c", "core.quotepath=off", "diff", "HEAD", "-U0", "--no-color", "--no-ext-diff", "--no-renames", "--", ".", ":(exclude)index", ":(exclude)catalogue", ":(exclude)journal"], { raw: true, timeout: 120_000 });
  if (!r.ok) return null;
  let file = null;
  let n = 0;
  for (const l of r.out.split("\n")) {
    if (l.startsWith("+++ ")) {
      const name = l.slice(4).trim();
      file = name === "/dev/null" ? null : norm(name.replace(/^"?b\//, "").replace(/"$/, ""));
      if (file && !out.has(file)) out.set(file, []);
      continue;
    }
    const h = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(l);
    if (h) {
      n = Number(h[1]);
      continue;
    }
    if (!file || l.startsWith("---") || l.startsWith("diff ") || l.startsWith("index ")) continue;
    if (l.startsWith("+")) out.get(file).push({ line: n++, text: l.slice(1) });
  }
  return out;
}

/**
 * The files of a save that seem to add a secret: [{ path, found: [{ line, kind, mark }] }].
 * `paths`: what the save is about to commit; `fresh`: those git does not know yet (read whole).
 */
export function suspects(paths, fresh = new Set(), cfg = config()) {
  const allowed = cfg.save?.allowed ?? {};
  const readable = paths.map(norm).filter((p) => !DATA.some((re) => re.test(p)) && existsSync(join(ROOT, p)));
  const known = readable.filter((p) => !fresh.has(p));
  const added = addedLines(known);
  const held = [];
  for (const p of readable) {
    let lines = null;
    if (!fresh.has(p) && added) lines = added.get(p) ?? [];
    else {
      // New to git (or git could not say what changed): the whole file is read.
      try {
        const st = statSync(join(ROOT, p));
        if (!st.isFile() || st.size > MAX_BYTES) continue;
        const buf = readFileSync(join(ROOT, p));
        if (buf.subarray(0, 8000).includes(0)) continue;
        lines = buf.toString("utf8").split(/\r?\n/).map((text, i) => ({ line: i + 1, text }));
      } catch {
        continue;
      }
    }
    const ok = new Set(allowed[p] ?? []);
    const found = [];
    for (const { line, text } of lines) {
      if (text.length > 20_000) continue;
      for (const f of scanSecrets(text)) {
        const mark = lineMark(text);
        if (!ok.has(mark)) found.push({ line, kind: f.kind, mark });
      }
    }
    if (found.length) held.push({ path: p, found });
  }
  return held;
}

/** What the save says of a file held back: its lines and kinds, never a value. */
export const sayHeld = (h) => `${[...new Set(h.found.map((f) => `${f.kind}, line ${f.line}`))].slice(0, 4).join("; ")}${h.found.length > 4 ? `, and ${h.found.length - 4} more` : ""}`;

const isMain = process.argv[1] && process.argv[1].replaceAll("\\", "/").endsWith("/scripts/save-secrets.mjs");
if (isMain) {
  const { hasBrain, neverSaved, readJsonFile, writeFileAtomic } = await import("./lib.mjs");
  const { allowLeaks, gitleaksFinds } = await import("./gitleaks.mjs");
  const out = (o) => console.log(JSON.stringify(o));
  const [command, target] = process.argv.slice(2);
  if (!hasBrain()) {
    out({ ok: false, error: "no brain set up on this computer yet" });
    process.exit(1);
  }
  // What a save would take now, as git lists it (the save's own rules of rest are not applied: every change is read).
  const listed = tryGit(["status", "--porcelain", "-z", "--no-renames", "--untracked-files=all"], { raw: true });
  const entries = listed.ok ? listed.out.split("\0").filter(Boolean) : [];
  const paths = [];
  const fresh = new Set();
  for (let i = 0; i < entries.length; i++) {
    const code = entries[i].slice(0, 2);
    const path = norm(entries[i].slice(3));
    if (code.includes("D") || neverSaved(path)) continue;
    paths.push(path);
    if (code.includes("?") || code.includes("A")) fresh.add(path);
  }
  if (command === "check") {
    const held = suspects(paths, fresh);
    const leaks = gitleaksFinds(paths) ?? [];
    out({
      ok: true,
      read: paths.length,
      held: [
        ...held.map((h) => ({ path: h.path, found: h.found.map(({ line, kind }) => ({ line, kind })) })),
        ...[...new Set(leaks.map((l) => l.path))].map((path) => ({ path, by: "gitleaks", found: leaks.filter((l) => l.path === path).map(({ line, kind }) => ({ line, kind })) })),
      ],
    });
  } else if (command === "allow" && target) {
    if (/^ai(:|$)/.test(String(process.env.HVBRAIN_WHO ?? ""))) {
      out({ ok: false, error: "only the person says a line is no secret: the machine holds it back" });
      process.exit(1);
    }
    const p = norm(target);
    const held = suspects(paths, fresh).find((h) => h.path === p);
    const leaks = allowLeaks((paths.includes(p) ? gitleaksFinds([p]) ?? [] : []).filter((l) => l.path === p));
    if (!held && leaks) out({ ok: true, path: p, allowed: leaks });
    else if (!held) {
      out({ ok: true, path: p, unchanged: true, note: "nothing of this file is held back" });
    } else {
      const file = join(ROOT, "brain.json");
      const cfg = readJsonFile(file, null).value;
      if (!cfg || typeof cfg !== "object") {
        out({ ok: false, error: "brain.json could not be read" });
        process.exit(1);
      }
      const save = { ...(cfg.save ?? {}) };
      save.allowed = { ...(save.allowed ?? {}), [p]: [...new Set([...(save.allowed?.[p] ?? []), ...held.found.map((f) => f.mark)])] };
      writeFileAtomic(file, `${JSON.stringify({ ...cfg, save }, null, 2)}\n`);
      out({ ok: true, path: p, allowed: held.found.length + leaks });
    }
  } else {
    out({ ok: false, error: "usage: save-secrets.mjs check | allow <path>" });
    process.exit(1);
  }
}
