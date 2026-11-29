// push-summary.mjs - What the window that collects a project's keys (interactive.mjs collect-env)
// tells its reader, read from the output of the harness's push-env-vars.mjs, which speaks to
// Claude, not to the reader.
//
//   "[host] Pushing to <host> (...)"               the values went online (solo, administrator)
//   "[host] Pushed to <host> (previews only)..."   a collaborator without the right to publish:
//                                                  the previews only, whoever publishes sets
//                                                  them in production
//   "[host] Pushed to <host> (production, ...)"    a collaborator who may publish
//   "Skipping ..." or "local .env only"            the folder is linked to no site
//
// The host's name comes from that line: never composed here.

/**
 * @param {string} raw the helper's standard output and error
 * @returns {{ key: "collectSavedHost" | "collectSavedPreviews" | "collectSavedLocal", host: string }}
 */
export function pushSummary(raw) {
  const online = /^\[[a-z]+\] Push(?:ing|ed) to (.+?)(?: \(| via |\.|$)/im.exec(raw);
  if (!online || /Skipping|local \.env only/i.test(raw)) return { key: "collectSavedLocal", host: "" };
  const previewsOnly = /^\[[a-z]+\] Pushed to .+? \(previews only\)/im.test(raw);
  return { key: previewsOnly ? "collectSavedPreviews" : "collectSavedHost", host: online[1] };
}
