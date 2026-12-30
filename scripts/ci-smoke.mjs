// CI smoke: the built app answers, and the file routes refuse a request without a session
// at once instead of hanging. No network beyond this machine; the env holds placeholders only.
import { spawn } from "node:child_process";
import { deepStrictEqual } from "node:assert";
import { publicUrl } from "../lib/public-url.ts";

// The public address: FILELAYER_PUBLIC_URL first, then Vercel's production domain, else none.
for (const [env, want] of [[{}, undefined], [{ VERCEL_PROJECT_PRODUCTION_URL: "demo.example.com" }, "https://demo.example.com"], [{ FILELAYER_PUBLIC_URL: "https://files.example.com", VERCEL_PROJECT_PRODUCTION_URL: "demo.example.com" }, "https://files.example.com"], [{ FILELAYER_PUBLIC_URL: "", VERCEL_PROJECT_PRODUCTION_URL: "demo.example.com" }, "https://demo.example.com"]]) {
  deepStrictEqual(publicUrl(env), want, `publicUrl(${JSON.stringify(env)})`);
}
console.log("smoke: public URL ok");

const port = 3100;
const base = `http://127.0.0.1:${port}`;
const server = spawn("npx", ["next", "start", "-p", String(port)], { stdio: ["ignore", "inherit", "inherit"] });
const stop = (code) => { server.kill(); process.exit(code); };

const get = (path, ms) => fetch(base + path, { redirect: "manual", signal: AbortSignal.timeout(ms) });

let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { await get("/", 2000); up = true; } catch { await new Promise((r) => setTimeout(r, 500)); }
}
if (!up) { console.error("smoke: the server did not answer within 30 s"); stop(1); }

const checks = [
  ["/", [200]],
  ["/api/filelayer/files", [401]],
  ["/api/filelayer/no-such-route", [404]],
];
let failed = 0;
for (const [path, expected] of checks) {
  const t0 = Date.now();
  try {
    const r = await get(path, 5000);
    await r.body?.cancel();
    const ok = expected.includes(r.status);
    console.log(`smoke: ${path} ${r.status} in ${Date.now() - t0} ms ${ok ? "ok" : `FAIL (expected ${expected.join(" or ")})`}`);
    if (!ok) failed++;
  } catch (e) {
    console.log(`smoke: ${path} FAIL, ${e.name} after ${Date.now() - t0} ms`);
    failed++;
  }
}
stop(failed ? 1 : 0);
