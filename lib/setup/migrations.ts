/**
 * Database migrations as the app ships them (supabase/migrations/*.sql), used
 * by the setup screen to tell an operator exactly what SQL to run.
 */
import { promises as fs } from "node:fs";
import path from "node:path";

export interface Migration {
  version: string;
  name: string;
  file: string;
}

const DIR = path.join(process.cwd(), "supabase", "migrations");

export async function listMigrations(): Promise<Migration[]> {
  const files = (await fs.readdir(DIR)).filter((f) => /^\d{14}_.+\.sql$/.test(f)).sort();
  return files.map((file) => ({ version: file.slice(0, 14), name: file.slice(15, -4), file }));
}

/** Migrations newer than `current` (all of them when the database is empty). */
export async function pendingMigrations(current: string | null): Promise<Migration[]> {
  const all = await listMigrations();
  return current ? all.filter((m) => m.version > current) : all;
}

/**
 * One script for the Supabase SQL editor: the pending migrations in order,
 * in a single transaction, recorded in Supabase's migration history so the
 * Supabase CLI (`supabase db push`) agrees about what has been applied.
 */
export async function migrationScript(pending: Migration[]): Promise<string> {
  const parts: string[] = [
    "-- Clinic database setup. Paste into Supabase → SQL Editor and click Run.",
    `-- Applies ${pending.length} migration(s): ${pending.map((m) => m.version).join(", ")}`,
    "begin;",
  ];
  for (const m of pending) {
    const sql = await fs.readFile(path.join(DIR, m.file), "utf8");
    parts.push(`\n-- ===== ${m.file} =====\n${sql.trim()}\n`);
  }
  parts.push(
    "create schema if not exists supabase_migrations;",
    "create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);",
    ...pending.map(
      (m) => `insert into supabase_migrations.schema_migrations (version, name) values ('${m.version}', '${m.name}') on conflict (version) do nothing;`,
    ),
    "commit;",
    "-- Done. Go back to the setup page and click \"Check again\".",
  );
  return parts.join("\n");
}
