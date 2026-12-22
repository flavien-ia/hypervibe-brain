#!/usr/bin/env node
// interactive.mjs - Cross-OS interactive vault operations (login / unlock / add).
//
// Everything a person TYPES goes through this one Node file, so behavior is IDENTICAL on
// Windows / macOS / Linux. The only OS-specific code is in launch.mjs (opening a terminal
// window). This script runs INSIDE that launched window, where stdin is a real TTY - so
// masked input (raw mode) works everywhere.
//
//   node interactive.mjs login  [--server <url>]
//   node interactive.mjs unlock
//   node interactive.mjs add --name <ITEM> [--service <S>] [--fields "f1:secret,f2:text[:label]"] [--folder <F>]
//   node interactive.mjs collect-env --keys "KEY:secret,..." --project-dir <dir> [--target ...] [--url <url>]
//                                    [--file .env.<name>]   kept in that gitignored file of the project only
//   node interactive.mjs collect-env --keys "NAME:password[:label]" --project-dir <dir> --file .env.<name> [--min-length 12]
//                                    a password the person chooses: hidden, typed twice, of a minimum
//                                    length; only with --file, for the script that hashes it and
//                                    deletes that file (scripts/admin-password.mjs choose)
//
// Two destinations, one window: `add` stores a GLOBAL key in the vault, `collect-env`
// stores a PROJECT secret in that project's .env + its host. Both keep the value inside
// this process - it never crosses Claude's tool I/O.
//
// What is neutral lives here: the prompts, the masking, the flags, the language. What
// belongs to a vault (how one signs in, how one unlocks, how an item is written) lives in
// the vault module resolved for this machine (scripts/vault/providers/<provider>/), which
// receives the prompts as an `io` object.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import readline from "node:readline";
import { loadModule } from "../stack/resolve.mjs";
import { ITEM_NAME } from "./contract.mjs";
import { fieldSpecs, resolveLang, makeT } from "./i18n.mjs";
import { PASSWORD_MIN, chooseNewPassword } from "./new-password.mjs";
import { pushSummary } from "./push-summary.mjs";
import { dotenvLine } from "../_env-line.mjs";
import { exitCodeOf } from "./offline.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));

// How many times the window re-asks for the master password (sign-in and unlock alike) before
// giving up. Mistyping it is ordinary; making the user re-launch the whole step for it is not.
const MAX_ATTEMPTS = 3;

// ── input helpers (work on a real TTY, cross-OS) ──────────────────────
function promptVisible(q) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(q, (a) => { rl.close(); resolve(a); });
  });
}

// Masked input via raw-mode TTY. Detection by char code (no control-char literals).
function promptMasked(q) {
  return new Promise((resolve, reject) => {
    process.stdout.write(q);
    const stdin = process.stdin;
    if (typeof stdin.setRawMode !== "function") {
      return reject(new Error("No TTY for masked input (run inside a terminal window)."));
    }
    let buf = "";
    stdin.setRawMode(true); stdin.resume(); stdin.setEncoding("utf8");
    const finish = (val) => {
      stdin.setRawMode(false); stdin.pause(); stdin.removeListener("data", onData);
      process.stdout.write("\n"); resolve(val);
    };
    const onData = (chunk) => {
      for (const ch of chunk) {
        const code = ch.charCodeAt(0);
        if (code === 13 || code === 10) return finish(buf);       // Enter
        if (code === 3) { stdin.setRawMode(false); process.exit(130); } // Ctrl+C
        if (code === 8 || code === 127) {                          // Backspace/DEL
          if (buf.length) { buf = buf.slice(0, -1); process.stdout.write("\b \b"); } // erase one star
          continue;
        }
        if (code < 32) continue;                                   // other control chars
        buf += ch;
        process.stdout.write("*");                                 // masked feedback: 1 star per character
      }
    };
    stdin.on("data", onData);
  });
}

// A password the person CHOOSES (a field of type "password", decision of 20/11/2026: the admin's
// password of a site is chosen here, no longer generated and written in a file to copy). Hidden,
// typed twice so that a typo is caught before it locks its author out, and of a minimum length;
// three tries, like the master password (new-password.mjs decides). Never shown, never echoed.
async function promptNewPassword(label, min) {
  console.log(t("passwordRules", { min }));
  const chosen = await chooseNewPassword({
    askFirst: () => promptMasked(t("hiddenPrompt", { name: label })),
    askAgain: () => promptMasked(t("passwordAgain")),
    say: (what) => console.log(t(what, { min })),
    min,
  });
  if (chosen === null) throw new Error(t("passwordGiveUp"));
  return chosen;
}

