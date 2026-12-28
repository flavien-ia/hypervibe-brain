#!/usr/bin/env node
// hook-memory-left.mjs - When a conversation starts (SessionStart), says what
// the AI remembered of the person and that is no note of their brain yet.
//
// Why (2026-12-25). The memory of the AI moves aside and is locked the day the
// brain is set up, and each of its files is read to become notes: dozens of
// files, that the limit of a plan or a closed window can stop on the way.
// Until the last one is read, what they hold is in no memory: neither the
// AI's, nor the brain's. So each conversation is told where they are, to look
// there meanwhile, and the first one to open takes the reading up by itself:
// the person agreed to it once, they are not asked again, and nothing waits
// for them to think of it.
//
// ONE CONVERSATION AT A TIME takes it up: when a ledger of the memory was
// written in the last half hour, or another conversation was told to go on,
// this one only learns where the files are. A pause the person asked for
// (start.mjs pause) is kept: nothing is taken up before they come back to it.
//
// HYPERMIC, ONCE (2026-12-27, hypermic.mjs). HyperMic installed after the
// brain, or its folder watched as plain documents before the plugin knew it:
// nobody would think of asking for its source. One conversation, one time, is
// told to offer it. Not while the start is going on, which offers it by itself.
//
// It says nothing without a brain, with the lock lifted, for a background
// reader of the brain, and once everything is in. It never fails, never blocks.

import { readFileSync } from "node:fs";
import { host, memoryOf } from "./hosts.mjs";
import { config, setUserConfig, userConfig } from "./lib.mjs";
import { HYPERMIC, hyperMicOffer } from "./hypermic.mjs";
import { claimReading, unread } from "./memory.mjs";
import { brainSettings, hyperMicText, memoryLeftText } from "./reminders.mjs";

/** What to say of HyperMic, or null. Kept as said before it is said: never twice. */
function ofHyperMic(b, settings) {
  // Nobody reads what a run without a person says.
  if (/^sdk/.test(process.env.CLAUDE_CODE_ENTRYPOINT ?? "") || process.env.CLAUDE_CODE_SESSION_ATTENDED === "0") return null;
  const starting = Date.now() - Date.parse(settings.startNow?.doing?.at ?? "") < 86_400_000;
  if (starting || settings.startNow?.paused || settings.offers?.[HYPERMIC]) return null;
  const offer = hyperMicOffer(config());
  if (!offer) return null;
  setUserConfig((c) => ({ offers: { ...(c.offers ?? {}), [HYPERMIC]: { said: new Date().toISOString() } } }));
  return hyperMicText(b, offer);
}

try {
  try {
    readFileSync(0, "utf8");
  } catch {
    // nothing handed over: it does not need it
  }
  const b = /^ai:/.test(process.env.HVBRAIN_WHO ?? "") ? null : brainSettings();
  const settings = b ? userConfig() : null;
  const said = [];
  if (b && settings && memoryOf(settings).lock === true) {
    const u = unread();
    const resume = u.idle && !settings.startNow?.paused;
    if (u.files || (u.fresh && resume)) {
      if (resume) claimReading();
      said.push(memoryLeftText(b, u, { resume, ai: String(host().name) }));
    }
  }
  if (b && settings) {
    try {
      said.push(ofHyperMic(b, settings));
    } catch {
      // (what was to be said of the memory is said all the same)
    }
  }
  const text = said.filter(Boolean).join("\n\n");
  if (text) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: text } }));
} catch {
  // a comfort, never a failure
}
process.exit(0);
