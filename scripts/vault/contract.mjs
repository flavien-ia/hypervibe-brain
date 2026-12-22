// contract.mjs - The vault capability: what any vault provider must do.
//
// FROZEN on 22/10/2026, by decision 15 of the pass before lot 9 (the author, 22/10/2026). Lot 0 of
// docs/conception-stack-modulaire.md wrote it from what the default vault's code did, to be
// frozen once a second provider had implemented it: the personal side has had one since
// 18/09/2026. The organisation side has one module only, the default vault's, in the
// administrator's harness, and says what that module serves, verb by verb (final review 1.12,
// 21/10/2026). AMENDED as it froze, by the same decision: the organisation's put-secret
// REPLACES the item's fields and its note with those it is given, as the code does and as the
// renewals of keys need; rule 4 below says which side merges and which replaces.
//
// AMENDED on 24/10/2026, by decision 20 of the pass before lot 9 (the author, 23/10/2026: the
// default vault's session lasts 6 hours, 12 again since the author's decision of 15/11/2026, then the
// vault is really locked, also at the start of a session of Claude Code): the personal side gains the verb `sweep`, which the facade's `sweep`
// asks of every vault module at the start of a session (the SessionStart hook of hooks/hooks.json),
// so that a session that is over is ended for real even on a computer that was off when its end
// was due. Its modules moved in the same change (the default vault's: the session's real end,
// in its session.mjs; the other one: its tool ends its own sessions, nothing to end), with its recettes
// (test-vault-contract.mjs, the frozen lists; test-vault-session.mjs, the session and its end).
//
// AMENDED on 29/11/2026, by the author's decision of 29/11/2026 (the verb was born in the published
// 3.4.35 on 28/11/2026, asked by the brain, and is carried over here): the personal side gains the
// verb `listItems`, the inventory of the vault WITHOUT ANY VALUE, which the facade's `list` serves.
// Its three modules moved in the same change, with the recette (test-vault-contract.mjs: the frozen
// lists, and "the inventory carries no value").
//
// AMENDED on 10/12/2026, by the author's decision of 10/12/2026 (filing the organisation's keys
// took 12 minutes in the administrator's run of the harness's start skill, 4 when everything was already filed: every
// launch of the default vault's tool costs about 3 seconds whatever it does, and each key cost
// one to three command lines of four to twelve launches each): the organisation side gains two
// OPTIONAL verbs that do for a whole space what get-secret and put-secret do for one item.
// `list-secrets` says what a space holds WITHOUT ANY VALUE; `put-secrets` files several items
// in one command line and reads each back before saying it filed; `get-secrets`, added the same
// day by the same decision, reads the values of several items in one command line (a project's
// variables were read one command line each, a quarter of a minute apiece). Optional: a module without
// them is still whole, and a caller that finds none (exit 1, usage) keeps to the verbs of one
// item. The default vault's module moved in the same change, with the recettes
// (test-vault-contract.mjs, the frozen lists; test-vault-org.mjs, the two verbs).
//
// Frozen means: a verb, a rule or a list below changes here only by a decision written in the
// plan, with every module and the recette moved in the same change. The recette holds the
// frozen lists (test-vault-contract.mjs, "the contract is the frozen one"): a verb added in
// passing makes it fail.
//
// The vault holds the keys a PERSON reuses across projects (the personal
// side), and in the Enterprise harnesses the keys an ORGANISATION shares with its
// members, project by project (the organisation side). A project's own secrets
// live in its .env and at its host, not here.
//
// Four rules every provider keeps, because they are what the harness promises:
//   1. A secret never transits through the conversation: reads are captured by
//      the calling script, writes are typed in the window launch.mjs opens.
//   2. A secret never sits in a process argument list (visible to every other
//      process of the machine): it goes through stdin or the environment.
//   3. A name resolves EXACTLY. Asking for OPENAI must never return
//      OPENAI_ADMIN: a fuzzy lookup hands back the wrong secret in silence.
//   4. On the personal side, writing merges, it never replaces: the fields of an
//      item this call does not mention stay untouched (another skill, or the person,
//      put them). On the organisation side, put-secret REPLACES the item's fields
//      and its note with those it is given: an item of an organisation's space is
//      written whole by the harness, and a renewed key leaves none of its
//      predecessor's fields behind (decision 15, 22/10/2026).
//
// Errors are thrown as Error objects whose numeric `code` is the exit code of
// scripts/stack/contract.mjs (2 locked, 3 expired, 4 item absent, 5 field
// absent, 6 unsupported, 1 anything else). "Absent" (4) is only ever answered
// when the lookup itself succeeded: a false "absent" would make a skill offer
// to add a key that already exists.

