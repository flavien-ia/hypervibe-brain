#!/usr/bin/env node
// mailbox.mjs - The person's mailbox, read by programs, never changed.
//
// WHY (2026-12-27). The mail was read once a week only, through the connectors
// of the person's Claude: a Claude that runs in the background has none of
// them, and waking one every half hour to see whether anything came would use
// their plan for nothing. So a small program looks, with a key of its own and
// no AI (watch.mjs, watchMail), and the judge opens an exchange only when
// there is one to read (readers/mail.mjs). Both come through here.
//
// THE KEY IS AN APP PASSWORD: made by the person in the settings of their
// mailbox, for this use alone, and taken back there whenever they like. It is
// typed in THEIR window (`window` opens it), tried before it is kept, and kept
// as the judges' token is: a file of this computer that their account alone
// reads, never in the brain, never in git, never shown. Not in a vault: a
// vault closes itself, and the reading would stop with it.
//
// READ ONLY. A mailbox is opened with EXAMINE and a message read with
// BODY.PEEK: the server itself then refuses any change, and no message is
// marked as read. No command here sends, moves or deletes anything.
//
// Outlook.com and Microsoft 365 no longer accept such a password: their mail
// stays with the weekly review.
//
//   node scripts/mailbox.mjs state               which mailboxes are connected (never a key)
//   node scripts/mailbox.mjs check               opens each one, and says whether it answers
//   node scripts/mailbox.mjs forget <address>    removes one from this computer
//   node scripts/mailbox.mjs window [--dry]      opens the window where the person connects theirs
//   node scripts/mailbox.mjs guide               what that window runs

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { resolveMx } from "node:dns/promises";
import { connect as plain } from "node:net";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { connect as secure } from "node:tls";
import { askHidden, gestures } from "./ask-hidden.mjs";
import { writePrivate } from "./judge-token.mjs";
import { HOME, PLUGIN_ROOT, userConfig } from "./lib.mjs";
import { brainLang, osLang } from "./i18n.mjs";
import { openTerminal } from "./trust.mjs";

const FILE = join(HOME, ".hypervibe-brain", "mailbox.json");
const WAIT = 40_000;
const LOOPBACK = "127.0.0.1";

/** @typedef {{ user: string, host: string, port: number, password: string, at?: string }} Account */

/** The mailboxes connected on this computer, with their key: for the programs that read them, never to print. @returns {Account[]} */
export function accounts() {
  try {
    const list = JSON.parse(readFileSync(FILE, "utf8")).accounts;
    return Array.isArray(list) ? list.filter((a) => a?.user && a.host && a.password) : [];
  } catch {
    return [];
  }
}
/** The same, without the keys. */
export const mailboxes = () => accounts().map(({ user, host, at }) => ({ address: user, server: host, since: at ?? null }));
const sameAddress = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
/** @param {Account} account */
export function keepAccount(account) {
  writePrivate(FILE, { accounts: [...accounts().filter((a) => !sameAddress(a.user, account.user)), { ...account, at: new Date().toISOString() }] });
}
export function forgetAccount(address) {
  const all = accounts();
  const rest = all.filter((a) => !sameAddress(a.user, address));
  if (rest.length === all.length) return false;
  if (rest.length) writePrivate(FILE, { accounts: rest });
  else if (existsSync(FILE)) rmSync(FILE, { force: true });
  return true;
}

// ------------------------------------------------------------ the server

/** What went wrong, in a word a caller can act on: "key" (refused), "network", "server". */
class MailError extends Error {
  /** @param {string} why @param {string} message */
  constructor(why, message) {
    super(message);
    this.why = why;
  }
}

const quoted = (s) => `"${String(s).replace(/[\r\n]/g, "").replace(/["\\]/g, "\\$&")}"`;

/**
 * A conversation with an IMAP server, one command after the other. Its bytes
 * are kept as they are (latin1): each message says its own encoding.
 */
