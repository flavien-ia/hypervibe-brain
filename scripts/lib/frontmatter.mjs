// frontmatter.mjs - Reads the frontmatter of a SKILL.md the way a YAML
// parser reads its top-level scalar keys: plain text on one line or
// continued on indented lines, double or single quotes, and the `|` / `>`
// block forms. Enough for `name` and `description`, without a dependency.

import { normalizeText } from "./fs.mjs";

/** The frontmatter block of a Markdown file, or null when it has none. */
export function frontmatterBlock(content) {
  const text = normalizeText(content);
  const m = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(text);
  return m ? m[1] : null;
}

/** The body of a Markdown file, after its frontmatter. */
export function bodyOf(content) {
  const text = normalizeText(content);
  const m = /^---[ \t]*\n[\s\S]*?\n---[ \t]*(?:\n|$)/.exec(text);
  return m ? text.slice(m[0].length) : text;
}

function unquote(text) {
  const q = text[0];
  let out = "";
  for (let i = 1; i < text.length; i += 1) {
    const c = text[i];
    if (q === '"' && c === "\\") {
      const n = text[i + 1] ?? "";
      out += n === "n" ? "\n" : n === "t" ? "\t" : n;
      i += 1;
    } else if (c === q) {
      if (q === "'" && text[i + 1] === "'") {
        out += "'";
        i += 1;
      } else return out;
    } else out += c;
  }
  return out;
}

/** The top-level keys of a frontmatter block, as strings. */
export function parseFrontmatter(content) {
  const block = frontmatterBlock(content);
  if (block === null) return null;
  const lines = block.split("\n");
  const out = {};
  for (let i = 0; i < lines.length; i += 1) {
    const m = /^([A-Za-z][\w-]*):[ \t]*(.*)$/.exec(lines[i]);
    if (!m) continue;
    const key = m[1];
    let rest = m[2];
    const cont = [];
    while (i + 1 < lines.length && (/^[ \t]+\S/.test(lines[i + 1]) || lines[i + 1].trim() === "")) {
      cont.push(lines[i + 1]);
      i += 1;
    }
    while (cont.length && cont[cont.length - 1].trim() === "") cont.pop();
    if (/^[|>][+-]?$/.test(rest.trim())) {
      const folded = rest.trim().startsWith(">");
      const body = cont.map((l) => l.replace(/^[ \t]+/, ""));
      out[key] = folded ? body.join(" ").replace(/\s+/g, " ").trim() : body.join("\n");
    } else if (rest.startsWith('"') || rest.startsWith("'")) {
      const joined = [rest, ...cont.map((l) => l.trim())].join(" ");
      out[key] = unquote(joined);
    } else {
      out[key] = [rest, ...cont.map((l) => l.trim())].join(" ").replace(/\s+#.*$/, "").trim();
    }
  }
  return out;
}
