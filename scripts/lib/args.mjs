// args.mjs - A tiny command line reader: positional arguments, and options
// written `--name value`, `--name=value` or `--flag`.

/**
 * Reads argv. `flags` lists the options that take no value.
 * Returns { _: [positional...], name: value... }.
 */
export function parseArgs(argv, { flags = [] } = {}) {
  const out = { _: [] };
  const flagSet = new Set(flags);
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      const name = eq >= 0 ? a.slice(2, eq) : a.slice(2);
      if (eq >= 0) out[name] = a.slice(eq + 1);
      else if (flagSet.has(name)) out[name] = true;
      else if (i + 1 < argv.length) {
        out[name] = argv[i + 1];
        i += 1;
      } else out[name] = true;
    } else out._.push(a);
  }
  return out;
}

/** A comma-separated option as a list, empty values dropped. */
export function listOption(v) {
  if (v === undefined || v === null || v === true) return [];
  return String(v)
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

/** Prints a message on stderr and exits with code 2 (usage). */
export function usage(message) {
  process.stderr.write(`${message}\n`);
  process.exit(2);
}
