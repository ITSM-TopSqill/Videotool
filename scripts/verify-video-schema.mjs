import { readFile } from "node:fs/promises";
import { Client } from "pg";

const connection = JSON.parse(await readFile(new URL("../.local-postgres/connection.json", import.meta.url), "utf8"));
const client = new Client({ connectionString: connection.adminUrl });
await client.connect();
const cols = await client.query(`
  SELECT table_name, column_name
  FROM information_schema.columns
  WHERE (table_name = 'video_projects' AND column_name IN ('research_claims', 'reel_collection'))
     OR (table_name = 'video_render_jobs' AND column_name = 'reel_id')
  ORDER BY table_name, column_name
`);
const migrations = await client.query(`
  SELECT migration_name, finished_at
  FROM _prisma_migrations
  WHERE migration_name LIKE '20261125%'
  ORDER BY migration_name
`);
console.log(JSON.stringify({ columns: cols.rows, migrations: migrations.rows }, null, 2));
await client.end();
