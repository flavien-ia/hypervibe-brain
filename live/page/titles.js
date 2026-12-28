// titles.js: which titles of notes are written on the map, so that they stay
// readable at every zoom (pure computation, painted by paint-background.js).
//
// NO WALL OF TEXT (2026-12-27). From a fixed zoom on, 140 titles were written
// at once, over each other: nothing could be read. The titles now come little
// by little: the notes with the most links first, each one only where it
// touches no other, with a room around it that shrinks as the person comes
// closer. Coming closer always ends up showing the one that is missing.

import { TITLES_FROM, TITLES_MAX } from "./state.js";

/** The magnification from which the titles are as close to each other as they get. */
const TITLES_FULL = 20;
/** The room around a title, in screen pixels: when the titles begin, then at the closest. */
const ROOM = { far: { x: 60, y: 46 }, near: { x: 18, y: 22 } };

/** A title written, or a place already taken: its left, its width, the middle of its line. @typedef {{ x: number, y: number, w: number }} Box */

/** How strongly the titles are written at this magnification: they fade in rather than pop up. @param {number} zoom */
export const titlesStrength = (zoom) => Math.max(0, Math.min(1, (zoom / TITLES_FROM - 1) / 0.25));

/**
 * The notes whose title is written, the most important first.
 * @template T
 * @param {{ note: T, x: number, y: number }[]} candidates where each title would begin, the most important first
 * @param {number} zoom the magnification, 1 when the whole brain is in view
 * @param {Box[]} taken what is already written there
 * @param {(note: T) => number} widthOf the width of a title, in pixels
 * @returns {{ note: T, x: number, y: number }[]}
 */
export function placeTitles(candidates, zoom, taken, widthOf) {
  if (zoom < TITLES_FROM) return [];
  const near = Math.min(1, Math.log(zoom / TITLES_FROM) / Math.log(TITLES_FULL / TITLES_FROM));
  const roomX = ROOM.far.x + (ROOM.near.x - ROOM.far.x) * near;
  const roomY = ROOM.far.y + (ROOM.near.y - ROOM.far.y) * near;
  /** @type {Box[]} */
  const boxes = [];
  const placed = [];
  for (const one of candidates) {
    const { x, y } = one;
    const w = widthOf(one.note);
    // (What is already written there asks for its own line only.)
    if (taken.some((o) => Math.abs(y - o.y) < ROOM.near.y && x < o.x + o.w + ROOM.near.x && o.x < x + w + ROOM.near.x)) continue;
    if (boxes.some((o) => Math.abs(y - o.y) < roomY && x < o.x + o.w + roomX && o.x < x + w + roomX)) continue;
    boxes.push({ x, y, w });
    placed.push(one);
    if (placed.length >= TITLES_MAX) break;
  }
  return placed;
}
