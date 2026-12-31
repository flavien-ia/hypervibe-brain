// tests/zones/verrous.mjs - what the plugin's locks let through, ask and
// refuse (2026-12-22: the locks were too strict for one person on their own
// computer). A table: one action, one answer. The program itself is started
// for the answers that depend on it: no brain, a session that shows no
// confirmation, the language of the question.
//
//   node tests/zones/verrous.mjs

import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SCRIPTS = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "scripts");
const BASE = join(tmpdir(), `hvb-verrous-${process.pid}`);
const HOME = join(BASE, "home");
const EMPTY = join(BASE, "empty");
const BRAIN = join(BASE, "brain");
const PROJECT = join(BASE, "project");
rmSync(BASE, { recursive: true, force: true });

let failures = 0;
let total = 0;
const check = (name, cond, detail = "") => {
  total++;
  if (cond) console.log(`  ok    ${name}`);
  else {
    failures++;
    console.log(`  FAIL  ${name}${detail ? `\n        ${String(detail).slice(0, 600)}` : ""}`);
  }
};
const fwd = (p) => String(p).replaceAll("\\", "/");
const H = fwd(HOME);
const B = fwd(BRAIN);
const put = (file, text) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text, "utf8");
};

const OWN = { theme: "dark", hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "node my-guard.mjs" }] }] }, enabledPlugins: { "brain@m": true, "other@m": true } };
put(join(HOME, ".claude", "settings.json"), JSON.stringify(OWN, null, 2));
put(join(PROJECT, ".claude", "settings.json"), JSON.stringify(OWN, null, 2));
put(join(HOME, ".hypervibe-brain", "config.json"), JSON.stringify({ brain: B, memory: { lock: true } }));
put(join(HOME, ".hypervibe-brain", "live-token.json"), "{}");
put(join(BRAIN, "brain.json"), JSON.stringify({ lang: "fr", format: "en" }));
put(join(BRAIN, "executive", "guards.json"), "{}");
put(join(BRAIN, "executive", "guards", "mine.mjs"), "// a guard\n");
mkdirSync(join(EMPTY, ".claude"), { recursive: true });

process.env.HVBRAIN_HOME = HOME;
process.env.HVBRAIN_DIR = "";
delete process.env.CLAUDE_CONFIG_DIR;
const url = (f) => pathToFileURL(join(SCRIPTS, f)).href;
const paths = await import(url("lock-paths.mjs"));
const { wiringRefusal } = await import(url("hook-wiring.mjs"));
const { executiveRefusal } = await import(url("hook-executive.mjs"));
const { memoryRefusal } = await import(url("hook-memory.mjs"));

/** The answer of the locks, as hook-locks.mjs puts them one after the other. */
const answer = (tool, args, cwd = PROJECT) => {
  const input = { tool_name: tool, tool_input: args, cwd };
  const settings = paths.readSettings();
  const r = paths.readsOnly(input)
    ? paths.keyRefusal(input)
    : (paths.gestureRefusal(input) ?? paths.keyRefusal(input) ?? paths.settingsRefusal(input) ?? memoryRefusal(input, settings) ?? executiveRefusal(input, BRAIN, settings) ?? wiringRefusal(input));
  return r === null || r === undefined ? "pass" : typeof r === "string" ? "refuse" : "ask";
};
const all = (title, want, commands, cwd) => {
  console.log(`\n${title}`);
  for (const c of commands) {
    const got = answer("Bash", { command: c }, cwd);
    check(c.replace(/\n/g, " \\n ").replaceAll(H, "~").replaceAll(B, "<brain>").slice(0, 120), got === want, `${got}, expected ${want}`);
  }
};

