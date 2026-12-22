// i18n.mjs - User-facing strings for the interactive vault window.
//
// The window is a SEPARATE process: it cannot see the conversation, so it has no
// way to know which language the user speaks. The calling skill does know, and
// passes it with `--lang fr`. When the flag is absent we fall back to the OS
// locale, then to English. Never guess from anything else.
//
// Only the neutral part of the WINDOW is translated here: what a vault says during its own
// sign-in and unlock comes with its module (scripts/vault/providers/<provider>/, `strings`).
//
// Only the WINDOW is translated. Scripts whose output is read by Claude
// rather than by the user (push-env-vars, vault.mjs...) deliberately stay in
// English: that output is diagnostics, not user interface.
//
// Adding a language: copy the `en` block, translate the values, keep the {braces}
// placeholders. Any key missing from a language silently falls back to English,
// so a partial translation is safe to ship.

const STRINGS = {
  en: {
    // Said first, in every window: a black window that asks for passwords is what frightens
    // people who have never seen one (a tester of 08/10/2026, during the preparation).
    reassure: "This window is expected: it is here, and only here, that you type your passwords and keys.\nClaude sees nothing of what you type, and nothing here can break: a typo is undone by starting again. When it is done, simply go back to Claude.\n",
    // Said when the window waits for a key: the person is on the provider's page at that very
    // moment, which is where people get stuck (pre-training sessions, November 2026).
    stuckOnPage: "Stuck on the page where you get this key, or it does not look like what Claude described? Take a screenshot and paste it in Claude: it will guide you. This window waits for you.\n",
    pressEnter: "\nPress Enter to close...",
    // The title of the window, in its title bar (16/11/2026): what the person looks for among their windows.
    windowTitle: "Hypervibe - vault",
    // Who asked for the window (11/12/2026): what the caller says of itself, to place the window.
    askedBy: "Asked by: {who}",
    askedByClaude: "Asked by: a Claude conversation, in the folder {dir}",
    askedByProgram: "Asked by: a program started from the folder {dir}",

    vaultLocked: "Vault locked or session expired. Unlock it first.",
    // The vault's tool did not answer in time: the vault is not closed, unlocking again would not help.
    vaultUnresponsive: "The vault is not closed: its tool did not answer in time (the computer may be too busy). Try again in a moment; there is no need to unlock it again.",
    // The vault's server did not answer (offline.mjs): nothing is asked, no try is counted.
    offline: "No internet connection: the vault needs one to open. Connect again, then start over.",
    offlineSave: "No internet connection: the vault needs one to save a key. Connect again, then start over.",
    itemName: "Item name (e.g. MY_SERVICE): ",
    nameRequired: "A name is required.",
    badItemName: "'{name}' cannot be an item name: letters, digits and underscores only (e.g. MY_SERVICE).",
    serviceOptional: "Service (optional): ",
    fieldsPrompt: "Fields (name:type,... ; default value:secret): ",
    badFieldType: "Unknown field type: {type}",
    storingItem: "\nStoring '{name}' in folder '{folder}'{service}\n",
    serviceSuffix: " (service: {service})",
    // A hidden entry says how it ends: with nothing readable on screen, nothing else tells that Enter is awaited.
    hiddenPrompt: "{name} (hidden: paste or type the value, one star shows per character, then press Enter): ",
    plainPrompt: "{name}: ",
    optionalPrompt: "{name} (optional, press Enter to skip): ",
    emptyValue: "No value entered for '{name}'.",
    saveFailed: "Could not save '{name}'.",
    savedCreated: "'{name}' created.",
    savedUpdated: "'{name}' updated.",

    keysRequired: "--keys is required (e.g. --keys \"STRIPE_SECRET_KEY:secret\").",
    projectDirRequired: "--project-dir is required.",
    projectNotFound: "Project folder not found: {dir}",
    emptyKeyName: "Empty key name in --keys.",
    openingUrl: "\nOpening {url} in your browser.",
    grabValue: "Grab the value there, then come back to THIS window.\n",
    collectIntro: "Storing {count} value(s) for the project at {dir}.",
    collectWhere: "Typed here, they go straight into the project's .env (and its hosting).",
    collectWhereFile: "Typed here, they are kept aside in {file}, in the project (a file git ignores), for the next step.",
    collectNeverChat: "They never pass through our conversation.\n",
    collectFailed: "Saving failed. Details:\n{detail}",
    collectSavedLocal: "\nSaved to the project's .env: {names}.",
    collectSavedHost: "\nSaved to the project's .env and pushed to its hosting ({host}): {names}.",
    collectSavedPreviews: "\nSaved to the project's .env and to its previews on the hosting ({host}): {names}. You may not publish to production: whoever publishes (your administrator) sets them there.",
    collectSavedFile: "\nKept aside in {file}, in the project (not in .env, not online yet): {names}.",
    badStageFile: "A file of its own must be named .env.<name>, in the project: {file}",
    // A password the person CHOOSES (type "password"): typed twice, hidden, never shown.
    passwordRules: "You choose this password yourself: at least {min} characters. You type it twice, hidden both times: the second time catches a typo.\nKeep it in your password manager: it is written nowhere else, and Claude never sees it.",
    passwordAgain: "Once more, to be sure (hidden, then press Enter): ",
    passwordTooShort: "Too short: at least {min} characters. Try again.\n",
    passwordMismatch: "The two entries are not the same. Try again.\n",
    passwordGiveUp: "Three tries without two matching entries: nothing was changed. Go back to Claude and ask for this window again.",
    passwordTaken: "\nPassword received. It goes to your site in an unreadable form, and nothing readable of it stays on this computer.",

    willOpen: "[vault] A terminal window will open for the \"{cmd}\" step.",
    ifNothingOpens: "[vault] If nothing opens, run this by hand in a terminal:\n           {cmd}",
    osascriptFailed: "[vault] Could not open Terminal{detail}.",
    osascriptFix: "[vault] Allow Terminal in System Settings -> Privacy & Security -> Automation, then try again, or run the command above by hand.",
    noEmulator: "[vault] No terminal window could be opened. Run this by hand: {cmd}",
    windowTimeout: "[vault] Gave up waiting for the terminal window.",
  },

  fr: {
    // Words that need no accent: the window's terminal does not show them on Windows, and a word
    // with its accent dropped reads wrong (the author, 11/11/2026).
    windowTitle: "Hypervibe - coffre-fort",
    askedBy: "Demande par : {who}",
    askedByClaude: "Demande par : une conversation Claude, dans le dossier {dir}",
    askedByProgram: "Demande par : un programme lance depuis le dossier {dir}",
    stuckOnPage: "La page du service ne ressemble pas aux instructions de Claude, ou tu ne trouves pas quoi faire ? Fais une capture de la page (un screenshot) et colle-la dans Claude : il te guide. Laisse ce cadre ouvert pendant ce temps.\n",
    reassure: "Cette fenetre est normale : c'est ici, et seulement ici, que tu tapes tes mots de passe et tes cles.\nClaude ne voit rien de ce que tu y tapes, et tu ne peux rien casser : une faute de frappe se rattrape en recommencant. Quand c'est fini, reviens simplement dans Claude.\n",
    pressEnter: "\nAppuie sur Entree pour fermer...",

    vaultLocked: "Coffre verrouille ou session expiree. Deverrouille-le d'abord.",
    vaultUnresponsive: "Le coffre n'est pas ferme : son outil n'a pas repondu a temps (l'ordinateur est peut-etre trop charge). Reessaie dans un moment, inutile de le rouvrir.",
    offline: "Pas de connexion internet : il en faut une pour ouvrir le coffre. Reconnecte-toi, puis relance.",
    offlineSave: "Pas de connexion internet : il en faut une pour enregistrer une cle dans le coffre. Reconnecte-toi, puis relance.",
    itemName: "Nom de l'element (ex : MON_SERVICE) : ",
    nameRequired: "Un nom est necessaire.",
    badItemName: "'{name}' ne peut pas etre un nom d'element : lettres, chiffres et tirets bas uniquement (ex : MON_SERVICE).",
    serviceOptional: "Service (facultatif) : ",
    fieldsPrompt: "Champs (nom:type,... ; par defaut value:secret) : ",
    badFieldType: "Type de champ inconnu : {type}",
    storingItem: "\nEnregistrement de '{name}' dans le dossier '{folder}'{service}\n",
    serviceSuffix: " (service : {service})",
    hiddenPrompt: "{name} (masque : colle ou tape la valeur, une etoile s'affiche par caractere, puis appuie sur Entree) : ",
    plainPrompt: "{name} : ",
    optionalPrompt: "{name} (facultatif, touche Entree pour passer) : ",
    emptyValue: "Aucune valeur saisie pour '{name}'.",
    saveFailed: "Impossible d'enregistrer '{name}'.",
    savedCreated: "'{name}' est maintenant dans le coffre.",
    savedUpdated: "'{name}' a bien ete mis a jour dans le coffre.",

    keysRequired: "--keys est obligatoire (ex : --keys \"STRIPE_SECRET_KEY:secret\").",
    projectDirRequired: "--project-dir est obligatoire.",
    projectNotFound: "Dossier de projet introuvable : {dir}",
    emptyKeyName: "Nom de cle vide dans --keys.",
    openingUrl: "\nOuverture de {url} dans ton navigateur.",
    grabValue: "Recupere la valeur la-bas, puis reviens dans CETTE fenetre.\n",
    collectIntro: "Enregistrement de {count} valeur(s) pour le projet situe dans {dir}.",
    collectWhere: "Saisies ici, elles vont directement dans le .env du projet (et chez son hebergeur).",
    collectWhereFile: "Saisies ici, elles sont gardees a part dans {file}, dans le projet (un fichier que git ignore), pour l'etape suivante.",
    collectNeverChat: "Elles ne passent jamais par notre conversation.\n",
    collectFailed: "L'enregistrement a echoue. Details :\n{detail}",
    collectSavedLocal: "\nC'est fait. Ces valeurs sont maintenant dans le .env du projet : {names}.",
    collectSavedHost: "\nC'est fait. Ces valeurs sont maintenant dans le .env du projet et chez son hebergeur ({host}) : {names}.",
    collectSavedPreviews: "\nC'est fait. Ces valeurs sont maintenant dans le .env du projet et dans ses previsualisations chez son hebergeur ({host}) : {names}. Tu ne publies pas en production : celui qui publie (ton administrateur) les y posera.",
    collectSavedFile: "\nC'est fait. Ces valeurs sont gardees a part dans {file}, dans le projet (ni dans le .env, ni en ligne pour l'instant) : {names}.",
    badStageFile: "Un fichier a part doit s'appeler .env.<nom>, dans le projet : {file}",
    passwordRules: "Ce mot de passe, c'est toi qui le choisis : au moins {min} caracteres. Tu le tapes deux fois, masque les deux fois : la seconde rattrape une faute de frappe.\nRange-le dans ton gestionnaire de mots de passe : il n'est ecrit nulle part ailleurs, et Claude ne le voit jamais.",
    passwordAgain: "Encore une fois, pour etre sur (masque, puis appuie sur Entree) : ",
    passwordTooShort: "Trop court : au moins {min} caracteres. Recommence.\n",
    passwordMismatch: "Les deux saisies ne sont pas les memes. Recommence.\n",
    passwordGiveUp: "Trois essais sans deux saisies identiques : rien n'a ete change. Reviens dans Claude et redemande cette fenetre.",
    passwordTaken: "\nMot de passe recu. Il part vers ton site sous une forme illisible, et rien de lisible n'en reste sur cet ordinateur.",

    willOpen: "[coffre] Une fenetre de terminal va s'ouvrir pour l'etape \"{cmd}\".",
    ifNothingOpens: "[coffre] Si rien ne s'ouvre, lance ceci a la main dans un terminal :\n           {cmd}",
    osascriptFailed: "[coffre] Impossible d'ouvrir le Terminal{detail}.",
    osascriptFix: "[coffre] Autorise Terminal dans Reglages Systeme -> Confidentialite et securite -> Automatisation, puis reessaie, ou lance la commande ci-dessus a la main.",
    noEmulator: "[coffre] Aucune fenetre de terminal n'a pu etre ouverte. Lance ceci a la main : {cmd}",
    windowTimeout: "[coffre] Abandon de l'attente de la fenetre de terminal.",
  },
};

