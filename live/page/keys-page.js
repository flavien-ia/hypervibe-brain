// keys-page.js: the keys of the AI (2026-11-28). The list the brain keeps of
// the person's vault (the plugin's scripts/keys.mjs): each key by its name, its
// service and its fields, what it is for, and once unfolded how it is read and
// the skills that name it. Then the keys a skill asks for that the vault lacks.
//
// NEVER A VALUE: the server sends none, and neither it nor the page asks the
// vault anything. The list is what the brain last read of it; reading it
// again is Claude's ("relève mes clés", keys.mjs sync).
//
// A full page like the index: it replaces the map, the top bar leaves with it.
// Read again at each opening (a reading of the vault may have come meanwhile).

import { attempt, getKeys } from "./api.js";
import { $, $input, closest } from "./dom.js";
import { escapeHtml, plain, shortDate } from "./format.js";
import { t } from "./i18n.js";
import { iconSvg } from "./icones-hypervibe.js";
import { renderBody } from "./markdown.js";
import { notice } from "./setup.js";

/** @typedef {import("../contract.d.ts").KeysResponse} KeysResponse */
/** @typedef {import("../contract.d.ts").AiKey} AiKey */

const page = {
  /** @type {KeysResponse | null} null until it is read, and when it could not be */
  answer: null,
  filter: "",
  /** @type {Set<string>} the keys unfolded */
  open: new Set(),
};

/** Whether the keys page is open. */
export const keysAreOpen = () => !$("#keys").hidden;

/** Closes the keys page: back to the map. */
export function closeKeys() {
  $("#keys").hidden = true;
  document.body.classList.remove("page-open");
}

/** Opens the keys page over the map, with the focus in its filter. AT ONCE
 * (2026-11-30): the list already read (when the view opened, or the last time
 * the page was) is drawn first, then read again and drawn again; only the very
 * first opening, before any reading, shows a small loader. */
export async function openKeys() {
  document.body.classList.add("page-open");
  $("#keys").hidden = false;
  $("#keys").scrollTop = 0;
  setTimeout(() => $("#keys-search").focus(), 0);
  if (page.answer) drawKeys();
  else $("#keys-summary").innerHTML = `<span class="keys-loading"><span class="keys-spinner" aria-hidden="true"></span>${escapeHtml(t("keysReading"))}</span>`;
  const answer = await attempt(getKeys());
  if (answer?.ok || !page.answer) page.answer = answer;
  drawKeys();
}

/** Reads the keys once, quietly, a little after the view opened: the first opening of the page is then at once. */
function readAhead() {
  setTimeout(async () => {
    if (page.answer) return;
    const answer = await attempt(getKeys());
    if (answer?.ok && !page.answer) page.answer = answer;
  }, 3000);
}

/** @param {AiKey} k what a filter looks into, without accents */
const searchOf = (k) => plain(`${k.name} ${k.service ?? ""} ${k.what ?? ""}`);

/** One field of a key: its name, and a small key when it is a secret. @param {{ name: string, secret: boolean }} f */
const field = (f) => `<span class="key-field">${escapeHtml(f.name)}${f.secret ? iconSvg("cle", { size: 12, className: "key-secret", title: t("keysSecretField") }) : ""}</span>`;

