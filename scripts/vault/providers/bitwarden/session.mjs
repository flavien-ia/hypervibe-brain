// session.mjs - The unlocked session of the Bitwarden CLI: how long it lasts, and its real end.
//
// `bw unlock` hands back a session token. The window that unlocks (interactiveUnlock of index.mjs)
// writes it to ~/.hypervibe/bw-session ("<unix_timestamp>\n<token>"), and every non-interactive read
// picks it up from there: the personal side (index.mjs), the organisation's (org.mjs, the
// administrator's harness) and a project's space (project-space.mjs, the collaborator's). The file
// lives outside the plugin folder so it survives plugin updates. TTL_SECONDS below is the ONE length
// of a session they all read: 12 hours since the author's decision of 15/11/2026 (one unlock covers a
// working day), which replaces decision 20 of the pass before lot 9 (23/10/2026, the corrective
// 3.4.16 / 2.4.15: 6 hours, 12 before). The real lock below is unchanged: `bw lock`, the scheduled
// lock, the sweep at the start of a session.
//
// Until then that length was only a rule of the scripts: a read refused an older session, but
// nothing ever ran `bw lock`, so the token stayed in that file and opened the vault to any program
// of the machine until the next unlock (security audit of 23/10/2026). The session now ends for
// real, in three places, none of which ever blocks a read or an unlock:
//   1. the read that finds the session over locks it (lockSession): `bw lock`, the token handed
//      over in the environment, never on a command line, then the file removed;
//   2. the unlock schedules that lock TTL_HOURS later in the system's own scheduler (scheduleLock),
//      replacing the one of the previous unlock: a one-time task on Windows, caught up at the next
//      sign-in when the computer was off; a launchd agent on macOS, which takes itself away once it
//      has run; systemd-run --user on Linux, else at, else nothing, and that is said;
//   3. the start of every session of Claude Code catches up a computer that was off at that time
//      (sweep, through the facade's `sweep`, the SessionStart hook of hooks/hooks.json): an expired
//      session is locked in the background, and nothing is said when there is nothing to do.
// A lock or a schedule that fails is said, and the read returns its code as before.
//
// `bw lock` ends whatever session bw holds, the newest one included. So a lock only touches the
// session it was meant for, known by its timestamp: it reads the file again first, and gives up
// when the file holds another session (a later unlock), or when an unlock window is open right now
// (scripts/vault/unlock-once.mjs holds its lock): that window replaces the session anyway. This is
// what keeps two unlocks close together (two scheduled routines, two sessions of Claude) from
// locking each other.
//
// The scheduled lock runs a copy of this file and of those it imports (cli.mjs, bw-home.mjs and
// the vault's unlock-once.mjs, in the same layout), kept in ~/.hypervibe/vault-lock/ and refreshed
// at each unlock: a plugin installed from its marketplace lives in a folder of its version, which an
// update can remove before the lock is due.
//
//   node session.mjs lock --at <timestamp> [--launchd]   the scheduled lock, and the hook's
//
// Recettes only: useSessionFileForRecette (in-process); HYPERVIBE_BW_STANDIN, a stand-in (a .mjs run
// by node) for `bw lock` alone (`<stand-in> lock`, the session in its environment as bw would have
// it), for the scripts a recette launches for real: a recette never runs the vault's tool. Like the
// stand-in of the window (HYPERVIBE_VAULT_STANDIN of launch.mjs), it can end a session, never read
// one.

import { spawn, spawnSync } from "node:child_process";
import { chmodSync, closeSync, copyFileSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, platform } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cliIsStandIn, runBw } from "./cli.mjs";
import { alive, lockFile, STALE_MS } from "../../unlock-once.mjs";
import { note } from "../../journal.mjs";

/** How long an unlocked session lasts, in hours: the one length every reader and text uses. */
export const TTL_HOURS = 12;
export const TTL_SECONDS = TTL_HOURS * 60 * 60;
/** The scheduled lock runs this long after the end of the session: by then every reader agrees it
 *  is over (they refuse a session strictly older than TTL_SECONDS). */
export const LOCK_MARGIN_SECONDS = 60;

const HERE = dirname(fileURLToPath(import.meta.url));
/** The vault's folder (scripts/vault), of which the scheduled lock keeps a copy of seven files. */
const VAULT_ROOT = join(HERE, "..", "..");
/** The files the scheduled lock runs, as paths under the vault's folder: copied out of the plugin
 *  at each unlock, in the same layout, so that their imports resolve in the copy as here. */
