#!/usr/bin/env node
// accord-window.mjs - A small window of the brain's own, in a corner of the
// screen: "something waits for your accord", with two buttons.
//
// WHY A WINDOW OF OUR OWN (2026-12-12). The system's notices are the person's
// to silence: in "do not disturb" (which Windows also turns on by itself, for
// an app in full screen), a notice goes to the notification centre without a
// word, and the person still learned that something waited when a command of
// their AI was refused. This window does not go through the notices: it shows
// whatever their setting. It is the default way the brain says that something
// waits (accord-notice.mjs); the person chooses another, or none, in the
// Settings of the live view.
//
// WHAT IT IS. Small, above the other windows, silent, and it never takes the
// keyboard from what the person is typing (on Windows it is a window that is
// not activated). Two buttons: the first opens the accord page, by the
// plugin's own command (`live.mjs accord`); the second closes the window.
// NOTHING IS APPROVED HERE: the gesture stays on the accord page.
//
//   Windows  a form drawn through PowerShell (nothing to install)
//   macOS    a dialog of the system, through osascript (two buttons)
//   Linux    zenity, when the desktop has it; else nothing (the caller falls
//            back on the system's notice)
//
// One window at a time: its process is noted in ~/.hypervibe-brain/
// accord-window.json, and closed when nothing waits any more (the person gave
// their accord another way).
//
//   node scripts/accord-window.mjs show          shows the window and waits for the answer (what the hub starts, apart)
//   node scripts/accord-window.mjs shot <png>    Windows: draws the window into an image instead of showing it (the checks)
//
// The words come in the environment (HVBRAIN_ACCORD_WINDOW, JSON): a title, a
// text, the two buttons. The benches show nothing (HVBRAIN_NO_WINDOW).

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { HOME } from "./lib.mjs";

const DIR = join(HOME, ".hypervibe-brain");
const NOTED = join(DIR, "accord-window.json");
const SELF = fileURLToPath(import.meta.url);

/** @typedef {{ title: string, text: string, yes: string, later: string }} WindowWords */

/** The process of the window that is open, or 0. */
export function windowOpen() {
  try {
    const pid = Number(JSON.parse(readFileSync(NOTED, "utf8")).pid);
    if (!pid) return 0;
    process.kill(pid, 0);
    return pid;
  } catch (e) {
    return e?.code === "EPERM" ? Number(JSON.parse(readFileSync(NOTED, "utf8")).pid) || 0 : 0;
  }
}

/** Whether this computer can show the window at all. */
export function canShow() {
  if (process.env.HVBRAIN_NO_WINDOW) return false;
  if (process.platform === "win32" || process.platform === "darwin") return true;
  return spawnSync("zenity", ["--version"], { timeout: 5000 }).status === 0;
}

/**
 * Opens the window, apart from the caller (which goes on at once). One at a
 * time: with one already open, nothing is opened and the answer is still true
 * (the person is being told).
 * @param {WindowWords} words
 * @returns {boolean} whether a window says it (false: this computer cannot show one, the caller uses another way)
 */
export function openWindow(words) {
  if (!canShow()) return false;
  if (windowOpen()) return true;
  try {
    mkdirSync(DIR, { recursive: true });
    const child = spawn(process.execPath, [SELF, "show"], { detached: true, stdio: "ignore", windowsHide: true, env: { ...process.env, HVBRAIN_ACCORD_WINDOW: JSON.stringify(words) } });
    child.unref();
    writeFileSync(NOTED, `${JSON.stringify({ pid: child.pid, at: new Date().toISOString() })}\n`, "utf8");
    return Boolean(child.pid);
  } catch {
    return false;
  }
}

/** Closes the window that is open, if any: nothing waits any more. @returns {boolean} whether one was closed */
export function closeWindow() {
  const pid = windowOpen();
  if (!pid) return false;
  try {
    // The window is a child of the process noted: both go.
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { windowsHide: true, timeout: 15000 });
    else {
      try {
        process.kill(-pid);
      } catch {
        process.kill(pid);
      }
    }
  } catch {
    // gone meanwhile
  }
  rmSync(NOTED, { force: true });
  return true;
}

// ------------------------------------------------------------------ the window itself

/**
 * The form, as PowerShell draws it. Its words come in the environment: a text
 * never becomes a piece of the program. With HVB_NOTICE_SHOT it is drawn far
 * off the screen into an image, and never shown.
 */
