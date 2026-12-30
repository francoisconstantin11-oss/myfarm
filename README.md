# MyFarm Passion — Serre Aquaponique

Application web de gestion de culture en **serre aquaponique familiale non chauffée** : suivi du cycle complet du plant (`semis → germination → repiquage → croissance → récolte → post-récolte`) et maintenance du système aquaponique.

Conçue pour un usage familial (2 utilisateurs, saisie manuelle uniquement, interface web responsive, sans gestion de comptes).

## Fonctionnalités

Le projet couvre **8 domaines métier** modélisés et implémentés :

1. **Cultures & semences** : référentiel des cultures, variétés, stocks de graines, associations symbiotiques et aide à l'import IA (optionnelle).
2. **Emplacements** : agencement de la serre (bacs, tours, zones de semis) et compatibilité cultures/emplacements.
3. **Plants** : suivi du cycle de vie de chaque lot de plants du semis à la fin de culture.
4. **Récoltes** : enregistrement et suivi des récoltes par variété et période.
5. **Tâches & maintenance** : tâches culturales et calendrier d'entretien du système aquaponique.
6. **Planification** : occupation prévisionnelle de la serre et analyse de capacité.
7. **Traçabilité** : journal chronologique des opérations et événements de la serre.
8. **Achats** : suivi des fournisseurs et des achats (semences, consommables, matériel).

## Architecture du dépôt

| Dossier | Rôle | Documentation |
|---|---|---|
| `backend/` | Serveur HTTP **Rust** (`axum 0.8` + `tokio` + `rusqlite` SQLite WAL), 67 routes `/api/*`, CLI (`serve`, `migrate`, `seed`, `backup`) | [backend/README.md](backend/README.md) |
| `app/` | Interface web **Next.js 15** (React, TypeScript, Tailwind CSS) connectée au backend via proxy `/api/*` | [app/README.md](app/README.md) |
| `deploy/` | Stacks **Docker Compose** isolées **Production** (`:3000`) et **Recette** (`:3001`), sauvegardes SQLite automatiques et scripts PowerShell 5.1 | [deploy/README.md](deploy/README.md) |
| `design/` | Modèle métier complet : contexte, 8 domaines d'entités, 52 fonctions, specs, plans et scripts Python de vérification | [design/0-contexte/README.md](design/0-contexte/README.md) |

## Démarrage rapide

### 1. Déploiement avec Docker Desktop (recommandé)

Prérequis : Docker Desktop et Windows PowerShell 5.1.

```powershell
# Copier les fichiers d'environnement exemples (optionnel)
Copy-Item deploy\.env.prod.example deploy\.env.prod
Copy-Item deploy\.env.recette.example deploy\.env.recette

# Construire et démarrer Production (http://127.0.0.1:3000) + Recette (http://127.0.0.1:3001)
.\deploy\scripts\deploy.ps1 -Env all -Action up -Build

# Vérifier l'état des conteneurs
.\deploy\scripts\deploy.ps1 -Env all -Action status
```

Scripts d'exploitation disponibles dans `deploy/scripts/` :
- `backup-prod.ps1` : sauvegarde SQLite à chaud (compatible WAL) vers `deploy/backups/prod/`.
- `sync-prod-to-recette.ps1` : recopie sécurisée de la base de production vers la recette.
- `restore-prod.ps1` : restauration de la production avec sauvegarde de sécurité préalable.

### 2. Développement local

Prérequis : Rust (Cargo) et Node.js (npm).

**Terminal 1 — Backend Rust** (`http://127.0.0.1:8080`) :
```powershell
cd backend
cargo run -- serve
```

**Terminal 2 — Frontend Next.js** (`http://127.0.0.1:3000`) :
```powershell
cd app
npm install
npm run dev
```

## Vérification et tests

```powershell
# Modèle métier (Python 3.13 + PyYAML)
python design/tools/verify-entites.py
python design/tools/verify-fonctions.py

# Backend Rust (compilation + tests d'intégration HTTP)
cargo test --manifest-path backend/Cargo.toml

# Frontend Next.js (typage, build et tests composants)
cd app
npm run typecheck
npm run build
npx vitest run tests/unit/components
```

## Licence

Ce projet est distribué sous licence **MIT**. Voir le fichier [LICENSE](LICENSE) pour plus de détails.
