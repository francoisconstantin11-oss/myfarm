import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import {
  drizzle,
  type BetterSQLite3Database,
} from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { schema, type AppSchema } from "./schema";

export type AppDatabase = BetterSQLite3Database<AppSchema>;

let sqliteSingleton: Database.Database | null = null;
let dbSingleton: AppDatabase | null = null;

export function getMigrationsFolder(): string {
  const fromModule = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../drizzle",
  );
  if (fs.existsSync(fromModule)) {
    return fromModule;
  }
  return path.resolve(process.cwd(), "drizzle");
}

export function applyMigrations(sqliteDb: Database.Database): void {
  sqliteDb.pragma("foreign_keys = ON");
  const drizzleDb = drizzle(sqliteDb, { schema });
  const migrationsFolder = getMigrationsFolder();
  migrate(drizzleDb, { migrationsFolder });
}

export function getDb(): AppDatabase {
  if (dbSingleton) {
    return dbSingleton;
  }

  const dbPath = path.resolve(
    process.cwd(),
    process.env.DATABASE_PATH || "./data/serre.db",
  );
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const sqlite = new Database(dbPath);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");

  sqliteSingleton = sqlite;
  dbSingleton = drizzle(sqlite, { schema });
  return dbSingleton;
}

export function getSqlite(): Database.Database {
  if (!sqliteSingleton) {
    getDb();
  }
  return sqliteSingleton!;
}

/**
 * Proxy paresseux sur l'instance singleton Drizzle :
 * évite de créer `data/serre.db` à l'import lors des tests sur `:memory:`.
 */
export const db: AppDatabase = new Proxy({} as AppDatabase, {
  get(_target, prop) {
    const instance = getDb();
    const value = Reflect.get(instance, prop, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

export interface TestDbHandle {
  db: AppDatabase;
  sqlite: Database.Database;
  close: () => void;
}

/**
 * Crée une base SQLite `:memory:` isolée avec `PRAGMA foreign_keys = ON`
 * et toutes les migrations SQL Drizzle appliquées.
 */
export function createTestDb(): TestDbHandle {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  applyMigrations(sqlite);
  const testDb = drizzle(sqlite, { schema });

  return {
    db: testDb,
    sqlite,
    close: () => {
      sqlite.close();
    },
  };
}
