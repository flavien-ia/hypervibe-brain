#!/usr/bin/env node
// uninstall.mjs - Takes away what the plugin laid on this computer outside its
// own folder, before the person removes the plugin itself (2026-12-22).
//
//   node scripts/uninstall.mjs state     what is laid here, what goes, what stays (reads only)
//   node scripts/uninstall.mjs window    opens a terminal of the person's on `go`
//   node scripts/uninstall.mjs go        (in the person's own terminal) takes it away, after a word they type
//   node scripts/uninstall.mjs back      the person keeps the plugin after all, or installed it again:
//                                        the rules and the access come back (/brain:start-brain does it by itself)
//
// WHY. A plugin removed from the app leaves behind what it laid elsewhere: a
// scheduled task that finds no plugin every evening, a program that starts
// with the session, rules in the global CLAUDE.md for tools that are gone, and
// Claude Code's own memory still turned off, with nothing in its place.
//
// WHAT IT NEVER TOUCHES. The brain: its folder, its notes, its history, its
// copy on GitHub. The person's skills, scripts, instructions and guards, which
// live in the brain and go on working without the plugin: the platform reads
// them through links, an import line, and a small program of its own beside
// the settings (hook-guard.mjs, copied), none of which need the plugin.
// The key vault: other harnesses use it.
//
// IT IS THE PERSON'S OWN GESTURE. It lifts the lock of the memory and stops
// what watches the brain: `go` runs in a terminal of theirs, never for the AI
// (lock-paths.mjs, the gestures).
//
// "left" IN THE SETTINGS. The brain's server starts with every conversation
// and puts the rules back: until the plugin is removed, it would undo this.
// While the mark is there it lays nothing. It goes with `back`.

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createInterface } from "node:readline";
import { join } from "node:path";
import { HOME, PLUGIN_ROOT, setUserConfig, userConfig } from "./lib.mjs";
import { accessState, dropAccess, grantAccess } from "./access.mjs";
import { brainLang, osLang } from "./i18n.mjs";
import { readBrainJson } from "./uninstall-facts.mjs";
import { forgetToken } from "./judge-token.mjs";
import { lock } from "./memory.mjs";
import { removeRulesBlock, rulesBlockThere, writeRulesBlock } from "./rules-block.mjs";
import { NOT_THE_PERSON, WORD_NOT_TYPED, keyboardWord, openTerminal, personAsks } from "./trust.mjs";

const fwd = (p) => String(p).replaceAll("\\", "/");
const script = (name) => join(PLUGIN_ROOT, "scripts", name);
const me = () => `node "${fwd(script("uninstall.mjs"))}" go`;

/** Runs a program of the plugin, and reads its JSON answer. */
function run(name, args) {
  const r = spawnSync(process.execPath, [script(name), ...args], { encoding: "utf8", windowsHide: true, timeout: 120_000 });
  const text = String(r.stdout ?? "").trim();
  try {
    return JSON.parse(text);
  } catch {
    const last = text.split("\n").at(-1) ?? "";
    try {
      return JSON.parse(last);
    } catch {
      return { ok: r.status === 0, ...(r.status === 0 ? {} : { error: (String(r.stderr ?? "").trim() || text).split("\n")[0].slice(0, 200) }) };
    }
  }
}

/** What is laid here, what goes and what stays. Reads only. */
export function facts() {
  const c = userConfig();
  const routines = c.routines ?? {};
  const access = accessState();
  const b = readBrainJson(c.brain);
  return {
    ok: true,
    ...(c.left ? { alreadyDone: c.left.at } : {}),
    brain: c.brain ? fwd(c.brain) : null,
    goes: {
      eveningSave: Boolean(routines.save),
      backgroundProgram: Boolean(routines.hub),
      liveView: Boolean(routines.live),
      rulesInClaudeMd: rulesBlockThere(),
      folderOfWork: access.declared === true,
      memoryLock: c.memory?.lock === true || c.memory?.autoMemoryOwed === true,
      backgroundReadersAccess: existsSync(join(HOME, ".hypervibe-brain", "judge-token.json")),
    },
    // (Tasks of Claude and online services: taken away by the skill, with the person.)
    withThePerson: {
      weeklyReview: routines.review ?? null,
      cloudCopy: b.cloud,
    },
    stays: {
      brainFolder: c.brain ? fwd(c.brain) : null,
      onlineCopy: b.remote,
      skills: b.skills,
      guards: b.guards,
      scripts: b.scripts,
      instructions: b.instructions,
      settingsFolder: fwd(join(HOME, ".hypervibe-brain")),
    },
  };
}

