// week.js: the week the letter links to (week.html#<day>).
//
// THE WEEK (2026-12-13). The letter asks for what needs an answer and gives
// the rest in three figures; the lists are here, a tab each: the new seeds,
// what the machine wrote, the promotions and the collisions. The numbers are
// those the person answers with in a conversation ("undo 3"). A click on a
// note unfolds its text, and a write can be taken back from its line.
// The day is after the "#": it is never sent, and it survives the detour of a
// page opened from a mail (again.js).

import { attempt, getNote, getWeek, openStream, undoWrite } from "./api.js";
import { $, $all, closest } from "./dom.js";
import { escapeHtml, formatDate, wordUndone } from "./format.js";
import { startLanguage, t } from "./i18n.js";
import { startIcons } from "./icones-hypervibe.js";
import { renderBody } from "./markdown.js";
import { confirmDialog } from "./modal.js";
import { closeTooltip } from "./tooltip.js";

/** @typedef {import("../contract.d.ts").Week} Week */
/** @typedef {"seeds" | "writes" | "promotions"} Tab */

/** @type {Week | null} */
let week = null;
/** @type {Tab} */
let tab = "seeds";
/** @type {Set<string>} the writes being taken back: shown as undone at once */
const pending = new Set();
/** @type {Map<string, string>} the id of a write that was not taken back -> why, worded */
const refusals = new Map();

/** @param {string} note @param {string} label */
const noteButton = (note, label) => `<button type="button" class="see-change" data-note="${escapeHtml(note)}" aria-expanded="false">${escapeHtml(label)}</button>`;
/** @param {number} n @param {string} html @param {string} detail @param {string} [more] @param {string} [id] */
const row = (n, html, detail, more = "", id = "") => `<li${id ? ` data-id="${escapeHtml(id)}"` : ""}><div class="line"><span class="n">${n}</span><div class="what">${html}${detail ? `<div class="detail">${detail}</div>` : ""}</div>${more}</div></li>`;

/** @param {Week["writes"][number]} w */
function writeRow(w) {
  const state = pending.has(w.id) ? `<span class="detail">${escapeHtml(t("undone"))}</span>`
    : w.undone ? `<span class="detail">${escapeHtml(wordUndone(w.undone))}</span>`
    : w.undoable ? `<button type="button" class="undo" data-id="${escapeHtml(w.id)}">${escapeHtml(t("undo"))}</button>` : "";
  const why = refusals.get(w.id);
  const detail = [escapeHtml(w.what === "fact" ? t("weekFact") : t("weekCreated")), w.from ? escapeHtml(t("weekFrom", w.from)) : ""].filter(Boolean).join(" · ");
  return row(w.n, noteButton(w.note, w.note) + (w.text ? `<div>${escapeHtml(w.text)}</div>` : "") + (why ? `<p class="refusal" role="status">${escapeHtml(why)}</p>` : ""), detail, state, w.id);
}

/** @returns {[Tab, string, number][]} */
const tabs = () => (week ? [["seeds", t("weekSeeds"), week.seeds.length], ["writes", t("weekWrites"), week.writes.length], ["promotions", t("weekPromotions"), week.promotions.length + week.extras.length]] : []);

function renderTabs() {
  $("#tabs").hidden = !week;
  $("#tabs").innerHTML = tabs().map(([id, label, n]) => `<button type="button" role="tab" id="tab-${id}" data-tab="${id}" aria-controls="list" aria-selected="${id === tab}" tabindex="${id === tab ? 0 : -1}"${id === tab ? ' class="active"' : ""}>${escapeHtml(label)}<span class="count">${n}</span></button>`).join("");
}

function renderList() {
  if (!week) { $("#list").innerHTML = ""; return; }
  $("#list").setAttribute("aria-labelledby", `tab-${tab}`);
  let rows = "";
  let after = "";
  if (tab === "seeds") rows = week.seeds.map((s) => row(s.n, noteButton(s.note, s.title), escapeHtml([t("weekNature", s.nature || s.type), formatDate(`${s.created}T12:00:00`, { day: "numeric", month: "long" })].join(" · ")))).join("");
  else if (tab === "writes") {
    rows = week.writes.map(writeRow).join("");
    after = week.bulk.map((b) => `<div>${escapeHtml(t("weekBulk", b.who, b.zones, b.updated, b.notes))}</div>`).join("");
  } else {
    // What asks for a look first; the numbers stay those of the week.
    rows = week.extras.map((e) => row(e.n, `<strong>${escapeHtml(t(e.kind === "collision" ? "weekCollision" : "weekIdea"))}</strong><div>${escapeHtml(e.text)}</div>`, e.notes.map((n) => noteButton(n, n)).join(" · "))).join("")
      + week.promotions.map((p) => row(p.n, noteButton(p.note, p.title), escapeHtml([p.links?.length ? t("weekLinks", p.links.length) : "", p.reads ? t("weekReads", p.reads) : ""].filter(Boolean).join(" · ")))).join("");
  }
  const hint = { seeds: t("weekSeedsHint"), writes: t("weekWritesHint"), promotions: t("weekPromotionsHint") }[tab];
  $("#list").innerHTML = rows ? `<p class="hint">${escapeHtml(hint)}</p><ol>${rows}</ol>${after ? `<div class="automatic">${after}</div>` : ""}` : `<p class="empty">${escapeHtml(t("weekEmpty"))}</p>${after ? `<div class="automatic">${after}</div>` : ""}`;
}

