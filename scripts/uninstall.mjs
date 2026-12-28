#!/usr/bin/env node
// uninstall.mjs - Takes away what the plugin laid on this computer outside its
// own folder, before the person removes the plugin itself (2026-12-22).
//
//   node scripts/uninstall.mjs state     what is laid here, what goes, what stays (reads only)
//   node scripts/uninstall.mjs window [--give <parts>]   opens a terminal of the person's on `go`
//   node scripts/uninstall.mjs go [--give <parts>]       (in the person's own terminal) takes it away, after a word they type
//   node scripts/uninstall.mjs back      the person keeps the plugin after all, or installed it again:
//                                        the rules and the access come back (/brain:start-brain does it by itself)
//
// WHY. A plugin removed from the app leaves behind what it laid elsewhere: a
// scheduled task that finds no plugin every evening, a program that starts
// with the session, rules in the global CLAUDE.md for tools that are gone, and
// Claude Code's own memory still turned off, with nothing in its place.
//
// WHAT IT NEVER TOUCHES. The brain: its folder, its notes, its history, its
// copy on GitHub. The key vault: other harnesses use it.
//
// WHAT IT GIVES BACK (`--give memory,skills,scripts,instructions,guards`, or
// `--give all`; give-back.mjs). What the brain had taken in from the person's
// AI becomes the AI's own again, copied from the brain, which keeps it all.
// What is not given back goes on working all the same, read from the brain's
// folder through links, an import line, and a small program of its own beside
// the settings (hook-guard.mjs, copied): that folder must then stay in place.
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
import { PARTS, giveBack, giveable, stillGiven, takeBack } from "./give-back.mjs";
import { brainLang, osLang } from "./i18n.mjs";
import { readBrainJson } from "./uninstall-facts.mjs";
import { forgetToken } from "./judge-token.mjs";
import { forgetAccount, mailboxes } from "./mailbox.mjs";
import { host, memoryOf } from "./hosts.mjs";
import { backupCopy, eraseBackup, lock, onlyInBackup, settingsBefore } from "./memory.mjs";
import { removeRulesBlock, rulesBlockThere, writeRulesBlock } from "./rules-block.mjs";
import { NOT_THE_PERSON, WORD_NOT_TYPED, keyboardWord, openTerminal, personAsks } from "./trust.mjs";

const fwd = (p) => String(p).replaceAll("\\", "/");
const script = (name) => join(PLUGIN_ROOT, "scripts", name);
const me = (give = []) => `node "${fwd(script("uninstall.mjs"))}" go${give.length ? ` --give ${give.join(",")}` : ""}`;
/** The parts named after --give; null for a word that is none of them. @param {string[]} args @returns {string[] | null} */
function partsOf(args) {
  const i = args.indexOf("--give");
  if (i < 0) return [];
  const words = String(args[i + 1] ?? "").split(",").map((w) => w.trim()).filter(Boolean);
  if (words.includes("all")) return [...PARTS];
  return words.length && words.every((w) => PARTS.includes(w)) ? words : null;
}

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

/** What the person chose for the updates (auto-update.mjs): on, off, silent, or ask when they were not asked. */
const updatesChoice = () => run("auto-update.mjs", ["state"]).choice ?? "ask";

/** The text of the weekly review's task: Claude keeps this file on the disk when the task itself is deleted. @param {any} review */
function reviewTaskFile(review) {
  const id = String(review?.id ?? "");
  const at = [...(/^[\w-]+$/.test(id) ? [id] : []), "brain-weekly-review"].map((n) => join(HOME, ".claude", "scheduled-tasks", n, "SKILL.md")).find((f) => existsSync(f));
  return at ? fwd(at) : null;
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
      memoryLock: memoryOf(c).lock === true || memoryOf(c).autoMemoryOwed === true || Boolean(host().id !== "claude" && memoryOf(c).before),
      updatesLook: updatesChoice() !== "silent",
      backgroundReadersAccess: existsSync(join(HOME, ".hypervibe-brain", "judge-token.json")),
      mailboxKey: mailboxes().length > 0,
    },
    // (What can become the AI's own again: the person chooses, --give.)
    canGiveBack: giveable(),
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
      // (All the AI remembered on the day it moved, the projects left out of the brain included.)
      memoryBackup: backupCopy(),
      coldCopy: b.coldCopy,
      settingsBefore: settingsBefore(),
      reviewTaskFile: reviewTaskFile(routines.review),
    },
  };
}

/**
 * Takes away everything of `goes`, and gives back what is asked. Each step is tried whatever became of the one before; run again, it finishes.
 * @param {string[]} [give] the parts given back (give-back.mjs, PARTS)
 */