/** Takes away everything of `goes`. Each step is tried whatever became of the one before; run again, it finishes. */
export function takeAway() {
  const before = facts();
  const done = [];
  const problems = [];
  const step = (name, wanted, fn) => {
    if (!wanted) return;
    try {
      const r = fn() ?? {};
      if (r.ok === false) problems.push({ step: name, why: String(r.error ?? "it did not answer").slice(0, 300) });
      else done.push(name);
    } catch (e) {
      problems.push({ step: name, why: String(e?.message ?? e).slice(0, 300) });
    }
  };
  const kept = userConfig().left ?? {};
  // The mark first: a conversation that opens meanwhile must not put anything back.
  setUserConfig({ left: { at: new Date().toISOString(), access: before.goes.folderOfWork || kept.access === true, memoryLock: before.goes.memoryLock || kept.memoryLock === true } });
  // (The scheduler is asked in every case: a task may be there with nothing in the settings.)
  step("backgroundProgram", true, () => run("routines.mjs", ["hub", "off"]));
  step("eveningSave", true, () => run("routines.mjs", ["disarm"]));
  step("liveView", true, () => run("live.mjs", ["off"]));
  step("memoryLock", before.goes.memoryLock, () => lock(false));
  step("folderOfWork", before.goes.folderOfWork, () => dropAccess());
  step("backgroundReadersAccess", before.goes.backgroundReadersAccess, () => forgetToken());
  step("rulesInClaudeMd", rulesBlockThere(), () => removeRulesBlock());
  return { ok: problems.length === 0, done, ...(problems.length ? { problems } : {}), stays: before.stays, withThePerson: before.withThePerson };
}

/** The plugin is kept, or back: what the brain's server lays by itself is laid again. The rest is asked by /brain:start-brain. */
export function comeBack() {
  const left = userConfig().left;
  if (!left) return { ok: true, changed: false };
  setUserConfig({ left: undefined });
  const back = [];
  if (left.access) {
    setUserConfig({ access: {} });
    if (grantAccess().changed) back.push("folderOfWork");
  }
  if (userConfig().brain && writeRulesBlock().changed) back.push("rulesInClaudeMd");
  return { ok: true, changed: true, back, ...(left.memoryLock ? { memoryLockWas: true } : {}) };
}

const SAY = {
  en: {
    title: "Uninstalling Hypervibe Brain from this computer",
    intro: ["This stops the evening save, the background program and the live view,", "takes the brain's rules out of your global CLAUDE.md, gives Claude its own memory back,", "and deletes the access of the background readers kept on this computer.", "", "Your brain is not touched: its folder, its notes and its online copy stay as they are."],
    done: "Done. Last step, in the Claude app: Customize > Plugins, then remove Hypervibe Brain.",
    problems: "Some of it could not be done:",
    close: "Press Enter to close this window.",
    noTty: "This command is yours to run, in a terminal of your own.",
  },
  fr: {
    title: "Désinstallation d’Hypervibe Brain sur cet ordinateur",
    intro: ["Ceci arrête la sauvegarde du soir, le programme de fond et la vue en direct,", "retire les règles du brain de ton CLAUDE.md global, rend à Claude sa propre mémoire,", "et efface l’accès des lecteurs en fond gardé sur cet ordinateur.", "", "Ton brain n’est pas touché : son dossier, ses fiches et sa copie en ligne restent tels quels."],
    done: "C’est fait. Dernière étape, dans l’app Claude : Personnalisation > Plugins, puis retire Hypervibe Brain.",
    problems: "Une partie n’a pas pu se faire :",
    close: "Appuie sur Entrée pour fermer cette fenêtre.",
    noTty: "Cette commande est à lancer par toi, dans un terminal à toi.",
  },
};

const isMain = process.argv[1] && process.argv[1].replaceAll("\\", "/").endsWith("/scripts/uninstall.mjs");
if (isMain) {
  const verb = process.argv.slice(2).filter((x, i, all) => x !== "--brain" && all[i - 1] !== "--brain")[0] ?? "state";
  const out = (o) => {
    console.log(JSON.stringify(o, null, 2));
    if (o.ok === false) process.exitCode = 1;
  };
  if (verb === "state") out(facts());
  else if (verb === "window") out({ ok: true, ...openTerminal(script("uninstall.mjs"), ["go"]), byHand: me() });
  else if (verb === "back") out(comeBack());
  else if (verb === "go") {
    const W = SAY[(userConfig().brain ? brainLang(userConfig().brain) : osLang()) === "fr" ? "fr" : "en"];
    if (!personAsks()) {
      console.error(W.noTty);
      out({ ...NOT_THE_PERSON(), error: "uninstalling is the person's own gesture: open a terminal of theirs with `uninstall.mjs window`, or give them this line", byHand: me() });
    } else {
      const seen = process.stdin.isTTY && process.stdout.isTTY;
      if (seen) console.log(`\n${W.title}\n\n${W.intro.join("\n")}\n`);
      if (!(await keyboardWord())) out(WORD_NOT_TYPED());
      else {
        const r = takeAway();
        if (!seen) out(r);
        else {
          if (r.problems) console.log(`\n${W.problems}\n${r.problems.map((p) => `  - ${p.step}: ${p.why}`).join("\n")}`);
          console.log(`\n${W.done}\n`);
          if (r.problems) process.exitCode = 1;
        }
      }
      if (seen) {
        // (The window closes with the program: what it said stays until it is read.)
        const rl = createInterface({ input: process.stdin, output: process.stdout });
        await new Promise((resolve) => rl.question(W.close, resolve));
        rl.close();
      }
    }
  } else {
    console.log("usage: uninstall.mjs state | window | go | back (see the top of scripts/uninstall.mjs)");
    process.exitCode = 2;
  }
}