// Clears the window, scrollback included. For a vault whose own tool asks its questions and
// shows a secret while it is typed: it leaves the screen, and a copy of the window no longer
// carries it.
function clearWindow() {
  if (process.platform === "win32") spawnSync("cmd.exe", ["/d", "/c", "cls"], { stdio: "inherit" });
  else process.stdout.write("\x1b[2J\x1b[3J\x1b[H");
}

// ── flags ─────────────────────────────────────────────────────────────
const [cmd, ...rest] = process.argv.slice(2);
const flags = {};
for (let i = 0; i < rest.length; i++) {
  if (rest[i].startsWith("--")) {
    const k = rest[i].slice(2);
    flags[k] = rest[i + 1] && !rest[i + 1].startsWith("--") ? rest[++i] : "true";
  }
}

// The window cannot see the conversation, so it cannot infer the user's language.
// The calling skill passes `--lang fr`; without it we fall back to the OS locale.
const LANG = resolveLang(flags.lang);
let t = makeT(LANG);

const pause = () => promptVisible(t("pressEnter"));

// ── the window's title, and the window in front ───────────────────────
// Under Windows the window opened behind Claude Desktop, titled "C:\\Program Files\\nodejs\\node.exe":
// a tester did not see it at her second unlock (16/11/2026). It now carries a title
// in the person's language (`windowTitle`, without accents like every text of this window: the
// console mangles them), and is brought to the front: put on top of the other windows for an instant
// (that needs no right to take the focus, which Windows refuses to a window that did not have it),
// then given the focus when Windows allows it. Never fatal: a window that stays behind still works.
export const FOCUS_SCRIPT = [
  "$s='[DllImport(\"kernel32.dll\")] public static extern System.IntPtr GetConsoleWindow();",
  "[DllImport(\"user32.dll\")] public static extern bool SetWindowPos(System.IntPtr h, System.IntPtr a, int x, int y, int cx, int cy, uint f);",
  "[DllImport(\"user32.dll\")] public static extern bool ShowWindow(System.IntPtr h, int n);",
  "[DllImport(\"user32.dll\")] public static extern bool SetForegroundWindow(System.IntPtr h);';",
  "$w=Add-Type -MemberDefinition $s -Name W -Namespace HvVault -PassThru;",
  "$h=$w::GetConsoleWindow(); if ($h -ne [System.IntPtr]::Zero) {",
  "[void]$w::ShowWindow($h, 9); [void]$w::SetWindowPos($h, [System.IntPtr](-1), 0, 0, 0, 0, 3);",
  "[void]$w::SetWindowPos($h, [System.IntPtr](-2), 0, 0, 0, 0, 3); [void]$w::SetForegroundWindow($h) }",
].join(" ");

function frontAndTitle() {
  try {
    process.title = t("windowTitle");
  } catch {
    // A title refused changes nothing of what the window does.
  }
  if (process.platform !== "win32" || process.env.HYPERVIBE_VAULT_STANDIN) return;
  try {
    spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", FOCUS_SCRIPT], { stdio: "ignore", timeout: 8000 });
  } catch {
    // Behind or in front, the window works the same.
  }
}

// ── commands ──────────────────────────────────────────────────────────

/** `add`: the values are typed here, the vault module writes them. */
async function doAdd(vault, io) {
  const state = vault.sessionStatus();
  if (state === "unresponsive") throw new Error(t("vaultUnresponsive"));
  if (state !== "unlocked") throw new Error(t("vaultLocked"));
  // A vault whose tool writes through its server says, before anything is typed, when that server
  // does not answer (an error marked offline: exit code 8, scripts/vault/offline.mjs).
  if (typeof vault.checkOnline === "function") await vault.checkOnline(io);

  let name = flags.name, service = flags.service, fieldsSpec = flags.fields || "value:secret";
  const folder = flags.folder || "Global";
  if (!name) {
    name = await promptVisible(t("itemName"));
    if (!name) throw new Error(t("nameRequired"));
    service = await promptVisible(t("serviceOptional"));
    const fi = await promptVisible(t("fieldsPrompt"));
    if (fi) fieldsSpec = fi;
  }
  // Said BEFORE anything is typed: an item under such a name could never be read back.
  if (!ITEM_NAME.test(name)) throw new Error(t("badItemName", { name }));

  // Each field is asked under a label a person reads (its caller's, else the table's), never
  // under the raw name it is filed under (i18n.mjs, fieldSpecs).
  const specs = fieldSpecs(fieldsSpec, LANG);
  for (const s of specs) if (s.type !== "secret" && s.type !== "text") throw new Error(t("badFieldType", { type: s.type }));

  console.log(t("storingItem", { name, folder, service: service ? t("serviceSuffix", { service }) : "" }));
  const fields = [];
  for (const s of specs) {
    const val = s.type === "secret" ? await promptMasked(t("hiddenPrompt", { name: s.label })) : await promptVisible(t(s.optional ? "optionalPrompt" : "plainPrompt", { name: s.label }));
    if (!val && s.optional) continue;
    if (!val) throw new Error(t("emptyValue", { name: s.label }));
    fields.push({ name: s.name, value: val, type: s.type });
  }

  // The module MERGES the fields into an existing item, never replaces it, and keeps an
  // organisation's item where it is (scripts/vault/contract.mjs, rule 4).
  let outcome;
  try {
    outcome = vault.putItem(name, fields, { service, folder });
  } catch (e) {
    // The network gone in the meantime is said as such, never as a refused write.
    if (typeof vault.checkOnline === "function") await vault.checkOnline(io);
    throw new Error(`${t("saveFailed", { name })} ${e.message || ""}`.trim());
  }
  console.log(t(outcome === "updated" ? "savedUpdated" : "savedCreated", { name }));
}

