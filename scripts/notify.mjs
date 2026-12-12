// notify.mjs - A notice of the computer itself: the small message the system
// shows in a corner of the screen, whatever window is open.
//
// The channel that needs no key and no open page (2026-10, the evening save;
// 2026-12-12, here): the alert email needs a key, and the live view only
// speaks to who has it open. It was written inside the text of the evening's
// launcher; it lives here now, and that launcher carries its text as it is.
//
//   Windows  a toast, through PowerShell (no module to install)
//   macOS    `display notification`, through osascript
//   Linux    notify-send, when the desktop has it
//
// WHAT A CLICK DOES. On Windows a notice may open a file of this computer when
// it is clicked (`open`): the toast is told to launch that address. On macOS a
// notice shown through osascript belongs to the system's script runner, and a
// click opens that program, never ours: nothing can be opened from it, so the
// text must say what to do. The same on Linux.
//
// It never fails its caller: no graphical session, a system that refuses, a
// program that is missing, and the caller goes on. The test benches show
// nothing on the screen of the person who runs them (HVBRAIN_NO_WINDOW).

import { spawnSync } from "node:child_process";

/**
 * Shows a notice of the system.
 *
 * It names nothing outside itself but `spawnSync`, `Buffer` and `process`, and
 * holds no template text: the evening's launcher, a file that stands alone,
 * carries its text as it is (scripts/routines.mjs).
 * @param {string} title
 * @param {string} text
 * @param {{ open?: string }} [o] `open`: a file of this computer the notice opens when clicked (Windows only)
 * @returns {boolean} whether the system was asked to show it
 */
export function notify(title, text, o = {}) {
  if (process.env.HVBRAIN_NO_WINDOW) return false;
  try {
    if (process.platform === "win32") {
      // PowerShell reads the typographic apostrophes as quotes too: each is doubled.
      const q = (s) => "'" + String(s).replace(/['‘’‚‛]/g, "$&$&") + "'";
      const address = o && o.open ? "file:///" + encodeURI(String(o.open).replace(/\\/g, "/")) : "";
      const ps = "[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null; " +
        "$t = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02); " +
        "$x = $t.GetElementsByTagName('text'); $x.Item(0).AppendChild($t.CreateTextNode(" + q(title) + ")) > $null; $x.Item(1).AppendChild($t.CreateTextNode(" + q(text) + ")) > $null; " +
        (address ? "$t.DocumentElement.SetAttribute('activationType', 'protocol'); $t.DocumentElement.SetAttribute('launch', " + q(address) + "); " : "") +
        "[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe').Show([Windows.UI.Notifications.ToastNotification]::new($t))";
      // Encoded (UTF-16): accents survive the way to PowerShell whatever the code page.
      spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(ps, "utf16le").toString("base64")], { windowsHide: true, timeout: 30000 });
    } else if (process.platform === "darwin") {
      spawnSync("osascript", ["-e", "display notification " + JSON.stringify(text) + " with title " + JSON.stringify(title)], { timeout: 30000 });
    } else {
      spawnSync("notify-send", [title, text], { timeout: 30000 });
    }
    return true;
  } catch {
    // no graphical session: whatever else the caller has (a log, an email) remains
    return false;
  }
}
