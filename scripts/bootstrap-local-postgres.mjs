/**
 * Starts an embedded PostgreSQL for local Video Studio browser work when no system DB exists.
 * Does not destroy existing .local-postgres data. Writes .env.local only if missing.
 */
import { createServer } from "node:net";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { Client } from "pg";

const root = process.cwd();
const dataDir = join(root, ".local-postgres", "data");
const envPath = join(root, ".env.local");
const connectionPath = join(root, ".local-postgres", "connection.json");
const password = "local-dev-password";
const appPassword = "local-app-password";
const workerPassword = "local-worker-password";
const migratorPassword = "local-migrator-password";

async function freePort() {
  const server = createServer();
  await new Promise((ok, fail) => { server.once("error", fail); server.listen(0, "127.0.0.1", () => ok()); });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No free port");
  await new Promise((ok, fail) => server.close((error) => (error ? fail(error) : ok())));
  return address.port;
}

const existingEnv = existsSync(envPath) ? await readFile(envPath, "utf8") : "";
const databaseUrl = existingEnv.match(/^DATABASE_URL\s*=\s*["']?([^"'\r\n]+)["']?\s*$/m)?.[1];
const configuredPort = databaseUrl ? Number(new URL(databaseUrl).port) : 0;
const savedConnection = existsSync(connectionPath)
  ? JSON.parse(await readFile(connectionPath, "utf8"))
  : undefined;
const port = Number(process.env.LOCAL_PG_PORT) || configuredPort || Number(savedConnection?.port) || await freePort();
await mkdir(join(root, ".local-postgres"), { recursive: true });
const embedded = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password,
  port,
  persistent: true,
  autoRehydrateSymlinks: true,
  onLog: (message) => console.info(`[local-pg] ${message}`),
});

if (!existsSync(join(dataDir, "PG_VERSION"))) await embedded.initialise();
await embedded.start();

const admin = new Client({ host: "127.0.0.1", port, user: "postgres", password, database: "postgres" });
await admin.connect();
await admin.query("SELECT 1");

async function ensureRole(name, rolePassword) {
  const exists = await admin.query("SELECT 1 FROM pg_roles WHERE rolname=$1", [name]);
  if (!exists.rowCount) {
    await admin.query(`CREATE ROLE ${name} LOGIN PASSWORD '${rolePassword}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`);
  } else {
    await admin.query(`ALTER ROLE ${name} WITH LOGIN PASSWORD '${rolePassword}'`);
  }
}

await ensureRole("uas_app", appPassword);
await ensureRole("uas_migrator", migratorPassword);
await ensureRole("uas_video_worker", workerPassword);
await admin.query("GRANT CONNECT ON DATABASE postgres TO uas_app, uas_migrator, uas_video_worker");
await admin.query("GRANT ALL ON SCHEMA public TO uas_migrator");
await admin.query("GRANT USAGE ON SCHEMA public TO uas_app");
await admin.query("ALTER ROLE uas_migrator WITH CREATEDB");

const adminUrl = `postgresql://postgres:${password}@127.0.0.1:${port}/postgres?schema=public`;
const appUrl = `postgresql://uas_app:${appPassword}@127.0.0.1:${port}/postgres?schema=public`;
const migratorUrl = `postgresql://uas_migrator:${migratorPassword}@127.0.0.1:${port}/postgres?schema=public`;
const workerUrl = `postgresql://uas_video_worker:${workerPassword}@127.0.0.1:${port}/postgres?schema=public`;

const prismaCli = resolve("node_modules/prisma/build/index.js");
const migration = spawnSync(process.execPath, [prismaCli, "migrate", "deploy"], {
  cwd: root,
  encoding: "utf8",
  env: { ...process.env, MIGRATION_DATABASE_URL: adminUrl, DATABASE_URL: appUrl },
  timeout: 120_000,
});
if (migration.status !== 0) {
  console.error(migration.stdout, migration.stderr);
  process.exit(migration.status ?? 1);
}

await admin.query("GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO uas_app");
await admin.query("GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO uas_app");
await admin.query("REVOKE ALL ON TABLE _prisma_migrations FROM uas_app");
const roleSql = await import("node:fs/promises").then((fs) => fs.readFile(join(root, "prisma", "video-worker-role-setup.sql"), "utf8"));
await admin.query(roleSql);

if (!existsSync(envPath)) {
  await writeFile(envPath, [
    `DATABASE_URL="${appUrl}"`,
    `MIGRATION_DATABASE_URL="${migratorUrl}"`,
    `DATABASE_POOL_MAX="5"`,
    `BETTER_AUTH_SECRET="local-dev-secret-for-video-browser-walkthrough-32"`,
    `BETTER_AUTH_URL="http://localhost:3000"`,
    `ACCOUNT_EMAIL_MODE="console"`,
    `VIDEO_RENDER_WORKER_ENABLED="true"`,
    `VIDEO_WORKER_DATABASE_URL="${workerUrl}"`,
    `FFMPEG_VERIFIED_MAX_DURATION_SECONDS="120"`,
    "",
  ].join("\n"));
  console.info(`Wrote ${envPath}`);
} else {
  console.info(`Left existing ${envPath} unchanged`);
}

await writeFile(connectionPath, JSON.stringify({ port, appUrl, workerUrl, migratorUrl, adminUrl }, null, 2));
console.info(`Embedded Postgres listening on 127.0.0.1:${port}`);
console.info("Keep this process running while using npm run dev / npm run video:worker.");

process.on("SIGINT", async () => {
  await admin.end().catch(() => undefined);
  await embedded.stop();
  process.exit(0);
});
process.on("SIGTERM", async () => {
  await admin.end().catch(() => undefined);
  await embedded.stop();
  process.exit(0);
});

// Keep alive
await new Promise(() => undefined);