export function takeAway(give = []) {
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
  setUserConfig({ left: { at: new Date().toISOString(), access: before.goes.folderOfWork || kept.access === true, memoryLock: before.goes.memoryLock || kept.memoryLock === true, updates: before.goes.updatesLook ? updatesChoice() : kept.updates } });
  // (The scheduler is asked in every case: a task may be there with nothing in the settings.)
  step("backgroundProgram", true, () => run("routines.mjs", ["hub", "off"]));
  step("eveningSave", true, () => run("routines.mjs", ["disarm"]));
  step("liveView", true, () => run("live.mjs", ["off"]));
  /** @type {ReturnType<typeof giveBack> | null} */
  let gave = null;
  step("givenBack", give.length > 0, () => {
    gave = giveBack(give);
  });
  step("memoryLock", before.goes.memoryLock, () => lock(false));
  step("folderOfWork", before.goes.folderOfWork, () => dropAccess());
  step("backgroundReadersAccess", before.goes.backgroundReadersAccess, () => forgetToken());
  step("mailboxKey", before.goes.mailboxKey, () => mailboxes().forEach((m) => forgetAccount(m.address)));
  step("rulesInClaudeMd", rulesBlockThere(), () => removeRulesBlock());
  // (Until the person removes the plugin, no conversation tells them that a version is out.)
  step("updatesLook", before.goes.updatesLook, () => run("auto-update.mjs", ["set", "silent"]));
  return { ok: problems.length === 0, done, ...(gave ? { givenBack: gave } : {}), ...(problems.length ? { problems } : {}), stays: before.stays, withThePerson: before.withThePerson };
}

/** The plugin is kept, or back: what the brain's server lays by itself is laid again. The rest is asked by /brain:start-brain. */
export function comeBack() {
  const left = userConfig().left;
  if (!left) {
    // (Something given back could not be taken back the first time: the brain was away, a file was open.)
    if (!stillGiven()) return { ok: true, changed: false };
    const more = takeBack();
    return { ok: true, changed: more.changed, back: [], takenBack: more };
  }
  setUserConfig({ left: undefined });
  const back = [];
  if (left.access) {
    setUserConfig({ access: {} });
    if (grantAccess().changed) back.push("folderOfWork");
  }
  if (userConfig().brain && writeRulesBlock().changed) back.push("rulesInClaudeMd");
  if (left.updates && run("auto-update.mjs", ["set", left.updates]).ok) back.push("updatesLook");
  const taken = takeBack();
  return { ok: true, changed: true, back, ...(taken.changed || taken.left ? { takenBack: taken } : {}), ...(left.memoryLock ? { memoryLockWas: true } : {}) };
}

const SAY = {
  en: {
    title: "Uninstalling Hypervibe Brain from this computer",
    intro: ["This stops the evening save, the background program and the live view,", "takes the brain's rules out of your global CLAUDE.md, gives Claude its own memory back,", "and deletes the access of the background readers kept on this computer.", "", "Your brain is not touched: its folder, its notes and its online copy, if it has one, stay as they are."],
    done: "Done here. Go back to the conversation: your AI checks that all is in order.\nThen the last step, in the Claude app: Customize > Plugins, and remove Hypervibe Brain.",
    copy: (ai, n, folder) => [`One thing is left: the copy of all that ${ai} remembered, made before your brain took it in.`, `It holds ${n} file${n > 1 ? "s" : ""}, those of the projects left out of your brain included:`, `  ${folder}`, "", `Everything in it was found again, the same, in the folders of ${ai}. This copy is no longer needed,`, "and erasing it cannot be undone. To keep it, just press Enter."],
    copyErased: "The copy is erased.",
    copyKept: "The copy is kept.",
    copyNeeded: (n, folder) => `The copy of your AI's memory is kept, in ${folder}\n(files not found again as they were, changed or moved since: ${n}).`,
    problems: "Some of it could not be done:",
    giving: "Given back to your AI, copied from your brain: ",
    kept: "Left as it is today:",
    parts: { skills: "your skills", scripts: "your scripts", instructions: "your instructions", guards: "your guards", memory: "its memory" },
    close: "Press Enter to close this window.",
    noTty: "This command is yours to run, in a terminal of your own.",
  },
  fr: {
    title: "Désinstallation d’Hypervibe Brain sur cet ordinateur",
    intro: ["Ceci arrête la sauvegarde du soir, le programme de fond et la vue en direct,", "retire les règles du brain de ton CLAUDE.md global, rend à Claude sa propre mémoire,", "et efface l’accès des lecteurs en fond gardé sur cet ordinateur.", "", "Ton brain n’est pas touché : son dossier, ses fiches et sa copie en ligne, s’il en a une, restent tels quels."],
    done: "C’est fait ici. Reviens dans la conversation : ton IA vérifie que tout est en ordre.\nPuis la dernière étape, dans l’app Claude : Personnalisation > Plugins, et retire Hypervibe Brain.",
    copy: (ai, n, folder) => [`Il reste une chose : la copie de tout ce que ${ai} retenait, faite avant de le ranger dans ton brain.`, `Elle contient ${n} fichier${n > 1 ? "s" : ""}, ceux des projets laissés hors du brain compris :`, `  ${folder}`, "", `Tout ce qu’elle contient a été retrouvé, à l’identique, dans les dossiers de ${ai}. Elle ne sert donc plus,`, "et l’effacer est définitif. Pour la garder, appuie juste sur Entrée."],
    copyErased: "La copie est effacée.",
    copyKept: "La copie est gardée.",
    copyNeeded: (n, folder) => `La copie de la mémoire de ton IA est gardée, dans ${folder}\n(fichiers qui n’ont pas été retrouvés tels quels, modifiés ou déplacés depuis : ${n}).`,
    problems: "Une partie n’a pas pu se faire :",
    giving: "Rendu à ton IA, copié depuis ton brain : ",
    kept: "Laissé comme aujourd’hui :",
    parts: { skills: "tes skills", scripts: "tes scripts", instructions: "tes consignes", guards: "tes garde-fous", memory: "sa mémoire" },
    close: "Appuie sur Entrée pour fermer cette fenêtre.",
    noTty: "Cette commande est à lancer par toi, dans un terminal à toi.",
  },
};

