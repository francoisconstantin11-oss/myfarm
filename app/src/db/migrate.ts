import { applyMigrations, getSqlite } from "./index";

function main() {
  const sqlite = getSqlite();
  applyMigrations(sqlite);
  console.log("Migrations SQLite appliquées avec succès.");
  sqlite.close();
}

main();
