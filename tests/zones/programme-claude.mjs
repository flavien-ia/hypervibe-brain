#!/usr/bin/env node
// programme-claude.mjs - The checks of the zone "Claude's command-line program
// installs itself when it is missing" (scripts/claude-program.mjs, 2026-12-27).
// The installer is a stand-in served on this computer: it lays a false program
// in the folder of a throwaway home. Nothing is downloaded, and the real
// program of this computer is neither read nor touched.
//
//   node tests/zones/programme-claude.mjs

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "scripts", "claude-program.mjs");
const WINDOWS = process.platform === "win32";
const BOX = mkdtempSync(join(tmpdir(), "hvbrain-programme-"));
let ok = 0;
let failed = 0;
/** @param {string} name @param {boolean} good @param {unknown} [seen] */
const check = (name, good, seen) => {
  good ? ok++ : failed++;
  console.log(`  ${good ? "ok  " : "FAIL"}  ${name}${good ? "" : `\n        ${JSON.stringify(seen)?.slice(0, 600)}`}`);
};

// The false installers: what they lay answers "9.8.7" to --version.
const LAYS = WINDOWS
  ? `$d = Join-Path $env:HVBRAIN_HOME ".local\\bin"
New-Item -ItemType Directory -Force $d | Out-Null
Set-Content -Path (Join-Path $d "cli.js") -Value 'console.log("9.8.7 (Claude Code)")'
Set-Content -Path (Join-Path $d "claude.cmd") -Value '@node "%~dp0\\cli.js" %*'
`
  : `mkdir -p "$HVBRAIN_HOME/.local/bin"
printf '#!/bin/sh\\necho "9.8.7 (Claude Code)"\\n' > "$HVBRAIN_HOME/.local/bin/claude"
chmod +x "$HVBRAIN_HOME/.local/bin/claude"
`;
const REFUSES = WINDOWS ? `[Console]::Error.WriteLine("no room left"); exit 1\n` : `echo "no room left" >&2; exit 1\n`;
const asked = [];
const server = createServer((req, res) => {
  asked.push(req.url);
  if (req.url === "/lays") return void res.end(LAYS);
  if (req.url === "/refuses") return void res.end(REFUSES);
  if (req.url === "/page") return void res.end("<!doctype html><p>Not available here</p>");
  res.statusCode = 503;
  res.end("down");
});
await new Promise((r) => server.listen(0, "127.0.0.1", () => r(null)));
const at = `http://127.0.0.1:${/** @type {import("node:net").AddressInfo} */ (server.address()).port}`;

/** A home where Claude's program is not. @param {string} name */
const home = (name) => {
  const h = join(BOX, name);
  mkdirSync(h, { recursive: true });
  return h;
};
// (The system's own folders alone on the PATH: the real program of this computer is out of sight.)
const system = process.env.SystemRoot ?? "C:\\Windows";
const PATH = (WINDOWS ? [join(system, "System32"), join(system, "System32", "WindowsPowerShell", "v1.0")] : ["/usr/bin", "/bin"]).join(delimiter);
/** @param {string} what @param {string} h @param {string} [installer] @returns {Promise<any>} */
const run = (what, h, installer = "/lays") =>
  new Promise((done) => {
    const env = { ...process.env, HVBRAIN_HOME: h, HOME: h, USERPROFILE: h, APPDATA: join(h, "roaming"), LOCALAPPDATA: join(h, "local"), HVBRAIN_CLAUDE_INSTALLER: at + installer };
    for (const k of Object.keys(env)) if (k.toUpperCase() === "PATH" || k === "HVBRAIN_CLAUDE") delete env[k];
    env.PATH = PATH;
    const p = spawn(process.execPath, [SCRIPT, what], { env, windowsHide: true });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("close", (code) => {
      let json = null;
      try { json = JSON.parse(out); } catch { /* said below */ }
      done({ code, json, out, err });
    });
  });

try {
  const bare = await run("state", home("bare"));
  if (bare.json?.found) {
    // (A Mac with Homebrew's own: a folder outside the home, which nothing here may hide.)
    console.log("  Claude's program sits in a folder of the system on this computer: the zone has nothing to play.");
  } else {
    check("missing: said so, nothing asked of the network", bare.json?.found === false && asked.length === 0, bare);

    const fresh = home("fresh");
    const [put, refused, page, down] = await Promise.all([run("ensure", fresh), run("ensure", home("refused"), "/refuses"), run("ensure", home("page"), "/page"), run("ensure", home("down"), "/down")]);
    check("missing: the installer runs, and the program answers", put.code === 0 && put.json?.ok && put.json.installed === true && put.json.version === "9.8.7", put);
    const before = asked.length;
    const again = await run("ensure", fresh);
    check("already here: nothing is fetched, nothing installed", again.json?.ok && again.json.installed === false && again.json.version === "9.8.7" && asked.length === before, again);
    check("the installer fails: said, with its own words", refused.code === 1 && refused.json?.ok === false && refused.json.why === "refused" && /no room left/.test(refused.json.said), refused);
    check("a web page in place of the installer is never run", page.code === 1 && page.json?.why === "network" && /web page/.test(page.json.said) && !existsSync(join(BOX, "page", ".local")), page);
    check("the installer cannot be fetched: said as the network", down.code === 1 && down.json?.why === "network" && /503/.test(down.json.said), down);
  }
} finally {
  server.close();
  rmSync(BOX, { recursive: true, force: true });
}
console.log(`\n${ok} ok, ${failed} FAIL (of ${ok + failed})\n`);
process.exit(failed ? 1 : 0);
