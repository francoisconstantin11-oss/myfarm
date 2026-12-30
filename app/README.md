# Serre Aquaponique MyFarm Passion

Application web locale et responsive de gestion de culture en **serre aquaponique familiale non chauffée** (saisie manuelle, 2 utilisateurs, sans gestion de comptes).

## Présentation du système MyFarm Passion

L'application modélise fidèlement le kit **MyFarm Passion** et l'ensemble du cycle de vie des cultures :

- **12 tours verticales** (`T1` à `T12`) × **9 godets** (`G1` à `G9`, capacité unitaire = 1 plant) + **12 seaux de base** (`S1` à `S12`, `25 × 25 cm`).
- **3 bacs de culture** (`B1` à `B3`, `100 × 40 cm`) à **zones dynamiques** découpables et réordonnables selon les cultures.
- **Bassin bois `800 L`** : suivi des 5 paramètres d'eau (`NO3`, `pH`, `température`, `KH`, `NO2`) avec valeurs cibles personnalisables, apports de sels minéraux (`K`, `Mg`, `Fe`), distributeur automatique et réglages.
- **8 plateaux de semis** (`P1` à `P8`) × **24 alvéoles** (grille `6 × 4`) avec suggestion de placement (`maison` / `serre`, `noir` / `lumière`) et gestion des consommables (`Easyplug`, `plateau`).
- **Cycle complet du plant** : semis plateau / semis direct / achat → germination → scission → repiquage → croissance → récoltes successives ou uniques → gaspillages → production de graines interne → arrachage.
- **Planification, traçabilité & assistants IA** : calendrier de semis, studio de plan d'occupation IA sur plan 2D SVG, import IA de fiches fournisseurs (**validation humaine obligatoire**), journal des opérations, campagnes et liste d'achats.

### Stack technique

- **Frontend / Backend** : Next.js 15 (App Router, `output: "standalone"`), React 19, TypeScript strict, Tailwind CSS 4
- **Base de données** : SQLite embarqué (`better-sqlite3`, mode `WAL`, `PRAGMA foreign_keys = ON`) + Drizzle ORM
- **Validation & Tests** : Zod, Vitest, Testing Library, Playwright (E2E)

---

## Installation locale

### Prérequis

- **Node.js 22+** et **npm** (sous Windows/Linux/macOS ; `better-sqlite3` utilise un binaire précompilé ou compile via `node-gyp` si nécessaire).

### Étapes de démarrage

Depuis le dossier `app/` :

```bash
# 1. Installer toutes les dépendances (y compris les devDependencies pour TypeScript / tsx / tests)
npm install --include=dev

# 2. Copier le fichier d'environnement d'exemple (optionnel : par défaut AI_PROVIDER=mock)
cp .env.example .env

# 3. Initialiser la base SQLite (migrations + socle vierge MyFarm Passion idempotent)
npm run db:seed

#    OU initialiser avec un jeu de démonstration (variétés, lots, plants, mesures d'eau)
npm run db:seed -- --demo

# 4. Lancer le serveur de développement
npm run dev
```

