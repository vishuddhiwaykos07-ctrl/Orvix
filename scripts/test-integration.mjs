import { loadEnvFile } from "node:process";
import { spawnSync } from "node:child_process";
try {
  loadEnvFile("apps/api/.env");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl || testUrl === process.env.DATABASE_URL)
  throw new Error(
    "Set TEST_DATABASE_URL to a separate, disposable database in apps/api/.env.",
  );
const dev = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null;
const test = new URL(testUrl);
if (
  dev &&
  dev.hostname === test.hostname &&
  dev.port === test.port &&
  dev.pathname === test.pathname
)
  throw new Error(
    "The test database must be different from the development database.",
  );
const env = {
  ...process.env,
  DATABASE_URL: testUrl,
  TEST_DATABASE_URL: testUrl,
  NODE_ENV: "test",
};
for (const [script, args] of [
  [
    "node_modules/prisma/build/index.js",
    ["migrate", "deploy", "--config", "apps/api/prisma.config.ts"],
  ],
  [
    "node_modules/vitest/vitest.mjs",
    [
      "run",
      "apps/api/src/auth.test.ts",
      "apps/api/src/core.test.ts",
      "apps/api/src/collaboration.test.ts",
    ],
  ],
]) {
  const result = spawnSync(process.execPath, [script, ...args], {
    env,
    stdio: "inherit",
  });
  if (result.status !== 0) process.exit(result.status || 1);
}
