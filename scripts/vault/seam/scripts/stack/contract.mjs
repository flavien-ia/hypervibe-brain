// contract.mjs - The vault's share of the harness's stack contract, for a plugin that has no stack.
//
// A Hypervibe harness chooses each of its capabilities (a vault, a host, a database...) through
// scripts/stack/: contract.mjs says what they agree on, resolve.mjs which module answers. The vault
// module (C:/DEV/hypervibe-vault/vault) asks those two files for its provider. A plugin that carries
// the vault and nothing else of the harness (Hypervibe Brain) gets this reduced pair instead, from
// the module's host/ folder: the vault is its only capability, and what is written here is, word for
// word in its values, what the harness's own contract says of the vault. A harness never receives
// this file: it has its own (vendor.mjs refuses to replace it).

/** Exit codes, shared by every facade: the same numbers as the harness's contract. */
export const EXIT = Object.freeze({
  OK: 0,
  ERROR: 1,
  LOCKED: 2,
  EXPIRED: 3,
  NOT_FOUND: 4,
  FIELD_NOT_FOUND: 5,
  /** The provider cannot do this verb. The error carries the manual procedure. */
  UNSUPPORTED: 6,
  /** The chosen provider has no module in this plugin, or is not set up. */
  NOT_CONFIGURED: 7,
});

/** The one capability of this plugin. scope "machine": chosen once for the computer, in
 *  ~/.hypervibe/stack.json, the same file every Hypervibe harness of the computer reads. */
export const CAPABILITIES = Object.freeze({
  vault: { scope: "machine", fallback: "bitwarden" },
});

/** A provider name is a folder name chosen by a manifest: it never carries a path. */
export const PROVIDER_NAME = /^[a-z0-9][a-z0-9-]{0,40}$/;

/** The one error shape of the seam: a message for the person, an exit code for the caller. */
export class ProviderError extends Error {
  constructor(code, message, extra = {}) {
    super(message);
    this.name = "ProviderError";
    this.code = code;
    Object.assign(this, extra);
  }
}

/** What a module throws for a verb its provider cannot do, with the way to do it by hand. */
export function unsupported(provider, verb, procedure) {
  return new ProviderError(EXIT.UNSUPPORTED, `${provider} cannot do "${verb}" through the harness.`, { verb, procedure });
}