// The window runs in a bare console. On Windows that console is very often a
// legacy code page (cp850/cp1252) where accented characters render as mojibake,
// and we cannot reliably fix that from here. So the translations above are
// written WITHOUT accents on purpose: slightly rough to read, but correct
// everywhere. Do not "fix" them by adding accents back.
//
// CONSEQUENCE for French, and it bites: without its accent, a lone past participle
// becomes an imperative. "Enregistre dans le .env" reads as an ORDER to the user
// ("go and save it yourself") instead of a statement of fact ("saved"). Same trap
// with "Connecte", "Deverrouille", "Cree", "Pousse". So never end on a bare past
// participle: use a full clause ("C'est fait. Ces valeurs sont maintenant dans...",
// "La connexion a reussi", "Le coffre est ouvert") or a noun ("Enregistrement de...").

export function resolveLang(flag) {
  const candidate = flag && flag !== "true" ? flag : osLocale();
  const short = String(candidate || "").slice(0, 2).toLowerCase();
  return STRINGS[short] ? short : "en";
}

function osLocale() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale;
  } catch {
    return "en";
  }
}

/** `extra` is what a vault module brings: the sentences of its own sign-in and
 *  unlock ({ en: {...}, fr: {...} }). They win over the neutral ones, and fall
 *  back to English the same way. */
