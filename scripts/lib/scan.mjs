// scan.mjs - Finds secrets and paths specific to one computer in a text.
//
// Shared by the controls (check.mjs) and the hooks (guard-secrets): a secret
// refused at writing time is the same as one reported at export time.
// The patterns cover the common key and token formats, private keys,
// connection strings with a password, and assignments of a long, random
// looking value to a name that says "password", "secret", "token" or "key".

const PATTERNS = [
  { kind: "clé privée", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { kind: "clé AWS", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { kind: "clé d'API (sk-)", re: /\bsk-(?:proj-|svcacct-|admin-|ant-[a-z0-9]+-)?[A-Za-z0-9_-]{20,}/ },
  { kind: "jeton GitHub", re: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})/ },
  { kind: "jeton Slack", re: /\bxox[abposr]-[A-Za-z0-9-]{10,}/ },
  { kind: "clé Google", re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { kind: "clé Stripe", re: /\b[rsp]k_(?:live|test)_[A-Za-z0-9]{16,}/ },
  { kind: "clé Resend", re: /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}/ },
  { kind: "clé ou jeton Hypervibe", re: /\bhv[mor]_[A-Za-z0-9_-]{20,}/ },
  { kind: "jeton JWT", re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
];

const CONNECTION = /\b[a-z][a-z0-9+.-]*:\/\/([^\s:/@'"]+):([^\s@/'"]{6,})@[^\s'"]+/gi;
const ASSIGNMENT =
  /\b(pass(?:word|wd)?|mot[_ -]?de[_ -]?passe|secret|client[_-]?secret|token|jeton|api[_-]?key|apikey|access[_-]?key|private[_-]?key)\b["']?\s*[:=]\s*["']?([^\s"',;`]{12,})/gi;

const PLACEHOLDER = /(x{4,}|\*{3,}|<|>|\$\{|\{\{|your|votre|example|exemple|changeme|placeholder|dummy|\.\.\.|process\.env|env\.|getenv)/i;

/** Shannon entropy in bits per character. */
export function entropy(s) {
  const counts = {};
  for (const c of s) counts[c] = (counts[c] ?? 0) + 1;
  let h = 0;
  for (const n of Object.values(counts)) {
    const p = n / s.length;
    h -= p * Math.log2(p);
  }
  return h;
}

const looksRandom = (v, min = 3.5) => entropy(v) >= min && /[A-Za-z]/.test(v) && /\d/.test(v) && !PLACEHOLDER.test(v) && !/[(){}<>$.\/\\]/.test(v);

/**
 * Secrets found in a text: [{ line, kind }].
 */
export function findSecrets(text) {
  const out = [];
  String(text)
    .split("\n")
    .forEach((line, i) => {
      for (const p of PATTERNS) {
        const m = p.re.exec(line);
        if (m && !PLACEHOLDER.test(m[0])) {
          out.push({ line: i + 1, kind: p.kind });
          return;
        }
      }
      for (const m of line.matchAll(CONNECTION)) {
        const pass = m[2];
        // The grammar of an address, as a documentation writes it, with its optional parts between
        // square brackets: one opens right before the colon, and closes right before the at sign.
        // No password is written there, only the word that stands for it.
        if (m[1].endsWith("[") && pass.endsWith("]")) continue;
        if (!PLACEHOLDER.test(pass) && !/^(password|motdepasse|pass|secret|pwd)$/i.test(pass) && entropy(pass) >= 2.5) {
          out.push({ line: i + 1, kind: "adresse de connexion avec mot de passe" });
          return;
        }
      }
      for (const m of line.matchAll(ASSIGNMENT)) {
        if (looksRandom(m[2])) {
          out.push({ line: i + 1, kind: `valeur secrète (${m[1]})` });
          return;
        }
      }
    });
  return out;
}

const PERSONAL = [
  /\b[A-Za-z]:[\\/]+Users[\\/]+([^\\/\s"'<>{}$%*`]+)/,
  /(?:^|[\s"'(=`])\/Users\/([^/\s"'<>{}$`]+)/,
  /(?:^|[\s"'(=`])\/home\/([^/\s"'<>{}$`]+)/,
];
// The names that stand for "someone" in an example: a path with them is not anyone's computer.
// `runner` and `node` are the accounts of a machine made for one run (a forge's runner, the
// container of the official Node image): a script that runs there names their home.
const GENERIC_USERS = new Set(["public", "default", "user", "username", "you", "name", "me", "moi", "utilisateur", "votre-nom", "your-name", "nom", "runner", "runner~1", "node", "shared", "x", "foo", "bar", "first", "prenom", "prénom", "someone", "quelqu-un", "..."]);

/** Paths specific to one computer: [{ line, path }]. */
export function findPersonalPaths(text) {
  const out = [];
  String(text)
    .split("\n")
    .forEach((line, i) => {
      for (const re of PERSONAL) {
        const m = re.exec(line);
        if (m && !GENERIC_USERS.has(m[1].toLowerCase())) {
          out.push({ line: i + 1, path: m[0].trim() });
          return;
        }
      }
    });
  return out;
}