const COPIED = ["providers/bitwarden/session.mjs", "providers/bitwarden/cli.mjs", "providers/bitwarden/bw-home.mjs", "unlock-once.mjs", "journal.mjs", "run-limited.mjs", "run-limited-watch.mjs"];

const defaultFile = () => join(homedir(), ".hypervibe", "bw-session");
let SESSION_FILE = defaultFile();

/** Recettes only: keep the session in a temporary folder, so a recette never reads or overwrites
 *  the person's real session. In-process, like the CLI stand-in: nothing outside this process can
 *  move the file. */
export function useSessionFileForRecette(file) {
  SESSION_FILE = file ?? defaultFile();
}

/** The session's file on this machine (a recette's, once it chose one). */
export const sessionFile = () => SESSION_FILE;
/** Where the scheduled lock keeps its copy of this file and of those it imports. */
export const lockDir = (home = homedir()) => join(home, ".hypervibe", "vault-lock");
/** The scheduled lock's name in each system's scheduler. */
export const TASK_NAME = "Hypervibe vault lock";
export const LAUNCHD_LABEL = "fr.hypervibe.vault-lock";
export const SYSTEMD_UNIT = "hypervibe-vault-lock";
const DESCRIPTION = `Locks the Hypervibe vault ${TTL_HOURS} hours after it was opened. Replaced at each unlock.`;

function fail(code, message) {
  const e = new Error(message);
  e.code = code;
  return e;
}

/** The session as its file holds it: {ts, token}, or null when there is none or it is malformed. */
export function readSessionFile(file = SESSION_FILE) {
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return null;
  }
  const [first, token] = text.split(/\r?\n/);
  const ts = parseInt(first, 10);
  if (!ts || !token) return null;
  return { ts, token };
}

/**
 * Writes the session's file, readable by its owner alone (0600) outside Windows (decision 20): a
 * session token is a key to the vault, and another account of the machine could read a file left
 * at 0644. On Windows the user's profile folder carries the rights. `mode` only applies to a file
 * being created, hence the chmod for a file an older version wrote. `os`, `fsImpl`: recettes only.
 */
export function writeSessionFile(file, ts, token, { os = platform(), fsImpl = { writeFileSync, chmodSync } } = {}) {
  fsImpl.writeFileSync(file, `${ts}\n${token}`, { encoding: "utf8", mode: 0o600 });
  if (os !== "win32") fsImpl.chmodSync(file, 0o600);
}

/** Whether a session written at `ts` (seconds) is over at `now` (milliseconds). */
export function isExpired(ts, now = Date.now()) {
  return Math.floor(now / 1000) - ts > TTL_SECONDS;
}

/** Reads and validates the session file. Returns { token } or throws { code }: 2 no session
 *  (locked), 3 older than the TTL (expired). A session found over is locked for real before the
 *  code 3 (lockSession): a lock that fails is said in the message, never thrown, and what became of
 *  the lock rides on the error (`lock`) for a caller that words its own message. */
export function readSession() {
  if (!existsSync(SESSION_FILE)) throw fail(2, "Vault locked (no session). Run unlock.");
  const session = readSessionFile(SESSION_FILE);
  if (!session) throw fail(2, "Session file malformed. Run unlock.");
  if (isExpired(session.ts)) {
    const locked = lockSession({ at: session.ts, file: SESSION_FILE });
    throw Object.assign(fail(3, `Session expired (>${TTL_HOURS}h): ${lockOutcome(locked)}. Run unlock.`), { lock: locked });
  }
  return { token: session.token };
}

/** Writes a new session (the unlock's), readable by its owner alone, and returns its timestamp:
 *  the one the scheduled lock is made for (scheduleLock). */
export function writeSession(token) {
  if (!existsSync(dirname(SESSION_FILE))) mkdirSync(dirname(SESSION_FILE), { recursive: true });
  const ts = Math.floor(Date.now() / 1000);
  writeSessionFile(SESSION_FILE, ts, token);
  return ts;
}

/** Whether an unlock window is open right now: the lock of unlock-once.mjs, held by a process that
 *  still runs, for less than its own limit. */
export function unlockInProgress(file = lockFile(), now = Date.now(), isAlive = alive) {
  try {
    const [pid, at] = readFileSync(file, "utf8").split(/\r?\n/);
    const since = Date.parse(at);
    return Number.isFinite(since) && now - since <= STALE_MS && isAlive(Number(pid));
  } catch {
    return false;
  }
}