class Imap {
  constructor(socket) {
    this.socket = socket;
    this.data = "";
    this.n = 0;
    this.dead = null;
    this.wake = null;
    socket.setEncoding("latin1");
    socket.on("data", (d) => ((this.data += d), this.wake?.()));
    const end = (e) => ((this.dead ??= new MailError("network", e?.code ?? e?.message ?? "the server closed the connection")), this.wake?.());
    socket.on("error", end);
    socket.on("close", () => end());
    socket.setTimeout(WAIT, () => (end({ message: "the server did not answer in time" }), socket.destroy()));
  }
  async more() {
    if (this.dead) throw this.dead;
    await new Promise((done) => (this.wake = done));
    this.wake = null;
  }
  /** One answer of the server: its text, where each literal is replaced by its rank, and the literals. */
  async answer() {
    let text = "";
    const literals = [];
    for (;;) {
      let eol;
      while ((eol = this.data.indexOf("\r\n")) < 0) await this.more();
      const line = this.data.slice(0, eol);
      this.data = this.data.slice(eol + 2);
      const m = /\{(\d+)\}$/.exec(line);
      if (!m) return { text: text + line, literals };
      const size = Number(m[1]);
      while (this.data.length < size) await this.more();
      text += `${line.slice(0, m.index)}{${literals.length}}`;
      literals.push(this.data.slice(0, size));
      this.data = this.data.slice(size);
    }
  }
  /** @param {string} line @param {string} [follow] what is sent once the server says "+" */
  async command(line, follow) {
    const tag = `b${++this.n}`;
    this.socket.write(`${tag} ${line}\r\n`, "latin1");
    const said = [];
    for (;;) {
      const a = await this.answer();
      if (a.text.startsWith("+")) {
        this.socket.write(`${follow ?? ""}\r\n`, "latin1");
        follow = "";
      } else if (a.text.startsWith(`${tag} `)) {
        const rest = a.text.slice(tag.length + 1);
        // (Never the line itself: it may hold the key.)
        if (!/^OK\b/i.test(rest)) throw new MailError("server", `${line.split(" ")[0]}: ${rest.slice(0, 200)}`);
        return said;
      } else said.push(a);
    }
  }
}

/**
 * Opens a mailbox: signed in, with the boxes that hold what the person
 * received and sent. @param {Account} account
 */
export async function openMailbox({ user, host, port = 993, password }) {
  // (A mailbox served by this very computer needs no encryption on the way, and has no certificate.)
  const socket = host === LOOPBACK ? plain({ host, port }) : secure({ host, port, servername: host });
  const imap = new Imap(socket);
  const close = () => {
    socket.removeAllListeners("timeout");
    socket.end();
    socket.destroySoon();
  };
  try {
    await imap.answer();
    const said = (await imap.command("CAPABILITY")).map((a) => a.text).join(" ").toUpperCase();
    try {
      if (/AUTH=PLAIN/.test(said)) await imap.command("AUTHENTICATE PLAIN", Buffer.from(`\0${user}\0${password}`, "utf8").toString("base64"));
      else await imap.command(`LOGIN ${quoted(user)} ${quoted(password)}`);
    } catch (e) {
      if (e.why !== "server") throw e;
      throw new MailError("key", "the mailbox refused this address or this key");
    }
    const able = `${said} ${(await imap.command("CAPABILITY")).map((a) => a.text).join(" ").toUpperCase()}`;
    const boxes = (await imap.command('LIST "" "*"')).flatMap(({ text, literals }) => {
      const m = /^\* LIST \(([^)]*)\) (?:"(?:[^"\\]|\\.)*"|NIL) (.+)$/i.exec(text);
      if (!m) return [];
      const lit = /^\{(\d+)\}$/.exec(m[2]);
      const name = lit ? literals[Number(lit[1])] : m[2].replace(/^"(.*)"$/, "$1").replace(/\\(.)/g, "$1");
      return [{ name, flags: m[1].toLowerCase() }];
    });
    const marked = (flag) => boxes.find((b) => b.flags.split(/\s+/).includes(flag))?.name;
    const sent = marked("\\sent") ?? boxes.find((b) => /(^|[./])(sent|[^./]*envoy)[^./]*$/i.test(b.name))?.name ?? null;
    return { imap, close, user, sent, boxes: [...new Set([marked("\\all") ?? "INBOX", ...(sent ? [sent] : [])])], google: /X-GM-EXT-1/.test(able) };
  } catch (e) {
    close();
    throw e;
  }
}

// ------------------------------------------------------------ what a message says

