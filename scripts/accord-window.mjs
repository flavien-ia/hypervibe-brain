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
 * The form, as PowerShell draws it, dressed in the Hypervibe design on its
 * night: the surface of a window, the rainbow band at its top, a halo of
 * violet in its corner, the main button yellow with dark text (the rainbow
 * under it when the pointer is on it), the other one quiet. Its words come in
 * the environment: a text never becomes a piece of the program. With
 * HVB_NOTICE_SHOT it is drawn far off the screen into an image, and never
 * shown (HVB_NOTICE_SHOT_OVER=yes: with the pointer on its main button).
 */
const FORM = `
$ProgressPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Windows.Forms -TypeDefinition 'using System; using System.Runtime.InteropServices; using System.Windows.Forms; public class BrainNotice : Form { [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); [DllImport("dwmapi.dll")] public static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size); public BrainNotice() { DoubleBuffered = true; } protected override bool ShowWithoutActivation { get { return true; } } protected override CreateParams CreateParams { get { CreateParams p = base.CreateParams; p.ExStyle |= 0x08000088; return p; } } }'
[BrainNotice]::SetProcessDPIAware() > $null
[System.Windows.Forms.Application]::EnableVisualStyles()
$g0 = [System.Drawing.Graphics]::FromHwnd([IntPtr]::Zero); $k = $g0.DpiX / 96; $g0.Dispose()
function px($n) { [int][Math]::Round($n * $k) }
function rgb($r, $g, $b) { [System.Drawing.Color]::FromArgb($r, $g, $b) }
# The Hypervibe design, on its night: the surface of a window, its cream, its ink, the five colours of the rainbow.
$surface = rgb 39 34 30
$cream = rgb 250 248 245
$body = rgb 216 210 202
$ink = rgb 26 20 16
$yellow = rgb 255 229 0
$veil = rgb 52 47 43; $veilHover = rgb 69 64 60
$edge = rgb 81 77 73; $edgeHover = rgb 123 120 116
$rainbow = @((rgb 255 96 64), (rgb 255 229 0), (rgb 0 200 150), (rgb 75 123 255), (rgb 139 92 246))
$w = px 420; $pad = px 22; $inner = $w - 2 * $pad; $band = px 5
$titleFont = New-Object System.Drawing.Font('Segoe UI', 12, [System.Drawing.FontStyle]::Bold)
$textFont = New-Object System.Drawing.Font('Segoe UI', 9.75)
$buttonFont = New-Object System.Drawing.Font('Segoe UI Semibold', 9.75)
$wrap = [System.Windows.Forms.TextFormatFlags]::WordBreak -bor [System.Windows.Forms.TextFormatFlags]::NoPrefix
$centre = [System.Windows.Forms.TextFormatFlags]::HorizontalCenter -bor [System.Windows.Forms.TextFormatFlags]::VerticalCenter -bor [System.Windows.Forms.TextFormatFlags]::NoPrefix -bor [System.Windows.Forms.TextFormatFlags]::SingleLine
$room = New-Object System.Drawing.Size($inner, 0)
$titleSize = [System.Windows.Forms.TextRenderer]::MeasureText($env:HVB_NOTICE_TITLE, $titleFont, $room, $wrap)
$textSize = [System.Windows.Forms.TextRenderer]::MeasureText($env:HVB_NOTICE_TEXT, $textFont, $room, $wrap)
$titleTop = $band + (px 18)
$textTop = $titleTop + $titleSize.Height + (px 8)
$buttonTop = $textTop + $textSize.Height + (px 18)
$buttonHeight = px 34
$height = $buttonTop + $buttonHeight + (px 20)
# The ground of the window: its surface, a halo of violet in its corner, the rainbow band at its top.
function ground($g) {
  $g.Clear($surface)
  $r = [int]($w * 0.6)
  $halo = New-Object System.Drawing.Drawing2D.GraphicsPath
  $halo.AddEllipse(($w - $r), (-$r), (2 * $r), (2 * $r))
  $glow = New-Object System.Drawing.Drawing2D.PathGradientBrush($halo)
  $glow.CenterPoint = New-Object System.Drawing.PointF($w, 0)
  $glow.CenterColor = [System.Drawing.Color]::FromArgb(70, 139, 92, 246)
  $glow.SurroundColors = [System.Drawing.Color[]]@([System.Drawing.Color]::FromArgb(0, 139, 92, 246))
  $g.FillPath($glow, $halo); $glow.Dispose(); $halo.Dispose()
  $step = $w / 5.0
  for ($i = 0; $i -lt 5; $i++) { $b = New-Object System.Drawing.SolidBrush($rainbow[$i]); $g.FillRectangle($b, [single]($i * $step), [single]0, [single]($step + 1), [single]$band); $b.Dispose() }
}
function rounded($x, $y, $bw, $bh, $r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = 2 * $r
  $p.AddArc($x, $y, $d, $d, 180, 90); $p.AddArc(($x + $bw - $d), $y, $d, $d, 270, 90); $p.AddArc(($x + $bw - $d), ($y + $bh - $d), $d, $d, 0, 90); $p.AddArc($x, ($y + $bh - $d), $d, $d, 90, 90)
  $p.CloseFigure(); $p
}
$f = New-Object BrainNotice
$f.FormBorderStyle = 'None'; $f.StartPosition = 'Manual'; $f.TopMost = $true; $f.ShowInTaskbar = $false; $f.AutoScaleMode = 'None'
$f.BackColor = $surface; $f.Text = $env:HVB_NOTICE_TITLE
$f.ClientSize = New-Object System.Drawing.Size($w, $height)
$f.Add_Paint({ param($s, $e)
  ground $e.Graphics
  [System.Windows.Forms.TextRenderer]::DrawText($e.Graphics, $env:HVB_NOTICE_TITLE, $titleFont, (New-Object System.Drawing.Rectangle($pad, $titleTop, $inner, $titleSize.Height)), $cream, $wrap)
  [System.Windows.Forms.TextRenderer]::DrawText($e.Graphics, $env:HVB_NOTICE_TEXT, $textFont, (New-Object System.Drawing.Rectangle($pad, $textTop, $inner, $textSize.Height)), $body, $wrap)
})
$script:answer = 'later'
$script:over = $null
# A button of the design: the main one yellow with dark text, the rainbow under it when the pointer is on it; the other one quiet.
function button($label, $main) {
  $b = New-Object System.Windows.Forms.Button
  $b.Text = ''; $b.Tag = $label; $b.FlatStyle = 'Flat'; $b.Cursor = 'Hand'; $b.TabStop = $false
  $b.FlatAppearance.BorderSize = 0; $b.BackColor = $surface; $b.FlatAppearance.MouseOverBackColor = $surface; $b.FlatAppearance.MouseDownBackColor = $surface
  $s = [System.Windows.Forms.TextRenderer]::MeasureText($label, $buttonFont)
  $b.Size = New-Object System.Drawing.Size(($s.Width + (px 30)), $buttonHeight)
  $b.Add_MouseEnter({ $script:over = $this; $this.Invalidate() })
  $b.Add_MouseLeave({ $script:over = $null; $this.Invalidate() })
  if ($main) {
    $b.Add_Paint({ param($s, $e)
      $g = $e.Graphics; $g.SmoothingMode = 'AntiAlias'
      $g.TranslateTransform(-$s.Left, -$s.Top); ground $g; $g.ResetTransform()
      $shape = rounded 0 0 ($s.Width - 1) ($s.Height - 1) (px 10)
      if ($script:over -eq $s) {
        $g.SetClip($shape); $step = $s.Width / 5.0
        for ($i = 0; $i -lt 5; $i++) { $c = New-Object System.Drawing.SolidBrush($rainbow[$i]); $g.FillRectangle($c, [single]($i * $step), [single]0, [single]($step + 1), [single]$s.Height); $c.Dispose() }
        $g.ResetClip()
      } else { $c = New-Object System.Drawing.SolidBrush($yellow); $g.FillPath($c, $shape); $c.Dispose() }
      $shape.Dispose()
      [System.Windows.Forms.TextRenderer]::DrawText($g, [string]$s.Tag, $buttonFont, $s.ClientRectangle, $ink, $centre)
    })
  } else {
    $b.Add_Paint({ param($s, $e)
      $g = $e.Graphics; $g.SmoothingMode = 'AntiAlias'
      $g.TranslateTransform(-$s.Left, -$s.Top); ground $g; $g.ResetTransform()
      $on = $script:over -eq $s
      $shape = rounded 0 0 ($s.Width - 1) ($s.Height - 1) (px 10)
      $c = New-Object System.Drawing.SolidBrush($(if ($on) { $veilHover } else { $veil })); $g.FillPath($c, $shape); $c.Dispose()
      $p = New-Object System.Drawing.Pen($(if ($on) { $edgeHover } else { $edge })); $g.DrawPath($p, $shape); $p.Dispose(); $shape.Dispose()
      [System.Windows.Forms.TextRenderer]::DrawText($g, [string]$s.Tag, $buttonFont, $s.ClientRectangle, $cream, $centre)
    })
  }
  $f.Controls.Add($b)
  $b
}
$yes = button $env:HVB_NOTICE_YES $true
$later = button $env:HVB_NOTICE_LATER $false
$yes.Location = New-Object System.Drawing.Point(($w - $pad - $yes.Width), $buttonTop)
$later.Location = New-Object System.Drawing.Point(($yes.Left - (px 10) - $later.Width), $buttonTop)
$yes.Add_Click({ $script:answer = 'yes'; $f.Close() })
$later.Add_Click({ $script:answer = 'later'; $f.Close() })
# Rounded corners and a quiet edge, where the system draws them (Windows 11); elsewhere the window keeps square corners.
try { $round = 2; [BrainNotice]::DwmSetWindowAttribute($f.Handle, 33, [ref]$round, 4) > $null; $colour = 0x00494D51; [BrainNotice]::DwmSetWindowAttribute($f.Handle, 34, [ref]$colour, 4) > $null } catch { }
if ($env:HVB_NOTICE_SHOT) {
  $f.Location = New-Object System.Drawing.Point(-32000, -32000)
  if ($env:HVB_NOTICE_SHOT_OVER -eq 'yes') { $script:over = $yes }
  $f.Show(); [System.Windows.Forms.Application]::DoEvents()
  $bmp = New-Object System.Drawing.Bitmap($f.ClientSize.Width, $f.ClientSize.Height)
  $f.DrawToBitmap($bmp, (New-Object System.Drawing.Rectangle(0, 0, $f.ClientSize.Width, $f.ClientSize.Height)))
  $bmp.Save($env:HVB_NOTICE_SHOT, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose(); $f.Close()
  'shot ' + $f.ClientSize.Width + 'x' + $f.ClientSize.Height
  exit 0
}
$area = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$f.Location = New-Object System.Drawing.Point(($area.Right - $f.Width - (px 18)), ($area.Bottom - $f.Height - (px 18)))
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
