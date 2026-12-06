// tests/essai-accord.mjs - The accord page tried BY HAND, with the real gesture
// of the computer, on a THROWAWAY brain. Never run by the bench:
//
//   node tests/essai-accord.mjs [--en] [--arrival | --in-service] [--port <n>] [--no-open]
//
// --in-service: everything was allowed before the gesture and nothing changed
// since: turning the gesture on then asks the second gesture at once.
//
// --arrival: the brain of the trial has just arrived on the computer (nothing
// of it was ever allowed here): the accord page then shows its first screen,
// what the brain brings said first, above the list and its one button.
//
// WHY (2026-12-06). The bench plays the authenticator itself: it checks every
// refusal, and cannot check that a real browser, with the real reader of a
// real computer, hands back something the plugin accepts, nor what the page
// looks like. This script builds a small brain in the system's temporary
// files (three programs that share a file, the file changed since their
// approval; a program never approved; a guard never approved), starts a view
// for it on a port of its own, and opens it in the browser. There the banner
// says that things wait; its button opens the accord page, where the gesture
// is turned on, then given.
//
// What it touches: a folder of the system's temporary files, removed when the
// script is stopped (Ctrl+C); a key of presence for "localhost" in the
// computer's own store (Windows Hello, Touch ID), which the person may remove
// afterwards in the computer's settings. Nothing of the person's brain, of
// their settings or of their view: another home (HVBRAIN_HOME), another port.

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPTS = join(PLUGIN, "scripts");
// (--port: another port than the trial's own, for two trials side by side; each has its folder.)
const asked = Number(process.argv[process.argv.indexOf("--port") + 1]);
const PORT = process.argv.includes("--port") && Number.isInteger(asked) && asked > 1024 && asked < 65536 && asked !== 47615 ? asked : 47699;
const BASE = join(tmpdir(), PORT === 47699 ? "hvb-essai-accord" : `hvb-essai-accord-${PORT}`);
const HOME = join(BASE, "home");
const HB = join(HOME, ".hypervibe-brain");
const BRAIN = join(BASE, "brain");
const FR = !process.argv.includes("--en");
const say = (fr, en) => console.log(FR ? fr : en);

