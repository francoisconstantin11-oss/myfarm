# AGENTS.md

## Vue d'ensemble

Application web de gestion de culture en **serre aquaponique familiale non chauffée** (MyFarm Passion) : cycle complet du plant (semis → germination → repiquage → croissance → récolte → post-récolte) + maintenance du système aquaponique. Saisie manuelle uniquement, application web responsive, 2 utilisateurs, sans gestion de comptes.

Le projet combine un **modèle métier documenté** (`design/`), une **implémentation applicative** (`backend/` en Rust + `app/` en Next.js) et une **infrastructure de déploiement Docker** (`deploy/`) :

| Composant | Dossier | Rôle |
|---|---|---|
| Contexte métier | `design/0-contexte/` | **Source de vérité métier** : terminologie, domaines (8), processus, calendrier d'entretien, référentiels de format |
| Modèle d'entités | `design/1-entité/` | 8 fichiers de domaine + README de conventions ; chaque entité = bloc YAML (champs, types conceptuels, relations, listes contrôlées) |
| Modèle de fonctions | `design/2-fonction/` | 8 fichiers de domaine + README ; 52 fonctions, chacune = bloc YAML (id `F-<PRÉFIXE>-<NN>`, entités avec rôles, statut, ia, règles) |
| Backend Rust | `backend/` | Serveur HTTP **Rust** (`axum 0.8` + `tokio` + `rusqlite 0.35` bundled), 8 modules métier, 67 routes `/api/*`, CLI (`serve`, `migrate`, `seed`, `backup`), schéma SQLite `backend/migrations/0000_init.sql` (compatible avec la base historique Node.js `serre.db`) |
| Frontend Next.js | `app/` | Interface web responsive **Next.js 15** (`output: "standalone"`), proxy `/api/:path*` → `${BACKEND_URL}/api/:path*` dans `app/next.config.ts` (défaut `http://127.0.0.1:8080`). Les anciennes routes API Node.js (`app/src/app/api/**`) ont été supprimées ; les types/constantes TypeScript consommés par le frontend sont conservés |
| Déploiement Docker | `deploy/` | Stacks Docker Compose pour **Production** (`myfarm-prod`, port `3000`, volume `myfarm_prod_data`, sauvegarde auto `myfarm-prod-backup` → `deploy/backups/prod/`) et **Recette** (`myfarm-recette`, port `3001`, volume `myfarm_recette_data`), plus scripts PowerShell 5.1 (`deploy/scripts/`) |

Autres dossiers de conception :

- `design/specs/` — specs de conception **validées** (source de vérité du modèle ; une spec par modèle)
- `design/plans/` — plans d'implémentation tâche par tâche (checkboxes `- [ ]`), destinés aux workers agentiques
- `design/tools/` — scripts Python de vérification
- `.superpowers/sdd/` — artefacts de suivi (briefs, rapports, progress) de l'exécution des plans en subagent-driven development

## Commandes de vérification & exploitation

### 1. Modèle métier (`design/`)

Python 3.13 + PyYAML 6.0.3. Lancer depuis la racine du projet :

```powershell
python design/tools/verify-entites.py      # vérifie design/1-entité (schéma YAML, types, statuts, relations, xref)
python design/tools/verify-fonctions.py    # vérifie design/2-fonction (schéma, ids, rôles, xref, couverture)
```

- Exit 0 = conforme ; exit 1 = erreurs listées.
- `--no-xref` : saute les vérifications croisées (et la couverture pour `verify-fonctions.py`) — à utiliser pour la vérification **incrémentale** en cours d'écriture d'un fichier.
- `--refs` (fonctions uniquement) : affiche les données de référence parsées (entités, processus, domaines) et quitte.
- **Console Windows** : l'affichage des accents peut être altéré ; seul le **code de sortie** et le **comptage** font foi.

### 2. Backend Rust (`backend/`)

```powershell
cargo check --manifest-path backend/Cargo.toml
cargo test --manifest-path backend/Cargo.toml           # tests d'intégration HTTP (8 domaines + compatibilité SQLite)
cargo build --release --manifest-path backend/Cargo.toml
```

CLI du binaire `serre-backend` (`backend/README.md`) : `serve` (défaut, migrations + seed auto au démarrage), `migrate`, `seed [--demo]`, `backup [--keep N]` (sauvegarde SQLite à chaud compatible WAL).

### 3. Frontend Next.js (`app/`)

```powershell
cd app
npm run typecheck
npm run build
npx vitest run tests/unit/components
```

Note : `app/next.config.ts` évalue `BACKEND_URL` au build pour `rewrites()`. En Docker, `app/Dockerfile` injecte `ARG BACKEND_URL=http://serre-backend:8080` afin que la même image `myfarm-serre-app:latest` fonctionne sur les réseaux isolés `myfarm_prod_net` et `myfarm_recette_net`.

### 4. Déploiement Docker Desktop (`deploy/`)

Scripts PowerShell 5.1 (`deploy/README.md`) :

