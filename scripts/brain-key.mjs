#!/usr/bin/env node
// brain-key.mjs - Puts a key in the brain's own .env, pasted by the person in a
// window of theirs: it never goes through the conversation (2026-12-28).
//
//   node scripts/brain-key.mjs window --name BREVO_API_KEY   opens the window, comes back at once
//   node scripts/brain-key.mjs state --name BREVO_API_KEY    { has: true | false }, never the value
//   node scripts/brain-key.mjs guide --name BREVO_API_KEY    what the window runs
//
// WHY. A key was pasted by hand in a text file with no name before its dot,
// after an "=" sign, by someone who had never seen one. The window opens the
// service's page, says the gestures one after the other, shows stars when the
// key is pasted, and writes the line itself. For the key of search by meaning
// it also asks OpenAI the smallest question there is (one word), so that a key
// made with the wrong right is found out here, not the next evening.

import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { askHidden, gestures } from "./ask-hidden.mjs";
import { osLang, brainLang } from "./i18n.mjs";
import { brainEnv, PLUGIN_ROOT, ROOT, userConfig } from "./lib.mjs";
import { openTerminal } from "./trust.mjs";

/** A name of .env: capitals, digits, underscores. @param {unknown} name */
export const goodName = (name) => /^[A-Z][A-Z0-9_]{2,60}$/.test(String(name ?? ""));

