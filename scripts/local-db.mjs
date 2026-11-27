import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  unlinkSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { randomBytes } from "node:crypto";

// Optional developer helper. Never modifies an existing PostgreSQL service.
const bin = process.argv[2];
if (!bin)
  throw new Error(
    "Pass the PostgreSQL bin directory, e.g. node scripts/local-db.mjs D:/sql/bin",
  );
const root = resolve(".local");
const data = join(root, "postgres");
const settingsPath = join(root, "database.json");
mkdirSync(root, { recursive: true });
const settings = existsSync(settingsPath)
  ? JSON.parse(readFileSync(settingsPath, "utf8"))
  : { password: randomBytes(32).toString("hex"), port: 55432 };
if (!existsSync(settingsPath))
  writeFileSync(settingsPath, JSON.stringify(settings), { mode: 0o600 });
const run = (name, args, extra = {}) => {
  const result = spawnSync(
    join(bin, `${name}${process.platform === "win32" ? ".exe" : ""}`),
    args,
    { stdio: "inherit", windowsHide: true, ...extra },
  );
  if (result.status !== 0)
    throw new Error(
      `${name} failed (${result.status}): ${result.error?.message || ""}`,
    );
};
if (!existsSync(join(data, "PG_VERSION"))) {
  const passwordFile = join(root, "init-password");
  writeFileSync(passwordFile, settings.password, { mode: 0o600 });
  try {
    run("initdb", [
      "-D",
      data,
      "-U",
      "git",
      "--pwfile",
      passwordFile,
      "--auth=scram-sha-256",
      "--encoding=UTF8",
      "--locale=C",
    ]);
  } finally {
    unlinkSync(passwordFile);
  }
}
const status = spawnSync(
  join(bin, process.platform === "win32" ? "pg_ctl.exe" : "pg_ctl"),
  ["-D", data, "status"],
  { windowsHide: true, stdio: "ignore" },
);
if (status.status !== 0)
  run("pg_ctl", [
    "-D",
    data,
    "-l",
    join(root, "postgres.log"),
    "-o",
    `-p ${settings.port} -h 127.0.0.1`,
    "-w",
    "start",
  ]);
const env = { ...process.env, PGPASSWORD: settings.password };
for (const database of ["git_platform", "git_platform_test"]) {
  const check = spawnSync(
    join(bin, process.platform === "win32" ? "psql.exe" : "psql"),
    [
      "-h",
      "127.0.0.1",
      "-p",
      String(settings.port),
      "-U",
      "git",
      "-d",
      "postgres",
      "-tAc",
      `SELECT 1 FROM pg_database WHERE datname='${database}'`,
    ],
    { env, encoding: "utf8", windowsHide: true },
  );
  if (check.status !== 0)
    throw new Error("Unable to connect to the isolated database");
  if (check.stdout.trim() !== "1")
    run(
      "createdb",
      ["-h", "127.0.0.1", "-p", String(settings.port), "-U", "git", database],
      { env },
    );
}
const envPath = resolve("apps/api/.env");
if (!existsSync(envPath))
  writeFileSync(
    envPath,
    `DATABASE_URL="postgresql://git:${settings.password}@127.0.0.1:${settings.port}/git_platform"\nTEST_DATABASE_URL="postgresql://git:${settings.password}@127.0.0.1:${settings.port}/git_platform_test"\nWEB_ORIGIN="http://localhost:5173"\nPORT=4000\nNODE_ENV=development\n`,
    { mode: 0o600 },
  );
else
  console.log(
    "Existing apps/api/.env preserved. Update its URLs to use this instance if desired.",
  );
console.log(
  `Isolated PostgreSQL is running on 127.0.0.1:${settings.port}. Local credentials are in ignored .local/database.json.`,
);