/** Bytes (as latin1 text) read in an encoding, or as well as they can be. */
function decode(bytes, charset) {
  const b = Buffer.from(bytes, "latin1");
  // (Said by the message: taken at its word, a character cut at the end is only one lost. Not said: tried.)
  for (const [c, fatal] of [[charset, false], ["utf-8", true]]) {
    if (!c) continue;
    try {
      return new TextDecoder(c, { fatal }).decode(b);
    } catch {
      // unknown encoding, or not that one
    }
  }
  return new TextDecoder("windows-1252").decode(b);
}
const fromQuoted = (s) => s.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
const fromBase64 = (s) => Buffer.from(s.replace(/[^A-Za-z0-9+/=]/g, ""), "base64").toString("latin1");

/** A header as a person reads it ("=?utf-8?Q?R=C3=A9union?=" is "Réunion"). */
export function readHeader(raw) {
  const joined = String(raw ?? "").replace(/(=\?[^?]+\?[BQ]\?[^?]*\?=)\s+(?==\?[^?]+\?[BQ]\?)/gi, "$1");
  if (!/=\?[^?]+\?[BQ]\?/i.test(joined)) return decode(joined).trim();
  // (Neighbours in one encoding are read together: a character may be cut between two.)
  return joined.replace(/(?:=\?[^?]+\?[BQ]\?[^?]*\?=)+/gi, (run) => {
    let out = "";
    let bytes = "";
    let last = "";
    for (const [, charset, how, text] of run.matchAll(/=\?([^?*]+)[^?]*\?([BQ])\?([^?]*)\?=/gi)) {
      if (last && charset.toLowerCase() !== last) (out += decode(bytes, last)), (bytes = "");
      last = charset.toLowerCase();
      bytes += /b/i.test(how) ? fromBase64(text) : fromQuoted(text.replace(/_/g, " "));
    }
    return out + decode(bytes, last);
  }).trim();
}

/** The headers of a message, by their name in lowercase. @param {string} raw @returns {Record<string, string>} */
export function readHeaders(raw) {
  const out = {};
  for (const line of raw.replace(/\r\n/g, "\n").replace(/\n[ \t]+/g, " ").split("\n")) {
    const m = /^([^\s:]+):\s*(.*)$/.exec(line);
    if (m) out[m[1].toLowerCase()] ??= m[2];
  }
  return out;
}

/** The people of a header: `"Marc Garnier" <marc@acme.fr>, lea@acme.fr`. @returns {{ name: string, address: string }[]} */
export function readPeople(raw) {
  const out = [];
  for (const m of String(raw ?? "").matchAll(/((?:"(?:[^"\\]|\\.)*"|[^",<>;])*)<([^<>\s]+@[^<>\s]+)>|([^\s,;:<>"]+@[^\s,;<>"]+)/g)) {
    out.push({ name: readHeader((m[1] ?? "").trim().replace(/^"(.*)"$/, "$1").replace(/\\(.)/g, "$1")), address: (m[2] ?? m[3]).toLowerCase() });
  }
  return out;
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", eacute: "é", egrave: "è", agrave: "à", ccedil: "ç", ecirc: "ê", ocirc: "ô", rsquo: "’", lsquo: "‘", laquo: "«", raquo: "»", euro: "€", hellip: "…" };
/** The text of a mail written in HTML only. */
export function textOfHtml(html) {
  return html
    .replace(/<div class="?gmail_quote[\s\S]*$/i, "")
    .replace(/<blockquote[\s\S]*<\/blockquote>/gi, "")
    .replace(/<!--[\s\S]*?-->|<(style|script|head|title)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/\s+/g, " ")
    .replace(/<(br|\/p|\/div|\/tr|\/li|\/h\d)\b[^>]*>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "- ")
    .replace(/<[^>]*>/g, "")
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (_, n) => {
      const code = /^x/i.test(n) ? parseInt(n.slice(1), 16) : Number(n);
      return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    })
    .replace(/&([a-z]+);/gi, (all, n) => ENTITIES[n.toLowerCase()] ?? all)
    .split("\n").map((l) => l.trim()).join("\n");
}