// ── collect-env - same masked window, but the value lands in the PROJECT ──
//
// Second destination of the "no secret ever transits through the conversation"
// convention. `add` is for GLOBAL keys reused across projects (they go to the
// vault); `collect-env` is for secrets that belong to ONE project (DATABASE_URL,
// a project-scoped API key...), which by convention live in the project's .env
// plus its hosting, not in the vault.
//
// The value is typed in this window, handed straight to push-env-vars.mjs from
// this same process, and never crosses Claude's tool I/O. Deliberately does NOT
// need the vault: a project may have no vault at all.
//
//   interactive.mjs collect-env --keys "STRIPE_SECRET_KEY:secret,APP_ID:text" \
//     --project-dir C:/DEV/app [--target production,preview] [--url https://...] [--file .env.<name>]
async function doCollectEnv() {
  const keysSpec = flags.keys;
  const projectDir = flags["project-dir"];
  if (!keysSpec) throw new Error(t("keysRequired"));
  if (!projectDir) throw new Error(t("projectDirRequired"));
  if (!existsSync(projectDir)) throw new Error(t("projectNotFound", { dir: projectDir }));

  // A project's variable keeps its own name unless its caller gives a label ("KEY:secret:label").
  const specs = fieldSpecs(keysSpec, LANG);
  const staged = Boolean(flags.file && flags.file !== "true");
  for (const s of specs) {
    if (!s.name) throw new Error(t("emptyKeyName"));
    // "password": a password the person chooses, typed twice. Only kept aside (--file), for the
    // script that turns it into a hash and deletes that file: a chosen password never lands
    // readable in the project's .env nor at its hosting.
    if (s.type !== "secret" && s.type !== "text" && !(s.type === "password" && staged)) throw new Error(t("badFieldType", { type: s.type }));
  }
  const choosing = specs.every((s) => s.type === "password");
  const min = Math.max(1, Number.parseInt(flags["min-length"], 10) || PASSWORD_MIN);

  // Optional: send the user to the page where the value is generated.
  if (flags.url && flags.url !== "true") {
    console.log(t("openingUrl", { url: flags.url }));
    console.log(t("grabValue"));
    spawnSync("node", [join(__dirname, "..", "open-url.mjs"), flags.url], { stdio: "ignore" });
  }

  // A password being chosen says its own rules instead (promptNewPassword): where a value is
  // "kept aside in a file" would only worry its author, the script that asked deletes that file.
  if (!choosing) {
    console.log(t("collectIntro", { count: specs.length, dir: projectDir }));
    // Where the values go, said before they are typed: a file of the project when asked (--file).
    console.log(staged ? t("collectWhereFile", { file: flags.file }) : t("collectWhere"));
    console.log(t("collectNeverChat"));
  }

  const pairs = [];
  for (const s of specs) {
    const val = s.type === "password"
      ? await promptNewPassword(s.label, min)
      : s.type === "secret"
      ? await promptMasked(t("hiddenPrompt", { name: s.label }))
      : await promptVisible(t("plainPrompt", { name: s.label }));
    if (!val) throw new Error(t("emptyValue", { name: s.label }));
    // A .env line the site reads back as typed: a password with a #, a quote or a space at its
    // edge is quoted, and push-env-vars.mjs reads the line the same way (_env-line.mjs).
    pairs.push(dotenvLine(s.name, val));
  }

  // --file <.env.name>: the values are kept in that file of the project, gitignored, and go
  // nowhere else. For keys that must be checked before they are used (live payment keys: the
  // account is verified first, then they reach production only), hosting inventory 27/09/2026.
  if (flags.file && flags.file !== "true") {
    const file = flags.file;
    if (!/^\.env\.[A-Za-z0-9._-]+$/.test(file) || /\.\./.test(file)) throw new Error(t("badStageFile", { file }));
    const target = join(projectDir, file);
    const kept = existsSync(target)
      ? readFileSync(target, "utf8").split(/\r?\n/).filter((l) => l.trim() && !pairs.some((p) => l.startsWith(`${p.split("=")[0]}=`)))
      : [];
    writeFileSync(target, [...kept, ...pairs].join("\n") + "\n", { encoding: "utf8", mode: 0o600 });
    const gi = join(projectDir, ".gitignore");
    const ignored = existsSync(gi) ? readFileSync(gi, "utf8") : "";
    if (!ignored.split(/\r?\n/).some((l) => l.trim() === file)) {
      writeFileSync(gi, ignored + (ignored === "" || ignored.endsWith("\n") ? "" : "\n") + file + "\n", "utf8");
    }
    console.log(choosing ? t("passwordTaken") : t("collectSavedFile", { names: specs.map((s) => s.name).join(", "), file }));
    return;
  }

  // The values go on the helper's STANDARD INPUT, never in its arguments: an argument is
  // readable in the process list by anything running on the machine (hosting inventory,
  // 27/09/2026; the window used to pass them as KEY=VALUE arguments).
  const args = [join(__dirname, "..", "push-env-vars.mjs"), "--stdin"];
  if (flags.target && flags.target !== "true") args.push(`--target=${flags.target}`);

  // cwd = the project, so push-env-vars finds the right .env and the project's site.
  //
  // Capture its output instead of inheriting: push-env-vars speaks to Claude, not to
  // a human ("[host] No site is recorded for this project..."). In this window
  // the reader is the user, so we swallow the technical log and print a translated
  // summary instead. On failure we DO surface the raw output: that is the one moment
  // where the technical detail is worth more than the tidy sentence.
  const res = spawnSync("node", args, { cwd: projectDir, encoding: "utf8", input: pairs.join("\n") + "\n" });
  const raw = `${res.stdout || ""}${res.stderr || ""}`.trim();
  if (res.status !== 0) throw new Error(t("collectFailed", { detail: raw || String(res.status) }));

  const names = specs.map((s) => s.name).join(", ");
  // Online, the previews only (a collaborator without the right to publish), or the .env only:
  // read from the helper's own lines (push-summary.mjs).
  const { key, host } = pushSummary(raw);
  console.log(t(key, { names, host }));
}

