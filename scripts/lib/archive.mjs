// archive.mjs - What an archive of a harness holds: read by the archiver, and by
// the benches that check what a harness ships.

import { join, posix } from "node:path";
import { listFiles, readIgnore, readText } from "./fs.mjs";

// The rules files of the assistants, at the root of a harness. Written as one pattern: a
// converter porting the Creator to another assistant rewrites the first name wherever it reads it.
const ROOT_RULES_FILE = /^(?:CLAUDE|AGENTS|GEMINI)\.md$/;

// THE TESTS OF A HARNESS STAY WITH ITS AUTHOR (2026-12-13). They live in its working folder, in a
// folder named `tests` at its root; they are committed and pushed with the rest, and never go
// into what people install: neither the archive nor the copy laid on a computer. The rule reads
// the name of the folder wherever it stands, so that a `tests` folder left further in never
// ships either. One exception: what lives under templates/ (template/ in the Creator) is not a
// test of the harness, it is what the harness lays in a person's project, tests included.
const TEMPLATES = new Set(["templates", "template"]);
/** True when the file is a test of the harness: a folder named `tests` on its way, outside the templates. */
export function isHarnessTest(rel) {
  const parts = String(rel).split("/");
  return parts.length > 1 && !TEMPLATES.has(parts[0]) && parts.slice(0, -1).includes("tests");
}
const TEST_NAME = /(?:^|\/)(?:test-[^/]+|[^/]+\.test)\.(?:[cm]?js|ts|py)$/;
const TEST_FOLDER = /(?:^|\/)(?:test|__tests__)\//;
/** True when a file that is in no `tests` folder still looks like a test: by its name, or by a folder named `test`. */
export function looksLikeTest(rel) {
  const f = String(rel);
  return !TEMPLATES.has(f.split("/")[0]) && !isHarnessTest(f) && (TEST_NAME.test(f) || TEST_FOLDER.test(f));
}

/** The files an archive holds. */
export function archiveFiles(root) {
  const ignored = readIgnore(root);
  return listFiles(root).filter((f) => {
    const name = f.split("/").pop();
    if (name.startsWith(".env")) return false;
    if (f === ".harnessignore") return false;
    // In a neighbouring working copy of git (a worktree), .git is a file, not a folder: it says
    // where the history lives on the author's computer, and a copy that carries it would take
    // itself for a working copy.
    if (f === ".git") return false;
    // The publication sheet is the author's: where the archives go, what is done after each
    // publication. It lives in the repository and never in what the users receive.
    if (f === "PUBLICATION.md") return false;
    // A harness holds no rules file of an assistant at its root: a plugin's is not loaded
    // for the people who install it.
    if (ROOT_RULES_FILE.test(f)) return false;
    if (/\.tmp-\d+$/.test(name)) return false;
    // Its tests stay with its author (see the top).
    if (isHarnessTest(f)) return false;
    return !ignored(f);
  });
}