/** The text of a message and the names of what is attached to it. @param {string} raw @returns {{ text: string, files: string[] }} */
export function readMessage(raw, depth = 0) {
  // (A part may have no header at all: it begins with its empty line.)
  const at = /^\r?\n|\r?\n\r?\n/.exec(raw);
  const headers = readHeaders(at ? raw.slice(0, at.index) : raw);
  const body = at ? raw.slice(at.index + at[0].length) : "";
  const type = headers["content-type"] ?? "text/plain";
  const kind = type.split(";")[0].trim().toLowerCase();
  const param = (name) => new RegExp(`${name}\\*?=(?:"([^"]*)"|([^;\\s]+))`, "i").exec(`${type};${headers["content-disposition"] ?? ""}`)?.slice(1).find(Boolean);
  const file = param("filename") ?? param("name");
  if (/^attachment/i.test(headers["content-disposition"] ?? "") || (file && !kind.startsWith("multipart/"))) return { text: "", files: [readHeader(file ?? kind)] };
  if (kind.startsWith("multipart/")) {
    const boundary = param("boundary");
    if (!boundary || depth > 8) return { text: "", files: [] };
    const parts = `\n${body.replace(/\r\n/g, "\n")}`.split(`\n--${boundary}`).slice(1).filter((p) => !p.startsWith("--")).map((p) => ({ html: /^[^\n]*\n(?:[^\n]+\n)*?content-type:\s*text\/html/i.test(p), ...readMessage(p.replace(/^[^\n]*\n/, ""), depth + 1) }));
    const files = parts.flatMap((p) => p.files);
    // The same text twice, plain and dressed: the plain one is enough.
    const texts = kind === "multipart/alternative" ? [parts.find((p) => !p.html && p.text.trim()) ?? parts.find((p) => p.text.trim())] : parts;
    return { text: texts.map((p) => p?.text ?? "").filter(Boolean).join("\n\n"), files };
  }
  if (kind === "message/rfc822") return readMessage(body, depth + 1);
  if (!kind.startsWith("text/") || kind === "text/calendar") return { text: "", files: kind.startsWith("text/") ? [] : [kind] };
  const how = (headers["content-transfer-encoding"] ?? "").trim().toLowerCase();
  const text = decode(how === "base64" ? fromBase64(body) : how === "quoted-printable" ? fromQuoted(body) : body, param("charset")).replace(/\r\n/g, "\n");
  return { text: kind === "text/html" ? textOfHtml(text) : text, files: [] };
}

/** What was written in this message: without the messages it answers to, copied under it, nor the signature. */
export function ownWords(text) {
  const lines = String(text).split("\n");
  const quote = lines.findIndex((l, i) =>
    /^\s*-{2,}\s*(original message|message d'origine|message original|forwarded message|message transféré)/i.test(l) ||
    (/^\s*(on|le)\b.{6,200}\b(wrote|a écrit)\s*:\s*$/i.test(`${l} ${/:\s*$/.test(l) ? "" : (lines[i + 1] ?? "")}`.trim()) && lines.slice(i + 1, i + 5).some((x) => x.startsWith(">") || !x.trim())));
  // A mail passed on is its own text: what follows is what was sent.
  const forwarded = quote >= 0 && /forwarded|transféré/i.test(lines[quote]);
  const kept = (quote > 0 && !forwarded ? lines.slice(0, quote) : lines).filter((l) => !/^\s*>/.test(l));
  const sign = kept.findIndex((l) => /^-- ?$/.test(l));
  return (sign > 0 ? kept.slice(0, sign) : kept).join("\n").replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
}

// ------------------------------------------------------------ the exchanges

const HEADERS = "FROM TO CC DATE SUBJECT MESSAGE-ID IN-REPLY-TO REFERENCES LIST-UNSUBSCRIBE LIST-ID PRECEDENCE AUTO-SUBMITTED";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const idsOf = (s) => String(s ?? "").match(/<[^<>\s]+>/g) ?? [];

/**
 * The messages a search finds, in the boxes of a mailbox, the oldest first,
 * each once. @param {Awaited<ReturnType<typeof openMailbox>>} box
 * @param {string} search the criteria, as IMAP writes them
 * @param {{ body?: number, last?: number }} [how] `body`: that many bytes of each message too; `last`: only the most recent ones
 */
export async function messages(box, search, { body = 0, last = 0 } = {}) {
  const found = new Map();
  const mine = new Set([box.user.toLowerCase()]);
  for (const name of box.boxes) {
    await box.imap.command(`EXAMINE ${quoted(name)}`);
    let uids = (await box.imap.command(`UID SEARCH ${search}`)).flatMap((a) => /^\* SEARCH([\d ]*)/i.exec(a.text)?.[1].trim().split(/\s+/).filter(Boolean) ?? []);
    if (last) uids = uids.slice(-last);
    for (let i = 0; i < uids.length; i += 200) {
      const want = `UID INTERNALDATE${box.google ? " X-GM-THRID" : ""} BODY.PEEK[HEADER.FIELDS (${HEADERS})]${body ? ` BODY.PEEK[]<0.${body}>` : ""}`;
      for (const { text, literals } of await box.imap.command(`UID FETCH ${uids.slice(i, i + 200).join(",")} (${want})`)) {
        const day = /INTERNALDATE "([^"]+)"/i.exec(text)?.[1];
        const head = /BODY\[HEADER\.FIELDS[^\]]*\] \{(\d+)\}/i.exec(text);
        if (!day || !head) continue;
        const h = readHeaders(literals[Number(head[1])]);
        const whole = /BODY\[\](?:<0>)? \{(\d+)\}/i.exec(text);
        const from = readPeople(h.from)[0] ?? { name: "", address: "" };
        const id = idsOf(h["message-id"])[0] ?? `${name}-${/UID (\d+)/i.exec(text)?.[1]}`;
        if (name === box.sent && from.address) mine.add(from.address);
        found.set(id, found.get(id) ?? {
          id,
          thread: /X-GM-THRID (\d+)/i.exec(text)?.[1] ?? null,
          root: idsOf(h.references)[0] ?? idsOf(h["in-reply-to"])[0] ?? id,
          // The day it arrived, as the server noted it: the one a message gives itself may be anything.
          at: new Date(day.trim().replace(/^(\d+)-(\w+)-(\d+)/, "$1 $2 $3")),
          from,
          to: readPeople(h.to),
          cc: readPeople(h.cc),
          subject: readHeader(h.subject) || "",
          automatic: Boolean(h["list-unsubscribe"] || h["list-id"] || /bulk|list|junk/i.test(h.precedence ?? "") || (h["auto-submitted"] && !/^no\b/i.test(h["auto-submitted"]))),
          ...(whole ? { raw: literals[Number(whole[1])] } : {}),
        });
      }
    }
  }
  // An answer that names only the message before it belongs with that one's exchange.
  for (const m of found.values()) for (let i = 0; i < 50 && found.has(m.root) && found.get(m.root).root !== m.root; i++) m.root = found.get(m.root).root;
  return { mine, list: [...found.values()].filter((m) => !Number.isNaN(m.at.getTime())).sort((a, b) => a.at.getTime() - b.at.getTime()) };
}