(async () => {
  try {
    frontAndTitle();
    // First, in every window: what it is, and that nothing here can go wrong.
    console.log(t("reassure"));
    // Who asked for this window (launch.mjs): a name the caller gave, or where the call came from.
    if (flags.for && flags.for !== "true") console.log(t("askedBy", { who: flags.for }));
    else if (flags["asker-dir"] && flags["asker-dir"] !== "true") console.log(t(flags["asker-claude"] ? "askedByClaude" : "askedByProgram", { dir: flags["asker-dir"] }));
    // A window that waits for a key is open while the person is on the provider's page: the moment
    // they get stuck. Not for signing in or unlocking, which ask for the vault's own password.
    // Nor for a password the person chooses: there is no provider's page to be stuck on.
    if (cmd === "add" || (cmd === "collect-env" && !/:password(:|,|$)/.test(String(flags.keys ?? "")))) console.log(t("stuckOnPage"));
    // collect-env writes to the project, not to the vault - so it must NOT
    // require a vault at all. Handle it before the vault module is even loaded.
    if (cmd === "collect-env") {
      await doCollectEnv();
      await pause();
      process.exit(0);
    }
    if (!["login", "unlock", "add"].includes(cmd)) {
      console.error("Usage: interactive.mjs <login|unlock|add|collect-env> [flags]");
      process.exit(1);
    }
    const { module: vault } = await loadModule("vault");
    // The module brings the sentences of its own sign-in and unlock; the rest is neutral.
    t = makeT(LANG, vault.strings);
    const io = { promptVisible, promptMasked, clear: clearWindow, t, log: (line) => console.log(line), flags, maxAttempts: MAX_ATTEMPTS };
    if (cmd === "login") await vault.interactiveLogin(io);
    else if (cmd === "unlock") await vault.interactiveUnlock(io);
    else await doAdd(vault, io);
    await pause();
    process.exit(0);
  } catch (e) {
    console.error("\n" + (e.message || String(e)));
    await pause();
    // A window closed for want of a network says so with its own code (offline.mjs, OFFLINE_EXIT):
    // the skills then wait for the connection instead of reopening the window.
    process.exit(exitCodeOf(e));
  }
})();
