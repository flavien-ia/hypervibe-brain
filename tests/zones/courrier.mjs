#!/usr/bin/env node
// courrier.mjs - The checks of the zone "the person's mail, read the same day"
// (scripts/mailbox.mjs, readers/mail.mjs, watch.mjs, 2026-12-27): what is
// looked at and what is left out, one exchange given once and again when it is
// taken up, the text a judge reads, and that nothing of the mailbox is ever
// changed. The mailbox is a small server of this test, on this computer, with
// invented mail; a throwaway brain and a fake home; no AI is called.
//
//   node tests/zones/courrier.mjs [--keep]

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPTS = join(PLUGIN, "scripts");
const BASE = join(tmpdir(), `hvb-zone-courrier-${process.pid}`);
const HOME = join(BASE, "home");
const BRAIN = join(BASE, "brain");
const HB = join(HOME, ".hypervibe-brain");
if (!HOME.startsWith(tmpdir())) process.exit(2);
mkdirSync(HB, { recursive: true });
const env = {
  ...process.env, HVBRAIN_HOME: HOME, HVBRAIN_DIR: "", HVBRAIN_VAULT: "off", HVBRAIN_NO_WINDOW: "1", HVBRAIN_NO_OPEN: "1", HVBRAIN_CLAUDE: "no-claude-for-the-zone", HVBRAIN_WHO: "",
  CLAUDE_CODE_OAUTH_TOKEN: "", CLAUDE_CODE_ENTRYPOINT: "", ANTHROPIC_API_KEY: "", OPENAI_API_KEY: "", EMBEDDINGS_API_KEY: "", GIT_CONFIG_NOSYSTEM: "1",
};