// A VIEW OF AN EARLIER TRIAL STILL RUNNING (its window closed without Ctrl+C):
// it holds the port and the files of the folder. It is asked who it is with
// the token of that trial, and stopped only if it says so itself.
try {
  const old = JSON.parse(readFileSync(join(HB, "live-token.json"), "utf8")).token;
  const said = await (await fetch(`http://127.0.0.1:${PORT}/api/ping`, { headers: { "x-brain-token": old }, signal: AbortSignal.timeout(2000) })).text();
  const pid = Number(JSON.parse(said.split("\n")[2] ?? "{}").pid);
  if (said.startsWith("brain-live") && Number.isInteger(pid) && pid > 0) {
    process.kill(pid);
    await new Promise((r) => setTimeout(r, 800));
  }
} catch {
  // no earlier trial answers: nothing to stop
}
for (let tries = 0; ; tries++) {
  try {
    rmSync(BASE, { recursive: true, force: true });
    break;
  } catch (e) {
    if (tries >= 10) {
      console.error(FR ? `Le dossier de l'essai précédent est encore tenu par un programme (${BASE}) : ferme la fenêtre de l'essai précédent, puis relance.` : `The folder of the earlier trial is still held by a program (${BASE}): close the earlier trial's window, then run this again.`);
      process.exit(1);
    }
    await new Promise((r) => setTimeout(r, 500));
  }
}
mkdirSync(HOME, { recursive: true });
const env = {
  ...process.env, HVBRAIN_HOME: HOME, HVBRAIN_DIR: "", HVBRAIN_HOST: "", HVBRAIN_ACCESS: "off", HVBRAIN_VAULT: "off", HVBRAIN_NO_WINDOW: "1", HVBRAIN_NO_OPEN: "1", HVBRAIN_OPEN: "off", HVBRAIN_CLAUDE: "no-claude-for-the-trial", HVBRAIN_WHO: "", HVBRAIN_RULES_BLOCK: "off", HVBRAIN_SUGGEST: "off",
  CLAUDE_CODE_OAUTH_TOKEN: "", OPENAI_API_KEY: "", EMBEDDINGS_API_KEY: "", EMBEDDINGS_BASE_URL: "", BRAIN_LIVE_PORT: String(PORT),
};
const node = (script, a = [], input = "") => spawnSync(process.execPath, [join(SCRIPTS, script), ...a], { cwd: BASE, env: { ...env, HVBRAIN_DIR: existsSync(join(BRAIN, "brain.json")) ? BRAIN : "" }, input, encoding: "utf8", windowsHide: true, timeout: 120_000 });
const git = (...a) => spawnSync("git", ["-C", BRAIN, "-c", "user.name=Camille", "-c", "user.email=camille@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...a], { encoding: "utf8", windowsHide: true });

// ---- the brain of the trial
const made = node("init.mjs", ["--dir", BRAIN, "--name", "Camille", "--domains", FR ? "travail,ecriture" : "work,writing", "--lang", FR ? "fr" : "en", "--no-git"]);
if (made.status !== 0) {
  console.error(made.stdout + made.stderr);
  process.exit(1);
}
const source = (name, description, shared) => {
  mkdirSync(join(BRAIN, "sources", name), { recursive: true });
  writeFileSync(join(BRAIN, "sources", name, "source.json"), JSON.stringify({ name, kind: "script", every: "day", description }, null, 2), "utf8");
  writeFileSync(join(BRAIN, "sources", name, "run.mjs"), `${shared ? 'import "../../scripts/vault.mjs";\n' : ""}console.log(${JSON.stringify(name)});\n`, "utf8");
};
mkdirSync(join(BRAIN, "scripts"), { recursive: true });
writeFileSync(join(BRAIN, "scripts", "vault.mjs"), 'export const VAULT = "~/.old/vault.mjs";\nexport const call = (name) => `node ${VAULT} get ${name}`;\n', "utf8");
source(FR ? "courrier" : "mail", FR ? "Lit le courrier du jour et en garde ce qui compte." : "Reads the mail of the day and keeps what matters.", true);
source("agenda", FR ? "Lit les rendez-vous de la semaine." : "Reads the appointments of the week.", true);
source("notes", FR ? "Lit les notes prises dans la journée." : "Reads the notes taken during the day.", true);
// (A program that does not use the shared file: allowed before the gesture and unchanged since, it shows the second gesture that comes at once after "Turn it on".)
source(FR ? "lecture" : "reading", FR ? "Lit les articles mis de côté." : "Reads the saved articles.", false);
git("init", "-q");
git("add", "-A");
git("commit", "-q", "-m", FR ? "Les trois lectures du soir" : "The three evening readings");
// --in-service: everything was allowed before the gesture, and nothing changed since (the author's own
// computer on the evening of 2026-12-06): turning the gesture on then asks the second gesture at once.
const IN_SERVICE = process.argv.includes("--in-service");
if (!process.argv.includes("--arrival")) {
  // Approved in the terminal, before any key: what a computer in service looks like.
  node("trust.mjs", ["guide"], "oui\noui\noui\n");
}
if (!process.argv.includes("--arrival") && !IN_SERVICE) {
  // Then the shared file changes (two lines), a program arrives, and a guard.
  writeFileSync(join(BRAIN, "scripts", "vault.mjs"), 'export const VAULT = "~/.hypervibe/vault/vault.mjs";\nexport const call = (name) => `node ${VAULT} get ${name}`;\n', "utf8");
  git("add", "-A");
  git("commit", "-q", "-m", FR ? "Le coffre a une adresse unique" : "The vault has one address");
}
if (!IN_SERVICE) {
  source(FR ? "meteo" : "weather", FR ? "Note le temps qu'il fait chaque matin." : "Notes the weather every morning.", false);
  mkdirSync(join(BRAIN, "executive", "guards"), { recursive: true });
  writeFileSync(join(BRAIN, "executive", "guards", "send-guard.mjs"), `// ${FR ? "Rien ne part sans la personne : refuse toute commande d'envoi." : "Nothing is sent without the person: refuses any sending command."}\nimport { readFileSync } from "node:fs";\nconst input = JSON.parse(readFileSync(0, "utf8"));\nif (String(input.tool_input?.command ?? "").includes("send")) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: "no" } }));\n`, "utf8");
  writeFileSync(join(BRAIN, "executive", "guards.json"), JSON.stringify({ "send-guard.mjs": { hooks: [{ event: "PreToolUse", matcher: "Bash" }] } }, null, 2), "utf8");
}

// ---- its view, on a port of its own
const server = spawn(process.execPath, [join(PLUGIN, "live", "server.mjs")], { cwd: BASE, env, stdio: ["ignore", "ignore", "inherit"], windowsHide: true });
const stop = () => {
  server.kill();
  setTimeout(() => {
    try {
      rmSync(BASE, { recursive: true, force: true });
    } catch {
      // a file still held: the next trial removes it
    }
    process.exit(0);
  }, 400);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
// (The terminal's window closed: the view of the trial goes with it.)
process.on("SIGHUP", stop);
process.on("exit", () => server.kill());
const ADDRESS = `http://127.0.0.1:${PORT}`;
let token = "";
for (let i = 0; i < 80 && !token; i++) {
  await new Promise((r) => setTimeout(r, 250));
  try {
    if ((await fetch(`${ADDRESS}/api/ping`, { signal: AbortSignal.timeout(2000) })).ok) token = String(JSON.parse(readFileSync(join(HB, "live-token.json"), "utf8")).token ?? "");
  } catch {
    token = "";
  }
}
if (!token) {
  console.error(FR ? "La vue de l'essai n'a pas démarré." : "The trial's view did not start.");
  stop();
} else {
  const code = (await (await fetch(`${ADDRESS}/api/code`, { method: "POST", headers: { "x-brain-token": token } })).json()).code;
  const url = `${ADDRESS}/?code=${code}`;
  const opener = process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
  // (--no-open: the address is only printed, for whoever opens it themselves within two minutes.)
  if (process.argv.includes("--no-open")) console.log(url);
  else spawn(/** @type {string} */ (opener[0]), /** @type {string[]} */ (opener[1]), { detached: true, stdio: "ignore", windowsHide: true }).on("error", () => {}).unref();
  say(
    `\nLa vue de l'essai s'ouvre dans ton navigateur (${ADDRESS}), sur un brain jetable.\n  1. Le bandeau en bas dit que des éléments attendent ton accord : clique sur « Voir et autoriser ».\n  2. Sur la page d'accord, clique sur « Activer » : ton ordinateur demande ton geste.\n  3. Lis ce qui attend, décoche ce que tu veux, puis « Autoriser » : ton geste, une fois.\nRien de ton vrai brain n'est touché. Ctrl+C ici arrête l'essai et efface le brain jetable.\nLa clé créée pour « localhost » reste dans ton ordinateur : tu peux la retirer dans ses réglages (Comptes, Clés d'accès).\n`,
    `\nThe trial's view opens in your browser (${ADDRESS}), on a throwaway brain.\n  1. The banner at the bottom says items wait for your OK: click "See and allow".\n  2. On the accord page, click "Turn it on": your computer asks for your gesture.\n  3. Read what waits, untick what you want, then "Allow": your gesture, once.\nNothing of your real brain is touched. Ctrl+C here stops the trial and removes the throwaway brain.\nThe key made for "localhost" stays in your computer: you may remove it in its settings (Accounts, Passkeys).\n`,
  );
}