/** `bw lock`, the session in its environment (BW_SESSION), never on its command line: through the
 *  module's CLI (cli.mjs: the one sign-in folder of bw-home.mjs, the recette's in-process stand-in),
 *  or a launched recette's stand-in for this one command. */
export function runBwLock(token, { env = process.env } = {}) {
  const standIn = String(env.HYPERVIBE_BW_STANDIN ?? "").endsWith(".mjs") ? env.HYPERVIBE_BW_STANDIN : null;
  if (standIn) {
    return spawnSync(process.execPath, [standIn, "lock"], { encoding: "utf8", env: { ...env, BW_SESSION: token, BW_NOINTERACTION: "true" }, windowsHide: true, timeout: 20000 });
  }
  return runBw(["lock"], token);
}

const firstLine = (text) =>
  String(text ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find(Boolean)
    ?.slice(0, 200) ?? "";

/** One lock at a time on this machine: a read and the scheduled lock at the same minute, or two
 *  sessions of Claude starting together, would otherwise run two `bw lock` at once. A guard older
 *  than a minute is nobody's. Returns the release, or null when another lock runs. */
function takeLockGuard(file, now) {
  const guard = join(dirname(file), "bw-locking");
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      mkdirSync(dirname(guard), { recursive: true });
      closeSync(openSync(guard, "wx"));
      return () => rmSync(guard, { force: true });
    } catch (e) {
      if (e?.code !== "EEXIST") return () => {};
      let old = false;
      try {
        old = now - statSync(guard).mtimeMs > 60000;
      } catch {
        old = true;
      }
      if (!old) return null;
      rmSync(guard, { force: true });
    }
  }
  return null;
}

/**
 * Locks the session written at `at` (its timestamp, in seconds; any session when null), if it is
 * still the one in the file and it is over: `bw lock` with the token in its environment, then the
 * file removed. Never throws, never says the token.
 * `run`, `now`, `isAlive`, `unlockLock`: recettes only.
 * @returns {{ended: boolean, reason: string, detail?: string}} reason: "locked" | "signed-out"
 *   (no account here: the token opens nothing, its file is removed all the same) | "no-session" |
 *   "newer-session" | "not-expired" | "unlock-in-progress" | "lock-running" | "lock-failed"
 */
export function lockSession({ at = null, file = SESSION_FILE, now = Date.now, run = runBwLock, isAlive = alive, unlockLock = lockFile() } = {}) {
  let release = null;
  try {
    const s = readSessionFile(file);
    if (!s) return { ended: false, reason: "no-session" };
    if (at !== null && at !== undefined && s.ts !== Number(at)) return { ended: false, reason: "newer-session" };
    if (!isExpired(s.ts, now())) return { ended: false, reason: "not-expired" };
    if (unlockInProgress(unlockLock, now(), isAlive)) return { ended: false, reason: "unlock-in-progress" };
    release = takeLockGuard(file, now());
    if (!release) return { ended: false, reason: "lock-running" };
    const r = run(s.token);
    const said = `${r?.stdout ?? ""}${r?.stderr ?? ""}`.split(s.token).join("<session>");
    const signedOut = /not logged in/i.test(said);
    if (r?.status !== 0 && !signedOut) {
      return { ended: false, reason: "lock-failed", detail: firstLine(said) || (r?.error ? String(r.error.code ?? r.error.message) : `exit ${r?.status}`) };
    }
    // The file goes only if it still holds that session: a later unlock keeps its own.
    const again = readSessionFile(file);
    if (again && again.ts === s.ts && again.token === s.token) rmSync(file, { force: true });
    // Only the person's own session, ended by the vault's own tool: a recette hands its own file
    // or its own `run`, and writes nothing in the person's journal.
    note({ event: "locked", session: s.ts, why: signedOut ? "signed-out" : "session-over" }, { standIn: cliIsStandIn() || run !== runBwLock || file !== defaultFile() });
    return { ended: true, reason: signedOut ? "signed-out" : "locked" };
  } catch (e) {
    return { ended: false, reason: "lock-failed", detail: firstLine(e?.message ?? String(e)) };
  } finally {
    if (release) release();
  }
}

