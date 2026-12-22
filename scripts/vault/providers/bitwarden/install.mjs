// install.mjs - Make sure the Bitwarden CLI (`bw`) is installed. Cross-OS, idempotent.
//
// Answers with one status token, like the plugin's other ensure-* scripts:
//   OK               bw already present and runnable, nothing done
//   INSTALLED ...    bw was just installed (mention it to the person)
//   ERROR: <reason>  the installation failed (never fatal for the caller: report, and let the person install by hand)
//
// Install strategy (avoids `npm/pnpm i -g @bitwarden/cli`, which breaks on Windows with
// "Cannot find module 'buffer/'", verified 2026-05-28):
//   Windows : standalone zip -> bw.exe in ~/.hypervibe/bin -> User PATH (no `setx PATH`)
//   macOS   : `brew install bitwarden-cli` if brew is present (Homebrew verifies the bottle), else standalone zip
//   Linux   : standalone zip -> ~/.hypervibe/bin -> a PATH line in ~/.bashrc (in ~/.zshrc on a
//             macOS without brew, which takes the same way)
//
// Where the zip comes from, and what is checked. `vault.bitwarden.com/download/?app=cli&platform=...`
// is not a file server but a redirector: a 302 to the GitHub release of bitwarden/clients. That
// release publishes no checksum file, so there is nothing to compare a download against. What
// CAN be checked is the redirect itself: we resolve it ourselves, refuse to continue unless it
// lands under github.com/bitwarden/clients/releases/download/, read the version it names, and
// only then hand the resolved URL to the downloader. A redirector pointed elsewhere (or a
// tampered DNS answer for it) no longer produces a "successful" install (2.9.5).

import { execSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, platform, tmpdir } from "node:os";
import { join } from "node:path";
import { BIN_DIR, cliRuns, forgetCli } from "./cli.mjs";
import { bwAnswers } from "./bw-home.mjs";

const REDIRECTOR = "https://vault.bitwarden.com/download/?app=cli&platform=";
const RELEASE_PREFIX = "https://github.com/bitwarden/clients/releases/download/";

/** True when the bare name answers on PATH in THIS process: asked through the plugin's folder
 *  (bw-home.mjs), never bw's own, which the question alone would write. */
function onPath() {
  return bwAnswers("bw");
}

/** @returns {Promise<string>} OK | INSTALLED ... | ERROR: <reason> */
export async function ensureCli() {
  if (cliRuns()) return "OK";
  const os = platform();
  let version = null;
  try {
    if (os === "win32") version = await installWindows();
    else if (os === "darwin") version = await installMac();
    else version = await installLinux();
  } catch (e) {
    return `ERROR: ${e.message || String(e)}`;
  }
  forgetCli(); // resolve again, against the freshly installed binary
  const suffix = version ? ` (bw ${version})` : "";
  if (onPath()) return `INSTALLED${suffix}`;
  // Installed to BIN_DIR and added to the User PATH, but PATH may not be live in this
  // process. The module itself finds the binary by its absolute path; the hint is for
  // the caller's own shell.
  return `INSTALLED${suffix} (PATH refresh needed: ${BIN_DIR})`;
}

/** Resolves the Bitwarden redirector WITHOUT following it, checks the target is
 *  the official GitHub release, and returns { url, version }. Throws otherwise. */
async function resolveRelease(platformSlug) {
  const res = await fetch(REDIRECTOR + platformSlug, { redirect: "manual" });
  const location = res.headers.get("location");
  if (!(res.status >= 300 && res.status < 400) || !location) {
    throw new Error(`Bitwarden download redirector answered HTTP ${res.status} instead of a redirect`);
  }
  if (!location.startsWith(RELEASE_PREFIX)) {
    throw new Error(
      `Bitwarden download redirected outside the official release (${location.slice(0, 80)}...): refusing to install`,
    );
  }
  const m = /\/cli-v(\d{4}\.\d+\.\d+)\//.exec(location);
  return { url: location, version: m ? m[1] : null };
}