let failures = 0;
let total = 0;
const check = (name, cond, detail = "") => {
  total++;
  if (cond) console.log(`  ok    ${name}`);
  else {
    failures++;
    console.log(`  FAIL  ${name}${detail ? `\n        ${String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 1500)}` : ""}`);
  }
};
const clean = (s) => String(s ?? "").split("\n").filter((l) => !/ExperimentalWarning|trace-warnings/.test(l)).join("\n").trim();
const run = (a, o = {}) => {
  const r = spawnSync(process.execPath, a, { cwd: BASE, env: { ...env, ...o.env }, input: "", encoding: "utf8", windowsHide: true, timeout: 60_000 });
  return { ok: r.status === 0, out: r.status === 0 ? r.stdout : `${r.stdout}${clean(r.stderr)}` };
};
const node = (script, a = [], o = {}) => run([join(SCRIPTS, script), ...a], o);
const url = (...p) => JSON.stringify(pathToFileURL(join(PLUGIN, ...p)).href);
const mod = (code, a = []) => run(["--input-type=module", "-e", code, ...a]);
const readJ = (f, d = null) => {
  try {
    return JSON.parse(readFileSync(f, "utf8"));
  } catch {
    return d;
  }
};
const json = (r) => {
  try {
    return JSON.parse(r.out.slice(r.out.search(/^[[{]/m)));
  } catch {
    return { unread: r.out };
  }
};
const pile = () => readJ(join(HB, "judge", "mail.json"), { items: [] }).items;

// ------------------------------------------------------------ the mailbox
const MAIL = join(BASE, "mail.json");
const LOG = join(BASE, "asked.log");
const SERVER = join(BASE, "server.mjs");
writeFileSync(SERVER, `
import { createServer } from "node:net";
import { appendFileSync, readFileSync } from "node:fs";
const [file, log] = process.argv.slice(2);
const M = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
createServer((s) => {
  s.setEncoding("latin1");
  s.on("error", () => {});
  let buf = "", box = null, plain = null;
  const say = (t) => s.write(t + "\\r\\n", "latin1");
  say("* OK here");
  const store = JSON.parse(readFileSync(file, "utf8"));
  const answer = (line) => {
    if (plain) {
      const [, user, key] = Buffer.from(line, "base64").toString("utf8").split("\\0");
      const tag = plain; plain = null;
      appendFileSync(log, "SIGN IN\\n");
      return say(user === store.user && key === store.key ? tag + " OK in" : tag + " NO [AUTHENTICATIONFAILED] wrong");
    }
    const [, tag, rest] = /^(\\S+) (.*)$/.exec(line) ?? [];
    appendFileSync(log, (/^LOGIN/.test(rest) ? "SIGN IN" : rest) + "\\n");
    if (rest === "CAPABILITY") { say("* CAPABILITY IMAP4rev1 AUTH=PLAIN" + (store.google ? " X-GM-EXT-1" : "")); return say(tag + " OK"); }
    if (rest === "AUTHENTICATE PLAIN") { plain = tag; return say("+ "); }
    if (/^LIST/.test(rest)) { for (const b of store.boxes) say('* LIST (' + b.flags + ') "/" "' + b.name + '"'); return say(tag + " OK"); }
    let m = /^EXAMINE "(.*)"$/.exec(rest);
    if (m) { box = m[1]; return say(tag + " OK [READ-ONLY]"); }
    const list = store.mail.filter((x) => x.box === box || (store.google && box === "All" ));
    m = /^UID SEARCH (.*)$/.exec(rest);
    if (m) {
      const c = m[1];
      let hits = list.filter((x) => !(c.includes("UNDRAFT") && x.draft));
      const since = /SINCE (\\d+)-(\\w+)-(\\d+)/.exec(c);
      if (since) hits = hits.filter((x) => new Date(x.at) >= new Date(+since[3], M.indexOf(since[2]), +since[1]));
      const gm = /X-GM-THRID (\\d+)/.exec(c);
      if (gm) hits = hits.filter((x) => x.thread === gm[1]);
      const h = /HEADER REFERENCES "([^"]*)"/.exec(c);
      if (h) hits = hits.filter((x) => new RegExp("^(message-id|references|in-reply-to):.*" + h[1].replace(/\\\\(.)/g, "$1").replace(/[.*+?^$()|{}\\[\\]\\\\]/g, "\\\\$&"), "im").test(x.raw.split("\\r\\n\\r\\n")[0]));
      say("* SEARCH" + hits.map((x) => " " + x.uid).join("")); return say(tag + " OK");
    }
    m = /^UID FETCH ([\\d,]+) \\((.*)\\)$/.exec(rest);
    if (m) {
      const size = /<0\\.(\\d+)>/.exec(m[2]);
      for (const x of list.filter((x) => m[1].split(",").includes(String(x.uid)))) {
        const raw = Buffer.from(x.raw, x.latin1 ? "latin1" : "utf8").toString("latin1");
        const head = raw.split("\\r\\n\\r\\n")[0] + "\\r\\n\\r\\n";
        const d = new Date(x.at);
        const p = (n) => String(n).padStart(2, "0");
        const day = String(d.getUTCDate()).padStart(2, " ") + "-" + M[d.getUTCMonth()] + "-" + d.getUTCFullYear() + " " + p(d.getUTCHours()) + ":" + p(d.getUTCMinutes()) + ":" + p(d.getUTCSeconds()) + " +0000";
        const body = size ? raw.slice(0, +size[1]) : "";
        say("* " + x.uid + " FETCH (UID " + x.uid + ' INTERNALDATE "' + day + '"' + (store.google ? " X-GM-THRID " + x.thread : "") + " BODY[HEADER.FIELDS (FROM)] {" + head.length + "}\\r\\n" + head + (size ? " BODY[]<0> {" + body.length + "}\\r\\n" + body : "") + ")");
      }
      return say(tag + " OK");
    }
    say(tag + " BAD what");
  };
  s.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\\r\\n")) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 2); answer(l); } });
}).listen(0, "127.0.0.1", function () { console.log(this.address().port); });
`, "utf8");

const ME = "camille@exemple.fr";
let uid = 0;
/** One message. `ago`: hours. */
const mail = ({ from, to = ME, cc, subject = "Atelier", id, refs, ago = 5, box = "INBOX", thread = "1", text = "Bonjour", headers = [], raw, draft = false }) => {
  const at = new Date(Date.now() - ago * 3600_000);
  const head = [`From: ${from}`, `To: ${to}`, ...(cc ? [`Cc: ${cc}`] : []), `Subject: ${subject}`, `Message-ID: <${id}>`, ...(refs ? [`References: ${refs.map((r) => `<${r}>`).join("\r\n ")}`, `In-Reply-To: <${refs.at(-1)}>`] : []), ...headers];
  return { uid: ++uid, box, thread, draft, at: at.toISOString(), raw: `${head.join("\r\n")}\r\n${raw ?? `Content-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n${text}`}` };
};
const b64 = (s) => Buffer.from(s, "utf8").toString("base64");
const answer = ["", "Oui pour 1 h 45, à la place de 2 h.", "", "-- ", "Marc Garnier", "06 00 00 00 00", "", "Le lun. 21 déc. 2026 à 10:00, Camille <camille@exemple.fr> a écrit :", "> Est-ce que 2 h vous va ?"].join("\r\n");
const box = {
  user: ME, key: "abcd efgh é", google: false,
  boxes: [{ name: "INBOX", flags: "\\HasNoChildren" }, { name: "Sent", flags: "\\HasNoChildren \\Sent" }],
  mail: [
    mail({ from: `Camille <${ME}>`, to: "Marc Garnier <marc@acme.fr>", subject: "Atelier de janvier", id: "a1@exemple.fr", ago: 30, box: "Sent", text: "Est-ce que 2 h vous va ?" }),
    mail({ from: "=?utf-8?Q?Marc_Garnier?= <marc@acme.fr>", subject: "=?utf-8?B?" + b64("Re: Atelier de janvier, durée") + "?=", id: "a2@acme.fr", refs: ["a1@exemple.fr"], ago: 5, raw: `Content-Type: multipart/mixed; boundary="xx"\r\n\r\n--xx\r\nContent-Type: multipart/alternative; boundary=yy\r\n\r\n--yy\r\nContent-Type: text/plain; charset="utf-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64(answer)}\r\n--yy\r\nContent-Type: text/html; charset=utf-8\r\n\r\n<p>LA VERSION HABILLEE</p>\r\n--yy--\r\n--xx\r\nContent-Type: application/pdf; name="plan.pdf"\r\nContent-Disposition: attachment; filename="plan.pdf"\r\nContent-Transfer-Encoding: base64\r\n\r\nAAAA\r\n--xx--` }),
    mail({ from: "Lettre <lettre@journal.fr>", subject: "La lettre de la semaine", id: "n1@journal.fr", headers: ["List-Unsubscribe: <https://journal.fr/x>"] }),
    mail({ from: "Boutique <noreply@boutique.fr>", subject: "Votre commande", id: "n2@boutique.fr" }),
    mail({ from: "Léa Martin <lea@autre.fr>", to: "equipe@exemple.fr", cc: ME, subject: "En copie", id: "c1@autre.fr" }),
    mail({ from: "Zoé Petit <zoe@autre.fr>", subject: "Tout juste", id: "z1@autre.fr", ago: 0.1 }),
    mail({ from: "Ali Roux <ali@secret.fr>", subject: "Confidentiel", id: "s1@secret.fr" }),
    mail({ from: "Ancien Ami <ancien.ami@autre.fr>", subject: "Il y a longtemps", id: "o1@autre.fr", ago: 24 * 12 }),
    mail({ from: "Paul Noir <paul@$(touch x)`y`'.fr>", subject: "Piège\r\n suite", id: "$(touch${IFS}x)`y`'\\@autre.fr", raw: "Content-Type: text/html; charset=iso-8859-1\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n<style>p{}</style><p>D=E9j=E0 vu &amp; not=E9 =\r\nici</p><blockquote>ANCIEN</blockquote>" }),
    mail({ from: `Camille <${ME}>`, to: "marc@acme.fr", subject: "Brouillon", id: "d1@exemple.fr", box: "Sent", draft: true }),
  ],
};
const put = () => writeFileSync(MAIL, JSON.stringify(box), "utf8");
put();
writeFileSync(LOG, "", "utf8");
const server = spawn(process.execPath, [SERVER, MAIL, LOG], { stdio: ["ignore", "pipe", "inherit"], windowsHide: true });
const port = await new Promise((done) => server.stdout.once("data", (d) => done(Number(String(d).trim()))));
const connect = (key) => mod(`import { keepAccount } from ${url("scripts", "mailbox.mjs")}; keepAccount({ user: ${JSON.stringify(ME)}, host: "127.0.0.1", port: ${port}, password: process.argv[1] });`, [key]);
/** The reader, as a judge runs it: with the list it was handed. */
const read = (ref, handed = [ref], more = []) => {
  mkdirSync(join(HB, "judge"), { recursive: true });
  writeFileSync(join(HB, "judge", "mail.batch.json"), JSON.stringify({ refs: handed }), "utf8");
  return node("readers/mail.mjs", [ref, ...more], { env: { HVBRAIN_WHO: "ai:mail" } });
};
const step = () => node("sources.mjs", ["run", "mail-watch"]);

try {
  node("init.mjs", ["--dir", BRAIN, "--name", "Camille", "--domains", "work,home", "--lang", "fr", "--no-git"]);
  check("a throwaway brain is made", existsSync(join(BRAIN, "brain.json")));

  console.log("\nIt is connected by the person");
  let r = node("sources.mjs", ["install", "mail"]);
  check("without a mailbox, the source is not installed, and it says what comes first", !r.ok && /mailbox\.mjs window/.test(r.out) && !existsSync(join(BRAIN, "sources", "mail")), r.out);
  r = node("mailbox.mjs", ["window"]);
  check("the window is never opened by a test, and the line to paste by hand is given", json(r).opened === false && /mailbox\.mjs" guide$/.test(json(r).byHand), r.out);
  connect("wrong");
  r = node("mailbox.mjs", ["check"]);
  check("a refused key is said so, and the key is not", !r.ok && json(r).mailboxes?.[0]?.why === "key" && !r.out.includes("wrong"), r.out);
  connect(box.key);
  r = node("mailbox.mjs", ["check"]);
  check("the right one opens the mailbox, and replaces the other", r.ok && json(r).mailboxes?.length === 1, r.out);
  r = node("mailbox.mjs", ["state"]);
  check("the state says which mailbox, never its key", json(r).mailboxes?.[0]?.address === ME && !r.out.includes(box.key), r.out);

  console.log("\nIt is installed, and looks");
  r = node("sources.mjs", ["install", "mail"]);
  const def = readJ(join(BRAIN, "sources", "mail", "source.json"), {});
  check("the pair is installed in French, with its circle, its proof and its reader", json(r).installed?.join() === "mail,mail-watch" && def.tools?.[0]?.name === "Mails" && def.proof === true && def.allowedTools?.some((x) => /readers\/mail\.mjs/.test(x)) && /^# mail/.test(readFileSync(join(BRAIN, "sources", "mail", "instructions.md"), "utf8")), [r.out, def]);
  check("both parts are approved: nothing waits for the person", json(node("trust.mjs", ["state"])).count === 0);
  const rules = json(mod(`import { judgeRules } from ${url("scripts", "judge.mjs")}; console.log(JSON.stringify(judgeRules(${JSON.stringify(def.allowedTools)})));`));
  check("every tool of the judge is one the plugin allows", rules.refused?.length === 0, rules);
  let items = pile();
  const titles = () => pile().map((i) => i.title).join(" | ");
  check("an exchange they wrote in is there once, with who and when", items.filter((i) => /Atelier de janvier/.test(i.title)).length === 1 && /avec Marc Garnier/.test(titles()), titles());
  check("left out: a newsletter, a service, a copy, a draft, what is too old, what is not settled", !/lettre|commande|copie|Brouillon|longtemps|Tout juste/i.test(titles()), titles());
  check("what is written to them by name is there", /Confidentiel/.test(titles()) && items.length === 3, titles());
  const odd = items.find((i) => /Piège suite/.test(i.title))?.ref ?? "";
  check("whatever a sender puts in an identifier, the address holds nothing a shell would read", /^mail:\/\/camille@exemple\.fr\/[\w%.-]+#[\w:.-]+$/.test(odd), odd);
  const files = (d) => readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => readFileSync(join(e.parentPath ?? e.path, e.name), "utf8")).join("\n");
  check("no text of a mail is kept, in the brain nor beside it", !/à la place de 2 h|2 h vous va/.test(files(BRAIN) + files(HB)));
  check("the key is nowhere in the brain", !files(BRAIN).includes(box.key));

  console.log("\nWhat the judge reads");
  const ref = items.find((i) => /Atelier/.test(i.title))?.ref ?? "";
  r = read(ref);
  check("the whole exchange, the oldest first, with who wrote", r.ok && /PAGE 1\/1/.test(r.out) && r.out.indexOf("Est-ce que 2 h") < r.out.indexOf("Oui pour 1 h 45") && /From: the person/.test(r.out) && /From: Marc Garnier <marc@acme\.fr>/.test(r.out), r.out);
  check("without the copy of the message before, the signature nor the dressed version; the attachment is named", !/> Est-ce|06 00|HABILLEE|a écrit/.test(r.out) && /Attached \(not opened\): plan\.pdf/.test(r.out), r.out);
  check("the reading leaves its trace, which proves it", /"pages":1/.test(readFileSync(join(HB, "judge", "mail.opened"), "utf8")));
  r = read(odd);
  check("a mail in HTML and in an old encoding is read as text", /Déjà vu & noté ici/.test(r.out) && !/ANCIEN|<p>|p\{\}/.test(r.out), r.out);
  r = read(items.find((i) => /Confidentiel/.test(i.title))?.ref ?? "", [ref]);
  check("a judge cannot open an exchange it was not handed", !r.ok && /not an exchange of your list/.test(r.out), r.out);

  console.log("\nGiven once, and again when it goes on");
  r = step();
  check("the next pass brings nothing back", r.ok && pile().length === 3, [r.out, titles()]);
  mod(`import { setAside } from ${url("scripts", "judge.mjs")}; setAside("mail", [process.argv[1]]);`, [ref]);
  r = step();
  check("what was read does not come back", r.ok && pile().length === 2, [r.out, titles()]);
  box.mail.push(mail({ from: "Marc Garnier <marc@acme.fr>", subject: "Re: Atelier de janvier", id: "a3@acme.fr", refs: ["a1@exemple.fr", "a2@acme.fr"], ago: 1, text: "Finalement le 14 janvier." }));
  put();
  r = step();
  const next = pile().find((i) => /Atelier/.test(i.title))?.ref ?? "";
  check("taken up again, it comes back at its new date", next && next !== ref && next.split("#")[0] === ref.split("#")[0], [r.out, pile()]);
  r = read(next);
  check("and the reader says what was read before", (r.out.match(/ALREADY READ/g) ?? []).length === 2 && /Finalement le 14 janvier/.test(r.out) && r.out.indexOf("ALREADY READ") < r.out.indexOf("Finalement"), r.out);
  box.mail.push(mail({ from: "Marc Garnier <marc@acme.fr>", subject: "Re: Atelier de janvier", id: "a4@acme.fr", refs: ["a1@exemple.fr", "a3@acme.fr"], ago: 0.8, text: "Salle 2." }));
  put();
  step();
  check("a new message takes the place of the one that waits: never twice on the pile", pile().filter((i) => /Atelier/.test(i.title)).length === 1 && pile().find((i) => /Atelier/.test(i.title)).ref !== next, titles());

  console.log("\nWhat it must never read");
  r = node("sources.mjs", ["exclude", "mail", "add", "*@secret.fr"]);
  box.mail.push(mail({ from: "Ali Roux <ali@secret.fr>", to: `${ME}, Bea Vert <bea@autre.fr>`, subject: "Autre secret", id: "s2@secret.fr" }));
  put();
  r = step();
  check("an address left out: neither what waits nor what comes", !/onfidentiel|secret/.test(titles()), [r.out, titles()]);

  console.log("\nA mailbox of Google, with everything in one box");
  uid = 100;
  Object.assign(box, { google: true, boxes: [{ name: "All", flags: "\\All" }, { name: "Sent", flags: "\\Sent" }], mail: [
    mail({ from: "Ines Blanc <ines@autre.fr>", subject: "Devis", id: "g1@autre.fr", thread: "77", text: "Le chantier commence en mars.", box: "All" }),
    mail({ from: "camille.pro@exemple.fr", to: "ines@autre.fr", subject: "Re: Devis", id: "g2@exemple.fr", thread: "77", ago: 3, box: "Sent", text: "Entendu." }),
  ] });
  put();
  r = step();
  const google = pile().find((i) => /Devis/.test(i.title))?.ref ?? "";
  check("its own threads are followed", /\/gm-77#/.test(google), [r.out, titles()]);
  r = read(google);
  check("a second address of theirs is recognised by what they sent from it", (r.out.match(/From: the person/g) ?? []).length === 1 && /Message 2\/2/.test(r.out) && /mars/.test(r.out), r.out);

  console.log("\nWhen it does not answer");
  box.key = "changed";
  put();
  r = step();
  check("a key taken back is a source in error, which says why, and the pile stays", /refused this address or this key/.test(r.out) && pile().length > 0, r.out);
  check("the lock keeps the mailbox's key from the AI", /Refused/.test(json(mod(`import { keyRefusal } from ${url("scripts", "lock-paths.mjs")}; console.log(JSON.stringify([keyRefusal({ tool_name: "Bash", tool_input: { command: "cat ~/.hypervibe-brain/mailbox.json" } }), keyRefusal({ tool_name: "Bash", tool_input: { command: "cat src/mailbox.json" } })]));`))?.[0] ?? ""));
  r = mod(`import { keyRefusal } from ${url("scripts", "lock-paths.mjs")}; console.log(JSON.stringify([keyRefusal({ tool_name: "Bash", tool_input: { command: "cat src/mailbox.json" }, cwd: process.cwd() })]));`);
  check("and leaves a file of that name in a project alone", json(r)[0] === null, r.out);

  const asked = [...new Set(readFileSync(LOG, "utf8").split("\n").filter(Boolean).map((l) => l.split(" ")[0] + (/^UID/.test(l) ? ` ${l.split(" ")[1]}` : "")))].sort().join(", ");
  check("nothing was ever asked of the mailbox but to read", asked === "AUTHENTICATE, CAPABILITY, EXAMINE, LIST, SIGN, UID FETCH, UID SEARCH" && !/BODY\[/.test(readFileSync(LOG, "utf8").replaceAll("BODY.PEEK[", "")), asked);
  r = node("mailbox.mjs", ["forget", ME]);
  check("it is removed from this computer when the person says so", json(r).removed === true && !existsSync(join(HB, "mailbox.json")), r.out);
} finally {
  server.kill();
  if (!process.argv.includes("--keep")) rmSync(BASE, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

console.log(`\n${total - failures} ok, ${failures} FAIL (of ${total})\n`);
process.exit(failures ? 1 : 0);