/** Item names are environment-variable shaped: MY_SERVICE, QONTO_HYPER_WISDOM. */
export const ITEM_NAME = /^[A-Za-z0-9_]+$/;

/** The field read when the caller names none. */
export const DEFAULT_FIELD = "value";

/** Where personal items are filed when the caller says nothing. A provider
 *  maps it to what it has: a folder, a tag, a dedicated space. */
export const DEFAULT_FOLDER = "Global";

/**
 * @typedef {"unlocked"|"locked"|"expired"|"unresponsive"} SessionStatus
 *   unlocked:     a read would succeed right now.
 *   locked:       the person has to unlock (or sign in) first.
 *   expired:      a session existed and is no longer accepted. A provider whose
 *                 sessions do not expire on a timer never answers this.
 *   unresponsive: the provider's tool did not answer in time (a computer too busy, a network
 *                 not there yet): the session was NOT refused, the vault is not known to be
 *                 closed. A caller never asks the person to open it again for this: it says
 *                 the vault is not closed, that the computer may be too busy, and to try again
 *                 in a moment (module 1.3.0, 22/12/2026). A provider that cannot tell never
 *                 answers it.
 *
 * @typedef {{name: string, value: string, type: "secret"|"text"}} Field
 *   secret: hidden in the provider's interface. text: an identifier, shown.
 */

/** The personal side. Every provider implements all of it. */
export const PERSONAL = Object.freeze({
  capability: "vault",
  required: [
    // sessionStatus(): SessionStatus
    //   The ONLY authoritative "can I read now?" signal. It asks the provider,
    //   it does not trust a timestamp: a session can be revoked before it ages.
    //   Never prompts, never hangs.
    "sessionStatus",

    // getSecret(item: string, field = DEFAULT_FIELD): string
    //   The value, exactly. Throws 2/3 when not readable, 4/5 when absent.
    "getSecret",

    // putItem(item: string, fields: Field[], opts?: {service?: string, folder?: string}): "created"|"updated"
    //   Creates the item or merges the given fields into it (rule 4).
    //   Non-interactive: the values come from the caller (a file, the window).
    "putItem",

    // deleteSecret(item: string): void
    //   Removes the item. Two items with the same name is an error, never a guess.
    "deleteSecret",

    // ensureCli(): Promise<string>   "OK" | "INSTALLED ..." | "ERROR: <reason>"
    //   The provider's CLI is present, or has just been installed from a source
    //   the module verifies. A failure is reported, never fatal to the caller.
    "ensureCli",

    // interactiveLogin(io): Promise<void>      first sign-in on this machine
    // interactiveUnlock(io): Promise<void>     every later unlock
    //   Both run INSIDE the window launch.mjs opens, with `io` giving the masked
    //   and visible prompts and the translated messages. A provider whose own
    //   application shows the prompt (biometrics included) uses `io` only to
    //   guide the person, and never sees the master password.
    "interactiveLogin",
    "interactiveUnlock",

    // sweep(): {action: "none"} | {action: "ending", message: string}
    //   At the start of a session of Claude Code (the facade's `sweep`, the SessionStart hook):
    //   a session of this vault that is over but would still open it is ended for real, out of
    //   the hook's way (a process of its own), and `message` says so in one line for the session;
    //   anything else answers "none". Returns at once: never prompts, never runs the vault's tool
    //   in the hook's own process, never throws. A vault whose tool ends its own sessions answers
    //   "none" (amended on 24/10/2026, decision 20).
    "sweep",

    // listItems(): {name, folder, service, fields: {name, secret}[], updated}[]
    //   The inventory of the vault, sorted by name, WITHOUT ANY VALUE: each item's name, where it
    //   is filed (null when nowhere), its service (from a "Service: X" note, nothing else of the
    //   notes), the NAMES of its fields, each said secret or text, and when it last changed (an
    //   ISO date, or null). Whatever values the provider's tool hands back stay in the module:
    //   only names leave it. Throws 2/3 when not readable, as getSecret does (amended on
    //   29/11/2026).
    "listItems",
  ],
  optional: [],
});