/** @param {Tab} next @param {boolean} [focus] */
function show(next, focus = false) {
  tab = next;
  renderTabs();
  renderList();
  if (focus) $(`#tab-${tab}`).focus();
}

$("#tabs").addEventListener("click", (ev) => {
  const button = closest(ev, "[data-tab]");
  if (button) show(/** @type {Tab} */ (button.dataset.tab), true);
});
// The arrows go from a tab to the next, as in any list of tabs.
$("#tabs").addEventListener("keydown", (ev) => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[/** @type {KeyboardEvent} */ (ev).key];
  if (!step) return;
  ev.preventDefault();
  const ids = tabs().map(([id]) => id);
  show(ids[(ids.indexOf(tab) + step + ids.length) % ids.length], true);
});

// A click on a note unfolds its text; a second one folds it back.
$("#list").addEventListener("click", async (ev) => {
  const button = closest(ev, ".see-change");
  const item = button?.closest("li");
  if (!button || !item) return;
  const note = button.dataset.note ?? "";
  const open = item.querySelector(`.note[data-note="${CSS.escape(note)}"]`);
  button.setAttribute("aria-expanded", String(!open));
  if (open) { open.remove(); return; }
  const block = document.createElement("div");
  block.className = "note";
  block.dataset.note = note;
  block.textContent = t("loadingShort");
  item.append(block);
  const answer = await attempt(getNote(note));
  if (!answer || "error" in answer) block.textContent = t("weekNoteGone");
  else block.innerHTML = renderBody(String(answer.body ?? ""));
});
// (A link to another note inside an unfolded text unfolds nothing here.)
$("#list").addEventListener("click", (ev) => { if (closest(ev, "a.link")) ev.preventDefault(); });

/** Writes the line of one write again, its unfolded note kept. @param {Week["writes"][number]} w */
function refresh(w) {
  const item = $all("#list li").find((li) => li.dataset.id === w.id);
  if (!item) return;
  const holder = document.createElement("template");
  holder.innerHTML = writeRow(w);
  const fresh = /** @type {HTMLElement} */ (holder.content.firstElementChild);
  fresh.append(...item.querySelectorAll(":scope > .note"));
  item.replaceWith(fresh);
}

// UNDO, as in the history window: said at once, then asked; a refusal brings
// the line back with its reason.
$("#list").addEventListener("click", async (ev) => {
  const button = closest(ev, ".undo");
  const w = week?.writes.find((one) => one.id === button?.dataset.id);
  if (!button || !w || pending.has(w.id)) return;
  closeTooltip();
  if (!(await confirmDialog({ title: t("undoTitle"), text: t("undoText", w.what, w.note), yes: t("undoYes"), no: t("undoKeep") }))) return;
  pending.add(w.id);
  refusals.delete(w.id);
  refresh(w);
  const answer = await attempt(undoWrite(w.id));
  pending.delete(w.id);
  if (answer?.ok) Object.assign(w, { undone: answer.at, undoable: false });
  else if (!w.undone) refusals.set(w.id, !answer ? t("undoNoServer") : t("undoRefusal", answer.code) ?? t("undoRefused"));
  refresh(w);
});

/** Reads the week named after the "#", or the latest. */
async function load() {
  const asked = location.hash.slice(1);
  const answer = await attempt(getWeek(asked));
  week = answer?.week ?? null;
  const days = answer?.days ?? [];
  const worded = (/** @type {string} */ d) => formatDate(`${d}T12:00:00`, { day: "numeric", month: "long", year: "numeric" });
  $("#title").textContent = week ? t("weekOf", worded(week.day)) : t("week");
  document.title = $("#title").textContent ?? "";
  $("#meta").textContent = week ? t("weekMeta") : !answer || days.length ? t("weekUnreadable") : t("weekNone");
  const select = /** @type {HTMLSelectElement} */ ($("#days"));
  select.hidden = days.length < 2;
  select.setAttribute("aria-label", t("weekOther"));
  select.innerHTML = days.map((d) => `<option value="${escapeHtml(d)}"${d === week?.day ? " selected" : ""}>${escapeHtml(worded(d))}</option>`).join("");
  show(tab);
}
$("#days").addEventListener("change", (ev) => { location.hash = /** @type {HTMLSelectElement} */ (ev.target).value; });
addEventListener("hashchange", load);
addEventListener("keydown", (ev) => { if (ev.key === "Escape") closeTooltip(); });

await startLanguage({ fresh: true });
startIcons();
await load();
// A write taken back elsewhere says so here too.
openStream({ undone: ({ id, at }) => {
  const w = week?.writes.find((one) => one.id === id);
  if (!w || w.undone) return;
  Object.assign(w, { undone: at, undoable: false });
  if (!pending.has(id)) refresh(w);
} });
