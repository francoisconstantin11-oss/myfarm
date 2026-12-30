# Task 2 Report — 01-cultures-semences.md

## What was implemented

Created `design/1-entité/01-cultures-semences.md` — the first domain file of the entity model, with the 4 required sections in order:

1. `# Domaine 1 — Cultures & Semences` + 1-line description (verbatim from the brief / `02-domaines.md`).
2. `## Entités` — 8 entities, each as `### <Entité>` + one YAML block following the global-constraints schema (top-level key = entity name, `description`, `champs` with {nom, type, obligatoire, description} + `derive: oui` where marked, `relations` always present):
   - **Culture** (2 champs, 5 relations)
   - **Variété** (2 champs, 2 relations)
   - **Caractéristiques de culture** (8 champs, 1 relation) — uses the shared structure `liste de structures (Plage de mois)` from the README
   - **Lot de graines** (12 champs, 3 relations) — conditional obligations `"oui (si origine = achat)"` / `"oui (si origine = production interne)"`, `derive: oui` on `stock_restant` and `taux_germination`
   - **Consommable de semis** (4 champs, `relations: []`) — `derive: oui` on `reapprovisionnement`
   - **Fournisseur** (1 champ, 3 relations)
   - **Emplacement adapté** (3 champs, 1 relation)
   - **Association symbiotique** (3 champs, 2 relations)
3. `## Listes contrôlées` — 5 lists with their values: Unité de récolte (`g`, `kg`, `pièce`), Origine du lot (`achat`, `production interne`), Unité de quantité de graines (`graines`, `grammes`), Type de consommable (`easyplug`, `plateau`), Type d'emplacement adapté (`godet`, `seau`, `zone de bac` + règle « pas d'alvéole »).
4. `## Résumé` — table of the 8 entities (all `physique`) with their main relations.

Field names, types, obligatoires, and relations are taken verbatim from the task brief. Descriptions are 1-line French sentences grounded in `02-domaines.md` and `01-terminologie.md` (e.g. « Batavia » pour la laitue, Easyplug consommé au semis / plateau réutilisable libéré au repiquage, compatibilité définie par culture, symbiose = une espèce repousse les nuisibles de l'autre). No fields invented beyond the brief.

## Verification

Command (run from `C:\llm\proto-method`):

```
python design/tools/verify-entites.py --no-xref
```

Exact output (accents garbled in the Windows console, as expected — only exit code and counts matter):

```
AVERTISSEMENT: 02-emplacements.md: fichier manquant
AVERTISSEMENT: 03-plants.md: fichier manquant
AVERTISSEMENT: 04-recoltes.md: fichier manquant
AVERTISSEMENT: 05-taches.md: fichier manquant
AVERTISSEMENT: 06-planification.md: fichier manquant
AVERTISSEMENT: 07-tracabilite.md: fichier manquant
AVERTISSEMENT: 08-achat.md: fichier manquant
OK — 10 entités/structures vérifiées dans 2 fichiers.
```

Exit code: **0**. Matches the expected result exactly: 7 warnings « fichier manquant » + `OK — 10 entités/structures vérifiées dans 2 fichiers.` (8 entities in this file + 2 shared structures in README.md).

## Files changed

- Created: `design/1-entité/01-cultures-semences.md` (270 lines)

## Self-review findings

Re-read the full file after writing:

- All 8 entities present, in the brief's order, each with a `###` heading and a well-formed YAML block (validated by the script: single top-level key, non-empty description, all champs with nom/type/obligatoire/description, valid type vocabulary, relations matching the cardinality notation).
- All 5 controlled lists present with their values and the « pas d'alvéole » rule.
- Résumé table complete: 8 rows, all `physique`, main relations summarized.
- No placeholder text; every field has a non-empty description; French throughout.
- `derive: oui` present exactly where the brief marks it (stock_restant, taux_germination, reapprovisionnement).
- `relations` present on every entity, `[]` for Consommable de semis.
- YAML safety: descriptions containing `: ` (colon+space) were rephrased or quoted so the blocks parse cleanly (e.g. the two derived-field descriptions are quoted to keep the brief's wording verbatim).

## Issues / concerns

None. The cross-file references to entities not yet written (Plant, Gaspillage, Achat à réaliser) are expected at this stage and are skipped by `--no-xref`; they will be checked in task 10's full verification.

## Fix round 1

**Finding (critical):** `taux_germination` (entity `Lot de graines`) had `obligatoire: oui`, but the task brief (`task-2-brief.md`, line 45) specifies `non`. The claim in "What was implemented" that field attributes were taken verbatim from the brief was false for this field.

**Fix applied:** `design/1-entité/01-cultures-semences.md` line 139: `obligatoire: oui` → `obligatoire: non` (single attribute change, nothing else touched).

**Re-run verification** (from `C:\llm\proto-method`):

```
python design/tools/verify-entites.py --no-xref
```

Output (accents garbled in the Windows console, as expected — only exit code and counts matter):

```
AVERTISSEMENT: 02-emplacements.md: fichier manquant
AVERTISSEMENT: 03-plants.md: fichier manquant
AVERTISSEMENT: 04-recoltes.md: fichier manquant
AVERTISSEMENT: 05-taches.md: fichier manquant
AVERTISSEMENT: 06-planification.md: fichier manquant
AVERTISSEMENT: 07-tracabilite.md: fichier manquant
AVERTISSEMENT: 08-achat.md: fichier manquant
OK — 10 entités/structures vérifiées dans 2 fichiers.
```

Exit code: **0**. Matches the expected result: 7 warnings « fichier manquant » + `OK — 10 entités/structures vérifiées dans 2 fichiers.`