const FORM = `
$ProgressPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Windows.Forms -TypeDefinition 'using System.Runtime.InteropServices; using System.Windows.Forms; public class BrainNotice : Form { [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); protected override bool ShowWithoutActivation { get { return true; } } protected override CreateParams CreateParams { get { CreateParams p = base.CreateParams; p.ExStyle |= 0x08000088; return p; } } }'
[BrainNotice]::SetProcessDPIAware() > $null
[System.Windows.Forms.Application]::EnableVisualStyles()
$g = [System.Drawing.Graphics]::FromHwnd([IntPtr]::Zero); $k = $g.DpiX / 96; $g.Dispose()
function px($n) { [int][Math]::Round($n * $k) }
$bg = [System.Drawing.Color]::FromArgb(26, 20, 16)
$fg = [System.Drawing.Color]::FromArgb(244, 238, 230)
$soft = [System.Drawing.Color]::FromArgb(205, 196, 184)
$line = [System.Drawing.Color]::FromArgb(92, 80, 68)
$accent = [System.Drawing.Color]::FromArgb(250, 178, 25)
$w = px 400; $pad = px 18; $inner = $w - 2 * $pad
$f = New-Object BrainNotice
$f.FormBorderStyle = 'None'; $f.StartPosition = 'Manual'; $f.TopMost = $true; $f.ShowInTaskbar = $false; $f.AutoScaleMode = 'None'
$f.BackColor = $bg; $f.ForeColor = $fg; $f.Text = $env:HVB_NOTICE_TITLE
$title = New-Object System.Windows.Forms.Label
$title.UseMnemonic = $false; $title.Text = $env:HVB_NOTICE_TITLE
$title.Font = New-Object System.Drawing.Font('Segoe UI', 11, [System.Drawing.FontStyle]::Bold)
$title.ForeColor = $fg; $title.AutoSize = $true; $title.MaximumSize = New-Object System.Drawing.Size($inner, 0)
$title.Location = New-Object System.Drawing.Point($pad, $pad)
$text = New-Object System.Windows.Forms.Label
$text.UseMnemonic = $false; $text.Text = $env:HVB_NOTICE_TEXT
$text.Font = New-Object System.Drawing.Font('Segoe UI', 9.5)
$text.ForeColor = $soft; $text.AutoSize = $true; $text.MaximumSize = New-Object System.Drawing.Size($inner, 0)
$f.Controls.Add($title); $f.Controls.Add($text)
$title.Size = $title.PreferredSize
$text.Location = New-Object System.Drawing.Point($pad, ($title.Bottom + (px 8)))
$text.Size = $text.PreferredSize
$script:answer = 'later'
function button($label, $main) {
  $b = New-Object System.Windows.Forms.Button
  $b.UseMnemonic = $false; $b.Text = $label; $b.FlatStyle = 'Flat'; $b.Cursor = 'Hand'; $b.TabStop = $false
  $b.Font = New-Object System.Drawing.Font('Segoe UI', 9.5, $(if ($main) { [System.Drawing.FontStyle]::Bold } else { [System.Drawing.FontStyle]::Regular }))
  if ($main) { $b.BackColor = $accent; $b.ForeColor = $bg; $b.FlatAppearance.BorderSize = 0 } else { $b.BackColor = $bg; $b.ForeColor = $fg; $b.FlatAppearance.BorderSize = 1; $b.FlatAppearance.BorderColor = $line }
  $b.AutoSize = $false
  $s = [System.Windows.Forms.TextRenderer]::MeasureText($label, $b.Font)
  $b.Size = New-Object System.Drawing.Size(($s.Width + (px 26)), (px 32))
  $f.Controls.Add($b)
  $b
}
$yes = button $env:HVB_NOTICE_YES $true
$later = button $env:HVB_NOTICE_LATER $false
$top = $text.Bottom + (px 16)
$yes.Location = New-Object System.Drawing.Point(($w - $pad - $yes.Width), $top)
$later.Location = New-Object System.Drawing.Point(($yes.Left - (px 10) - $later.Width), $top)
$f.ClientSize = New-Object System.Drawing.Size($w, ($yes.Bottom + $pad))
$f.Add_Paint({ param($s, $e) $p = New-Object System.Drawing.Pen($line); $e.Graphics.DrawRectangle($p, 0, 0, ($s.ClientSize.Width - 1), ($s.ClientSize.Height - 1)); $p.Dispose() })
$yes.Add_Click({ $script:answer = 'yes'; $f.Close() })
$later.Add_Click({ $script:answer = 'later'; $f.Close() })
if ($env:HVB_NOTICE_SHOT) {
  $f.Location = New-Object System.Drawing.Point(-32000, -32000)
  $f.Show(); [System.Windows.Forms.Application]::DoEvents()
  $bmp = New-Object System.Drawing.Bitmap($f.ClientSize.Width, $f.ClientSize.Height)
  $f.DrawToBitmap($bmp, (New-Object System.Drawing.Rectangle(0, 0, $f.ClientSize.Width, $f.ClientSize.Height)))
  $bmp.Save($env:HVB_NOTICE_SHOT, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose(); $f.Close()
  'shot ' + $f.ClientSize.Width + 'x' + $f.ClientSize.Height
  exit 0
}
$area = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$f.Location = New-Object System.Drawing.Point(($area.Right - $f.Width - (px 16)), ($area.Bottom - $f.Height - (px 16)))
[System.Windows.Forms.Application]::Run($f)
$script:answer
`;

