// accord-banner.js: the banner of the view that says something waits for the
// person's OK on this computer, and opens the page where they give it
// (2026-12-06).
//
// What waits does not run meanwhile: a program of the brain that changed, a
// guard that arrived. It was said in a conversation, by an alert, by the
// weekly letter; the view said nothing. The banner says how many things wait
// (GET /api/accord/state, at the opening, every minute and when the window
// comes back in front), and its button opens the accord page.
//
// THE ACCORD PAGE OPENS AT localhost, WITH A CODE. The computer's own gesture
// is bound to that name (the browser refuses it at 127.0.0.1), and the view's
// cookie is not sent there: the page asks the server for a code that serves
// once (POST /api/code) and opens the accord page with it, which gets its own
// cookie. Opened from a view that already lives at localhost, the code does
// no harm.

import { $ } from "./dom.js";
import { t } from "./i18n.js";

const MINUTE = 60_000;
/** What was shown last: the banner is written again only when it changes. */
let shown = "";

/** Opens the accord page in a window of its own (in this one when the browser refuses a new one). */
async function openAccord() {
  let code = "";
  try {
    code = String((await (await fetch("/api/code", { method: "POST" })).json()).code ?? "");
  } catch {
    code = "";
  }
  // (After "#back=": where this view lives, for the page's way back. A fragment is never sent to the server.)
  const address = `http://localhost:${location.port}/accord.html${code ? `?code=${encodeURIComponent(code)}` : ""}#back=${encodeURIComponent(location.origin)}`;
  if (!window.open(address, "brain-accord")) location.href = address;
}

/** Reads what waits and shows the banner, or hides it. */
async function update() {
  const banner = $("#accord-banner");
  let count = 0;
  let key = false;
  try {
    const state = await (await fetch("/api/accord/state", { cache: "no-store" })).json();
    count = Number(state?.count ?? 0);
    key = Boolean(state?.keys?.changed);
  } catch {
    return; // the server does not answer: the banner stays as it was
  }
  const now = `${count}|${key}`;
  if (now === shown) return;
  shown = now;
  banner.hidden = !count && !key;
  $("#accord-banner-text").textContent = key ? t("accordBannerKey") : t("accordBanner", count);
  $("#accord-banner-open").textContent = key && !count ? t("accordBannerKeyOpen") : t("accordBannerOpen");
}

/** Starts the banner: once the page has its language. */
export function setUpAccordBanner() {
  $("#accord-banner-open").addEventListener("click", openAccord);
  update();
  setInterval(() => { if (!document.hidden) update(); }, MINUTE);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) update(); });
  window.addEventListener("focus", update);
}