/** What became of a lock, in one clause, for the message of the read that asked for it. */
export function lockOutcome(r, lang = "en") {
  const fr = lang === "fr";
  switch (r?.reason) {
    case "locked":
      return fr ? "le coffre a été verrouillé" : "the vault was locked";
    case "signed-out":
      return fr ? "aucun compte n'est connecté ici, il n'y avait rien à verrouiller" : "no account is signed in here, there was nothing to lock";
    case "newer-session":
      return fr ? "une session plus récente est en place, elle n'a pas été touchée" : "a newer session is in place, it was left alone";
    case "unlock-in-progress":
      return fr ? "une fenêtre de déverrouillage est ouverte, elle remplace la session" : "an unlock window is open, it replaces the session";
    case "lock-running":
      return fr ? "un verrouillage est déjà en cours" : "a lock is already under way";
    case "lock-failed":
      return fr
        ? `le verrouillage a échoué (${r.detail}) : la session reste ouverte jusqu'au prochain déverrouillage`
        : `locking it failed (${r.detail}): the session stays open until the next unlock`;
    default:
      return fr ? "il n'y avait rien à verrouiller" : "there was nothing to lock";
  }
}

/**
 * The SessionStart hook's check (through the facade): a session that expired while the computer
 * was off (or asleep at the scheduled time) is locked in a detached process. Returns at once,
 * whatever happens. `spawnLock`, `now`: recettes only.
 * @returns {{action: "none"} | {action: "locking", ts: number}}
 */
export function sweep({ file = SESSION_FILE, now = Date.now, spawnLock = spawnDetachedLock } = {}) {
  const s = readSessionFile(file);
  if (!s || !isExpired(s.ts, now())) return { action: "none" };
  spawnLock(s.ts);
  return { action: "locking", ts: s.ts };
}

function spawnDetachedLock(ts) {
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), "lock", "--at", String(ts)], { detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
}

// ─── The lock scheduled at the unlock ────────────────────────────────────────

/** The node the scheduler starts. With Homebrew, process.execPath names a versioned folder that
 *  `brew upgrade node` deletes: its stable link is taken instead (Hypervibe Brain does the same). */
function stableNode() {
  const p = process.execPath;
  const m = /^(.*)\/Cellar\/(node(?:@\d+)?)\/[^/]+\/bin\/node$/.exec(p);
  if (m) {
    for (const c of [`${m[1]}/opt/${m[2]}/bin/node`, `${m[1]}/bin/node`]) {
      try {
        if (statSync(c).isFile()) return c;
      } catch {
        // not there
      }
    }
  }
  return p;
}

/** A command run quietly: {status, stdout, stderr}; a command that is not there answers null. */
function runQuiet(cmd, args, { input } = {}) {
  const r = spawnSync(cmd, args, { encoding: "utf8", input, windowsHide: true, timeout: 60000 });
  return { status: r.status, stdout: r.stdout ?? "", stderr: `${r.stderr ?? ""}${r.error ? ` ${r.error.code ?? r.error.message}` : ""}` };
}

const psq = (s) => `'${String(s).replace(/'/g, "''")}'`;
const shq = (s) => `'${String(s).replace(/'/g, "'\\''")}'`;
const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const pad = (n) => String(n).padStart(2, "0");

/** The files the scheduled lock runs, copied where it runs them (in their layout under the vault's
 *  folder); the copy of this file is the one the scheduler starts. */
function copyForScheduler(home, source) {
  const dir = lockDir(home);
  if (resolve(source).toLowerCase() !== resolve(dir).toLowerCase()) {
    for (const rel of COPIED) {
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      copyFileSync(join(source, rel), join(dir, rel));
    }
  }
  return join(dir, "providers", "bitwarden", "session.mjs");
}

function scheduleWindows({ at, due, home, run, node, script }) {
  // wscript starts node without a console window: a task that started node itself would flash one
  // on the screen. The script is written in UTF-16 with its mark, so that a profile folder with an
  // accent (C:\Users\Prénom) reaches wscript intact. The session's timestamp is the task's own
  // argument: the script cannot disagree with the task that runs it.
  const vbs = join(lockDir(home), "lock.vbs");
  const body = `Set a = WScript.Arguments\r\nCreateObject("WScript.Shell").Run """${node}"" ""${script}"" lock --at " & a(0), 0, False\r\n`;
  writeFileSync(vbs, String.fromCharCode(0xfeff) + body, "utf16le");
  const ps = [
    `$a = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument ${psq(`//B //Nologo "${vbs}" ${Number(at)}`)}`,
    // An instant, not a time of day: the trigger carries its offset, whatever the time zone.
    `$t = New-ScheduledTaskTrigger -Once -At ([DateTimeOffset]::FromUnixTimeSeconds(${Math.floor(due.getTime() / 1000)}).LocalDateTime)`,
    // StartWhenAvailable: missed while the computer was off, it runs at the next sign-in.
    "$s = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 5) -MultipleInstances IgnoreNew",
    `Register-ScheduledTask -TaskName ${psq(TASK_NAME)} -Action $a -Trigger $t -Settings $s -Description ${psq(DESCRIPTION)} -Force | Out-Null`,
    "'scheduled'",
  ].join("; ");
  const r = run("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", ps]);
  if (r.status === 0 && /scheduled/.test(r.stdout)) return { ok: true, how: "task-scheduler" };
  return { ok: false, how: "task-scheduler", detail: firstLine(`${r.stderr}\n${r.stdout}`) || `exit ${r.status}` };
}

