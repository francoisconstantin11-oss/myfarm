#!/usr/bin/env sh
# Wrapper POSIX pour la sauvegarde à chaud SQLite (mode WAL) via better-sqlite3.
# Exemple cron quotidien à 03h00 :
#   0 3 * * * /chemin/vers/app/scripts/backup-sqlite.sh --keep 14 >> /var/log/serre-backup.log 2>&1
# Exemple depuis l'hôte avec Docker Compose :
#   docker compose exec -T serre-app node scripts/backup-sqlite.mjs --keep 14

set -eu

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
APP_DIR="$(dirname -- "$SCRIPT_DIR")"

cd "$APP_DIR"
exec node scripts/backup-sqlite.mjs "$@"