/** Why a text cannot be a key, or null. @param {string} value */
export function notAKey(value) {
  if (!value) return "empty";
  if (/\s/.test(value)) return "spaces";
  if (/["'`\\#$]/.test(value)) return "signs";
  return value.length < 12 ? "short" : null;
}

/** The text of a .env with this line written once, everything else as it was. @param {string} text @param {string} name @param {string} value */
export function withKey(text, name, value) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const mine = new RegExp(`^\\s*${name}\\s*=`);
  const lines = text ? text.replace(/(\r?\n)+$/, "").split(/\r?\n/) : [];
  const at = lines.findIndex((l) => mine.test(l.replace(/^\ufeff/, "")));
  const kept = lines.filter((l, i) => i === at || !mine.test(l));
  if (at >= 0) kept[at] = `${name}=${value}`;
  else kept.push(`${name}=${value}`);
  return `${kept.join(eol)}${eol}`;
}

/** Writes the key in the brain's .env (beside, then in its place), for the person alone where the system allows it. */
export function keepKey(name, value, file = join(ROOT, ".env")) {
  const tmp = `${file}.${process.pid}.tmp`;
  rmSync(tmp, { force: true });
  writeFileSync(tmp, withKey(existsSync(file) ? readFileSync(file, "utf8") : "", name, value), { encoding: "utf8", mode: 0o600 });
  if (process.platform !== "win32") chmodSync(tmp, 0o600);
  renameSync(tmp, file);
}

/** The key of search by meaning, tried with one word. @returns {Promise<"ok" | "wrong" | "right" | "credit" | "unknown">} */
export async function tryMeaning(key, fetcher = fetch) {
  try {
    const r = await fetcher("https://api.openai.com/v1/embeddings", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}` }, body: JSON.stringify({ model: "text-embedding-3-small", input: "brain" }), signal: AbortSignal.timeout(20_000) });
    if (r.ok) return "ok";
    const said = await r.text().catch(() => "");
    if (r.status === 403 || /insufficient permissions|missing scopes/i.test(said)) return "right";
    return r.status === 401 ? "wrong" : r.status === 429 ? "credit" : "unknown";
  } catch {
    return "unknown";
  }
}

// The gestures of each service, as its pages name them (read in December 2026).
const SERVICES = {
  EMBEDDINGS_API_KEY: {
    page: "https://platform.openai.com/api-keys",
    fr: ["la recherche par le sens (OpenAI)", [
      "Connectez-vous à OpenAI, ou créez un compte.",
      "En haut à droite de la page, cliquez sur « Create new secret key ».",
      "Dans la case « Name », écrivez : Mon brain",
      "Sous « Permissions », choisissez « Restricted » : une liste apparaît, tout y est sur « None ».",
      "Sur la ligne « Model capabilities », ouvrez le détail et passez « Embeddings » sur « Request » (ou « Write »). Ne touchez à rien d'autre.",
      "En bas, cliquez sur « Create secret key », puis sur « Copy ». La clé commence par sk- et ne sera plus jamais affichée.",
    ]],
    en: ["search by meaning (OpenAI)", [
      "Sign in to OpenAI, or create an account.",
      'At the top right of the page, click "Create new secret key".',
      'In the "Name" box, write: My brain',
      'Under "Permissions", choose "Restricted": a list appears, everything in it is on "None".',
      'On the line "Model capabilities", open the detail and set "Embeddings" to "Request" (or "Write"). Touch nothing else.',
      'At the bottom, click "Create secret key", then "Copy". The key starts with sk- and will never be shown again.',
    ]],
  },
  BREVO_API_KEY: {
    page: "https://app.brevo.com/settings/keys/api",
    fr: ["les emails de votre brain (Brevo)", [
      "Connectez-vous à Brevo. La page « API Keys & MCP » s'ouvre. (Sinon : votre nom en haut à droite, « Settings », « SMTP & API », « API Keys & MCP ».)",
      "Cliquez sur « Generate a new API key », puis tapez le code de vérification que Brevo vous envoie.",
      "Donnez-lui le nom : Mon brain",
      "Sous « Access », choisissez « Restricted », puis mettez « Transactional email » sur « All » et laissez le reste sur « None ».",
      "Laissez l'option « MCP server » éteinte.",
      "Cliquez sur « Generate », puis copiez la clé : elle ne sera plus jamais affichée.",
    ]],
    en: ["the emails of your brain (Brevo)", [
      'Sign in to Brevo. The page "API Keys & MCP" opens. (Otherwise: your name at the top right, "Settings", "SMTP & API", "API Keys & MCP".)',
      'Click "Generate a new API key", then type the verification code Brevo sends you.',
      "Name it: My brain",
      'Under "Access", choose "Restricted", then set "Transactional email" to "All" and leave the rest on "None".',
      'Leave the "MCP server" option off.',
      'Click "Generate", then copy the key: it will never be shown again.',
    ]],
  },
  RESEND_API_KEY: {
    page: "https://resend.com/api-keys",
    fr: ["les emails de votre brain (Resend)", [
      "Connectez-vous à Resend.",
      "En haut à droite de la page, cliquez sur « Create API Key ».",
      "Dans la case « Name », écrivez : Mon brain",
      "Sous « Permission », choisissez « Sending access » : cette clé ne pourra qu'envoyer.",
      "Cliquez sur « Add », puis copiez la clé. Elle commence par re_ et ne sera plus jamais affichée.",
    ]],
    en: ["the emails of your brain (Resend)", [
      "Sign in to Resend.",
      'At the top right of the page, click "Create API Key".',
      'In the "Name" box, write: My brain',
      'Under "Permission", choose "Sending access": this key will only be able to send.',
      'Click "Add", then copy the key. It starts with re_ and will never be shown again.',
    ]],
  },
};

const SAY = {
  fr: {
    title: (what) => `Une clé pour ${what}`,
    other: (name) => `votre brain (${name})`,
    opens: (page) => `La page s'ouvre dans votre navigateur : ${page}`,
    stuck: "Une page ne ressemble pas à ce qui est écrit ? Faites-en une capture d'écran (sans la clé) et collez-la dans Claude.",
    paste: (how) => `Revenez ici et collez la clé (${how}), puis Entrée. Des étoiles s'affichent à la place de la clé : c'est le signe qu'elle est bien collée.`,
    ask: "Clé : ",
    bad: { empty: "Rien n'a été collé.", spaces: "Ce texte contient des espaces : ce n'est pas la clé seule.", signs: "Ce texte contient des signes qu'une clé n'a pas : copiez la clé seule.", short: "Ce texte est trop court pour être la clé." },
    trying: "J'essaie la clé...",
    tried: { wrong: "OpenAI ne reconnaît pas cette clé : copiez-la à nouveau en entier, ou créez-en une autre.", right: "La clé existe, mais « Embeddings » n'est pas autorisé. Sur la page des clés, modifiez cette clé (le crayon au bout de sa ligne), passez « Embeddings » sur « Request », enregistrez, puis collez-la à nouveau ici.", credit: "La clé est bonne, mais le compte OpenAI n'a pas de crédit : ajoutez-en 5 $ sur https://platform.openai.com/settings/organization/billing (« Add to credit balance »).", unknown: "OpenAI n'a pas répondu. La clé est gardée, Claude l'essaiera." },
    done: "C'est fait : la clé est rangée dans votre brain, sur cet ordinateur. Vous pouvez fermer cette fenêtre et retourner dans Claude.",
    gaveUp: "Rien n'a été enregistré. Dites-le à Claude : il rouvrira cette fenêtre.",
    close: "Appuyez sur Entrée pour fermer.",
    noTty: "Cette commande se lance dans une fenêtre de terminal.",
  },
  en: {
    title: (what) => `A key for ${what}`,
    other: (name) => `your brain (${name})`,
    opens: (page) => `The page opens in your browser: ${page}`,
    stuck: "A page does not look like what is written? Take a screenshot of it (without the key) and paste it in Claude.",
    paste: (how) => `Come back here and paste the key (${how}), then Enter. Stars show in place of the key: that is the sign it was pasted.`,
    ask: "Key: ",
    bad: { empty: "Nothing was pasted.", spaces: "This text has spaces in it: it is not the key alone.", signs: "This text has signs a key does not have: copy the key alone.", short: "This text is too short to be the key." },
    trying: "Trying the key...",
    tried: { wrong: "OpenAI does not know this key: copy it again in full, or create another.", right: 'The key exists, but "Embeddings" is not allowed on it. On the page of the keys, edit this key (the pencil at the end of its line), set "Embeddings" to "Request", save, then paste it here again.', credit: 'The key is right, but the OpenAI account has no credit: add $5 on https://platform.openai.com/settings/organization/billing ("Add to credit balance").', unknown: "OpenAI did not answer. The key is kept, Claude will try it." },
    done: "Done: the key is kept in your brain, on this computer. You can close this window and go back to Claude.",
    gaveUp: "Nothing was kept. Tell Claude: it will open this window again.",
    close: "Press Enter to close.",
    noTty: "This command runs in a terminal window.",
  },
};

/** What the window runs. @param {string} name */
async function guide(name) {
  const lang = (userConfig().brain ? brainLang(userConfig().brain) : osLang()) === "fr" ? "fr" : "en";
  const W = SAY[lang];
  const service = SERVICES[name];
  const [what, steps] = service?.[lang] ?? [W.other(name), []];
  const say = (...lines) => console.log(`\n${lines.join("\n")}`);
  say(W.title(what));
  if (service) {
    say(W.opens(service.page));
    say(...steps.map((s, i) => `  ${i + 1}. ${s}`));
    say(W.stuck);
    spawnSync(process.execPath, [join(PLUGIN_ROOT, "scripts", "open-url.mjs"), service.page], { stdio: "ignore", windowsHide: true, timeout: 20_000 });
  }
  let kept = false;
  for (let i = 0; i < 4 && !kept; i++) {
    say(W.paste(gestures(lang).paste), "");
    const value = (await askHidden(W.ask)).trim();
    const why = notAKey(value);
    if (why) {
      say(W.bad[why]);
      continue;
    }
    if (name === "EMBEDDINGS_API_KEY" && !brainEnv().EMBEDDINGS_BASE_URL) {
      say(W.trying);
      const how = await tryMeaning(value);
      if (how !== "ok") say(W.tried[how]);
      if (how === "wrong" || how === "right") continue;
    }
    keepKey(name, value);
    kept = true;
  }
  say(kept ? W.done : W.gaveUp, "");
  await askHidden(W.close, { silent: true }).catch(() => {});
}

const isMain = process.argv[1] && process.argv[1].replaceAll("\\", "/").endsWith("/scripts/brain-key.mjs");
if (isMain) {
  const a = process.argv.slice(2);
  const name = a.includes("--name") ? a[a.indexOf("--name") + 1] : undefined;
  const out = (o) => {
    console.log(JSON.stringify(o));
    if (o.ok === false) process.exitCode = 1;
  };
  if (!goodName(name)) out({ ok: false, error: "usage: brain-key.mjs window|state --name <NAME_OF_THE_KEY> (capitals, digits, underscores)" });
  else if (!userConfig().brain && !process.env.HVBRAIN_DIR) out({ ok: false, error: "no brain set up on this computer yet" });
  else if (a[0] === "state") out({ ok: true, name, has: Boolean(brainEnv()[name]) });
  else if (a[0] === "window") {
    const script = join(PLUGIN_ROOT, "scripts", "brain-key.mjs");
    out({ ok: true, name, opened: a.includes("--dry") ? false : openTerminal(script, ["guide", "--name", name]).opened, byHand: `node "${script}" guide --name ${name}`, page: SERVICES[name]?.page ?? null });
  } else if (a[0] === "guide") {
    if (process.stdin.isTTY) await guide(name);
    else {
      console.error(SAY[osLang() === "fr" ? "fr" : "en"].noTty);
      process.exitCode = 1;
    }
  } else out({ ok: false, error: "usage: brain-key.mjs window|state --name <NAME_OF_THE_KEY>" });
}