/** The organisation side (the administrator's Enterprise harness). A SPACE is what the provider
 *  shares as a unit: the base spaces of the organisation, and one space per project. Their
 *  names are technical keys, identical whatever the provider: "Cabinet - Admin",
 *  "Cabinet - Partagé", "Projet - <name>". A space is named by its name or its id.
 *
 *  The module serves it on its command line, one verb at a time, through the facade
 *  scripts/vault/org.mjs: the skills call that, never a function, and each verb below is a
 *  `case` of the module's `run` (test-vault-org.mjs checks it). It answers JSON on stdout,
 *  and a refusal with the exit codes above, its reason in the message.
 *
 *  put-secret REPLACES the item's fields and its note with those it is given (rule 4, decision
 *  15 of 22/10/2026), and so does put-secrets for each of its items. A caller with more than one
 *  key to check or to file asks for the whole space at once (list-secrets, put-secrets) where
 *  the module has them: one command line instead of one to three per key. */
export const ORGANISATION = Object.freeze({
  capability: "vault",
  required: [
    "ensure-base-spaces", //   the two base spaces, idempotent; repairs the admin's own access   {status, repaired, collections}
    "create-project-space", // <project>: "Projet - <project>", idempotent                        {status, id, name}
    "resolve-space", //        <name|id>: exact; 4 when absent (a bare project name: 4, with the space's full name)   {id, name}
    "put-secret", //           <space> <item> --stdin: the fields on stdin, as JSON (rule 2), the item's fields and note REPLACED (rule 4)   {status: "created"|"updated", item, collection}
    "get-secret", //           <space> <item> [field]: the value, raw on stdout; 4/5 when absent
    "delete-secret", //        <space> <item>: that space's item only, never a personal one      {status: "deleted"|"absent"|"collection-absent"}
    "move-secret", //          <item>|--management-key [space]: personal -> organisation, reread before the personal copy goes   {status: "moved"|"already"}
    "delete-space", //         <space>: its keys removed for good, then the space; a base space refused   {status, space, id, keys}
    "list-members", //         [--json]: {id, email, name, status, type, externalId}[]
    "invite-member", //        <email> [space ...]: read-only on the given spaces               {status: "invited"|"already-member"}
    "confirm-member", //       <email>: the step after the person accepted                       {status: "confirmed"|"already-confirmed"|"not-ready"}
    "share-spaces", //         <email> <space ...>: additive, never removes an access           {status: "shared"}
    "remove-member", //        <email>: access is cut at once                                    {status: "removed"}
    "info", //                 what sharing takes and costs, the management key and whether it is here, the procedure; the facade adds setAside
  ],
  optional: [
    "promote-member", //       <email> [space ...]: organisation administrator
    "demote-member", //        <email>
    "link-identity", //        <email> <forge login> [--forge <module>]: who is who on the forge (one account per forge when the organisation has several)
    "list-secrets", //         <space>: what the space holds, WITHOUT ANY VALUE; 4 when the space is absent   {space, id, items: {name, fields: {name, type, filled}[]}[]}
    "get-secrets", //          <space> <name> [<name> ...] [--field <field>]: the values of several items in one command line, as JSON on stdout, captured like get-secret's and never shown; ALL OR NOTHING, 4/5 naming what is absent and nothing printed   {space, values: {<name>: <value>}}
    "put-secrets", //          <space> --stdin: several items in one command line, {"items":[{name, fields}]} or one {name, fields} per line (rule 2); each written as put-secret writes it (rule 4), then READ BACK; exit 1 when one is not   {status: "filed"|"partial", collection, items: {item, status: "created"|"updated"|"unverified"|"failed"}[]}
  ],
});

/** The collaborator's side (the collaborator's Enterprise harness): what an installation reads in a
 *  project's space, through scripts/vault/project-space.mjs, which hands it to the module of the
 *  vault in use. Read only: a collaborator writes nothing in the organisation. */
export const PROJECT_SPACE = Object.freeze({
  capability: "vault",
  required: [
    "listProjectSpaceItems", // (project, {slugify}): {name, fields: Field[]}[]   3 refused session, 4 not shared with this person, 1 the spaces not all read
  ],
});