export function makeT(lang, extra = {}) {
  const dict = STRINGS[lang] || STRINGS.en;
  return (key, vars = {}) => {
    const template = extra[lang]?.[key] ?? dict[key] ?? extra.en?.[key] ?? STRINGS.en[key] ?? key;
    return template.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
  };
}

// ── what a field is called in the window (decided on 19/11/2026) ─────────────────────────────
// The window used to ask for a value under the raw name of its field ("access_key_id (masque) :",
// "url :"): a name made for the vault, which a person who never saw an API does not read. Each
// field now has a label in the person's language, WITHOUT accents like every text of this window.
// Three sources, in this order:
//   1. the label its caller gives, as a third part of the field's spec ("url:text:Adresse de votre
//      instance"): a sheet knows best what the value is called on its provider's page, and it is
//      the only way to say it in a language this file does not carry;
//   2. the table below, for the names the modules use;
//   3. the name itself, underscores turned into spaces when it is a vault field's name (lower
//      case); a project's variable (UPPER_CASE, what `collect-env` asks for) stays as it is, since
//      it is the name the person will see in their project.
// Where a provider's page shows a value under words of its own, the label keeps them in brackets
// (the page is in English whatever the person's language): they are what the person looks for.

/** The labels of the fields the modules use, by language. No accents (see above). */
export const FIELD_LABELS = Object.freeze({
  en: Object.freeze({
    api_key: "API key",
    api_token: "API token",
    access_token: "Access token",
    token: "Access key (token)",
    access_key_id: "Access key (Access Key ID)",
    secret_access_key: "Secret key (Secret Key)",
    secret_key: "Secret key (Secret Key)",
    s3_access_key_id: "Storage access key (Access Key ID)",
    s3_secret_access_key: "Storage secret key (Secret Key)",
    application_id: "Application's identifier (Application ID)",
    principal: "Identifier of the key's bearer",
    url: "Address (https://...)",
    org_token: "Organisation's access key",
    org_pat: "Organisation's access token",
    org_name: "Organisation's name",
    org_group: "Organisation's group",
    org_account: "Organisation's name, as in its address",
    org_id: "Organisation's identifier",
    organization_slug: "Organisation's short name (slug)",
    slug: "Short name (slug)",
    account_id: "Account's identifier (Account ID)",
    client_id: "Client identifier (Client ID)",
    client_secret: "Client secret (Client Secret)",
    app_key: "Application key (Application Key)",
    app_secret: "Application secret (Application Secret)",
    consumer_key: "Consumer key (Consumer Key)",
    management_key: "Management key",
    license_key: "Licence key",
    login: "Sign-in name",
    user: "User name",
    password: "Password",
    value: "Value",
  }),
  fr: Object.freeze({
    api_key: "Cle d'API (API key)",
    api_token: "Jeton d'API (API token)",
    access_token: "Jeton d'acces (Access token)",
    token: "Cle d'acces (token)",
    access_key_id: "Cle d'acces (Access Key ID)",
    secret_access_key: "Cle secrete (Secret Key)",
    secret_key: "Cle secrete (Secret Key)",
    s3_access_key_id: "Cle d'acces du stockage (Access Key ID)",
    s3_secret_access_key: "Cle secrete du stockage (Secret Key)",
    application_id: "Identifiant de l'application (Application ID)",
    principal: "Identifiant du porteur de la cle",
    url: "Adresse (https://...)",
    org_token: "Cle d'acces de l'organisation",
    org_pat: "Jeton d'acces de l'organisation",
    org_name: "Nom de l'organisation",
    org_group: "Groupe de l'organisation",
    org_account: "Nom de l'organisation, tel qu'il est dans son adresse",
    org_id: "Identifiant de l'organisation",
    organization_slug: "Nom court de l'organisation (slug)",
    slug: "Nom court (slug)",
    account_id: "Identifiant du compte (Account ID)",
    client_id: "Identifiant client (Client ID)",
    client_secret: "Secret client (Client Secret)",
    app_key: "Cle de l'application (Application Key)",
    app_secret: "Secret de l'application (Application Secret)",
    consumer_key: "Cle de consommateur (Consumer Key)",
    management_key: "Cle de gestion",
    license_key: "Cle de licence",
    login: "Identifiant de connexion",
    user: "Nom d'utilisateur",
    password: "Mot de passe",
    value: "Valeur",
  }),
});

