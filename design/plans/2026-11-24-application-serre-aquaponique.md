# Plan d'implémentation — Application Web Serre Aquaponique (MyFarm Passion)

> **For agentic workers:** Exécuter ce plan tâche par tâche en déléguant chaque tâche au sous-agent spécialisé indiqué (`architecte-socle-bdd`, `dev-domaine-backend`, `dev-ui-serre`, `integrateur-ia`, `verificateur-qa`). Mettre à jour les checkboxes (`- [x]`) au fur et à mesure de la validation de chaque étape.

**Goal:** Développer une application web responsive (mobile serre + bureau) complète et opérationnelle couvrant les **8 domaines métier**, les **29 entités physiques** (+ structures et vues dérivées), les **55 fonctions `v1`** (dont **2 workflows IA**), et la **visualisation graphique interactive** du système **MyFarm Passion (12 tours, 3 bacs, bassin 800 L, 8 plateaux de semis)**.

**Architecture:** Monolithe modulaire TypeScript full-stack dans le dossier `app/` (séparé de `design/`), organisé en 8 modules métier (`src/modules/<domaine>/`) partageant une base **SQLite** (Drizzle ORM + `better-sqlite3` en mode WAL), un noyau de journalisation transactionnelle (`Journal des opérations`), une couche `AIProvider` abstraite et une interface Next.js App Router responsive (PWA) centrée sur un plan 2D SVG interactif + élévation verticale des tours.

**Tech Stack:**
- Runtime : Node.js `v22.16.0`, `npm` (`11.4.1`)
- Framework : **Next.js (App Router)**, **React**, **TypeScript strict**
- UI : **Tailwind CSS**, **Lucide React**, SVG natif interactif, manifeste PWA
- Données : **SQLite** via **Drizzle ORM** + **`better-sqlite3`** (mode `WAL`, `PRAGMA foreign_keys = ON`) + **Zod**
- IA : Interface `AIProvider` (Gemini API / OpenAI / Ollama + mode `mock` déterministe) avec Structured Outputs Zod
- Qualité & Packaging : **Vitest** (`@vitest/coverage-v8`, `@testing-library/react`, SQLite `:memory:`), **Playwright** (E2E desktop + mobile), **Docker**

---

## Global Constraints

1. **Sources de vérité métier (hiérarchie)** : `design/0-contexte/` > `design/specs/` > `design/1-entité/` & `design/2-fonction/`.
2. **Langue** : 100 % français dans l'interface, la terminologie métier, les statuts affichés et les messages d'erreur.
3. **Périmètre v1** :
   - **Inclus** : les **55 fonctions `v1`**, les **29 entités physiques**, les **5 structures** (`Plage de mois`, `Plage de dates`, `Historique d'état`, `Instruction d'occupation`, `Affectation`), les **2 vues dérivées** (`Rappel`, `Succession de cultures`).
   - **Hors v1 (exclus mais anticipés)** : `Rendement` (`F-RE-05`) et `Indicateur` (`F-TR-04`).
   - **Sans gestion de comptes** : application familiale partagée (2 utilisateurs) ; protection d'accès optionnelle par mot de passe partagé ou réseau privé au déploiement.
4. **Règles d'intégrité strictes** :
   - Toute opération modifiant plusieurs entités s'exécute dans une **transaction SQLite unique** (`db.transaction`).
   - Les **20 fonctions** qui journalisent (`F-CS-08`, `F-PL-01..09`, `F-RE-01..02`, `F-TA-03/05/06/07/08`, `F-TR-02`, `F-AC-01..02`) écrivent dans `Journal des opérations` dans la même transaction.
   - Les champs dérivés (`stock_restant`, `taux_germination`, `statut` du plateau, `reapprovisionnement`, `prochaine_echeance`, `Rappel`, `Succession de cultures`) sont **calculés à la lecture**.
   - **Validation humaine obligatoire** avant toute persistance issue de l'IA (`F-CS-06` et `F-PA-03`).
   - La géométrie d'affichage de la serre (`x`, `y`, `orientation`) vit dans une table technique `agencement_visuel` distincte afin de ne pas altérer le modèle conceptuel sans géométrie.