// In another AI than Claude, the window speaks of that one (2026-12-25).
if (host().id !== "claude") {
  const ai = String(host().name);
  SAY.en.intro[1] = `takes the brain's rules out of the instructions of ${ai}, gives it its own memory back,`;
  SAY.en.done = `Done here. Go back to the conversation: your AI checks that all is in order.\nThen the last step: remove the plugin Hypervibe Brain from ${ai}, the way it was installed.`;
  SAY.fr.intro[1] = `retire les règles du brain des consignes de ${ai}, lui rend sa propre mémoire,`;
  SAY.fr.done = `C’est fait ici. Reviens dans la conversation : ton IA vérifie que tout est en ordre.\nPuis la dernière étape : retire le plugin Hypervibe Brain de ${ai}, comme il a été installé.`;
}

/**
 * THE COPY OF THE OLD MEMORY, offered to be erased (2026-12-28): only once the
 * memory was given back, only when nothing is in the copy alone, and on a word
 * typed for this alone. Anything else than the word keeps it.
 * @param {typeof SAY.en} W
 */
async function offerTheCopy(W) {
  const copy = backupCopy();
  if (!copy) return;
  const missing = onlyInBackup();
  if (missing.length) {
    console.log(`\n${W.copyNeeded(missing.length, copy.folder)}`);
    return;
  }
  console.log(`\n${W.copy(String(host().name), copy.files, copy.folder).join("\n")}\n`);
  const r = (await keyboardWord()) ? eraseBackup() : null;
  console.log(`\n${r?.ok ? W.copyErased : W.copyKept}${r && !r.ok ? ` ${r.error}` : ""}`);
}

const isMain = process.argv[1] && process.argv[1].replaceAll("\\", "/").endsWith("/scripts/uninstall.mjs");
if (isMain) {
  const verb = process.argv.slice(2).filter((x, i, all) => x !== "--brain" && all[i - 1] !== "--brain")[0] ?? "state";
  const give = partsOf(process.argv);
  const out = (o) => {
    console.log(JSON.stringify(o, null, 2));
    if (o.ok === false) process.exitCode = 1;
  };
  if (give === null) out({ ok: false, error: `--give takes "all", or some of: ${PARTS.join(", ")} (separated by commas)` });
  else if (verb === "state") out(facts());
  else if (verb === "window") out({ ok: true, ...openTerminal(script("uninstall.mjs"), ["go", ...(give.length ? ["--give", give.join(",")] : [])]), byHand: me(give) });
  else if (verb === "back") out(comeBack());
  else if (verb === "go") {
    const W = SAY[(userConfig().brain ? brainLang(userConfig().brain) : osLang()) === "fr" ? "fr" : "en"];
    if (!personAsks()) {
      console.error(W.noTty);
      out({ ...NOT_THE_PERSON(), error: "uninstalling is the person's own gesture: open a terminal of theirs with `uninstall.mjs window`, or give them this line", byHand: me(give) });
    } else {
      const seen = process.stdin.isTTY && process.stdout.isTTY;
      if (seen) console.log(`\n${W.title}\n\n${W.intro.join("\n")}\n${give.length ? `\n${W.giving}${give.map((p) => W.parts[p]).join(", ")}.\n` : ""}`);
      if (!(await keyboardWord())) out(WORD_NOT_TYPED());
      else {
        const r = takeAway(give);
        if (!seen) out(r);
        else {
          if (r.problems) console.log(`\n${W.problems}\n${r.problems.map((p) => `  - ${p.step}: ${p.why}`).join("\n")}`);
          if (r.givenBack?.left?.length) console.log(`\n${W.kept}\n${r.givenBack.left.map((p) => `  - ${p.what}: ${p.why}`).join("\n")}`);
          if (give.includes("memory") && !(r.problems ?? []).some((p) => p.step === "givenBack" || p.step === "memoryLock")) {
            try {
              await offerTheCopy(W);
            } catch (e) {
              console.log(`\n${W.copyKept} ${String(/** @type {any} */ (e)?.message ?? e)}`);
            }
          }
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
