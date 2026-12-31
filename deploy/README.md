# Déploiement Docker Desktop — Serre Aquaponique MyFarm Passion

Ce dossier regroupe la configuration Docker Compose et les scripts Windows PowerShell 5.1 permettant d'exploiter deux environnements complètement isolés sur un même poste Docker Desktop : **Production** et **Recette**.

---

## 1. Vue d'ensemble des 2 environnements

Chaque environnement possède son propre projet Compose, ses conteneurs, son réseau Docker isolé et son volume de données SQLite dédié. Aucune donnée ni aucun trafic réseau n'est partagé entre la production et la recette.

| Propriété | Production (`prod`) | Recette (`recette`) |
|---|---|---|
| Projet Docker Compose | `myfarm-prod` | `myfarm-recette` |
| Fichiers Compose | `docker-compose.base.yml` + `docker-compose.prod.yml` | `docker-compose.base.yml` + `docker-compose.recette.yml` |
| Fichier d'environnement | `deploy/.env.prod` (repli : `.env.prod.example`) | `deploy/.env.recette` (repli : `.env.recette.example`) |
| Port HTTP par défaut (`APP_PORT`) | `3000` (`http://127.0.0.1:3000`) | `3001` (`http://127.0.0.1:3001`) |
| Conteneurs | `myfarm-prod-backend`, `myfarm-prod-app`, `myfarm-prod-backup` | `myfarm-recette-backend`, `myfarm-recette-app` |
| Volume SQLite dédié | `myfarm_prod_data` (`/app/data/serre.db`) | `myfarm_recette_data` (`/app/data/serre.db`) |
| Sauvegardes hôte | `deploy/backups/prod` (monté sur `/app/backups`) | Non sauvegardée automatiquement |
| Profil HTTPS optionnel | `--profile https` (`-Https`) | — |

> **Prérequis** : Docker Desktop démarré sous Windows et Windows PowerShell 5.1. Les scripts créent automatiquement `deploy/backups/prod` s'il n'existe pas encore.

Pour personnaliser les ports ou variables sans modifier les fichiers exemples, copiez `deploy/.env.prod.example` vers `deploy/.env.prod` et `deploy/.env.recette.example` vers `deploy/.env.recette`.

### Staging des versions (`BACKEND_VERSION` et `FRONTEND_VERSION`)

Les images backend (`myfarm-serre-backend`) et frontend (`myfarm-serre-app`) n'utilisent **jamais** le tag `latest` : chaque environnement épingle explicitement ses versions via `BACKEND_VERSION` et `FRONTEND_VERSION` (ex. `0.1.2`) dans son fichier `.env.<env>`.

- Lors d'un build (`-Action build` ou `-Action up -Build`), `deploy.ps1` vérifie que :
  - `BACKEND_VERSION` correspond exactement à la version `[package]` de `backend/Cargo.toml` ;
  - `FRONTEND_VERSION` correspond exactement à la version `[package]` de `app/server/Cargo.toml`.
- Workflow de staging recommandé :
  1. Incrémenter `version` dans `backend/Cargo.toml` et/ou `app/server/Cargo.toml` et reporter `BACKEND_VERSION` / `FRONTEND_VERSION` dans `deploy/.env.recette`.
  2. Construire et déployer en recette : `.\deploy\scripts\deploy.ps1 -Env recette -Action up -Build`.
  3. Valider en recette (`http://127.0.0.1:3001`), puis reporter les versions dans `deploy/.env.prod`.
  4. Promouvoir en production (sans rebuild) : `.\deploy\scripts\deploy.ps1 -Env prod -Action up`.

---

## 2. Déploiement et pilotage (`deploy.ps1`)

Le script `deploy\scripts\deploy.ps1` encapsule `docker compose` pour les deux environnements.

### Paramètres

- `-Env` : `prod`, `recette` ou `all` (défaut : `all`)
- `-Action` : `up`, `down`, `restart`, `build`, `status`, `logs` (défaut : `up`)
- `-Build` : reconstruit les images avant `up`
- `-Https` : active le profil `--profile https` sur l'environnement `prod`

### Exemples courants

```powershell
# Construire et démarrer Production + Recette
.\deploy\scripts\deploy.ps1 -Env all -Action up -Build

# Démarrer uniquement la Production avec le profil HTTPS
.\deploy\scripts\deploy.ps1 -Env prod -Action up -Https

# Vérifier l'état des conteneurs des 2 environnements
.\deploy\scripts\deploy.ps1 -Env all -Action status

# Suivre les logs de la Recette en direct
.\deploy\scripts\deploy.ps1 -Env recette -Action logs

# Redémarrer uniquement la Production
.\deploy\scripts\deploy.ps1 -Env prod -Action restart

# Arrêter la Recette (les volumes de données sont conservés)
.\deploy\scripts\deploy.ps1 -Env recette -Action down
```

---

## 3. Sauvegardes de la production