// (Whoever writes a mail chooses its identifier, and the judge puts the address
// in a command: nothing of it is left that a shell would read.)
const plainly = (s) => encodeURIComponent(s).replace(/[!'()*~]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
/** The address of an exchange, the same whatever is added to it. */
export const threadRef = (user, m) => `mail://${plainly(user).replace("%40", "@")}/${m.thread ? `gm-${m.thread}` : plainly(m.root.replace(/[<>]/g, ""))}`;
/** How a day is written in a search. @param {Date} d */
export const imapDay = (d) => `${d.getDate()}-${MONTHS[d.getMonth()]}-${d.getFullYear()}`;

/** The messages of an exchange, from its address. */
export async function readThread(ref, { body, last }) {
  const m = /^mail:\/\/([^/]+)\/([^#]+)/.exec(ref);
  const user = m && decodeURIComponent(m[1]);
  const account = accounts().find((a) => sameAddress(a.user, user));
  if (!m || !account) throw new MailError("account", "this mailbox is not connected on this computer");
  const box = await openMailbox(account);
  try {
    const gm = /^gm-(\d+)$/.exec(m[2]);
    const root = quoted(`<${decodeURIComponent(m[2])}>`);
    return { box, ...(await messages(box, gm && box.google ? `UNDRAFT X-GM-THRID ${gm[1]}` : `UNDRAFT OR HEADER MESSAGE-ID ${root} OR HEADER REFERENCES ${root} HEADER IN-REPLY-TO ${root}`, { body, last })) };
  } finally {
    box.close();
  }
}

// ------------------------------------------------------------ connecting it

/** The server of an address: known by its name, or by who receives its mail. @returns {Promise<{ host?: string, who?: "google" | "icloud" | "yahoo" | "microsoft" }>} */
async function serverOf(address) {
  const domain = address.split("@")[1].toLowerCase();
  const known = [
    [/^(gmail|googlemail)\.com$|\bgoogle(mail)?\.com$/, { host: "imap.gmail.com", who: "google" }],
    [/^(icloud|me|mac)\.com$|\.icloud\.com$/, { host: "imap.mail.me.com", who: "icloud" }],
    [/^(yahoo|ymail|rocketmail)\.[a-z.]+$|\.yahoodns\.net$/, { host: "imap.mail.yahoo.com", who: "yahoo" }],
    [/^(outlook|hotmail|live|msn)\.[a-z.]+$|\.(outlook|office365)\.com$/, { who: "microsoft" }],
    [/^fastmail\.|\.messagingengine\.com$/, { host: "imap.fastmail.com" }],
    [/\.mail\.ovh\.(net|ca)$/, { host: "ssl0.ovh.net" }],
    [/\.gandi\.net$/, { host: "mail.gandi.net" }],
    [/\.hostinger\.com$/, { host: "imap.hostinger.com" }],
    [/\.infomaniak\.(com|ch)$/, { host: "mail.infomaniak.com" }],
  ];
  const find = (name) => known.find(([re]) => re.test(name))?.[1];
  const direct = find(domain);
  if (direct) return direct;
  const mx = await resolveMx(domain).catch(() => []);
  for (const { exchange } of mx) if (find(exchange.toLowerCase())) return find(exchange.toLowerCase());
  return { host: `imap.${domain}` };
}

/** Tries a mailbox: null when it opens, or why it does not. @param {Account} account */
async function trial(account) {
  try {
    (await openMailbox(account)).close();
    return null;
  } catch (e) {
    return e.why ?? "server";
  }
}

const SAY = {
  fr: {
    title: "Connecter votre boîte mail à votre brain",
    intro: [
      "Un petit programme de cet ordinateur regarde votre boîte toutes les 30 minutes, sans IA.",
      "Quand un échange qui vous concerne s'est terminé, un Claude le lit et garde ce qui compte.",
      "Il lit seulement : aucun mail n'est envoyé, déplacé, supprimé ni marqué comme lu.",
      "Il lui faut un « mot de passe d'application », que vous créez pour lui et que vous pouvez retirer quand vous voulez.",
      "Ce mot de passe reste sur cet ordinateur. Ne le collez jamais dans une conversation.",
    ],
    address: "Votre adresse mail : ",
    notAnAddress: "Ce n'est pas une adresse mail.",
    microsoft: ["Outlook et Microsoft 365 n'acceptent plus ce type de mot de passe.", "Vos mails restent lus chaque semaine, par la revue. Rien n'a été enregistré."],
    how: {
      google: [
        "La page de Google s'ouvre dans votre navigateur : https://myaccount.google.com/apppasswords",
        "  1. Vérifiez en haut à droite que c'est bien le compte de cette adresse, puis tapez votre mot de passe Google si la page le demande.",
        "  2. Dans la case « Nom de l'application », écrivez : Brain",
        "  3. Cliquez sur « Créer ». Une petite fenêtre montre 16 lettres, en quatre groupes.",
        "  4. Copiez ces 16 lettres (les espaces ne gênent pas), puis cliquez sur « OK ».",
        "",
        "La page dit que ce réglage n'est pas disponible pour votre compte ? La validation en deux étapes est sans doute éteinte :",
        "  - ouvrez https://myaccount.google.com/signinoptions/twosv, cliquez sur le bouton qui l'active et suivez Google (il envoie un code sur votre téléphone) ;",
        "  - puis revenez à la page des mots de passe d'application.",
        "Pour une adresse d'entreprise ou d'école, c'est l'administrateur qui décide : s'il l'interdit, vos mails restent lus chaque semaine.",
      ],
      icloud: [
        "La page d'Apple s'ouvre dans votre navigateur : https://account.apple.com",
        "  1. Connectez-vous avec votre compte Apple.",
        "  2. Ouvrez « Connexion et sécurité », puis « Mots de passe pour applications ».",
        "  3. Cliquez sur « Générer un mot de passe pour application » (ou sur le +) et donnez-lui le nom : Brain",
        "  4. Copiez le mot de passe affiché : quatre groupes de quatre lettres.",
        "La rubrique n'y est pas ? L'identification à deux facteurs doit être activée sur votre compte Apple.",
      ],
      yahoo: [
        "La page de Yahoo s'ouvre dans votre navigateur : https://login.yahoo.com/account/security",
        "  1. Connectez-vous à Yahoo.",
        "  2. Descendez jusqu'à « Connexions externes », puis cliquez sur « Créer un mot de passe d'application ».",
        "  3. Donnez-lui le nom : Brain, puis cliquez sur « Générer le mot de passe ».",
        "  4. Copiez le mot de passe affiché.",
        "Le bouton n'y est pas ? Yahoo ne le propose pas à tous les comptes : vos mails restent alors lus chaque semaine.",
      ],
      other: [
        "  1. Ouvrez le site de votre boîte mail, puis ses réglages, rubrique « Sécurité » ou « Mot de passe ».",
        "  2. Cherchez « Mot de passe d'application ». S'il y en a, créez-en un du nom de Brain et copiez-le.",
        "  3. S'il n'y en a pas, c'est le mot de passe de la boîte.",
      ],
    },
    stuck: "Une page ne ressemble pas à ce qui est écrit ? Faites-en une capture d'écran (sans le mot de passe) et collez-la dans Claude.",
    paste: `Revenez ici et collez-le (${gestures("fr").paste}), puis Entrée. Des étoiles s'affichent à sa place : c'est le signe qu'il est bien collé.`,
    password: "Mot de passe d'application : ",
    trying: "J'essaie d'ouvrir la boîte...",
    key: "La boîte a refusé cette adresse ou ce mot de passe.",
    network: (host) => `Le serveur ${host} ne répond pas.`,
    server: "Adresse du serveur IMAP de votre boîte (Entrée pour réessayer la même) : ",
    done: "C'est fait : votre boîte est connectée. Vous pouvez fermer cette fenêtre et retourner dans Claude.",
    gaveUp: "Rien n'a été enregistré. Vous pouvez relancer cette fenêtre quand vous voulez.",
    close: "Appuyez sur Entrée pour fermer.",
    noTty: "Cette commande se lance dans une fenêtre de terminal.",
  },
  en: {
    title: "Connect your mailbox to your brain",
    intro: [
      "A small program of this computer looks at your mailbox every 30 minutes, without any AI.",
      "When an exchange that concerns you has settled, a Claude reads it and keeps what matters.",
      "It only reads: no mail is sent, moved, deleted or marked as read.",
      'It needs an "app password", which you create for it and can take back whenever you like.',
      "That password stays on this computer. Never paste it into a conversation.",
    ],
    address: "Your email address: ",
    notAnAddress: "This is not an email address.",
    microsoft: ["Outlook and Microsoft 365 no longer accept this kind of password.", "Your mail is still read every week, by the review. Nothing was kept."],
    how: {
      google: [
        "Google's page opens in your browser: https://myaccount.google.com/apppasswords",
        "  1. Check at the top right that it is the account of this address, then type your Google password if the page asks for it.",
        '  2. In the box "App name", write: Brain',
        '  3. Click "Create". A small window shows 16 letters, in four groups.',
        '  4. Copy these 16 letters (the spaces do not matter), then click "Done".',
        "",
        "The page says this setting is not available for your account? 2-Step Verification is probably off:",
        '  - open https://myaccount.google.com/signinoptions/twosv, click the button that turns it on and follow Google (it sends a code to your phone);',
        "  - then come back to the page of the app passwords.",
        "For the address of a company or a school, its administrator decides: if it is forbidden, your mail is still read every week.",
      ],
      icloud: [
        "Apple's page opens in your browser: https://account.apple.com",
        "  1. Sign in with your Apple Account.",
        '  2. Open "Sign-In and Security", then "App-Specific Passwords".',
        '  3. Click "Generate an app-specific password" (or the +) and name it: Brain',
        "  4. Copy the password shown: four groups of four letters.",
        "The section is not there? Two-factor authentication must be on for your Apple Account.",
      ],
      yahoo: [
        "Yahoo's page opens in your browser: https://login.yahoo.com/account/security",
        "  1. Sign in to Yahoo.",
        '  2. Go down to "External connections", then click "Create app password".',
        '  3. Name it: Brain, then click "Generate password".',
        "  4. Copy the password shown.",
        "The button is not there? Yahoo does not offer it to every account: your mail is then still read every week.",
      ],
      other: [
        '  1. Open the site of your mailbox, then its settings, "Security" or "Password".',
        '  2. Look for "App password". If there is one, create it with the name Brain and copy it.',
        "  3. If there is none, it is the password of the mailbox.",
      ],
    },
    stuck: "A page does not look like what is written? Take a screenshot of it (without the password) and paste it in Claude.",
    paste: `Come back here and paste it (${gestures("en").paste}), then Enter. Stars show in its place: that is the sign it was pasted.`,
    password: "App password: ",
    trying: "Trying to open the mailbox...",
    key: "The mailbox refused this address or this password.",
    network: (host) => `The server ${host} does not answer.`,
    server: "Address of your mailbox's IMAP server (Enter to try the same again): ",
    done: "Done: your mailbox is connected. You can close this window and go back to Claude.",
    gaveUp: "Nothing was kept. You can open this window again whenever you like.",
    close: "Press Enter to close.",
    noTty: "This command runs in a terminal window.",
  },
};

const ask = (question) =>
  new Promise((done) => {
    const r = createInterface({ input: process.stdin, output: process.stdout });
    r.question(question, (a) => (r.close(), done(a.trim())));
  });

/** Where each service has its app passwords created. @type {Record<string, string>} */
const PAGES = { google: "https://myaccount.google.com/apppasswords", icloud: "https://account.apple.com/account/manage", yahoo: "https://login.yahoo.com/account/security" };

/** What the window runs. */
async function guide() {
  const brain = userConfig().brain;
  const W = SAY[(brain ? brainLang(brain) : osLang()) === "fr" ? "fr" : "en"];
  const say = (lines) => console.log(`\n${[].concat(lines).join("\n")}`);
  say([W.title, "", ...W.intro, ""]);
  let user = await ask(W.address);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user)) {
    say([W.notAnAddress, ""]);
    user = await ask(W.address);
  }
  let kept = false;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user)) {
    const { host: guess, who } = await serverOf(user);
    if (who === "microsoft") say(W.microsoft);
    else {
      let host = guess ?? "";
      say(W.how[who ?? "other"]);
      say(W.stuck);
      const page = PAGES[who ?? ""];
      if (page) spawnSync(process.execPath, [join(PLUGIN_ROOT, "scripts", "open-url.mjs"), page], { stdio: "ignore", windowsHide: true, timeout: 20_000 });
      say([W.paste, ""]);
      for (let i = 0; i < 3 && !kept; i++) {
        // (Google and Apple show theirs in groups: the spaces between them are not part of it.)
        const typed = String(await askHidden(W.password)).replace(/\x1b?\[20[01]~/g, "").trim();
        const password = who ? typed.replace(/\s+/g, "") : typed;
        if (!password) continue;
        const [, name, port] = /^(.*?)(?::(\d+))?$/.exec(host) ?? [];
        say(W.trying);
        const account = { user, host: name, port: Number(port) || 993, password };
        const why = await trial(account);
        if (!why) {
          keepAccount(account);
          kept = true;
        } else if (why === "key") say([W.key, ""]);
        else {
          say([W.network(name), ""]);
          if (i < 2) host = (await ask(W.server)) || host;
        }
      }
      say(kept ? W.done : W.gaveUp);
    }
  } else say(W.gaveUp);
  await askHidden(W.close, { silent: true }).catch(() => {});
}

const isMain = process.argv[1] && process.argv[1].replaceAll("\\", "/").endsWith("/scripts/mailbox.mjs");
if (isMain) {
  const [command, arg] = process.argv.slice(2);
  const out = (o) => console.log(JSON.stringify(o));
  if (command === "state") out({ ok: true, mailboxes: mailboxes() });
  else if (command === "check") {
    const tried = [];
    for (const a of accounts()) {
      const why = await trial(a);
      tried.push({ address: a.user, answers: !why, ...(why ? { why } : {}) });
    }
    out({ ok: tried.length > 0 && tried.every((t) => t.answers), mailboxes: tried });
    if (!tried.length || tried.some((t) => !t.answers)) process.exitCode = 1;
  } else if (command === "forget" && arg) out({ ok: true, removed: forgetAccount(arg), mailboxes: mailboxes() });
  else if (command === "window") {
    const script = join(PLUGIN_ROOT, "scripts", "mailbox.mjs");
    out({ ok: true, ...(process.argv.includes("--dry") ? { opened: false } : openTerminal(script, ["guide"])), byHand: `node "${script}" guide` });
  }
  else if (command === "guide") {
    if (process.stdin.isTTY) await guide();
    else {
      console.error(SAY.en.noTty);
      process.exitCode = 1;
    }
  } else {
    console.log("usage: mailbox.mjs state | check | forget <address> | window [--dry] | guide (see the top of scripts/mailbox.mjs)");
    process.exitCode = 2;
  }
}
