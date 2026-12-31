// Checks for npm run env:local and the .env files, run by ci-smoke: no network, no Supabase.
// What each one guards against is in its message.
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, writeFileSync, rmSync, copyFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseStatus, envFile, appUrl, FROM_STATUS } from "./local-env.mjs";

const results = [];
const check = (name, fn) => { fn(); results.push(name); };

check(".env.local is never tracked", () => {
  assert.match(readFileSync(".gitignore", "utf8"), /^\.env\*$/m);
  const tracked = execFileSync("git", ["ls-files"], { encoding: "utf8" }).split("\n");
  assert.deepEqual(tracked.filter((f) => /(^|\/)\.env/.test(f) && f !== ".env.example"), []);
});
check("env:local maps every name the app reads", () => {
  const status = Object.fromEntries(Object.values(FROM_STATUS).map((k) => [k, `v-${k}`]));
  const { names, text } = envFile(parseStatus(Object.entries(status).map(([k, v]) => `${k}="${v}"`).join("\n")), {});
  for (const n of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "DATABASE_URL", "S3_ENDPOINT", "S3_BUCKET", "S3_REGION", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY", "FILELAYER_PUBLIC_URL", "CRON_SECRET"]) {
    assert.ok(names.includes(n), `${n} missing`);
  }
  assert.match(text, /^S3_ENDPOINT=v-STORAGE_S3_URL$/m);
  assert.match(text, /^CRON_SECRET=[0-9a-f]{64}$/m);
});
check("env:local refuses a status without the stack's keys", () => {
  assert.throws(() => envFile(parseStatus('API_URL="x"'), {}), /npx supabase start/);
});
check("env:local public URL: Codespace, then localhost", () => {
  assert.equal(appUrl({ CODESPACE_NAME: "a-b", GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN: "app.github.dev" }), "https://a-b-3000.app.github.dev");
  assert.equal(appUrl({ CODESPACE_NAME: "a-b" }), "http://localhost:3000");
  assert.equal(appUrl({}), "http://localhost:3000");
});
// Run from a folder with a space in its name too: there, a wrong main-module test makes the
// script end with rc 0 and do nothing.
for (const [label, sub] of [["", "envlocal-"], [" (from a path with a space)", "env local-"]]) {
  check(`env:local never replaces an .env.local${label}`, () => {
    const dir = mkdtempSync(join(tmpdir(), sub));
    try {
      copyFileSync("scripts/local-env.mjs", join(dir, "local-env.mjs"));
      writeFileSync(join(dir, ".env.local"), "KEEP=1\n");
      const r = spawnSync(process.execPath, [join(dir, "local-env.mjs")], { cwd: dir, encoding: "utf8" });
      assert.equal(r.status, 1);
      assert.match(r.stderr, /already there/, "refused for another reason, or did not run at all");
      assert.equal(readFileSync(join(dir, ".env.local"), "utf8"), "KEEP=1\n");
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}

for (const name of results) console.log(`env: ${name} ok`);
