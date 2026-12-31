// npm run env:local: writes .env.local for the local Supabase stack that `npx supabase start`
// runs, from what `npx supabase status -o env` prints. It prints the names it wrote, never a
// value, and it never replaces an .env.local that is already there.
import { spawnSync } from "node:child_process";
import { existsSync, realpathSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";

export const TARGET = ".env.local";

// What this app reads, from what the local stack reports.
export const FROM_STATUS = {
  NEXT_PUBLIC_SUPABASE_URL: "API_URL",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "PUBLISHABLE_KEY",
  DATABASE_URL: "DB_URL",
  S3_ENDPOINT: "STORAGE_S3_URL",
  S3_REGION: "S3_PROTOCOL_REGION",
  S3_ACCESS_KEY_ID: "S3_PROTOCOL_ACCESS_KEY_ID",
  S3_SECRET_ACCESS_KEY: "S3_PROTOCOL_ACCESS_KEY_SECRET",
};

export function parseStatus(text) {
  const out = {};
  for (const line of text.split("\n")) {
    const m = /^([A-Z0-9_]+)=(?:"(.*)"|(.*))$/.exec(line.trim());
    if (m) out[m[1]] = m[2] ?? m[3];
  }
  return out;
}

// The address people open the app at: the forwarded port in a Codespace, localhost elsewhere.
export function appUrl(env) {
  const port = env.PORT || "3000";
  if (env.CODESPACE_NAME && env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN) {
    return `https://${env.CODESPACE_NAME}-${port}.${env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}`;
  }
  return `http://localhost:${port}`;
}

export function envFile(status, env) {
  const missing = Object.values(FROM_STATUS).filter((k) => !status[k]);
  if (missing.length) throw new Error(`npx supabase status did not print ${missing.join(", ")}: is the stack running (npx supabase start)?`);
  const values = Object.fromEntries(Object.entries(FROM_STATUS).map(([name, key]) => [name, status[key]]));
  values.S3_BUCKET = "app-files"; // created by supabase/config.jsonc
  values.FILELAYER_PUBLIC_URL = appUrl(env);
  values.CRON_SECRET = randomBytes(32).toString("hex");
  const lines = [
    "# Written by npm run env:local for the local Supabase stack (npx supabase start).",
    "# These keys only reach that stack, on this machine or in this codespace.",
    "# Never use them for a hosted Supabase project. Do not commit this file (.gitignore has .env*).",
    ...Object.entries(values).map(([k, v]) => `${k}=${v}`),
    "",
  ];
  return { names: Object.keys(values), text: lines.join("\n") };
}

// import.meta.url is the real path, URL-encoded. Compared with "file://" + argv[1], a path with a
// space or through a symlink (macOS's /var is one) never matched, and the script ended with rc 0
// having done nothing. So: the real path of argv[1], as a file URL.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  if (existsSync(TARGET)) {
    console.error(`${TARGET} is already there, so nothing was written. Delete it first to write a new one.`);
    process.exit(1);
  }
  const r = spawnSync("npx", ["supabase", "status", "-o", "env"], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
  if (r.status !== 0) { console.error("npx supabase status failed: start the stack with npx supabase start."); process.exit(1); }
  const { names, text } = envFile(parseStatus(r.stdout), process.env);
  writeFileSync(TARGET, text, { mode: 0o600, flag: "wx" });
  console.log(`Wrote ${TARGET} with ${names.join(", ")}.`);
}
