// removal.js: the person does not want a note in their brain (2026-12-29).
//
// The note leaves the map and its card closes at once; the server follows (the
// plugin's reject.mjs), and what it refuses comes back with a word. A button
// takes the removal back right after. A note the person had validated is asked
// about first: a seed is not, one goes through many of them.

import { rejectNote, undoWrite } from "./api.js";
import { arrange } from "./arrange.js";
import { notesAgain } from "./data.js";
import { showSeedsCount } from "./filters.js";
import { t } from "./i18n.js";
import { staleIndex } from "./index-page.js";
import { confirmDialog, toast } from "./modal.js";
import { paint } from "./paint-live.js";
import { closePanel } from "./panel.js";
import { state } from "./state.js";
import { isSeed, isTrusted } from "./validate.js";

/** Whether a note can be taken out: any but the note of a domain, on which the map stands. @param {string} slug */
export const canRemove = (slug) => !["domain", "domaine"].includes(state.noteById.get(slug)?.type ?? "domain");

/** The map as the notes of now leave it. */
function redraw() {
  notesAgain();
  if (state.layout) { arrange(); paint(); }
  staleIndex();
  showSeedsCount();
}

/** @param {string} slug @param {boolean} gone */
function show(slug, gone) {
  if (gone) state.pendingRemoved.add(slug); else state.pendingRemoved.delete(slug);
  redraw();
}

/**
 * Takes a note out of the brain.
 * @param {string} slug
 * @param {() => void} openNext opens the next seed: what follows when the person goes through their seeds
 */
export async function removeNote(slug, openNext) {
  const n = state.noteById.get(slug);
  if (!n || !canRemove(slug)) return;
  if (isTrusted(n.status) && !(await confirmDialog({ title: t("removeAsk"), text: [n.title, t("removeAskText")], yes: t("removeYes") }))) return;
  const sorting = state.seedFilter && isSeed(n.status);
  show(slug, true);
  if (state.selection === slug) {
    if (sorting && state.notes.some((other) => isSeed(other.status))) openNext(); else closePanel();
  }
  /** @type {import("../contract.d.ts").RejectResponse | null} */
  let answer = null;
  try {
    answer = await rejectNote(slug);
  } catch {
    answer = null;
  }
  if (!answer?.ok) {
    show(slug, false);
    toast(t(!answer || answer.code === "no-answer" ? "removeNoServer" : answer.code === "not-available" ? "removeNotAvailable" : "removeRefused"));
    return;
  }
  const { event } = answer;
  toast(t("noteRemoved", n.title), { label: t("removeUndo"), run: () => putBack(slug, event) });
}

/** Takes the removal back. @param {string} slug @param {string} event the removal's own event */
async function putBack(slug, event) {
  show(slug, false);
  let back = false;
  try {
    back = (await undoWrite(event)).ok;
  } catch {
    back = false;
  }
  if (!back) show(slug, true);
  // (The map may have been read again without the note meanwhile: it comes back with the next one.)
  toast(t(back ? "removeUndone" : "removeUndoFailed"));
}
