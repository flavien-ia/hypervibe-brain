// readers/names.mjs - The AI platforms other than Claude Code whose
// conversations are read (platforms.mjs), by the scheme of their addresses:
// <scheme>://session/<id>#<its last exchange>. Apart from the readers, for
// whoever only needs their names (the live view draws a circle for each).

export const SCHEMES = ["codex", "opencode", "antigravity"];
/** @type {Record<string, string>} */
export const NAMES = { codex: "Codex", opencode: "OpenCode", antigravity: "Antigravity" };