/** The plist of the macOS agent: it runs at the due minute, and at load (a sign-in after the Mac was
 *  off at that time); the lock it runs takes the agent away once its session is over. */
export function launchdPlist({ node, script, at, due }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${LAUNCHD_LABEL}</string>
  <key>ProgramArguments</key><array><string>${xml(node)}</string><string>${xml(script)}</string><string>lock</string><string>--at</string><string>${Number(at)}</string><string>--launchd</string></array>
  <key>StartCalendarInterval</key><dict><key>Month</key><integer>${due.getMonth() + 1}</integer><key>Day</key><integer>${due.getDate()}</integer><key>Hour</key><integer>${due.getHours()}</integer><key>Minute</key><integer>${due.getMinutes()}</integer></dict>
  <key>RunAtLoad</key><true/>
</dict></plist>
`;
}

export const launchdPlistPath = (home = homedir()) => join(home, "Library", "LaunchAgents", `${LAUNCHD_LABEL}.plist`);

function scheduleMac({ at, due, home, run, node, script, uid }) {
  const plist = launchdPlistPath(home);
  mkdirSync(dirname(plist), { recursive: true });
  writeFileSync(plist, launchdPlist({ node, script, at, due }), "utf8");
  run("launchctl", ["bootout", `gui/${uid}/${LAUNCHD_LABEL}`]);
  let r = run("launchctl", ["bootstrap", `gui/${uid}`, plist]);
  // Right after a bootout, bootstrap can refuse for a moment: the older load does the same job.
  if (r.status !== 0) r = run("launchctl", ["load", "-w", plist]);
  if (r.status === 0) return { ok: true, how: "launchd" };
  return { ok: false, how: "launchd", detail: firstLine(`${r.stderr}\n${r.stdout}`) || `exit ${r.status}` };
}

function scheduleLinux({ at, due, home, run, node, script }) {
  const command = [node, script, "lock", "--at", String(Number(at))];
  // systemd first: a transient timer of the person's own manager, gone once it has run. The one of
  // the previous unlock is stopped first: a unit name is taken until then.
  run("systemctl", ["--user", "stop", `${SYSTEMD_UNIT}.timer`]);
  run("systemctl", ["--user", "reset-failed", `${SYSTEMD_UNIT}.service`, `${SYSTEMD_UNIT}.timer`]);
  const calendar = `${due.getUTCFullYear()}-${pad(due.getUTCMonth() + 1)}-${pad(due.getUTCDate())} ${pad(due.getUTCHours())}:${pad(due.getUTCMinutes())}:${pad(due.getUTCSeconds())} UTC`;
  const s = run("systemd-run", ["--user", `--unit=${SYSTEMD_UNIT}`, `--description=${DESCRIPTION}`, `--on-calendar=${calendar}`, "--timer-property=AccuracySec=1s", "--collect", "--quiet", ...command]);
  if (s.status === 0) return { ok: true, how: "systemd-run" };
  // Else at: the job of the previous unlock is taken away first (its number kept here).
  const jobFile = join(lockDir(home), "at-job");
  let previous = "";
  try {
    previous = readFileSync(jobFile, "utf8").trim();
  } catch {
    previous = "";
  }
  if (/^\d+$/.test(previous)) run("atrm", [previous]);
  const when = `${due.getFullYear()}${pad(due.getMonth() + 1)}${pad(due.getDate())}${pad(due.getHours())}${pad(due.getMinutes())}`;
  const a = run("at", ["-t", when], { input: `${command.map(shq).join(" ")}\n` });
  if (a.status === 0) {
    const job = /job\s+(\d+)/i.exec(`${a.stderr}\n${a.stdout}`)?.[1];
    if (job) writeFileSync(jobFile, job);
    return { ok: true, how: "at" };
  }
  return { ok: false, how: null, detail: "neither systemd-run --user nor at could schedule it on this computer" };
}

/**
 * Schedules the lock of the session written at `at` (seconds), TTL_SECONDS later (plus
 * LOCK_MARGIN_SECONDS, rounded up to the minute), in this system's scheduler, replacing the one of
 * the previous unlock. Never throws: a schedule that could not be made comes back with `ok: false`
 * and why, and the unlock goes on (the read that finds the session over, and the SessionStart hook,
 * lock it all the same). Never for real behind a recette's stand-in CLI: a recette that plays the
 * window passes its own scheduler. `os`, `home`, `run`, `node`, `uid`, `source`: recettes only.
 * @returns {{ok: boolean, how: string|null, due: string|null, detail?: string}}
 */
export function scheduleLock({ at, os = platform(), home = homedir(), run = null, node = stableNode(), uid = process.getuid?.() ?? 501, source = VAULT_ROOT } = {}) {
  if (!Number.isInteger(Number(at)) || Number(at) <= 0) return { ok: false, how: null, due: null, detail: `not a session's timestamp: ${at}` };
  const due = new Date(Math.ceil(((Number(at) + TTL_SECONDS + LOCK_MARGIN_SECONDS) * 1000) / 60000) * 60000);
  if (!run && cliIsStandIn()) return { ok: false, how: null, due: due.toISOString(), detail: "a recette's stand-in vault: nothing is scheduled" };
  const exec = run ?? runQuiet;
  try {
    const script = copyForScheduler(home, source);
    const how =
      os === "win32"
        ? scheduleWindows({ at, due, home, run: exec, node, script })
        : os === "darwin"
          ? scheduleMac({ at, due, home, run: exec, node, script, uid })
          : scheduleLinux({ at, due, home, run: exec, node, script });
    return { ...how, due: due.toISOString() };
  } catch (e) {
    return { ok: false, how: null, due: due.toISOString(), detail: firstLine(e?.message ?? String(e)) };
  }
}