/** A text the console can show everywhere: its accents taken off, and whatever is left that is not
 *  plain ASCII replaced (the Windows console turns it into mojibake). */
export function consoleText(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”«»]/g, '"')
    .replace(/[^\x20-\x7e]/g, "?")
    .trim();
}

/** What a field is called in the window: the caller's label, else the table's, else its name made
 *  readable. Never empty. */
export function fieldLabel(lang, name, given) {
  const said = consoleText(given);
  if (said) return said;
  const key = String(name ?? "");
  const table = FIELD_LABELS[lang] ?? FIELD_LABELS.en;
  const known = table[key.toLowerCase()] ?? FIELD_LABELS.en[key.toLowerCase()];
  // A table entry answers a vault field (lower case). A project's variable keeps its own name.
  if (known && key === key.toLowerCase()) return known;
  return key === key.toLowerCase() ? key.replace(/_/g, " ") : key;
}

/** The fields a window asks for, from its spec: "name[:type[:label]]", comma-separated. A label may
 *  hold a colon, never a comma. `type` defaults to secret. */
export function fieldSpecs(spec, lang) {
  return String(spec ?? "")
    .split(",")
    .map((part) => {
      const [name = "", type = "secret", ...label] = part.trim().split(":");
      // `text?`: a field shown as text that may be left empty (an identifier the module finds on its own).
      const raw = (type.trim() || "secret").toLowerCase();
      const optional = raw === "text?";
      return { name: name.trim(), type: optional ? "text" : raw, optional, label: fieldLabel(lang, name.trim(), label.join(":")) };
    });
}
