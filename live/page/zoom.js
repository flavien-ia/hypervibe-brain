// zoom.js: how much the map grows for a turn of the wheel, or for two fingers
// on a trackpad. Pure: the numbers of the event in, a factor out.

/** What is read of a wheel event. @typedef {{ deltaY: number, deltaMode?: number, ctrlKey?: boolean }} Turn */

/**
 * TWO FINGERS THAT SPREAD APART ARE NOT A WHEEL (2026-12-28). A browser tells
 * a pinch on a trackpad as a wheel event with the Ctrl key held, whose numbers
 * are ten times smaller (100 times the logarithm of the fingers' own scale):
 * read as a wheel, the map hardly moved. It now follows the fingers, a little
 * ahead of them. Ctrl with a real wheel comes by the same way, one notch worth
 * 100: held back, or one notch would cross the map.
 * @param {Turn} turn
 */
export function wheelFactor({ deltaY, deltaMode = 0, ctrlKey = false }) {
  // (Some browsers count a wheel in lines or in pages.)
  const by = deltaY * (deltaMode === 1 ? 33 : deltaMode === 2 ? 400 : 1);
  if (ctrlKey) return Math.exp(-Math.min(Math.max(by, -30), 30) * 0.015);
  return Math.exp(-by * 0.0015);
}