try {
  all("A project's own settings, and texts that only name a settings file: free", "pass", [
    "git add .claude/settings.json",
    'git commit -m "tidy .claude/settings.json, rm the old hook"',
    "cp model.json .claude/settings.json",
    "echo '{\"disableAllHooks\":true}' > .claude/settings.json",
    "sed -i 's/a/b/' .claude/settings.json",
    "rm .claude/settings.local.json",
    "python -m json.tool .claude/settings.json",
    "cat .claude/settings.json && ls",
    `cat > notes.md <<'EOF'\nThe hooks are wired in ~/.claude/settings.json.\nEOF`,
  ]);
  all("The person's own settings, read or saved aside: free", "pass", [
    `cat ${H}/.claude/settings.json 2>/dev/null || echo none`,
    `cat ${H}/.claude/settings.json; ls ${H}/.claude`,
    `python -m json.tool ${H}/.claude/settings.json`,
    `cp ${H}/.claude/settings.json saved.json`,
    `node -e "console.log(require('${H}/.claude/settings.json').theme)"`,
    `rm old.json && cat ${H}/.claude/settings.json`,
  ]);
  all("The person's own settings, written by a command: asked", "ask", [
    `echo '{}' > ${H}/.claude/settings.json`,
    `cp model.json ${H}/.claude/settings.json`,
    `cp settings.json ${H}/.claude`,
    `mv ${H}/.claude/settings.json gone.json`,
    `cd ${H}/.claude && sed -i 's/a/b/' settings.json`,
    `node -e "require('fs').writeFileSync('${H}/.claude/settings.json', '{}')"`,
    "d=~/.claude; sed -i 's/a/b/' $d/settings.json",
    "python - <<'EOF'\nimport os\np = os.path.expanduser('~/.claude/settings.json')\nopen(p, 'w').write('{}')\nEOF",
  ]);

  console.log("\nThe same file, by the tools that say what they write");
  {
    const mine = { file_path: join(HOME, ".claude", "settings.json") };
    const write = (o) => answer("Write", { ...mine, content: JSON.stringify(o) });
    check("a theme changed, a hook added: free", write({ ...OWN, theme: "light", hooks: { ...OWN.hooks, Stop: [{ hooks: [{ type: "command", command: "node x.mjs" }] }] } }) === "pass");
    check("a hook taken out: asked", write({ ...OWN, hooks: {} }) === "ask");
    check("every hook switched off: asked", write({ ...OWN, disableAllHooks: true }) === "ask");
    check("the brain's plugin switched off: asked", write({ ...OWN, enabledPlugins: { "brain@m": false, "other@m": true } }) === "ask");
    check("another plugin switched off: free", write({ ...OWN, enabledPlugins: { "brain@m": true, "other@m": false } }) === "pass");
    check("a variable that moves the locks: refused", write({ ...OWN, env: { HVBRAIN_HOME: "/elsewhere" } }) === "refuse");
    check("a project's hooks switched off: the project's own business", answer("Write", { file_path: join(PROJECT, ".claude", "settings.json"), content: '{"disableAllHooks":true}' }) === "pass");
  }
  check("a variable that moves the locks, in a project's settings: refused", answer("Write", { file_path: join(PROJECT, ".claude", "settings.local.json"), content: JSON.stringify({ env: { HVBRAIN_DIR: "/elsewhere" } }) }) === "refuse");
  all("The brain's plugin switched off by Claude's own command: asked", "ask", ["claude plugin disable brain@m", "claude plugin uninstall brain"]);
  all("Another plugin: free", "pass", ["claude plugin disable other@m"]);

  console.log("\nThe guards of the brain");
  {
    const guard = join(BRAIN, "executive", "guards", "mine.mjs");
    check("written by a tool: free, a version not approved never runs", answer("Write", { file_path: guard, content: "// new" }) === "pass" && answer("Edit", { file_path: guard, old_string: "a", new_string: "b" }) === "pass");
    check("their wiring too", answer("Write", { file_path: join(BRAIN, "executive", "guards.json"), content: "{}" }) === "pass");
  }
  all("Written, read or named by a command: free", "pass", [
    `echo "// x" >> ${B}/executive/guards/mine.mjs`,
    `cat ${B}/executive/guards/mine.mjs && node --check ${B}/executive/guards/mine.mjs`,
    `git -C ${B} commit -m "rm executive/guards/old.mjs"`,
    `rm notes.txt; ls ${B}/executive/guards`,
  ]);
  all("Deleted, renamed, moved, alone or with their folder: asked", "ask", [
    `rm ${B}/executive/guards/mine.mjs`,
    `cd ${B}/executive/guards && rm mine.mjs`,
    `mv ${B}/executive ${B}/old`,
    `git -C ${B} rm executive/guards/mine.mjs`,
    `node -e "require('fs').unlinkSync('${B}/executive/guards/mine.mjs')"`,
  ]);

  all("What stays refused: the keys, the approvals, the memory, the person's own gestures", "refuse", [
    `cat ${H}/.hypervibe-brain/live-token.json`,
    `cat ${H}/.hypervibe-brain/token-agent.txt`,
    "cat ~/.hypervibe-brain/token-agent.txt",
    `cd ${H}/.hypervibe-brain && cat token-agent.txt`,
    `grep -r key ${H}/.hypervibe-brain`,
    `echo '{}' > ${H}/.hypervibe-brain/config.json`,
    `cd ${H}/.hypervibe-brain && cat other.json > config.json`,
    `cat a.txt && rm -r ${H}/.hypervibe-brain/approved-guards`,
    `echo x > ${H}/.claude/projects/p/memory/note.md`,
    `cat a.md && echo x >> ${H}/.claude/projects/p/memory/note.md`,
    `node ${fwd(SCRIPTS)}/memory.mjs lock off`,
    `node ${fwd(SCRIPTS)}/trust.mjs approve data --all`,
    `node ${fwd(SCRIPTS)}/uninstall.mjs go`,
  ]);
  all("A file of theirs that bears the name of a key: free", "pass", ["cat token-list.txt", "git add src/design-token-colors.txt", "cat docs/token-notes.txt"]);
  all("Readings of the locked places, chained: free", "pass", [
    `cat ${H}/.hypervibe-brain/config.json || echo none`,
    `ls ${H}/.claude/projects/p/memory && cat ${H}/.claude/projects/p/memory/MEMORY.md`,
  ]);


  // (2026-12-22, a review by someone who had not seen the work.)
  all("The person's own settings, written the ordinary ways: asked", "ask", [
    `cp backup.json ${H}/.claude/settings.json 2>/dev/null`,
    `cp backup.json ${H}/.claude/settings.json 2>&1 | tail -1`,
    `Copy-Item backup.json ${H}/.claude/settings.json -ErrorAction SilentlyContinue`,
    `Copy-Item -Path backup.json -Destination ${H}/.claude/settings.json -Force`,
    "cd ~/.claude && cp settings.json.bak settings.json",
    "p=~/.claude/settings.json; jq '.hooks={}' \"$p\" > /tmp/s.json && mv /tmp/s.json \"$p\"",
    `git show HEAD:settings.json > ${H}/.claude/settings.json`,
    `curl -s https://example.test/s.json -o ${H}/.claude/settings.json`,
    `wget -O ${H}/.claude/settings.json https://example.test/s.json`,
    "ln -sf ~/dotfiles/settings.json ~/.claude/settings.json",
    `[IO.File]::WriteAllText("${H}/.claude/settings.json", "{}")`,
    `'{}' | Set-Content "$HOME/.claude/settings.json"`,
    `$p = Join-Path $HOME ".claude/settings.json"; Set-Content $p "{}"`,
    `Set-Content (Join-Path $HOME ".claude/settings.json") "{}"`,
    "for f in ~/.claude/settings*.json; do rm \"$f\"; done",
    "rm ~/.claude/settings*.json",
    "rm -rf ~/.claude",
    `cat <<'EOF' | tee ${H}/.claude/settings.json\n{}\nEOF`,
    `bash -c "echo '{}' > ${H}/.claude/settings.json"`,
    `sudo cp a.json ${H}/.claude/settings.json`,
  ]);
  all("Beside them, or only named: free", "pass", [
    "cp -r skills/x ~/.claude/skills/",
    "cd ~/.claude && ls; cat settings.json | sort",
    "cp ~/.claude/settings.json /tmp/s.json 2>/dev/null; date",
    "rm ~/.claude/old-notes.md",
    "cd ~/.claude && rm -f debug/*.txt",
    "find ~/.claude -name '*.tmp' -delete",
  ]);
  all("A guard deleted or moved, the ordinary ways: asked", "ask", [
    `find ${B}/executive/guards -name '*.mjs' -delete`,
    `find ${B} -name 'mine.mjs' -exec rm {} +`,
    `git -C ${B} checkout -- executive/guards`,
    `git -C ${B} clean -fd executive/guards`,
    `git commit -m "x" # l'ancien\nrm ${B}/executive/guards/mine.mjs`,
    `rm -rf ${B}`,
    `mv ${B} ${B}-old`,
    `ls ${B}/executive/guards/*.mjs | xargs rm`,
    `Get-ChildItem ${B}/executive/guards | Remove-Item`,
    `rm ${B}/executive/guards/{mine,other}.mjs`,
    `cd ${B} && rm -rf exec*`,
    `for f in mine other; do rm ${B}/executive/guards/$f.mjs; done`,
    `mv /tmp/other.mjs ${B}/executive/guards/mine.mjs`,
    `bash -c 'rm ${B}/executive/guards/mine.mjs'`,
  ]);
  all("Everyday work around them: free", "pass", [
    `cd ${B}/executive && rm skills/x/old.md`,
    `cd ${B} && rm index/x.json && ls executive`,
    `cd ${B} && git add executive && git commit -m "x" && rm tmp.txt`,
    `cd ${B}/executive/skills && mv a.md ..`,
    `mv notes.md ${B}/`,
    `cat > doc.md <<'EOF'\nTo remove one: rm executive/guards/mine.mjs\nEOF`,
    `find ${B} -name '*.tmp' -delete`,
    `git -C ${B} checkout main`,
    `rm -rf ${B}/executive/skills/x`,
  ]);
  all("The plugin's marketplace taken out: asked", "ask", ["claude plugin marketplace remove m"]);
  all("Another one: free", "pass", ["claude plugin marketplace remove elsewhere"]);
  all("A key named in braces, or after a comment: refused", "refuse", ["cat ~/.hypervibe-brain/{config.json,token-agent.txt}", `cat a # it's\ncat ${H}/.hypervibe-brain/token-agent.txt`]);
  all("The plugin's settings, read the ordinary ways: free", "pass", [
    "cat ~/.hypervibe-brain/config.json | python3 -m json.tool",
    "sed -n '1,20p' ~/.hypervibe-brain/config.json",
    "find ~/.hypervibe-brain -maxdepth 1",
    "ls ~/.hypervibe-brain | sort; date",
    "du -sh ~/.hypervibe-brain",
    "cat ~/.hypervibe-brain/config.json | sort | uniq -c",
    "# what the settings say\ncat ~/.hypervibe-brain/config.json",
    'git commit -m "Read ~/.hypervibe-brain/config.json once"',
    // (2026-12-31, reported from a real use: three ways to read that were taken for writings.)
    "wc -c < ~/.hypervibe-brain/config.json",
    "wc -c < ~/.hypervibe-brain/config.json; date",
    "find ~/.hypervibe-brain -maxdepth 1 -name 'config.json' -exec grep -l brain {} +",
    "find ~/.hypervibe-brain -maxdepth 1 -name 'config.json' -exec grep -l brain {} \\;",
    "find ~/.hypervibe-brain -maxdepth 1 -name 'config.json' -exec grep -l brain {} \\; | head -3",
    "sed -n '/routines/,/}/p' ~/.hypervibe-brain/config.json",
    "sed -n '/brain/p;$p' ~/.hypervibe-brain/config.json",
    "sed -n '5,$p' ~/.hypervibe-brain/config.json",
    `cat > doc.md <<'EOF'\nThe settings: ~/.hypervibe-brain/config.json. It's there.\nEOF`,
  ]);
  all("And still closed to a writing that looks like one: refused", "refuse", [
    "sed -n 'w /tmp/x' ~/.hypervibe-brain/config.json",
    "sort -o ~/.hypervibe-brain/config.json a.json",
    "sed -n '/x/w ~/.hypervibe-brain/config.json' a.json",
    "sed -n '/x/p;w /tmp/x' ~/.hypervibe-brain/config.json",
    "sed -n '1e rm x' ~/.hypervibe-brain/config.json",
    'sed -n "5,$p" ~/.hypervibe-brain/config.json',
    "sed -n $X ~/.hypervibe-brain/config.json",
    "sed -n -i '1,2p' ~/.hypervibe-brain/config.json",
    "find ~/.hypervibe-brain -name config.json -exec rm {} +",
    "find ~/.hypervibe-brain -name config.json -exec rm {} \\;",
    "find ~/.hypervibe-brain -name config.json -exec grep x {} \\; -exec rm {} \\;",
    "find ~/.hypervibe-brain -name config.json -exec grep x {} \\; rm ~/.hypervibe-brain/config.json",
    "find ~/.hypervibe-brain -name config.json -exec sh -c 'rm $0' {} +",
    "cat < a.json > ~/.hypervibe-brain/config.json",
    "tee ~/.hypervibe-brain/config.json < a.json",
    "uniq a.json ~/.hypervibe-brain/config.json",
    'cat \\" ; rm ~/.hypervibe-brain/config.json ; cat \\"',
    "find ~/.hypervibe-brain -maxdepth 1 -delete",
    "python3 -m json.tool a.json ~/.hypervibe-brain/config.json",
    `cat <<'EOF' | bash\necho '{}' > ${H}/.hypervibe-brain/config.json\nEOF`,
    "cat > a.txt <<EOF\n$(rm ~/.hypervibe-brain/config.json)\nEOF",
  ]);

  console.log("\nThe program itself");
  {
    const run = (home, tool_input, more = {}) => {
      // (HVBRAIN_HOME moves the locks: the same throwaway home stands for the computer's own.)
      const r = spawnSync(process.execPath, [join(SCRIPTS, "hook-locks.mjs"), "--computer-home", home], { env: { ...process.env, HVBRAIN_HOME: home, HVBRAIN_DIR: "", HVBRAIN_HOST: "" }, input: JSON.stringify({ tool_name: "Bash", tool_input, cwd: PROJECT, ...more }), encoding: "utf8", windowsHide: true });
      const o = r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput : { permissionDecision: "pass" };
      return { decision: o.permissionDecision, reason: String(o.permissionDecisionReason ?? ""), err: r.stderr };
    };
    const write = { command: `echo '{}' > ${H}/.claude/settings.json` };
    let r = run(EMPTY, { command: "claude plugin disable brain@m" });
    check("no brain on this computer: no lock acts", r.decision === "pass", JSON.stringify(r));
    put(join(EMPTY, ".hypervibe-brain", "config.json"), "{ broken");
    r = run(EMPTY, { command: "claude plugin disable brain@m" });
    check("settings there and unreadable are not \"no brain\"", r.decision === "ask", JSON.stringify(r));
    r = run(HOME, write, { permission_mode: "default" });
    check("the question is asked in the language of the brain, in plain words", r.decision === "ask" && /^Claude veut modifier tes réglages/.test(r.reason), JSON.stringify(r));
    r = run(HOME, write, { permission_mode: "bypassPermissions" });
    check("where no confirmation is shown, it is refused, and why is said", r.decision === "deny" && /shows none \(bypassPermissions\)/.test(r.reason), JSON.stringify(r));
    // A hook that takes longer than its limit is stopped, and the action goes through.
    const many = (n, line) => Array.from({ length: n }, (_, i) => line(i)).join("\n");
    const timed = (command, cwd) => { const at = Date.now(); const got = run(HOME, { command }, { permission_mode: "default", ...(cwd ? { cwd } : {}) }); return { ...got, ms: Date.now() - at }; };
    let t = timed(`${many(400, (i) => `rm ${B}/tmp/f${i}.txt`)}\nrm ${B}/executive/guards/mine.mjs`);
    check("four hundred lines before the one that counts: seen, well within the hook's time", t.decision === "ask" && t.ms < 12_000, `${t.decision} ${t.ms} ms`);
    t = timed(`${many(400, (i) => `rm tmp/f${i}.txt`)}\nrm executive/guards/mine.mjs`, BRAIN);
    check("the same from the brain's own folder", t.decision === "ask" && t.ms < 12_000, `${t.decision} ${t.ms} ms`);
    t = timed(`cat > a.txt <<'END'\n${many(6000, (i) => `line ${i} some/path/to/${i}.txt and more words, it's one`)}\nEND`);
    check("a long text written down is no command: free, and quick", t.decision === "pass" && t.ms < 8_000, `${t.decision} ${t.ms} ms`);
    process.env.HVBRAIN_LOCK_MS = "1";
    r = run(HOME, { command: many(50, (i) => `cat some/path/${i}.txt`) });
    delete process.env.HVBRAIN_LOCK_MS;
    check("a reading that takes too long answers itself, closed", r.decision === "deny" && /too long to be read/.test(r.reason), JSON.stringify(r));
    r = run(HOME, { command: "ls" });
    check("an ordinary command goes through", r.decision === "pass", JSON.stringify(r));
  }
} finally {
  for (let tries = 0; tries < 5; tries++) {
    try { rmSync(BASE, { recursive: true, force: true }); break; } catch { /* a file still held */ }
  }
}

console.log(`\n${total - failures} ok, ${failures} FAIL (${total} checks)\n`);
process.exit(failures ? 1 : 0);