Ouvrir ensuite [http://localhost:3000](http://localhost:3000) (ou `/serre` pour le plan 2D interactif).

> Le script `npm run db:seed` applique automatiquement les migrations SQLite (`drizzle/`) et crée de manière **idempotente** : les 3 bacs, 12 tours × 9 godets, 12 seaux, 8 plateaux × 24 alvéoles, l'agencement visuel SVG par défaut, les 55 cultures avec emplacements adaptés, les 5 valeurs cibles d'eau, les consommables de semis, les types de tâches, les motifs de gaspillage et la campagne de l'année en cours.

---

## Configuration `.env` et fournisseurs IA

Les deux assistants IA (import de fiche fournisseur et calcul du plan d'occupation) fonctionnent par défaut en mode **`mock`** déterministe (aucune clé API requise, 100 % hors ligne) et imposent toujours une **validation humaine** avant toute écriture définitive.

| Variable | Valeur par défaut | Description |
|---|---|---|
| `DATABASE_PATH` | `./data/serre.db` | Chemin du fichier SQLite (`/app/data/serre.db` sous Docker) |
| `AI_PROVIDER` | `mock` | Fournisseur actif : `mock` \| `gemini` \| `openai` \| `ollama` |
| `GEMINI_API_KEY` | *(vide)* | Clé API Google Gemini (si `AI_PROVIDER=gemini`) |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Modèle Gemini utilisé |
| `OPENAI_API_KEY` | *(vide)* | Clé API OpenAI (si `AI_PROVIDER=openai`) |
| `OPENAI_MODEL` | `gpt-4o-mini` | Modèle OpenAI utilisé |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | URL du serveur Ollama local (si `AI_PROVIDER=ollama`) |
| `OLLAMA_MODEL` | `llama3.1` | Modèle Ollama utilisé |

---

## Commandes de vérification et tests

Depuis le dossier `app/` :

```bash
# Vérification du typage TypeScript strict
npm run typecheck

# Vérification ESLint
npm run lint

# Tests unitaires (domaine métier, modules backend, composants UI)
npm run test:unit

# Tests d'intégration transverses (SQLite :memory:)
npm run test:integration

# Suite complète avec rapport de couverture
npm run test:coverage

# Build de production Next.js (mode standalone)
npm run build
```

### Tests E2E Playwright (optionnels)

La configuration `playwright.config.ts` et la suite `tests/e2e/serre-parcours.spec.ts` couvrent les parcours critiques sur **desktop (`1280×800`)** et **mobile (`390×844`)** (plan SVG, élévation tour `T1`, zones `B1`, bassin `800 L`, plateaux `6×4`, mesure d'eau, récolte, import IA mocké, plan d'occupation IA mocké).

Pour les exécuter sur un poste disposant des navigateurs Playwright :

```bash
npm install --no-save @playwright/test
npx playwright install chromium
npm run db:seed -- --demo
npm run test:e2e
```

---

## Sauvegarde à chaud et restauration SQLite

### Sauvegarde à chaud (mode WAL)

Le script `scripts/backup-sqlite.mjs` utilise l'API native `db.backup()` de `better-sqlite3` (**sauvegarde à chaud cohérente même pendant l'utilisation de l'application**, sans dépendance externe à la CLI `sqlite3`) vers `data/backups/serre-YYYY-MM-DD-HHmmss.db`, avec rotation automatique des **14 dernières sauvegardes** par défaut.

```bash
# Via npm (multi-plateforme)
npm run db:backup

# Avec rétention personnalisée (ex. 30 sauvegardes)
node scripts/backup-sqlite.mjs --keep 30

# Wrappers prêts pour cron (Linux/macOS) ou Planificateur de tâches (Windows)
./scripts/backup-sqlite.sh --keep 14
.\scripts\backup-sqlite.ps1 --keep 14
```

Variables d'environnement reconnues par le script : `DATABASE_PATH`, `BACKUP_DIR`, `BACKUP_RETENTION`.

### Restauration d'une sauvegarde

1. **Arrêter l'application** (serveur local ou `docker compose stop serre-app`).
2. Supprimer les éventuels fichiers WAL associés (`serre.db-wal` et `serre.db-shm`).
3. Remplacer `data/serre.db` par le fichier choisi dans `data/backups/serre-YYYY-MM-DD-HHmmss.db`.
4. **Redémarrer l'application** (les migrations et le seed idempotent s'exécutent automatiquement sous Docker).

---

## Déploiement Docker

Le `Dockerfile` multi-stage (`node:22-slim`) compile Next.js en mode `output: "standalone"`, embarque `better-sqlite3`, les migrations `drizzle/` et le point d'entrée `scripts/docker-entrypoint.mjs` qui exécute automatiquement les migrations et le seed idempotent MyFarm Passion avant de lancer `node server.js`.

### Démarrage rapide (réseau local)

```bash
# Depuis app/
docker compose up -d --build
```

- L'application est accessible sur `http://localhost:3000` (port configurable via `PORT` dans `.env`).
- Les données SQLite persistent dans le volume Docker nommé `serre_data` monté sur `/app/data` (`DATABASE_PATH=/app/data/serre.db`).
- Un healthcheck HTTP vérifie `/api/occupation` toutes les 30 secondes.
- Pour déclencher une sauvegarde à chaud dans le conteneur :

```bash
docker compose exec -T serre-app node scripts/backup-sqlite.mjs --keep 14
```

### Déploiement famille sur Internet (HTTPS + mot de passe partagé)

Le `docker-compose.yml` inclut un profil optionnel **`https`** basé sur **Caddy** (certificat TLS Let's Encrypt automatique + protection Basic Auth partagée) :

1. Générer le hash bcrypt du mot de passe famille :
   ```bash
   docker run --rm caddy:2-alpine caddy hash-password --plaintext "votre-mot-de-passe-famille"
   ```
2. Créer `app/Caddyfile` à côté de `docker-compose.yml` :
   ```caddyfile
   serre.mon-domaine.fr {
       basic_auth {
           famille $2a$14$REMPLACER_PAR_LE_HASH_GENERE
       }
       reverse_proxy serre-app:3000
   }
   ```
3. Démarrer la pile avec le profil `https` :
   ```bash
   docker compose --profile https up -d --build
   ```
