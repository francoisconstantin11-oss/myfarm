#!/usr/bin/env node
/**
 * Sauvegarde à chaud SQLite (mode WAL) via l'API native `db.backup()` de better-sqlite3.
 * Zéro dépendance externe à la CLI `sqlite3`.
 *
 * Options CLI :
 *   --source <chemin>      Chemin de la base source (défaut : $DATABASE_PATH ou ./data/serre.db)
 *   --dest <dossier>       Dossier de destination (défaut : $BACKUP_DIR ou <dossier_db>/backups)
 *   --keep <N>             Nombre de sauvegardes conservées (défaut : $BACKUP_RETENTION ou 14)
 */

import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token || !token.startsWith("--")) continue;

    const eqIndex = token.indexOf("=");
    if (eqIndex !== -1) {
      const key = token.slice(2, eqIndex);
      const val = token.slice(eqIndex + 1);
      args[key] = val;
    } else {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        args[key] = next;
        i += 1;
      } else {
        args[key] = "true";
      }
    }
  }
  return args;
}

function formatTimestamp(date) {
  const pad = (n) => String(n).padStart(2, "0");
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const mi = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return `${yyyy}-${mm}-${dd}-${hh}${mi}${ss}`;
}

async function main() {
  const cli = parseArgs(process.argv.slice(2));

  const sourcePath = path.resolve(
    process.cwd(),
    cli.source || process.env.DATABASE_PATH || "./data/serre.db",
  );

  if (!fs.existsSync(sourcePath)) {
    console.error(
      `[backup-sqlite] Base de données introuvable : ${sourcePath}`,
    );
    process.exit(1);
  }

  const backupDir = path.resolve(
    process.cwd(),
    cli.dest ||
      process.env.BACKUP_DIR ||
      path.join(path.dirname(sourcePath), "backups"),
  );

  const retentionRaw =
    cli.keep ?? cli.retention ?? process.env.BACKUP_RETENTION ?? "14";
  const retention = Number.parseInt(String(retentionRaw), 10);
  if (!Number.isFinite(retention) || retention < 1) {
    console.error(
      `[backup-sqlite] Rétention invalide (« ${retentionRaw} ») : doit être un entier >= 1.`,
    );
    process.exit(1);
  }

  fs.mkdirSync(backupDir, { recursive: true });

  const stamp = formatTimestamp(new Date());
  let destPath = path.join(backupDir, `serre-${stamp}.db`);
  // Évite toute collision si deux sauvegardes sont lancées dans la même seconde
  let suffix = 1;
  while (fs.existsSync(destPath)) {
    destPath = path.join(backupDir, `serre-${stamp}-${suffix}.db`);
    suffix += 1;
  }

  const db = new Database(sourcePath, { fileMustExist: true });
  try {
    await db.backup(destPath);
  } finally {
    db.close();
  }

  const stats = fs.statSync(destPath);
  if (!stats.isFile() || stats.size === 0) {
    console.error(
      `[backup-sqlite] Sauvegarde échouée : fichier vide ou absent (${destPath}).`,
    );
    process.exit(1);
  }

  // Rotation / rétention des N dernières sauvegardes `serre-*.db`
  const backupFiles = fs
    .readdirSync(backupDir)
    .filter((name) => /^serre-\d{4}-\d{2}-\d{2}-\d{6}(?:-\d+)?\.db$/.test(name))
    .map((name) => {
      const fullPath = path.join(backupDir, name);
      const st = fs.statSync(fullPath);
      return { name, fullPath, mtimeMs: st.mtimeMs };
    })
    .sort((a, b) => b.name.localeCompare(a.name) || b.mtimeMs - a.mtimeMs);

  const toDelete = backupFiles.slice(retention);
  for (const old of toDelete) {
    fs.unlinkSync(old.fullPath);
  }

  const sizeKb = (stats.size / 1024).toFixed(1);
  console.log(
    `[backup-sqlite] Sauvegarde à chaud réussie : ${destPath} (${sizeKb} Ko) — ${Math.min(backupFiles.length, retention)} sauvegarde(s) conservée(s), ${toDelete.length} purgée(s) (rétention : ${retention}).`,
  );
}

main().catch((err) => {
  console.error(
    "[backup-sqlite] Erreur lors de la sauvegarde SQLite :",
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
});