### Sauvegarde automatique (`myfarm-prod-backup`)

La stack de production inclut le service `myfarm-prod-backup`, qui exécute périodiquement `/usr/local/bin/serre-backend backup` dans le volume `myfarm_prod_data` et écrit les fichiers dans `deploy/backups/prod` :

- Format des fichiers : `serre-YYYY-MM-DD-HHMMSS.db`
- Mécanisme : sauvegarde à chaud SQLite via `rusqlite::backup::Backup`, **100 % compatible avec le mode WAL** (aucun arrêt du backend requis, snapshot garanti cohérent).
- Rotation automatique : conserve les `N` sauvegardes les plus récentes (`--keep`).

### Sauvegarde manuelle (`backup-prod.ps1`)

Pour déclencher une sauvegarde immédiate avant une opération sensible ou une mise à jour :

```powershell
# Sauvegarde à chaud en conservant les 30 derniers fichiers (défaut)
.\deploy\scripts\backup-prod.ps1

# Sauvegarde en conservant les 60 derniers fichiers
.\deploy\scripts\backup-prod.ps1 -Keep 60
```

Fonctionnement :
- Si `myfarm-prod-backend` tourne, exécute `docker exec myfarm-prod-backend /usr/local/bin/serre-backend backup --keep <Keep>`.
- S'il est arrêté, lance un conteneur éphémère sur `myfarm_prod_data` pour effectuer la même sauvegarde.
- Vérifie que le dernier fichier `serre-*.db` créé est non vide, affiche sa taille et le nombre total de sauvegardes conservées, puis retourne son chemin absolu.

---

## 4. Restauration de la production (`restore-prod.ps1`)

Pour restaurer un fichier `.db` dans la production :

```powershell
# Mode interactif (demande confirmation)
.\deploy\scripts\restore-prod.ps1 -BackupFile .\deploy\backups\prod\serre-2026-01-15-030000.db

# Mode non interactif (sans confirmation)
.\deploy\scripts\restore-prod.ps1 -BackupFile .\deploy\backups\prod\serre-2026-01-15-030000.db -Force
```

Garde-fous appliqués automatiquement :
1. Vérification que le fichier cible existe et n'est pas vide.
2. Demande de confirmation interactive (sauf `-Force`).
3. **Sauvegarde de sécurité préalable** de la base de production actuelle via `backup-prod.ps1` (si `serre.db` existe déjà).
4. Arrêt de `myfarm-prod-backend`.
5. Copie du fichier dans `myfarm_prod_data:/app/data/serre.db` et suppression des éventuels `serre.db-wal` et `serre.db-shm` pour éviter toute corruption WAL.
6. Redémarrage de la production et vérification que `http://127.0.0.1:<APP_PORT>/api/occupation` répond HTTP 200.

---

## 5. Recopie sécurisée Production → Recette (`sync-prod-to-recette.ps1`)

Permet de rafraîchir l'environnement de recette avec des données réelles de production, sans jamais toucher au volume de production.

```powershell
# Crée un snapshot à chaud de la prod et le recopie dans la recette (avec confirmation)
.\deploy\scripts\sync-prod-to-recette.ps1

# Même opération sans confirmation interactive
.\deploy\scripts\sync-prod-to-recette.ps1 -Force

# Recopier un snapshot déjà existant sans relancer de sauvegarde prod
.\deploy\scripts\sync-prod-to-recette.ps1 -SnapshotFile .\deploy\backups\prod\serre-2026-01-15-030000.db -Force
```

Étapes exécutées :
1. Si `-SnapshotFile` n'est pas fourni, appelle `backup-prod.ps1` pour obtenir un snapshot à chaud cohérent dans `deploy/backups/prod`.
2. Demande confirmation (sauf `-Force`) avant d'écraser la recette.
3. Arrête `myfarm-recette-backend` et crée le volume `myfarm_recette_data` si besoin.
4. Copie le snapshot dans `myfarm_recette_data:/app/data/serre.db` et supprime `serre.db-wal` / `serre.db-shm`.
5. Démarre la stack Recette via `deploy.ps1 -Env recette -Action up`.
6. Attend jusqu'à 30 secondes que `http://127.0.0.1:<RECETTE_PORT>/api/occupation` réponde HTTP 200.

---

## 6. Dépannage rapide

- **Vérifier les ports utilisés** : par défaut `3000` (prod) et `3001` (recette). En cas de conflit, adaptez `APP_PORT` dans `deploy/.env.prod` ou `deploy/.env.recette`.
- **Inspecter les logs récents** :
  ```powershell
  .\deploy\scripts\deploy.ps1 -Env prod -Action logs
  .\deploy\scripts\deploy.ps1 -Env recette -Action logs
  ```
- **Tester les endpoints API manuellement** :
  ```powershell
  curl.exe -fsS http://127.0.0.1:3000/api/occupation
  curl.exe -fsS http://127.0.0.1:3001/api/occupation
  ```