const READ_AS_CODE = /\.(?:[cm]?js|ts|tsx|json|sh|ps1|py)$/;
const SKILL_FILE = /(?:^|\/)SKILL[^/]*\.md$/;
const COMMENT_LINE = /^\s*(?:\/\/|\*|\/\*|#)/;
const QUOTED = /["'`]([^"'`\n]{1,300})["'`]/g;
// The folder of the file itself, as a script names it, and what is built from it.
const OWN = /(?:path\.)?dirname\(\s*fileURLToPath\(\s*import\.meta\.url\s*\)\s*\)|import\.meta\.dirname|__dirname/;
const OWN_ONLY = new RegExp(`^(?:${OWN.source})$`);
const NAME = /[A-Za-z_$][\w$]*/;
const PIECES = /(?:\s*,\s*["'`][^"'`\n]*["'`])+/;
const JOINED = new RegExp(`\\b(?:join|resolve)\\(\\s*(${OWN.source}|${NAME.source})(${PIECES.source})\\s*\\)`, "g");
const DECLARED = new RegExp(`\\b(?:const|let|var)\\s+(${NAME.source})\\s*=\\s*(?:(${OWN.source})(?=\\s*(?:;|$))|(?:path\\.)?(?:join|resolve)\\(\\s*(${OWN.source}|${NAME.source})(${PIECES.source})\\s*\\))`, "gm");
// A path that starts at the plugin or at the skill, as a skill or a hook writes it.
const FROM_PLUGIN = /\$\{?CLAUDE_(PLUGIN_ROOT|SKILL_DIR)\}?((?:\/[^\s"'`)]+)+)/g;
const pieces = (s) => [...s.matchAll(/["'`]([^"'`\n]*)["'`]/g)].map((m) => m[1]);

/** The names that carry a folder worked out from the file's own folder: name -> path from the root. */
function ownFolders(text, here) {
  const at = new Map();
  for (let pass = 0; pass < 3; pass += 1) {
    for (const m of text.matchAll(DECLARED)) {
      if (at.has(m[1])) continue;
      if (m[2]) at.set(m[1], here);
      else {
        const from = OWN_ONLY.test(m[3]) ? here : at.get(m[3]);
        if (from !== undefined) at.set(m[1], posix.normalize(posix.join(from, ...pieces(m[4]))));
      }
    }
  }
  return at;
}

/**
 * What is off with the tests of a harness:
 *   - `shipped`: files that look like a test and would go into the archive (no `tests` folder on
 *     their way);
 *   - `elsewhere`: tests kept somewhere else than in the `tests` folder of the root: a `tests`
 *     folder further in, or a test kept out of the archive by .harnessignore;
 *   - `cited`: a file that ships and reads or runs a file of a `tests` folder, outside a comment.
 *     What counts is a path that can be worked out: a relative path (`./`, `../`), a join or a
 *     resolve from the file's own folder (or from a name that carries it), a path that starts at
 *     the plugin or at the skill (`${CLAUDE_PLUGIN_ROOT}/tests/...`). A path written plainly counts
 *     only for a `tests` folder further in (`scripts/tests/...`): `tests/...` alone is, far more
 *     often, the tests folder of the project of whoever installed the harness, which a harness
 *     may well read. Not seen: a path built from a name set elsewhere than on the file's folder.
 *     In a skill, only a line that runs something (`node ...`) is read.
 * @param {string} root
 * @returns {{ shipped: string[], elsewhere: string[], cited: { file: string, line: number, what: string }[] }}
 */
export function testGaps(root) {
  const all = listFiles(root);
  const kept = archiveFiles(root);
  const keptSet = new Set(kept);
  const folders = new Set();
  for (const f of all.filter(isHarnessTest)) {
    const parts = f.split("/");
    folders.add(parts.slice(0, parts.indexOf("tests") + 1).join("/"));
  }
  const strays = new Set();
  // (A test kept out of the archive by its own line of .harnessignore: named itself, or by its `test` folder.)
  for (const f of all) if (!keptSet.has(f) && looksLikeTest(f)) strays.add(TEST_FOLDER.test(f) ? f.replace(/((?:^|\/)(?:test|__tests__))\/.*$/, "$1") : f);
  const elsewhere = [...new Set([...[...folders].filter((d) => d !== "tests"), ...strays])].sort();
  const inTests = (p) => [...folders].some((d) => p === d || p.startsWith(`${d}/`));
  // The `tests` folders further in than the root: the only ones a plainly written path can mean.
  const deep = [...folders].filter((d) => d.includes("/"));
  const cited = [];
  for (const rel of kept) {
    const skill = SKILL_FILE.test(rel);
    if (!skill && !READ_AS_CODE.test(rel)) continue;
    const text = readText(join(root, rel));
    if (text === null || !folders.size) continue;
    const here = posix.dirname(rel);
    const own = ownFolders(text, here);
    text.split("\n").forEach((line, i) => {
      if (COMMENT_LINE.test(line) || (skill && !/\bnode\s/.test(line))) return;
      const code = line.replace(/\s\/\/\s.*$/, "");
      const found = new Set();
      for (const m of code.matchAll(QUOTED)) {
        const s = m[1];
        if (/^\.{1,2}\//.test(s)) {
          if (inTests(posix.normalize(posix.join(here, s)))) found.add(s);
        } else if (!/(?:^|\/)templates?\/(?:[^/]+\/)*tests(?:\/|$)/.test(s) && deep.some((d) => s === d || s.startsWith(`${d}/`) || s.includes(`/${d}/`) || s.endsWith(`/${d}`))) {
          found.add(s);
        }
      }
      // From the plugin or from the skill: ${CLAUDE_PLUGIN_ROOT}/tests/x, ${CLAUDE_SKILL_DIR}/../../tests/x.
      for (const m of code.matchAll(FROM_PLUGIN)) {
        const p = posix.normalize(m[1] === "SKILL_DIR" ? posix.join(here, `.${m[2]}`) : m[2].slice(1));
        if (inTests(p)) found.add(m[0]);
      }
      // A join from the file's own folder, or from a name that carries it: the place is worked out.
      for (const m of code.matchAll(JOINED)) {
        const from = OWN_ONLY.test(m[1]) ? here : own.get(m[1]);
        if (from === undefined) continue;
        const p = posix.normalize(posix.join(from, ...pieces(m[2])));
        if (inTests(p)) found.add(p);
      }
      // A `tests` folder further in, named piece by piece: join(root, "scripts", "tests", ...).
      for (const d of deep) {
        const named = new RegExp(d.split("/").slice(-2).map((p) => `["'\`]${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'\`]`).join("\\s*,\\s*"));
        if (named.test(code) && /\b(?:join|resolve)\s*\(/.test(code)) found.add(d);
      }
      for (const what of found) cited.push({ file: rel, line: i + 1, what });
    });
  }
  return { shipped: kept.filter(looksLikeTest), elsewhere, cited };
}