/** The macOS agent takes itself away once its session is over (or replaced): its plist first,
 *  then out of launchd, which ends this very process. */
function removeLaunchdAgent(home = homedir()) {
  rmSync(launchdPlistPath(home), { force: true });
  spawnSync("launchctl", ["bootout", `gui/${process.getuid?.() ?? 501}/${LAUNCHD_LABEL}`], { stdio: "ignore" });
}

// ─── Launched as a script, or imported ────────────────────────────────────────
// Node gives a module its real path and keeps in argv[1] the path as it was typed. Compared as
// they come, the two differ as soon as the plugin is reached through a symbolic link (macOS's
// temporary folder, a ~/.claude kept by a configuration repository): the script then did
// nothing and exited 0, "I could not" read as "nothing to report" (3.3.9).
// Both are read to their real path. The same block in every script, held by
// scripts/tests/test-entry-point.mjs.
import { realpathSync as realPathOf } from "node:fs";
import { fileURLToPath as pathOfUrl } from "node:url";
function launchedDirectly() {
  try {
    if (!process.argv[1]) return false;
    const self = realPathOf(pathOfUrl(import.meta.url));
    const launched = realPathOf(process.argv[1]);
    return process.platform === "win32" ? self.toLowerCase() === launched.toLowerCase() : self === launched;
  } catch {
    return false;
  }
}

if (launchedDirectly()) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === "lock") {
    const i = rest.indexOf("--at");
    const at = i >= 0 ? Number(rest[i + 1]) : NaN;
    if (!Number.isInteger(at) || at <= 0) {
      process.stderr.write("Usage: session.mjs lock --at <timestamp> [--launchd]\n");
      process.exit(1);
    }
    const r = lockSession({ at });
    // What the last scheduled lock did, for whoever checks it later (never a token).
    try {
      mkdirSync(lockDir(), { recursive: true });
      writeFileSync(join(lockDir(), "last-run.json"), `${JSON.stringify({ session: at, ranAt: new Date().toISOString(), ...r })}\n`);
    } catch {
      // a trace that cannot be written changes nothing
    }
    process.stdout.write(`${JSON.stringify(r)}\n`);
    // The agent stays only while its session is not over yet (a run at load, before the due time)
    // or could not be locked (it tries again at the next sign-in).
    if (rest.includes("--launchd") && !["not-expired", "lock-failed", "unlock-in-progress", "lock-running"].includes(r.reason)) {
      removeLaunchdAgent();
    }
    process.exit(0);
  } else {
    process.stderr.write("Usage: session.mjs lock --at <timestamp> [--launchd]\n");
    process.exit(1);
  }
}
