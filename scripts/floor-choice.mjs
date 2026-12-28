// floor-choice.mjs - What the person answered about the executive floor.
//
// The floor is their choice (start.mjs, part 5): all of their skills in the
// brain, or none. The evening save follows it (executive.mjs skillsAgreed),
// and so does the live view: until 2026-12-27 the crown of the harnesses was
// drawn as soon as the view opened, in the second part of the start, before
// anyone had asked whether they wanted it. This module imports nothing of the
// plugin, so that the view's server reads the same rule as the scripts.

import { readdirSync } from "node:fs";
import { join } from "node:path";

/** Whether the floor of a brain holds skills, scripts or guards of the person. @param {string} brain */
export const floorHolds = (brain) =>
  ["skills", "scripts", "guards"].some((dir) => {
    try {
      return readdirSync(join(brain, "executive", dir)).some((n) => !n.startsWith("."));
    } catch {
      return false;
    }
  });

/**
 * Whether the floor is there to be shown: they said yes, or it already holds
 * something of theirs. Not before their answer, nor after a no.
 * @param {string} brain
 * @param {Record<string, any>} settings the plugin's settings on this computer
 */
export const floorShown = (brain, settings) => settings?.start?.steps?.executive?.state === "done" || floorHolds(brain);
