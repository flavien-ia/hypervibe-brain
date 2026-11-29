// vault-rules.mjs - What the machine's vault module adds to the CLAUDE.md catalogue (lot 8, step 7d):
// the vault's line of the global block names the vault the person uses, and lives in its module, no
// longer in the catalogue (scripts/rules/rules.mjs), which names no vault.

import { loadModule } from "../stack/resolve.mjs";

/** The entries the machine's vault module adds ({id, scope, text, previousShas}). `home`: where the
 *  machine's stack manifest is read (a recette's own). Nothing when no module resolves: an installed
 *  line then reads as "unknown", which the engine keeps untouched. */
export async function vaultRules({ home } = {}) {
  try {
    const { module } = await loadModule("vault", home ? { home } : {});
    return typeof module?.rules === "function" ? module.rules() : [];
  } catch {
    return [];
  }
}
