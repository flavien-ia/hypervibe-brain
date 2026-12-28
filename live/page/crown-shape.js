// crown-shape.js: the shape of the crown of the harnesses, kept from one
// visit to the next (2026-12-28), so that what is drawn while the crown is
// read has the shape of the crown to come (executive.js, glowSkeleton).
//
// Only angles and counts are kept: no name of a skill nor of a harness.

/** The arcs of a crown: where each starts and ends, in radians, and how many skills it holds. @typedef {[number, number, number][]} Shape */

/** More arcs than anyone has, more skills than an arc can hold: what is beyond is not a shape this page wrote. */
const MOST_ARCS = 200;
const MOST_SKILLS = 2000;

/** A crown, as it is kept. @param {{ a0: number, a1: number, n: number }[]} arcs */
export const shapeOf = (arcs) => (arcs.length ? JSON.stringify(arcs.map((a) => [Math.round(a.a0 * 1000) / 1000, Math.round(a.a1 * 1000) / 1000, a.n])) : "");

/**
 * The shape kept, or null when there is none, or when it cannot be read.
 * @param {string | null | undefined} text
 * @returns {Shape | null}
 */
export function shapeRead(text) {
  if (!text) return null;
  try {
    const list = JSON.parse(text);
    const good = Array.isArray(list) && list.length > 0 && list.length <= MOST_ARCS && list.every((a) => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite) && a[1] > a[0] && a[1] - a[0] <= Math.PI * 2 && Number.isInteger(a[2]) && a[2] > 0 && a[2] <= MOST_SKILLS);
    return good ? list : null;
  } catch {
    return null;
  }
}