5. **Charte graphique MyFarm Passion** :
   - Vert Forêt `#1F5E3B` (primaire), Vert Pousse `#52A447` (croissance), Bois PEFC `#B68656` (bassin 800 L), Eau Claire `#1E88A8` (mesures d'eau & sels), Ambre Récolte `#D98A2B` (récoltable & rappels), Violet Graine/IA `#8B5CF6` (production de graines & Plan IA).
   - Surfaces claires à fort contraste (lisibilité plein soleil dans la serre).
6. **Pas de dépôt git** → pas de commits automatiques ; vérification systématique via `npx tsc --noEmit`, `npm run lint`, `npm run test:unit`, `npm test`, `npm run build` dans `app/`.
7. **Stratégie de tests unitaires (Definition of Done)** :
   - **Tests unitaires purs (`tests/unit/domain/`)** : toutes les règles métier pures sans I/O (machine à états `État du plant`, `Plage de mois` retour-année, récurrence & fréquence saisonnière, suggestion de placement plateau, contrôles de capacité, validation post-LLM `F-PA-03`, anti-SSRF `F-CS-06`, schémas Zod et obligations conditionnelles).
   - **Tests unitaires par module métier (`tests/unit/modules/<domaine>.test.ts`)** : exécutés sur SQLite `:memory:` fraîchement migré ; chaque tâche backend/IA (Tasks 3 à 12) livre ses tests unitaires et doit passer au vert avant clôture.
   - **Tests unitaires composants UI (`tests/unit/components/`)** : `@testing-library/react` + `jsdom` sur les composants critiques (`GreenhouseSvgPlan`, `TourElevationPanel`, `TraysGridView`, `BadgeEtat`, sélecteur `Plage de mois`).
   - **Couverture cible** : ≥ 85 % sur `src/modules/` et `src/shared/` via `npm run test:coverage`.

---

## Équipe de sous-agents définie

| Sous-agent | Rôle | Tâches assignées |
|---|---|---|
| `architecte-socle-bdd` | Socle Next.js/TS/Tailwind, schéma Drizzle SQLite, migrations, seed MyFarm Passion, PWA & Docker | Tasks 1, 2, 3, 20 |
| `dev-domaine-backend` | Services métier transactionnels, schémas Zod, calculs dérivés, journalisation & API REST/Actions des 8 domaines | Tasks 4, 5, 6, 7, 8, 9, 10, 11 |
| `integrateur-ia` | `AIProvider` multi-fournisseurs + mock, extraction URL sécurisée, Structured Outputs `F-CS-06` et `F-PA-03` | Task 12 |
| `dev-ui-serre` | Design system MyFarm, visualisation graphique SVG (plan 2D, élévation 9 godets + seau, plateaux 6×4, éditeur d'agencement) & écrans des 8 domaines | Tasks 13, 14, 15, 16, 17, 18 |
| `verificateur-qa` | Tests unitaires/intégration Vitest (SQLite `:memory:`), E2E Playwright (desktop + mobile), recette finale des 55 fonctions v1 | Tasks 19, 20 |

---

## Arborescence cible (`app/`)

```text
app/
├── data/                         # Base SQLite locale (serre.db) + sauvegardes
├── drizzle/                      # Migrations SQL générées par drizzle-kit
├── public/                       # Manifeste PWA, icônes serre
├── src/
│   ├── app/                      # Next.js App Router (pages + API Route Handlers)
│   │   ├── api/                  # Endpoints REST par domaine (/api/cultures, /api/plants, ...)
│   │   ├── serre/                # Plan 2D SVG interactif + élévation tours + grille mobile + plateaux
│   │   ├── referentiels/         # Cultures, variétés, import IA, symbioses, fournisseurs, stocks
│   │   ├── plants/               # Cycle de vie plants & groupes, mouvements
│   │   ├── recoltes/             # Récoltes & gaspillages
│   │   ├── taches/               # Rappels, tâches récurrentes, carnet eau / sels / distributeur
│   │   ├── planification/        # Calendrier de semis, studio Plan IA, successions, écarts
│   │   ├── achats/               # Achats à réaliser & conversion en lots/plants
│   │   ├── journal/              # Journal des opérations, notes libres, campagnes
│   │   └── reglages/             # Agencement visuel serre, structure physique, cibles eau, listes éditables
│   ├── components/
│   │   ├── ui/                   # Composants de base (boutons, cartes, modales, bottom-sheet, badges état)
│   │   └── serre/                # GreenhouseSvgPlan, TourElevationPanel, BacZonesPanel, BassinPanel, TrayGrid6x4, LayoutEditor
│   ├── db/
│   │   ├── index.ts              # Connexion SQLite WAL + PRAGMA foreign_keys + factory tests :memory:
│   │   ├── seed.ts               # Seed idempotent MyFarm Passion + 55 cultures + cibles eau (+ --demo)
│   │   └── schema/               # 00-enums.ts, 01..08 par domaine, 09-agencement.ts, index.ts
│   ├── modules/                  # Monolithe modulaire (schemas.ts, service.ts, queries.ts par domaine)
│   │   ├── cultures-semences/
│   │   ├── emplacements/
│   │   ├── plants/
│   │   ├── recoltes/
│   │   ├── taches/
│   │   ├── planification/
│   │   ├── tracabilite/
│   │   └── achat/
│   └── shared/
│       ├── ai/                   # AIProvider (Gemini, OpenAI, Ollama, Mock) + fetch URL sécurisé
│       ├── domain/               # Constantes métier, règles de transition d'état, helpers Plage de mois/dates
│       └── errors.ts             # Erreurs métier typées (ValidationError, CapacityError, ConflictError...)
├── tests/
│   ├── unit/
│   │   ├── domain/               # Tests unitaires purs (transitions, plages, récurrence, suggestions, Zod, IA)
│   │   ├── modules/              # 1 suite de tests unitaires par domaine (01..08) sur SQLite :memory:
│   │   └── components/           # Tests unitaires React (@testing-library/react) des composants SVG & UI clés
│   ├── integration/              # Scénarios transverses multi-domaines sur SQLite :memory:
│   └── e2e/                      # Tests Playwright (desktop + viewport mobile)
├── Dockerfile
├── docker-compose.yml
├── drizzle.config.ts
├── next.config.ts
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

---

## Graphe de dépendances et parallélisation

```text
Phase 0 (Séquentiel) : Task 1 → Task 2 → Task 3
                                           │
Phase 1 (Socle métier) : Task 4 (Traçabilité) → [Task 5 (Cultures) ∥ Task 6 (Emplacements)]
                                                       │
Phase 2 (Cœur opé.)    : [Task 7 (Plants) ∥ Task 8 (Récoltes) ∥ Task 9 (Tâches)]
                                                       │
Phase 3 (Planif & IA)  : [Task 10 (Planification) ∥ Task 11 (Achats) ∥ Task 12 (IA F-CS-06 & F-PA-03)]
                                                       │
Phase 4 (Interface UI) : Task 13 (Shell) → [Task 14 (SVG Serre) ∥ Task 15 (Cultures/IA) ∥ Task 16 (Plants/Récoltes) ∥ Task 17 (Tâches/Journal) ∥ Task 18 (Planif/Achats)]
                                                       │
Phase 5 (Recette)      : Task 19 (Tests intégration) → Task 20 (E2E Playwright + Docker + Vérification finale)
```

---

## Phase 0 — Socle technique & Base de données SQLite

### Task 1 : Bootstrap Next.js + TypeScript + Tailwind + Vitest + PWA

**Sous-agent :** `architecte-socle-bdd`
**Files:**
- Create: `app/package.json`, `app/tsconfig.json`, `app/next.config.ts`, `app/vitest.config.ts`, `app/.env.example`, `app/.gitignore`
- Create: `app/src/app/layout.tsx`, `app/src/app/globals.css`, `app/public/manifest.webmanifest`, `app/public/icon.svg`
- Create: `app/src/shared/errors.ts`, `app/src/shared/domain/constants.ts`

- [x] **Step 1 :** Initialiser le projet Next.js App Router + TypeScript strict + Tailwind CSS dans `app/` avec `npm` (dépendances : `next`, `react`, `react-dom`, `drizzle-orm`, `better-sqlite3`, `zod`, `lucide-react`, `@mozilla/readability`, `jsdom` ; devDependencies : `typescript`, `drizzle-kit`, `@types/better-sqlite3`, `@types/jsdom`, `vitest`, `@vitest/coverage-v8`, `@testing-library/react`, `@testing-library/jest-dom`, `tsx`, `eslint`, `eslint-config-next`).
- [x] **Step 2 :** Configurer `tsconfig.json` en mode strict (`strict: true`, alias `@/*`), `next.config.ts` (`serverExternalPackages: ["better-sqlite3"]`), `vitest.config.ts` (projets `node` pour domaine/modules + `jsdom` pour composants React, seuil couverture) et les scripts npm (`test`, `test:unit`, `test:integration`, `test:coverage`).
- [x] **Step 3 :** Définir les tokens graphiques MyFarm Passion dans `globals.css` (`#1F5E3B`, `#52A447`, `#B68656`, `#1E88A8`, `#D98A2B`, `#8B5CF6`, palette unifiée des 6 états du plant) et le manifeste PWA (`manifest.webmanifest`) en français.
- [x] **Step 4 :** Créer les classes d'erreurs métier (`ValidationError`, `NotFoundError`, `CapacityError`, `InvalidTransitionError`) et les constantes métier (doses indicatives sels K/Mg/Fe, transitions d'état autorisées).
- [x] **Step 5 :** Vérifier `npm run lint` et `npx tsc --noEmit` dans `app/`.

---

### Task 2 : Schéma Drizzle SQLite complet & Migrations

**Sous-agent :** `architecte-socle-bdd`
**Depends on:** Task 1
**Files:**
- Create: `app/drizzle.config.ts`, `app/src/db/index.ts`
- Create: `app/src/db/schema/00-enums.ts`
- Create: `app/src/db/schema/01-cultures-semences.ts`
- Create: `app/src/db/schema/02-emplacements.ts`
- Create: `app/src/db/schema/03-plants.ts`
- Create: `app/src/db/schema/04-recoltes.ts`
- Create: `app/src/db/schema/05-taches.ts`
- Create: `app/src/db/schema/06-planification.ts`
- Create: `app/src/db/schema/07-tracabilite.ts`
- Create: `app/src/db/schema/08-achat.ts`
- Create: `app/src/db/schema/09-agencement.ts`
- Create: `app/src/db/schema/index.ts`
- Create: `app/drizzle/0000_initial.sql` (via `drizzle-kit generate`)

**Couverture entités (29 physiques + structures + technique) :**
- D1 : `culture`, `variete` (JSON typé `PlageDeMois[]` pour `periode_semis` / `periode_recolte`), `lot_graines`, `consommable_semis`, `fournisseur`, `emplacement_adapte`, `association_symbiotique`.
- D2 : `bac`, `tour`, `plateau_semis`, `emplacement` (unifiée : `godet`, `seau`, `alvéole`, `zone de bac`), `placement_plateau`.
- D3 : `plant` (champs d'origine conditionnels à plat), `historique_etat_plant`, `groupe_plants`, `historique_etat_groupe`, `mouvement`.
- D4 : `recolte`, `gaspillage`, `motif_gaspillage`.
- D5 : `tache`, `type_tache`, `distribution_alimentation`, `reglage_distributeur`, `apport_sels_mineraux`, `mesure_eau`, `valeur_cible_eau`.
- D6 : `plan_semis`, `plan_occupation`, `instruction_occupation`, `affectation_occupation`.
- D7 : `journal_operations`, `campagne`.
- D8 : `achat_a_realiser`.
- Technique UI : `agencement_visuel` (configuration serre + coordonnées `(x, y, largeur, hauteur, orientation)` de chaque `Bac`, `Tour` et du `Bassin 800 L`).

- [x] **Step 1 :** Définir les 26 listes contrôlées fixes en constantes TypeScript typées dans `00-enums.ts` + contraintes SQLite `CHECK`.
- [x] **Step 2 :** Écrire les 8 fichiers de schéma Drizzle alignés champ par champ sur `design/1-entité/01..08`, avec clés étrangères explicites, index sur les colonnes de jointure/filtrage (`date`, `etat`, `emplacement_id`, `variete_id`, `plateau_id`, `statut`) et `agencement_visuel`.
- [x] **Step 3 :** Implémenter `src/db/index.ts` avec `PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;`, singleton serveur et helper `createTestDb()` sur `:memory:` exécutant les migrations Drizzle.
- [x] **Step 4 :** Générer la migration initiale via `npx drizzle-kit generate` et vérifier son application sur une base SQLite propre.
- [x] **Step 5 :** Vérifier `npx tsc --noEmit`.

---

### Task 3 : Script de seed idempotent MyFarm Passion & données de référence

**Sous-agent :** `architecte-socle-bdd`
**Depends on:** Task 2
**Files:**
- Create: `app/src/db/seed-data/cultures-emplacements.ts` (55 cultures + préférences `T`/`B`/`S` issues de `design/0-contexte/05-associations-cultures-emplacements.md`)
- Create: `app/src/db/seed-data/entretien-defaults.ts` (5 cibles d'eau, types de tâches, tâches récurrentes de référence, motifs de gaspillage par défaut)
- Create: `app/src/db/seed.ts` (CLI idempotent + mode `--demo`)

- [x] **Step 1 :** Implémenter le seed physique idempotent MyFarm Passion :
  - 3 bacs (`B1`–`B3`), 12 tours (`T1`–`T12`) × 9 godets (`position` 1–9) + 12 seaux (`S1`–`S12`), 8 plateaux (`P1`–`P8`) × 24 alvéoles (`position` 1–24).
  - Agencement visuel par défaut fidèle à la maquette validée (6 tours à gauche `T1`–`T6`, 6 tours à droite `T7`–`T12`, 3 bacs horizontaux `B1`–`B3`, bassin bois 800 L).
- [x] **Step 2 :** Seeder les 2 `Consommable de semis` (`easyplug` stock initial 200 / seuil 50, `plateau` seuil 2), les 5 `Valeur cible de paramètre d'eau` (`NO3` 25–100 mg/L, `pH` 6.5–7, `température` < 30 °C, `KH` > 60 mg/L, `NO2` = 0 mg/L), les 55 `Culture` + `Emplacement adapté` ordonnés, les `Type de tâche` et `Motif de gaspillage` par défaut, et la `Campagne` de l'année civile en cours.
- [x] **Step 3 :** Ajouter un flag optionnel `--demo` créant quelques variétés, lots, plants, mesures d'eau et plateaux occupés pour valider l'interface visuellement.
- [x] **Step 4 :** Exécuter le seed deux fois de suite (`npm run db:seed && npm run db:seed`) et vérifier l'idempotence exacte (108 godets, 12 seaux, 192 alvéoles, 55 cultures, 5 cibles d'eau, zéro doublon).

---

## Phase 1 — Noyau transversal & Domaines Référentiels (Backend)

### Task 4 : Backend Domaine 7 — Traçabilité & Campagnes (`F-TR-01`, `F-TR-02`, `F-TR-03`)

**Sous-agent :** `dev-domaine-backend`
**Depends on:** Task 3
**Files:**
- Create: `app/src/modules/tracabilite/schemas.ts`, `service.ts`, `queries.ts`
- Create: `app/src/app/api/journal/route.ts`, `app/src/app/api/campagnes/route.ts`, `app/src/app/api/campagnes/[id]/route.ts`

- [x] **Step 1 :** Implémenter `enregistrerOperation(tx, { date, typeOperation, details, resultat, operationSource })` utilisable dans toute transaction Drizzle des autres domaines.
- [x] **Step 2 :** Implémenter `F-TR-01` (consultation paginée/filtrable par `campagneId`, `type_operation`, plage de dates, recherche texte), `F-TR-02` (ajout note libre datée avec `operation_source = null`) et `F-TR-03` (CRUD `Campagne` avec bornes libres et rattachement dynamique des opérations par `date BETWEEN date_debut AND date_fin`).
- [x] **Step 3 :** Exposer les Route Handlers `/api/journal` et `/api/campagnes` validés par Zod.
- [x] **Step 4 :** Écrire les tests d'intégration Vitest (y compris un plant/opération chevauchant deux campagnes) et vérifier `npx tsc --noEmit && npm test`.

---

### Task 5 : Backend Domaine 1 — Cultures & Semences (`F-CS-01`..`05`, `F-CS-07`..`10`)

**Sous-agent :** `dev-domaine-backend`
**Depends on:** Task 4
**Files:**
- Create: `app/src/modules/cultures-semences/schemas.ts`, `service.ts`, `queries.ts`
- Create: `app/src/app/api/cultures/route.ts`, `app/src/app/api/cultures/[id]/route.ts`
- Create: `app/src/app/api/varietes/route.ts`, `app/src/app/api/varietes/[id]/route.ts`
- Create: `app/src/app/api/symbioses/route.ts`, `app/src/app/api/fournisseurs/route.ts`
- Create: `app/src/app/api/lots-graines/route.ts`, `app/src/app/api/lots-graines/[id]/route.ts`
- Create: `app/src/app/api/consommables/route.ts`, `app/src/app/api/stocks/route.ts`

- [x] **Step 1 :** Implémenter CRUD + validations Zod pour `Culture` (`F-CS-01`), `Emplacement adapté` (`F-CS-02`, interdire `alvéole`), `Variété` avec `Plage de mois` retour sur l'année (`F-CS-03`), `Association symbiotique` (`F-CS-04`), `Fournisseur` (`F-CS-05`).
- [x] **Step 2 :** Implémenter `Lot de graines` (`F-CS-07` avec validation conditionnelle `origine = achat` vs `production interne`) et `F-CS-08` (création lot d'origine `production interne` à partir d'un `Plant` marqué `production_graines = true` + écriture `Journal des opérations`).
- [x] **Step 3 :** Implémenter `Consommable de semis` (`F-CS-09`) et la vue dérivée `F-CS-10` calculant :
  - `stock_restant` d'un lot = `quantite_initiale − Σ graines semées` (via `Plant` + `Groupe de plants`).
  - `taux_germination` = `levées / semées` (en distinguant le caractère indicatif pour les semis directs).
  - Pour `type = plateau`, `stock` dérivé du nombre de `Plateau de semis` au statut `disponible`.
  - Flag dérivé `reapprovisionnement = stock < seuil_alerte`.
- [x] **Step 4 :** Exposer les Route Handlers et écrire les tests Vitest du module.

---

### Task 6 : Backend Domaine 2 — Emplacements & Agencement (`F-EM-01`..`04`)

**Sous-agent :** `dev-domaine-backend`
**Depends on:** Task 4
**Files:**
- Create: `app/src/modules/emplacements/schemas.ts`, `service.ts`, `queries.ts`
- Create: `app/src/app/api/structure/route.ts`, `app/src/app/api/emplacements/route.ts`, `app/src/app/api/emplacements/zones/route.ts`
- Create: `app/src/app/api/plateaux/route.ts`, `app/src/app/api/plateaux/[id]/placement/route.ts`
- Create: `app/src/app/api/occupation/route.ts`, `app/src/app/api/agencement/route.ts`

- [x] **Step 1 :** Implémenter `F-EM-01` (CRUD `Bac`, `Tour`, `Plateau de semis` avec génération automatique des 9 godets + 1 seau par tour, 24 alvéoles par plateau, et persistance du numéro de plateau en cas de remplacement).
- [x] **Step 2 :** Implémenter `F-EM-02` (gestion `Emplacement`, création/renommage/réordonnancement/suppression des zones dynamiques de bac avec vérification d'absence de plants actifs avant suppression, utilitaire de vérification de capacité `godet = 1`).
- [x] **Step 3 :** Implémenter `F-EM-03` (`Placement du plateau` : historique daté dont le plus récent est courant + moteur de suggestion `suggérerPlacement(plateauId)` basé sur `eclairage_germination` des variétés semées et leur stade `semé` vs `germé`, statut `suggéré` → `validé`).
- [x] **Step 4 :** Implémenter `F-EM-04` (requête consolidée d'occupation complète de la serre : tours + godets + seaux + bacs/zones + plateaux + placements courants + dernier relevé d'eau du bassin + `agencement_visuel`) et l'API de sauvegarde de l'agencement visuel (`/api/agencement`).
- [x] **Step 5 :** Écrire les tests Vitest du module et vérifier `npx tsc --noEmit && npm test`.

---

## Phase 2 — Cycle de vie des Plants, Récoltes & Maintenance (Backend)

### Task 7 : Backend Domaine 3 — Plants (`F-PL-01`..`10`)

**Sous-agent :** `dev-domaine-backend`
**Depends on:** Tasks 5, 6
**Files:**
- Create: `app/src/modules/plants/schemas.ts`, `transitions.ts`, `service.ts`, `queries.ts`
- Create: `app/src/app/api/plants/route.ts`, `app/src/app/api/plants/[id]/route.ts`
- Create: `app/src/app/api/plants/semis-plateau/route.ts`, `app/src/app/api/plants/semis-direct/route.ts`
- Create: `app/src/app/api/plants/achat/route.ts`, `app/src/app/api/plants/[id]/germination/route.ts`
- Create: `app/src/app/api/plants/[id]/scinder/route.ts`, `app/src/app/api/plants/[id]/repiquer/route.ts`
- Create: `app/src/app/api/plants/[id]/etat/route.ts`, `app/src/app/api/plants/[id]/production-graines/route.ts`, `app/src/app/api/plants/[id]/arracher/route.ts`
- Create: `app/src/app/api/groupes/route.ts`, `app/src/app/api/groupes/[id]/route.ts`

- [x] **Step 1 :** Implémenter la machine à états (`transitions.ts`) respectant strictement `design/1-entité/03-plants.md` (plant plateau, plant acheté, groupe semis direct) et l'enregistrement dans `historique_etat_plant` / `historique_etat_groupe`.
- [x] **Step 2 :** Implémenter en transaction atomique + journalisation (`Journal des opérations`) :
  - `F-PL-01` (semis en plateau : 1 plant/alvéole à `semé`, décrémentation `Easyplug`, vérification alvéole libre, création placement initial suggéré, date cible germination).
  - `F-PL-02` (semis direct : création `Groupe de plants` à `semé` dans zone de bac ou seau, conso graines approx, date cible germination).
  - `F-PL-03` (germination : `semé` → `germé` pour plant ; `semé` → `germé` → `en croissance` immédiat pour groupe ; suggestion d'ajustement `noir` → `lumière` si applicable).
  - `F-PL-04` (scission en germination multiple : création N-1 plants fils rattachés chacun à une alvéole libre + historique + journal).
  - `F-PL-05` (repiquage : vérification capacité cible `godet = 1`, création `Mouvement`, libération alvéole d'origine, recalcul automatique du statut `disponible` du plateau si vide, `germé` → `en croissance`, journal).
- [x] **Step 3 :** Implémenter `F-PL-06` (transition manuelle vers `récoltable` ou autre transition valide), `F-PL-07` (flag `production_graines = true` + transition `en production de graines` + hook prolongation `F-PA-10`), `F-PL-08` (arrachage + `date_arrachage` + libération emplacement), `F-PL-09` (création plants achetés directement `en croissance` + occupation emplacements) et `F-PL-10` (consultation filtrable plants/groupes/mouvements).
- [x] **Step 4 :** Exposer les Route Handlers et écrire les tests Vitest couvrant toutes les transitions et cas d'erreur.

---

### Task 8 : Backend Domaine 4 — Récoltes & Post-récolte (`F-RE-01`..`04`)

**Sous-agent :** `dev-domaine-backend`
**Depends on:** Task 7
**Files:**
- Create: `app/src/modules/recoltes/schemas.ts`, `service.ts`, `queries.ts`
- Create: `app/src/app/api/recoltes/route.ts`, `app/src/app/api/gaspillages/route.ts`, `app/src/app/api/motifs-gaspillage/route.ts`

- [x] **Step 1 :** Implémenter `F-RE-01` (enregistrement récolte sur `Plant` ou `Groupe de plants` — exactement l'un des deux requis — dans l'unité portée par `Culture` ; si `type = successive` le plant reste `récoltable`, option `arracherApres` déclenchant `F-PL-08` en transaction si récolte finale + journalisation).
- [x] **Step 2 :** Implémenter `F-RE-02` (enregistrement `Gaspillage` avec `Motif de gaspillage`, variété, plant optionnel + journalisation), `F-RE-03` (CRUD `Motif de gaspillage`), `F-RE-04` (consultation filtrable par campagne, variété, motif, période).
- [x] **Step 3 :** Exposer les Route Handlers et valider par tests Vitest. *(Note : `F-RE-05` / `Rendement` reste hors v1.)*

---

### Task 9 : Backend Domaine 5 — Tâches & Maintenance Aquaponique (`F-TA-01`..`10`)

**Sous-agent :** `dev-domaine-backend`
**Depends on:** Task 7
**Files:**
- Create: `app/src/modules/taches/schemas.ts`, `recurrence.ts`, `service.ts`, `queries.ts`
- Create: `app/src/app/api/types-taches/route.ts`, `app/src/app/api/taches/route.ts`, `app/src/app/api/taches/[id]/route.ts`, `app/src/app/api/rappels/route.ts`
- Create: `app/src/app/api/maintenance/alimentation/route.ts`, `app/src/app/api/maintenance/reglages/route.ts`
- Create: `app/src/app/api/maintenance/sels/route.ts`, `app/src/app/api/maintenance/eau/route.ts`, `app/src/app/api/maintenance/cibles-eau/route.ts`

- [x] **Step 1 :** Implémenter `F-TA-01` (CRUD `Type de tâche`), `F-TA-02` (planification `Tâche` ponctuelle ou récurrente avec cible `plant` / `groupe` / `système` et fréquence libre ou saisonnière), `F-TA-03` (réaliser / annuler une tâche + journalisation + création/recalcul de la `prochaine_echeance` pour les tâches récurrentes, incluant la règle saisonnière sels minéraux : 2 sem. mars–oct. / 4 sem. oct.–mars), et `F-TA-04` (vue dérivée `Rappel` : tâches `à faire` du jour ou en retard avec flag `en_retard`).
- [x] **Step 2 :** Implémenter `F-TA-05` (`Distribution d'alimentation` liée au dernier `Réglage` + journal), `F-TA-06` (`Réglage` distributeur + journal), `F-TA-07` (`Apport de sels minéraux` K/Mg/Fe + journal), `F-TA-08` (`Mesure d'eau` unitaire par paramètre + journal), `F-TA-09` (consultation consolidée mesures/alimentation/réglages/sels avec détection hors-cible), `F-TA-10` (CRUD `Valeur cible de paramètre d'eau`).
- [x] **Step 3 :** Exposer les Route Handlers et valider par tests Vitest.

---

## Phase 3 — Planification, Achats & Intégration IA

### Task 10 : Backend Domaine 6 — Planification hors IA (`F-PA-01`, `F-PA-02`, `F-PA-04`..`11`)

**Sous-agent :** `dev-domaine-backend`
**Depends on:** Tasks 7, 8
**Files:**
- Create: `app/src/modules/planification/schemas.ts`, `service.ts`, `queries.ts`
- Create: `app/src/app/api/plans-semis/route.ts`, `app/src/app/api/plans-semis/[id]/route.ts`
- Create: `app/src/app/api/plans-occupation/route.ts`, `app/src/app/api/plans-occupation/[id]/route.ts`, `app/src/app/api/plans-occupation/[id]/valider/route.ts`, `app/src/app/api/plans-occupation/[id]/affectations/route.ts`
- Create: `app/src/app/api/planification/successions/route.ts`, `app/src/app/api/planification/ecarts/route.ts`

- [x] **Step 1 :** Implémenter `F-PA-01` (création/modification `Plan de semis` avec contrôle `mode = plateau → plateau_cible` / `mode = direct → emplacement_cible zone ou seau`), `F-PA-05` (calendrier de semis filtrable) et `F-PA-07` (transition statut `planifié → réalisé / annulé`).
- [x] **Step 2 :** Implémenter `F-PA-02` (création/édition `Plan d'occupation` + `Instruction d'occupation`), `F-PA-08` (ajustement manuel des `Affectation`s **uniquement si `statut_validation = en attente`**), `F-PA-04` (validation ou rejet avec `date_validation`), `F-PA-09` (consultation plan d'occupation & affectations) et `F-PA-10` (prolongation de l'affectation d'un emplacement lorsqu'un plant passe en production de graines via `F-PL-07`).
- [x] **Step 3 :** Implémenter les vues dérivées `F-PA-06` (`Succession de cultures` par emplacement dérivée de l'historique des `Plant`, `Groupe de plants` et `Mouvement`) et `F-PA-11` (suivi des écarts planifié vs réel : dates semis/germination/récolte et affectations planifiées vs occupation effective).
- [x] **Step 4 :** Exposer les Route Handlers et valider par tests Vitest.

---

### Task 11 : Backend Domaine 8 — Achats (`F-AC-01`..`03`)

**Sous-agent :** `dev-domaine-backend`
**Depends on:** Tasks 5, 7, 10
**Files:**
- Create: `app/src/modules/achat/schemas.ts`, `service.ts`, `queries.ts`
- Create: `app/src/app/api/achats/route.ts`, `app/src/app/api/achats/[id]/realiser/route.ts`

- [x] **Step 1 :** Implémenter `F-AC-01` (création `Achat à réaliser` d'origine `manuel` ou `planification` rattaché à un `Plan de semis`, avec validation unité `graines`/`grammes` pour `graine` et `plants` pour `plant` + journalisation).
- [x] **Step 2 :** Implémenter `F-AC-02` en transaction unique + journalisation :
  - Passage `statut: à acheter → acheté` avec `fournisseur`, `date_achat`, `reference_fournisseur`.
  - Si `type = graine` → crée automatiquement un nouveau `Lot de graines` (origine `achat`) et stocke son id dans `lot_cree`.
  - Si `type = plant` → déclenche `F-PL-09` (création des `Plant` à l'état `en croissance` sur les emplacements choisis).
- [x] **Step 3 :** Implémenter `F-AC-03` (consultation filtrable par statut, type, période) + Route Handlers + tests Vitest.

---

### Task 12 : Couche IA (`AIProvider`) & Workflows `F-CS-06` + `F-PA-03`

**Sous-agent :** `integrateur-ia`
**Depends on:** Tasks 5, 6, 10
**Files:**
- Create: `app/src/shared/ai/types.ts`, `app/src/shared/ai/provider.ts`, `app/src/shared/ai/url-extractor.ts`
- Create: `app/src/modules/cultures-semences/ai-import.ts` (`F-CS-06`)
- Create: `app/src/modules/planification/ai-occupation.ts` (`F-PA-03`)
- Create: `app/src/app/api/ia/import-reference/route.ts`, `app/src/app/api/ia/import-reference/confirmer/route.ts`
- Create: `app/src/app/api/plans-occupation/[id]/calculer-ia/route.ts`

- [x] **Step 1 :** Créer l'interface `AIProvider` (`generateStructured<T>(prompt, zodSchema)`) avec implémentations configurables par `.env` : `gemini`, `openai`, `ollama`, et `mock` (déterministe pour tests et fonctionnement sans clé API).
- [x] **Step 2 :** Implémenter `url-extractor.ts` (fetch URL sécurisé anti-SSRF bloquant localhost/IP privées, timeout 10 s, extraction texte propre via `jsdom` + `@mozilla/readability`).
- [x] **Step 3 :** Implémenter **`F-CS-06`** : accepte une URL ou un texte brut de fiche fournisseur, extrait en JSON structuré Zod (`culture`, `variete` + `periode_semis`/`periode_recolte`/`temperature`/`eclairage`/`duree`, `emplacements_adaptes`, `associations_symbiotiques`), renvoie un brouillon **sans écrire en base** ; l'endpoint `/confirmer` persiste uniquement après validation/correction utilisateur.
- [x] **Step 4 :** Implémenter **`F-PA-03`** : assemble le contexte complet depuis SQLite (108 godets, 12 seaux, zones de bacs, capacités, `Emplacement adapté`, `Association symbiotique`, plants actuellement en place, successions récentes, `Instruction d'occupation` + `instructions_texte`), appelle l'IA en Structured Output Zod, valide côté serveur les contraintes dures (capacité godet = 1, compatibilité support, dates valides), et enregistre les `Affectation`s + justifications sur le `Plan d'occupation` en statut `en attente`.
- [x] **Step 5 :** Écrire les tests Vitest complets avec provider `mock` (cas nominal, validation contraintes dures, rejet SSRF, erreur schéma LLM).

---

## Phase 4 — Interface Web Responsive & Visualisation Graphique de la Serre

### Task 13 : Shell applicatif, Design System MyFarm & Tableau de bord « Mode Serre »

**Sous-agent :** `dev-ui-serre`
**Depends on:** Tasks 4, 6, 9
**Files:**
- Create: `app/src/components/ui/*` (Button, Card, BadgeEtat, Modal, BottomSheet, DataTable, EmptyState, Toast)
- Create: `app/src/components/layout/AppShell.tsx` (sidebar desktop + barre de navigation basse mobile)
- Create: `app/src/app/page.tsx` (Tableau de bord « Mode Serre »)

- [x] **Step 1 :** Créer la bibliothèque de composants UI aux couleurs MyFarm Passion avec le composant `BadgeEtat` unifié pour les 6 états du plant (`libre`, `semé`, `germé`, `en croissance`, `récoltable`, `en production de graines`, `arraché`).
- [x] **Step 2 :** Construire `AppShell.tsx` responsive (accès direct sur mobile à *Serre*, *Rappels*, *Récolter*, *Eau*, *Menu* ; navigation complète sur desktop vers les 8 domaines).
- [x] **Step 3 :** Construire la page d'accueil « Mode Serre » : bandeau KPI (occupation godets, plants récoltables, santé bassin 800 L, rappels du jour `F-TA-04`), liste actionnable des tâches du jour/en retard, et raccourcis 1-tap (récolte rapide, mesure d'eau, note libre, semis).
- [x] **Step 4 :** Vérifier `npx tsc --noEmit && npm run build`.

---

### Task 14 : Visualisation graphique interactive de la serre & Plateaux (`F-EM-01`..`04`)

**Sous-agent :** `dev-ui-serre`
**Depends on:** Task 13
**Files:**
- Create: `app/src/components/serre/GreenhouseSvgPlan.tsx`
- Create: `app/src/components/serre/CompactMobileGrid.tsx`
- Create: `app/src/components/serre/TourElevationPanel.tsx`
- Create: `app/src/components/serre/BacZonesPanel.tsx`
- Create: `app/src/components/serre/BassinPanel.tsx`
- Create: `app/src/components/serre/TraysGridView.tsx`
- Create: `app/src/components/serre/LayoutEditor.tsx`
- Create: `app/src/app/serre/page.tsx`, `app/src/app/reglages/agencement/page.tsx`

- [x] **Step 1 :** Implémenter `GreenhouseSvgPlan.tsx` piloté par `/api/occupation` et `/api/agencement` : structure de serre, 12 tours (`T1`–`T12`) avec pastille d'état + compteur `occ/9` + carré seau (`S1`–`S12`), 3 bacs (`B1`–`B3`) subdivisés visuellement selon leurs zones dynamiques, bassin bois 800 L + distributeur, et sélecteur de 3 calques (*États*, *Places libres*, *Plan IA*).
- [x] **Step 2 :** Implémenter les inspecteurs contextuels (panneau latéral desktop / `BottomSheet` mobile) :
  - `TourElevationPanel` : élévation verticale des **9 godets (`G9` → `G1`)** + **seau de base** avec boutons d'action directs (*Repiquer*, *Récolter*, *Passer récoltable*, *Prod. graines*, *Arracher*).
  - `BacZonesPanel` : liste des zones ordonnées, création/découpage/réordonnancement de zones (`F-EM-02`), bouton *Semis direct*.
  - `BassinPanel` : dernières mesures (`pH`, `NO₃`, `T°`, `KH`, `NO₂`) comparées aux cibles, dernier apport K/Mg/Fe, réglage distributeur, raccourcis de saisie.
- [x] **Step 3 :** Implémenter `CompactMobileGrid.tsx` (12 colonnes × 9 godets + 3 bacs) avec bascule *Plan 2D / Grille compacte* pour l'usage smartphone en serre.
- [x] **Step 4 :** Implémenter `TraysGridView.tsx` (8 plateaux `P1`–`P8` extensibles, badge `Serre`/`Maison` + `Noir`/`Lumière` + statut `Suggéré`/`Validé`, bouton de validation de placement `F-EM-03`, et grille interactive **6 × 4 = 24 alvéoles**).
- [x] **Step 5 :** Implémenter `LayoutEditor.tsx` (`/reglages/agencement`) permettant de repositionner `(x, y, orientation)` les tours, bacs et bassin pour refléter exactement l'implantation physique de la serre.

---

### Task 15 : Écrans Cultures, Semences, Stocks & Import IA (`F-CS-01`..`10`)

**Sous-agent :** `dev-ui-serre`
**Depends on:** Tasks 12, 13
**Files:**
- Create: `app/src/app/referentiels/page.tsx`
- Create: `app/src/app/referentiels/cultures/page.tsx`, `varietes/page.tsx`, `symbioses/page.tsx`, `fournisseurs/page.tsx`
- Create: `app/src/app/referentiels/import-ia/page.tsx`
- Create: `app/src/app/referentiels/stocks/page.tsx`

- [x] **Step 1 :** Construire les écrans CRUD des cultures & unités de récolte (`F-CS-01`), compatibilités `Emplacement adapté` (`F-CS-02`), variétés avec sélecteur visuel de `Plage de mois` sur 12 mois gérant le retour sur l'année (`F-CS-03`), associations symbiotiques (`F-CS-04`) et fournisseurs (`F-CS-05`).
- [x] **Step 2 :** Construire l'assistant **Import IA (`F-CS-06`)** : onglets *Coller une URL* / *Coller le texte d'une fiche* → bouton *Analyser avec l'IA* → formulaire pré-rempli éditable mettant en évidence les champs extraits → bouton *Valider et enregistrer*.
- [x] **Step 3 :** Construire l'écran **Stocks (`F-CS-07`..`10`)** : lots de graines (badges `fertile` / `hybride F1`, `stock_restant`, `taux_germination`), création lot de production interne (`F-CS-08`), consommables Easyplug & plateaux avec alerte visuelle `reapprovisionnement` (`F-CS-09`, `F-CS-10`).

---

### Task 16 : Écrans Cycle de vie des Plants & Récoltes (`F-PL-01`..`10`, `F-RE-01`..`04`)

**Sous-agent :** `dev-ui-serre`
**Depends on:** Tasks 14, 15
**Files:**
- Create: `app/src/app/plants/page.tsx`, `app/src/app/plants/semis/page.tsx`, `app/src/app/plants/[id]/page.tsx`
- Create: `app/src/app/recoltes/page.tsx`

- [x] **Step 1 :** Construire le formulaire de **Semis** dual : mode *Plateau* (`F-PL-01`, sélection cliquable des alvéoles sur grille 6×4, choix lot, nb graines/plug, prévisualisation suggestion placement) et mode *Semis direct* (`F-PL-02`, choix zone de bac/seau, nb graines approx).
- [x] **Step 2 :** Construire la liste filtrable des plants & groupes (`F-PL-10`) et la fiche détaillée (historique d'états datés, mouvements, actions : germination `F-PL-03`, scission `F-PL-04`, repiquage `F-PL-05` avec pré-sélection du godet/seau issu du plan IA validé, changement d'état `F-PL-06`, sélection production de graines `F-PL-07`, arrachage `F-PL-08`, achat direct de plants `F-PL-09`).
- [x] **Step 3 :** Construire l'écran **Récoltes & Gaspillages (`F-RE-01`..`04`)** : saisie rapide récolte (unité automatique de la culture, choix `unique` / `successive`, option d'arrachage immédiat en récolte finale), saisie gaspillage + gestion des motifs éditables, historique filtrable.

---

### Task 17 : Écrans Tâches, Maintenance Aquaponique & Traçabilité (`F-TA-01`..`10`, `F-TR-01`..`03`)

**Sous-agent :** `dev-ui-serre`
**Depends on:** Task 13
**Files:**
- Create: `app/src/app/taches/page.tsx`, `app/src/app/taches/maintenance/page.tsx`
- Create: `app/src/app/journal/page.tsx`, `app/src/app/reglages/page.tsx`

- [x] **Step 1 :** Construire l'écran **Tâches & Rappels (`F-TA-01`..`04`)** : onglets *À faire / En retard*, *Toutes les tâches*, *Types de tâches* ; création de tâche ponctuelle ou récurrente (fréquence libre / saisonnière) et complétion en 1 clic avec observations.
- [x] **Step 2 :** Construire le **Carnet Aquaponique (`F-TA-05`..`10`)** : saisie rapide mesure d'eau (paramètre, valeur, type de test `bandelette`/`goutte`/`numérique`, indicateur immédiat conforme/hors cible), apport sels minéraux pré-rempli (`50 g K / 50 g Mg / 2 g Fe`), chargement & réglage distributeur, courbes d'historique SVG simples, et édition des valeurs cibles d'eau (`F-TA-10`).
- [x] **Step 3 :** Construire le **Journal des opérations & Campagnes (`F-TR-01`..`03`)** : fil chronologique filtrable par campagne, type d'opération et recherche, formulaire rapide de note libre datée (`F-TR-02`), et gestion des campagnes (`F-TR-03`).
- [x] **Step 4 :** Centraliser dans `/reglages` l'accès à la structure physique (`F-EM-01`), l'agencement visuel SVG, les valeurs cibles d'eau, les types de tâches et les motifs de gaspillage.

---

### Task 18 : Écrans Planification, Plan d'occupation IA & Achats (`F-PA-01`..`11`, `F-AC-01`..`03`)

**Sous-agent :** `dev-ui-serre`
**Depends on:** Tasks 12, 14
**Files:**
- Create: `app/src/app/planification/page.tsx`, `app/src/app/planification/occupation/page.tsx`, `app/src/app/planification/analyse/page.tsx`
- Create: `app/src/app/achats/page.tsx`

- [x] **Step 1 :** Construire le **Calendrier de semis (`F-PA-01`, `F-PA-05`, `F-PA-07`)** : création/modification de plans de semis, passage en `réalisé`/`annulé`, bouton *Transformer en semis* (pré-remplit `F-PL-01`/`F-PL-02`) et bouton *Créer besoin d'achat* (`F-AC-01`).
- [x] **Step 2 :** Construire le **Studio Plan d'occupation IA (`F-PA-02`, `F-PA-03`, `F-PA-04`, `F-PA-08`, `F-PA-09`, `F-PA-10`)** : saisie des instructions structurées (variété, emplacement imposé optionnel, quantité cible, plage de dates) + orientations texte libre → bouton *Calculer avec l'IA* → prévisualisation des affectations directement sur le composant `GreenhouseSvgPlan` (calque Plan IA) → édition manuelle des affectations tant que `en attente` → boutons *Valider* / *Rejeter*.
- [x] **Step 3 :** Construire les vues **Succession des cultures (`F-PA-06`)** et **Écarts planifié / réel (`F-PA-11`)**.
- [x] **Step 4 :** Construire la liste **Achats à réaliser (`F-AC-01`..`03`)** avec filtre `à acheter` / `acheté` et modale *Enregistrer l'achat (`F-AC-02`)* créant automatiquement le `Lot de graines` (si graine) ou ouvrant le choix d'emplacements pour créer les `Plant`s (si plant).

---

## Phase 5 — Qualité, Tests, Packaging & Déploiement

### Task 19 : Suite complète de tests unitaires, couverture & tests d'intégration

**Sous-agent :** `verificateur-qa`
**Depends on:** Tasks 4..18
**Files:**
- Create: `app/tests/unit/domain/transitions.test.ts` (toutes transitions valides/interdites d'`État du plant` : plateau, acheté, semis direct)
- Create: `app/tests/unit/domain/plages-et-recurrence.test.ts` (`Plage de mois` retour-année oct.–mars, `Plage de dates`, fréquence libre et saisonnière sels minéraux 2 sem. / 4 sem.)
- Create: `app/tests/unit/domain/placement-et-capacite.test.ts` (suggestion `noir`/`lumière` selon `eclairage_germination` + stade, capacité godet = 1 vs illimitée)
- Create: `app/tests/unit/domain/schemas-zod.test.ts` (obligations conditionnelles des 29 entités & 26 listes contrôlées)
- Create: `app/tests/unit/domain/ia-validation.test.ts` (contraintes dures post-LLM `F-PA-03`, extraction & protection SSRF `F-CS-06`)
- Create: `app/tests/unit/modules/01-cultures-semences.test.ts` à `08-achat.test.ts` (tests unitaires de chaque service et calcul dérivé sur SQLite `:memory:`)
- Create: `app/tests/unit/components/serre-ui.test.tsx` (`GreenhouseSvgPlan`, `TourElevationPanel`, `TraysGridView`, `BadgeEtat`)
- Create: `app/tests/integration/cycle-vie-complet.test.ts`
- Create: `app/tests/integration/maintenance-et-rappels.test.ts`
- Create: `app/tests/integration/planification-achat-ia.test.ts`

- [x] **Step 1 (Tests unitaires purs — `tests/unit/domain/`) :** Valider exhaustivement la machine à états (rejet des transitions illégales, ex. `semé → récoltable` interdit, `arraché → *` interdit), les `Plage de mois` avec retour sur l'année, le calcul de `prochaine_echeance` (notamment la bascule mars/octobre des sels minéraux), les suggestions de placement plateau, les validations Zod conditionnelles et la validation anti-SSRF / contraintes dures IA.
- [x] **Step 2 (Tests unitaires par module — `tests/unit/modules/`) :** Consolider et compléter les 8 suites unitaires par domaine (`stock_restant`, `taux_germination`, `statut` plateau dérivé, `reapprovisionnement`, découpage zones de bac, `Rappel` en retard, `Succession de cultures`, `F-PA-08` bloqué après validation `F-PA-04`, rattachement dynamique aux `Campagne`s).
- [x] **Step 3 (Tests unitaires composants UI — `tests/unit/components/`) :** Tester avec `@testing-library/react` le clic sur une tour SVG ouvrant l'élévation 9 godets + seau, le basculement des 3 calques (*États*, *Places libres*, *Plan IA*), le rendu de la grille 6×4 des plateaux et l'affichage des 6 états unifiés.
- [x] **Step 4 (Tests d'intégration transverses — `tests/integration/`) :** Tester le cycle complet bout-en-bout sur SQLite `:memory:` : achat de graines (`F-AC-02`) → lot créé → semis plateau (`F-PL-01`) → contrôle stocks (`F-CS-10`) → germination (`F-PL-03`) → scission (`F-PL-04`) → repiquage avec capacité godet=1 et libération automatique du plateau (`F-PL-05`) → passage récoltable (`F-PL-06`) → récolte successive (`F-RE-01`) → production de graines (`F-PL-07` + `F-PA-10`) → lot interne (`F-CS-08`) → arrachage (`F-PL-08`) → vérification du `Journal des opérations` et des `Campagne`s ; plus les parcours semis direct (`F-PL-02`), achat de plants (`F-PL-09`) et IA mockée (`F-CS-06`, `F-PA-03`).
- [x] **Step 5 (Gate couverture) :** Exécuter `npm run test:unit && npm run test:coverage` et vérifier 100 % de tests verts et ≥ 85 % de couverture sur `src/modules/` et `src/shared/`.

---

### Task 20 : Tests E2E Playwright, Dockerisation & Recette finale

**Sous-agent :** `verificateur-qa` + `architecte-socle-bdd`
**Depends on:** Tasks 14..19
**Files:**
- Create: `app/playwright.config.ts`, `app/tests/e2e/serre-parcours.spec.ts`
- Create: `app/Dockerfile`, `app/docker-compose.yml`, `app/scripts/backup-sqlite.sh`, `app/README.md`

- [x] **Step 1 :** Écrire les tests E2E Playwright sur desktop (`1280×800`) et mobile (`390×844`) *(spec et config livrées prêtes à exécuter dès installation optionnelle de `@playwright/test`)* :
  - Rendu du plan SVG de la serre, clic sur `T1` → affichage élévation 9 godets + seau `S1`, clic sur `B1` → zones dynamiques, clic sur bassin 800 L, onglet Plateaux 6×4.
  - Parcours utilisateur : enregistrer une mesure d'eau, enregistrer une récolte, exécuter un import IA mocké avec validation humaine, générer et valider un plan d'occupation IA mocké.
- [x] **Step 2 :** Créer le `Dockerfile` multi-stage (Next.js `output: "standalone"` + volume `/app/data`), `docker-compose.yml` (avec option reverse proxy / Basic Auth partagée et sauvegarde SQLite quotidienne via `better-sqlite3 .backup()`).
- [x] **Step 3 :** Rédiger `app/README.md` en français (installation locale, variables `.env` IA, commande seed, sauvegarde/restauration SQLite, déploiement Docker).
- [x] **Step 4 :** Exécuter la vérification finale complète dans `app/` :
  ```powershell
  npx tsc --noEmit
  npm run lint
  npm run test:unit
  npm run test:coverage
  npm run build
  ```
- [x] **Step 5 :** Contrôler la matrice de couverture des **55 / 55 fonctions `v1`** et livrer le rapport de recette final.

---

## Matrice de couverture des 55 fonctions `v1`

| Domaine | Fonctions `v1` | Tâches Backend / IA | Tâches Frontend | Hors v1 |
|---|---|---|---|---|
| 01 — Cultures & Semences | `F-CS-01`..`F-CS-10` (10) | Task 5, Task 12 (`F-CS-06`) | Task 15 | — |
| 02 — Emplacements | `F-EM-01`..`F-EM-04` (4) | Task 6 | Task 14, Task 17 | — |
| 03 — Plants | `F-PL-01`..`F-PL-10` (10) | Task 7 | Task 14, Task 16 | — |
| 04 — Récoltes | `F-RE-01`..`F-RE-04` (4) | Task 8 | Task 16 | `F-RE-05` |
| 05 — Tâches | `F-TA-01`..`F-TA-10` (10) | Task 9 | Task 13, Task 17 | — |
| 06 — Planification | `F-PA-01`..`F-PA-11` (11) | Task 10, Task 12 (`F-PA-03`) | Task 14, Task 18 | — |
| 07 — Traçabilité | `F-TR-01`..`F-TR-03` (3) | Task 4 | Task 17 | `F-TR-04` |
| 08 — Achat | `F-AC-01`..`F-AC-03` (3) | Task 11 | Task 18 | — |
| **Total** | **55 / 55 couvertes** | **Tasks 4–12** | **Tasks 13–18** | **2** |