```powershell
.\deploy\scripts\deploy.ps1 -Env all -Action up -Build     # build & démarrage prod + recette
.\deploy\scripts\deploy.ps1 -Env all -Action status        # état des conteneurs
.\deploy\scripts\backup-prod.ps1 -Keep 30                  # sauvegarde à chaud de la prod → deploy/backups/prod/
.\deploy\scripts\sync-prod-to-recette.ps1                  # recopie WAL-safe prod → recette
.\deploy\scripts\restore-prod.ps1 -BackupFile <chemin.db>  # restauration prod (avec sauvegarde préalable)
```

## Conventions obligatoires

- **Tout en français** : entités, champs, fonctions, descriptions, règles, noms de fichiers de domaine, messages d'erreur API et scripts d'exploitation.
- **Pas de placeholder** : chaque entité/fonction a une description non vide ; chaque champ a une description ; chaque fonction a au moins une entité avec rôles ; chaque liste contrôlée a ses valeurs.
- **Contrat API & base SQLite** : toute évolution du backend Rust doit préserver la compatibilité avec le schéma SQLite (`backend/migrations/0000_init.sql`) et le format JSON d'erreur `{ erreur: { code, message, details? } }`.
- **Conventions du modèle (`design/`)** :
  - **Un fichier par domaine** (8 domaines, numérotés `01` à `08`) + un `README.md` de conventions par dossier.
  - **Structure d'un fichier de domaine** (ordre imposé) :
    1. `# Domaine <N> — <Nom>` + 1 phrase de description (prise dans `0-contexte/02-domaines.md`)
    2. `## Entités` ou `## Fonctions` — un `### <nom/id>` + bloc YAML par élément
    3. `## Listes contrôlées` (entités uniquement)
    4. `## Résumé` — table de synthèse
  - **Blocs YAML** : extraits par les scripts via ```yaml ... ``` ; une entité/fonction par bloc, clé de niveau 1 = nom de l'entité ou id de la fonction.
  - **Vocabulaire des types** (entités) : `texte`, `texte libre`, `entier`, `decimal`, `date`, `datetime`, `booléen`, `liste (Nom)`, `référence (Entité)`, `structure (Nom)`, `liste de structures (Nom)`.
  - **Marquages `statut`** (entités) : `physique` (omis par défaut), `derive`, `hors_v1`, `structure`. Fonctions : `statut: v1 | hors_v1`, `ia: oui | non`.
  - **Relations** : `"<cardinalité> — <Entité> (via <champ>)"`, cardinalité ∈ {`1:1`, `1:N`, `N:1`, `N:M`}.
  - **Rôles** (fonctions) : `création`, `lecture`, `écriture`, `suppression`.
  - **Références croisées exactes** : les noms d'entités doivent exister dans `1-entité/`, les domaines dans le bloc `Domaines:` de `0-contexte/02-domaines.md`, les processus dans le bloc `Processus:` de `0-contexte/03-processus.md`.
  - **Chaînes YAML contenant `: `** : à quoter en double.
  - Les conventions détaillées (schémas complets, structures partagées `Plage de mois` / `Plage de dates`) sont dans `design/1-entité/README.md` et `design/2-fonction/README.md`.

## Hiérarchie des sources

En cas de conflit : `design/0-contexte/` (métier) > `design/specs/` (décisions validées) > `design/plans/` (exécution) > fichiers de domaine (livrables). Les specs sont la source de vérité du modèle ; les plans en dérivent.

## Workflow

- Les plans de `design/plans/` s'exécutent tâche par tâche (subagent-driven development ou executing-plans) ; le suivi est dans `.superpowers/sdd/` (`progress.md`, briefs et rapports par tâche).
- Ordre d'écriture imposé par les plans (références croisées) : script de vérification → README → `01` → … → `08` → vérification finale complète (sans `--no-xref`).
- Après modification d'un fichier de domaine : relancer le script de vérification correspondant.
- Après modification du backend Rust : relancer `cargo test --manifest-path backend/Cargo.toml`.
- Après modification du frontend : relancer `npm run typecheck` et `npm run build` dans `app/`.

## État actuel

- Modèle d'entités : **complet** (9 fichiers, vérifié).
- Modèle de fonctions : **complet** (9 fichiers, 52 fonctions, vérifié — `verify-fonctions.py` exit 0).
- Backend Rust (`backend/`) : **complet et vérifié** (8 domaines, 67 routes API, tests d'intégration + build release OK).
- Frontend Next.js (`app/`) : **connecté au backend Rust** via proxy `/api/:path*` (`typecheck`, `build` et tests composants OK).
- Déploiement Docker (`deploy/`) : **opérationnel** — Production (`http://127.0.0.1:3000`, volume `myfarm_prod_data` alimenté avec `serre.db` + sauvegarde auto) et Recette (`http://127.0.0.1:3001`, volume `myfarm_recette_data`, recopie Prod → Recette testée).
