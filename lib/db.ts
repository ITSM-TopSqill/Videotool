import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/src/generated/prisma/client";

const globalForDatabase = globalThis as typeof globalThis & {
  databaseClient?: PrismaClient;
  databasePool?: Pool;
};

export function getDatabase(): PrismaClient {
  if (globalForDatabase.databaseClient) return globalForDatabase.databaseClient;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required to use account and workspace features.");
  }

  const pool = new Pool({
    connectionString,
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });
  const adapter = new PrismaPg(pool);
  const client = new PrismaClient({ adapter });

  globalForDatabase.databasePool = pool;
  globalForDatabase.databaseClient = client;
  return client;
}

export async function closeDatabase(): Promise<void> {
  await globalForDatabase.databaseClient?.$disconnect();
  await globalForDatabase.databasePool?.end();
  delete globalForDatabase.databaseClient;
  delete globalForDatabase.databasePool;
}