/** @param {WindowWords} w @param {Record<string, string>} [more] the environment of the form */
const formEnv = (w, more = {}) => ({ ...process.env, HVB_NOTICE_TITLE: w.title, HVB_NOTICE_TEXT: w.text, HVB_NOTICE_YES: w.yes, HVB_NOTICE_LATER: w.later, ...more });
/** @param {Record<string, string | undefined>} env @param {number} timeout */
const runForm = (env, timeout) => spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-STA", "-ExecutionPolicy", "Bypass", "-EncodedCommand", Buffer.from(FORM, "utf16le").toString("base64")], { windowsHide: true, encoding: "utf8", timeout, env });

/**
 * Shows the window and waits for the person's answer.
 * @param {WindowWords} w
 * @returns {"yes" | "later"}
 */
function ask(w) {
  // A window left open for a day closes by itself: the reminder of the next day opens a new one.
  const DAY = 24 * 3600_000;
  if (process.platform === "win32") return /^yes\s*$/m.test(String(runForm(formEnv(w), DAY).stdout)) ? "yes" : "later";
  if (process.platform === "darwin") {
    const script = `display dialog ${JSON.stringify(w.text)} with title ${JSON.stringify(w.title)} buttons {${JSON.stringify(w.later)}, ${JSON.stringify(w.yes)}} default button 2 giving up after 86400`;
    const r = spawnSync("osascript", ["-e", script], { encoding: "utf8", timeout: DAY + 60_000 });
    return String(r.stdout).includes(`button returned:${w.yes}`) ? "yes" : "later";
  }
  const r = spawnSync("zenity", ["--question", "--title", w.title, "--text", w.text, "--ok-label", w.yes, "--cancel-label", w.later, "--width", "420"], { encoding: "utf8", timeout: DAY });
  return r.status === 0 ? "yes" : "later";
}

/**
 * Draws the window into an image, without showing it (Windows): what the
 * checks look at, and what a person may be shown before anything is installed.
 * @param {WindowWords} w @param {string} file a .png
 * @returns {{ ok: boolean, size?: string, error?: string }}
 */
export function shot(w, file) {
  if (process.platform !== "win32") return { ok: false, error: "the window is only drawn into an image on Windows" };
  const r = runForm(formEnv(w, { HVB_NOTICE_SHOT: file }), 120_000);
  const size = /shot (\d+x\d+)/.exec(String(r.stdout))?.[1];
  return size && existsSync(file) ? { ok: true, size } : { ok: false, error: String(r.stderr || r.stdout).replace(/#< CLIXML[\s\S]*/, "").trim().slice(0, 600) };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === String(process.argv[1]).toLowerCase();
if (isMain) {
  const command = process.argv[2];
  /** @type {WindowWords} */
  let words = { title: "", text: "", yes: "", later: "" };
  try {
    words = { ...words, ...JSON.parse(process.env.HVBRAIN_ACCORD_WINDOW ?? "{}") };
  } catch {
    // no words: nothing to show
  }
  if (command === "shot") {
    console.log(JSON.stringify(shot(words, process.argv[3] ?? "")));
  } else if (command === "show" && words.title && !process.env.HVBRAIN_NO_WINDOW) {
    const answer = ask(words);
    try {
      if (JSON.parse(readFileSync(NOTED, "utf8")).pid === process.pid) rmSync(NOTED, { force: true });
    } catch {
      // no note: nothing to remove
    }
    // The first button opens the accord page, by the plugin's own command. Nothing is approved here.
    if (answer === "yes") spawn(process.execPath, [join(dirname(SELF), "live.mjs"), "accord"], { detached: true, stdio: "ignore", windowsHide: true }).unref();
    console.log(JSON.stringify({ answer }));
  } else {
    console.log("usage: accord-window.mjs show | shot <png>   (the words in HVBRAIN_ACCORD_WINDOW, as JSON)");
    process.exitCode = 2;
  }
}
