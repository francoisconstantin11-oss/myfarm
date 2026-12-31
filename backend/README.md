# Backend Rust — Serre Aquaponique MyFarm Passion

Réimplémentation complète en Rust (`axum` + `rusqlite` bundled + `tokio`) du backend applicatif, 100 % compatible avec le frontend Next.js (`app/`) et le schéma SQLite existant (`app/data/serre.db`).

## Commandes CLI

Depuis la racine `backend/` :

```powershell
# Démarrer le serveur HTTP (par défaut http://127.0.0.1:8080, DB ../app/data/serre.db)
cargo run -- serve

# Appliquer les migrations SQLite (idempotent)
cargo run -- migrate

# Initialiser les données de référence (idempotent)
cargo run -- seed

# Initialiser avec données de démonstration
cargo run -- seed --demo

# Sauvegarde à chaud SQLite (compatible WAL) avec rotation (30 par défaut)
cargo run -- backup --keep 30

# Boucle de sauvegarde périodique (utilisée par le conteneur serre-backup)
cargo run -- backup-loop --interval 86400 --keep 30

# Restaurer un fichier .db vers DATABASE_PATH (et nettoyer -wal / -shm)
cargo run -- restore chemin/vers/sauvegarde.db

# Vérifier l'existence d'une base SQLite non vide (code sortie 0/1)
cargo run -- db-exists

# Vérifier la disponibilité HTTP locale (utilisé par le HEALTHCHECK Docker)
cargo run -- healthcheck
```

## Variables d'environnement

| Variable | Défaut | Rôle |
|---|---|---|
| `HOST` | `127.0.0.1` | Adresse d'écoute HTTP |
| `PORT` | `8080` | Port d'écoute HTTP |
| `DATABASE_PATH` | `../app/data/serre.db` | Chemin du fichier SQLite |
| `SEED_DEMO` | `false` | Active le seed de démonstration au démarrage si la base est vide |
| `AI_PROVIDER` | `mock` | Fournisseur IA (`mock`, `gemini`, `openai`, `ollama`) |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | — / `gemini-2.5-flash` | Clé et modèle Gemini |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | — / `gpt-4o-mini` | Clé et modèle OpenAI |
| `OLLAMA_BASE_URL` / `OLLAMA_MODEL` | `http://127.0.0.1:11434` / `llama3.1` | Serveur Ollama local |

## Intégration avec le frontend Next.js

Le frontend Next.js (`app/next.config.ts`) redirige automatiquement `/api/:path*` vers `${BACKEND_URL}/api/:path*` (`http://127.0.0.1:8080` par défaut).

1. Terminal 1 : `cd backend; cargo run -- serve`
2. Terminal 2 : `cd app; npm run dev`

## Tests

```powershell
cargo test --manifest-path backend/Cargo.toml
cargo build --release --manifest-path backend/Cargo.toml
```
