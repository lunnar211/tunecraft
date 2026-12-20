// Backend-stack guard tests: env-gated integrations, no secrets in
// code, CI + OpenCode config present. Source assertions, no network.
import { readFileSync, existsSync } from "node:fs";
import assert from "node:assert";

const read = (p) => readFileSync(p, "utf8");

// OpenCode config: schema + instructions, no keys.
const oc = JSON.parse(read("opencode.json"));
assert.equal(oc.$schema, "https://opencode.ai/config.json");
assert.ok(oc.instructions.includes("docs/BACKEND-STACK.md"));
assert.ok(!JSON.stringify(oc).match(/api[_-]?key|secret|token/i), "opencode.json must hold no keys");

// CI workflow: npm ci + cache + build, dummy env only.
const ci = read("docs/github-ci.yml");
assert.match(ci, /npm ci/);
assert.match(ci, /cache: npm/);
assert.match(ci, /npm run build/);
assert.ok(!ci.match(/secrets\.(?!GITHUB_TOKEN)/), "CI must not need repo secrets");

// Backend doc covers all six services.
const doc = read("docs/BACKEND-STACK.md");
for (const s of ["OpenCode", "GitHub", "Neon", "Cloudflare", "PostHog", "Dodo"]) {
  assert.ok(doc.includes(s), `BACKEND-STACK.md missing ${s}`);
}

// .env.example: names only, no real-looking secret values.
if (existsSync(".env.example")) {
  for (const line of read(".env.example").split("\n")) {
    const m = line.match(/^([A-Z_]+)=(.+)$/);
    if (m && /KEY|SECRET|TOKEN/.test(m[1])) {
      assert.ok(
        /your-|example|placeholder|^$/.test(m[2]),
        `.env.example ${m[1]} looks like a real value`
      );
    }
  }
}

// PostHog privacy guards (only where integrated).
const phPath = ["src/lib/posthog.ts", "lib/posthog.ts"].find(existsSync);
if (phPath) {
  const ph = read(phPath);
  assert.match(ph, /NEXT_PUBLIC_POSTHOG_KEY/);
  assert.match(ph, /NEXT_PUBLIC_POSTHOG_HOST/);
  assert.match(ph, /doNotTrack/);
  assert.match(ph, /globalPrivacyControl/);
  assert.ok(!/\.identify\(|autocapture:\s*true|disable_session_recording:\s*false/.test(ph), "no identify/autocapture/recording");
  assert.match(ph, /split\("\?"\)/, "query strings stripped");
}

// Neon standby guards: env-gated, SELECT 1 only, no data path.
const neonPath = ["src/lib/neonHealth.ts","lib/neon-health.ts"].find(existsSync);
assert.ok(neonPath, "neon health module exists");
const neon = read(neonPath);
assert.match(neon, /DATABASE_URL/);
assert.match(neon, /SELECT 1/);
assert.ok(!/INSERT|UPDATE|DELETE|DROP/i.test(neon.replace(/\/\/[\s\S]*?(?=\n\S|$)/g,"")), "neon path is read-only health");
assert.match(doc, /Database matrix/);
console.log("backend-stack tests passed");