/** One key, as a card of the list (exported for the bench, which draws one without a browser). @param {AiKey} k */
export function keyLine(k) {
  const open = page.open.has(k.name);
  const flags = [k.gone ? t("keysGone") : "", !k.gone && !k.usedBy.length ? t("keysUnused") : ""].filter(Boolean);
  const what = k.withheld ? t("keysWithheld") : k.what ?? t("keysUndescribed");
  const how = k.withheld ? "" : k.how ? `<div class="key-how body">${renderBody(k.how)}</div>` : `<p class="key-none">${escapeHtml(t("keysNoHow"))}</p>`;
  // The skills that use it, shown folded too (2026-11-30): they say at a glance what the key serves.
  const used = k.usedBy.length ? `<span class="key-used"><span>${escapeHtml(t("keysUsedBy"))}</span> ${k.usedBy.map((s) => `<span class="key-skill">${escapeHtml(s)}</span>`).join(" ")}</span>` : "";
  return `<li class="key-row${k.gone ? " gone" : ""}${open ? " open" : ""}">`
    + `<button type="button" class="key-head" data-key="${escapeHtml(k.name)}" aria-expanded="${open}">`
    + `<span class="key-top"><span class="key-name">${escapeHtml(k.name)}</span>${k.service ? `<span class="key-service">${escapeHtml(k.service)}</span>` : ""}<span class="chevron" aria-hidden="true"></span></span>`
    + (k.fields.length ? `<span class="key-fields" title="${escapeHtml(t("keysFieldsTip"))}"><span class="key-fields-label">${escapeHtml(t("keysFieldsLabel"))}</span>${k.fields.map(field).join("")}</span>` : "")
    + `<span class="key-what${k.what && !k.withheld ? "" : " is-empty"}">${escapeHtml(what)}</span>`
    + used
    + (flags.length ? `<span class="key-flags">${flags.map((f) => `<span class="key-flag">${escapeHtml(f)}</span>`).join("")}</span>` : "")
    + `</button>`
    + (open ? `<div class="key-more">${how}</div>` : "")
    + `</li>`;
}

/** Draws the page from the last answer, through the filter. */
function drawKeys() {
  const answer = page.answer;
  const empty = $("#keys-empty");
  const missing = $("#keys-missing");
  const search = $input("#keys-search");
  const all = answer?.ok ? answer.keys : [];
  // Nothing to list: the list could not be read, or the brain knows no key yet.
  const nothing = !answer?.ok ? notice(t("keysUnreadable"), t("keysSyncSay"), "warn") : !all.length ? notice(t("keysEmpty"), t("keysSyncSay")) : "";
  empty.hidden = !nothing;
  empty.innerHTML = nothing;
  search.hidden = !all.length;
  $("#keys-summary").textContent = answer?.ok && all.length ? t("keysSummary", answer.count, answer.synced ? shortDate(answer.synced) : "", answer.undescribed.length, answer.missing.length) : "";
  // The keys still in the vault first, then those it no longer holds; each group by name.
  const words = plain(page.filter).split(/\s+/).filter(Boolean);
  const shown = all.filter((k) => words.every((w) => searchOf(k).includes(w))).sort((a, b) => Number(a.gone) - Number(b.gone) || a.name.localeCompare(b.name));
  $("#keys-list").innerHTML = all.length && !shown.length ? `<li class="key-nothing">${escapeHtml(t("keysNoMatch"))}</li>` : shown.map(keyLine).join("");
  // The keys a skill asks for that the vault does not hold.
  const asked = answer?.ok ? answer.missing : [];
  missing.hidden = !asked.length;
  missing.innerHTML = asked.length
    ? `<h3>${escapeHtml(t("keysMissingTitle"))}</h3><p class="meta">${escapeHtml(t("keysMissingIntro"))}</p><ul class="keys-missing-list">${asked.map((m) => `<li><span class="key-name">${escapeHtml(m.name)}</span><small>${escapeHtml(t("keysAskedBy", m.askedBy.join(", ")))}</small></li>`).join("")}</ul>`
    : "";
}

/** Wires the keys page: its button, its filter, its list. */
export function setUpKeys() {
  $("#open-keys").addEventListener("click", () => openKeys());
  readAhead();
  $("#keys-close").addEventListener("click", closeKeys);
  $input("#keys-search").addEventListener("input", (ev) => { page.filter = /** @type {HTMLInputElement} */ (ev.target).value; drawKeys(); });
  $("#keys-list").addEventListener("click", (ev) => {
    const head = closest(ev, "button.key-head");
    const name = head?.dataset.key;
    if (!name) return;
    if (page.open.has(name)) page.open.delete(name); else page.open.add(name);
    drawKeys();
    // The focus stays on the key that was pressed, drawn again.
    /** @type {HTMLElement | null} */ (document.querySelector(`#keys-list button.key-head[data-key="${CSS.escape(name)}"]`))?.focus();
  });
}