async function installWindows() {
  if (!existsSync(BIN_DIR)) mkdirSync(BIN_DIR, { recursive: true });
  const { url, version } = await resolveRelease("windows");
  // IMPORTANT: write the PowerShell to a real .ps1 and run it via `-File`, NOT via
  // `-Command "<multi-line string>"`. Passing a multi-line PS script through the
  // cmd->powershell quote/newline escaping silently degrades it: the script can "succeed"
  // (exit 0) in a fraction of a second while having downloaded NOTHING (empty BIN_DIR).
  // That false-success was the cause of "the binary was not downloaded correctly"
  // (verified 2026-05-31). `-File` avoids all quoting issues. `$ProgressPreference =
  // 'SilentlyContinue'` keeps Invoke-WebRequest fast. The binary is the SAME for US/EU
  // (data residency is set at login via --server), so the download host is irrelevant.
  // The URL is the resolved GitHub release asset, not the redirector: PowerShell only
  // follows GitHub's own hop to its download CDN.
  // A name of its own for this run, like the script beside it: two installs never share a file.
  const zip = join(tmpdir(), `_bw_cli_${process.pid}.zip`);
  const ps1 = join(tmpdir(), `_bw_install_${process.pid}.ps1`);
  // A path may hold an apostrophe (the account "O'Brien"): doubled, as PowerShell asks inside quotes.
  const lit = (p) => String(p).replace(/'/g, "''");
  const script = `$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$bin = '${lit(BIN_DIR)}'
$zip = '${lit(zip)}'
Invoke-WebRequest -Uri '${url}' -OutFile $zip
Expand-Archive -Path $zip -DestinationPath $bin -Force
Remove-Item $zip -Force
$u = [Environment]::GetEnvironmentVariable('Path','User')
if ($u -notlike "*$bin*") { [Environment]::SetEnvironmentVariable('Path', "$u;$bin", 'User') }
`;
  // With the mark of UTF-8 at its head: without it, Windows PowerShell reads the file in the
  // computer's old encoding, and an account whose name has an accent ("Hélène") gave a folder
  // that does not exist (22/12/2026).
  writeFileSync(ps1, `\ufeff${script}`, "utf8");
  try {
    execSync(`powershell -NoProfile -ExecutionPolicy Bypass -File "${ps1}"`, {
      stdio: ["ignore", "pipe", "pipe"], windowsHide: true,
    });
  } finally {
    try { rmSync(ps1, { force: true }); } catch { /* best effort */ }
  }
  // Verify the binary REALLY landed - never report a false success on an empty dir.
  const exe = join(BIN_DIR, "bw.exe");
  if (!existsSync(exe) || statSync(exe).size < 1_000_000) {
    throw new Error("bw.exe download incomplete (check your connection and try again)");
  }
  // Make bw resolvable in THIS process too (the caller still exports for its session shell).
  process.env.PATH = `${process.env.PATH};${BIN_DIR}`;
  return version;
}

async function installMac() {
  // Prefer Homebrew, else standalone zip. `brew` may NOT be on PATH yet (a fresh Homebrew
  // install doesn't update the current shell's PATH), so resolve it by PATH then by the
  // standard absolute locations: /opt/homebrew (Apple Silicon) or /usr/local (Intel).
  // Homebrew checks the formula's sha256 itself: this path needs no extra verification.
  let brewBin = null;
  for (const cand of ["brew", "/opt/homebrew/bin/brew", "/usr/local/bin/brew"]) {
    if (spawnSync(cand, ["--version"], { encoding: "utf8" }).status === 0) { brewBin = cand; break; }
  }
  if (brewBin) {
    execSync(`"${brewBin}" install bitwarden-cli`, { stdio: ["ignore", "pipe", "pipe"] });
    return null;
  }
  return installUnixStandalone("macos");
}

async function installLinux() {
  return installUnixStandalone("linux");
}

async function installUnixStandalone(platformSlug) {
  // Download, unzip, PATH line: written to mirror Windows, and not walked yet on a real macOS or
  // Linux machine (final review 1.15: said, rather than left as a to-do). To try at the first one.
  if (!existsSync(BIN_DIR)) mkdirSync(BIN_DIR, { recursive: true });
  const { url, version } = await resolveRelease(platformSlug);
  const zip = join(homedir(), ".hypervibe", `bw-cli-${process.pid}.zip`);
  // The resolved GitHub asset URL, not the redirector: curl only follows GitHub's own
  // hop to its download CDN.
  execSync(`curl -fsSL "${url}" -o "${zip}"`, { stdio: ["ignore", "pipe", "pipe"] });
  execSync(`unzip -o "${zip}" -d "${BIN_DIR}" && chmod +x "${join(BIN_DIR, "bw")}" && rm -f "${zip}"`, {
    stdio: ["ignore", "pipe", "pipe"], shell: "/bin/bash",
  });
  // Add to PATH via shell rc (idempotent) - the caller also exports for the session.
  const rc = join(homedir(), platformSlug === "macos" ? ".zshrc" : ".bashrc");
  const line = `export PATH="$PATH:${BIN_DIR}"`;
  execSync(`grep -qF '${BIN_DIR}' "${rc}" 2>/dev/null || echo '${line}' >> "${rc}"`, {
    stdio: ["ignore", "pipe", "pipe"], shell: "/bin/bash",
  });
  process.env.PATH = `${process.env.PATH}:${BIN_DIR}`;
  return version;
}
