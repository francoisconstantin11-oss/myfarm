# Task 7 Report — 06-planification.md

## What was implemented

Created `design/1-entité/06-planification.md` (Domaine 6 — Planification) with the 4 required sections in order:

1. **`# Domaine 6 — Planification`** + 1-line description (verbatim from brief): « Anticipation des semis et des récoltes pour optimiser l'utilisation des emplacements. »
2. **`## Entités`** — 5 `### <Entité>` + YAML blocks, in brief order:
   - **Plan de semis** (physique) — 9 champs (variete, date_prevue, mode, plateau_cible, emplacement_cible, quantite, date_cible_germination, date_cible_recolte, statut) + 4 relations (N:1 Variété, N:1 Plateau de semis, N:1 Emplacement, 1:N Achat à réaliser via `achat.plan_semis`).
   - **Plan d'occupation** (physique) — 6 champs (date_creation, instructions_texte, statut_validation, date_validation, instructions, affectations) + 2 relations (1:N Instruction d'occupation, 1:N Affectation).
   - **Instruction d'occupation** (`statut: structure`) — 4 champs (variete, emplacement_impose, quantite_cible, periode) + 2 relations.
   - **Affectation** (`statut: structure`) — 3 champs (variete, emplacement, periode) + 2 relations.
   - **Succession de cultures** (`statut: derive`) — 2 champs (emplacement, enchainement avec `derive: oui`) + 1 relation.
   - Closing note verbatim from brief: « Date cible — pas d'entité autonome : champs `date_cible_germination` / `date_cible_recolte` du Plan de semis, du Plant et du Groupe de plants. »
3. **`## Listes contrôlées`** — 3 lists with values: Mode de semis (`plateau`, `direct`), Statut de plan de semis (`planifié`, `réalisé`, `annulé`), Statut de validation (`en attente`, `validé`, `rejeté`), each with a short rule line where relevant.
4. **`## Résumé`** — table of the 5 blocks with Nature: Plan de semis / Plan d'occupation = physique, Instruction d'occupation / Affectation = structure, Succession de cultures = dérivé.

All field names, types, obligatoires (including conditional `"oui (si ...)"`), and relations are verbatim from the brief. Descriptions are 1-line French, faithful to `02-domaines.md` §6 and `01-terminologie.md` « Tâches & planification ». No fields invented beyond the brief.

## Verification

Command (from `C:\llm\proto-method`):

```
python design/tools/verify-entites.py --no-xref
```

Exact output (accents garbled in Windows console, as expected):

```
AVERTISSEMENT: 07-tracabilite.md: fichier manquant
AVERTISSEMENT: 08-achat.md: fichier manquant
OK — 35 entités/structures vérifiées dans 7 fichiers.
```

Exit code: **0**. Matches the expected result (2 « fichier manquant » warnings + OK line with 35 entities in 7 files).

## Files changed

- Created: `design/1-entité/06-planification.md`
- Created: `.superpowers/sdd/task-7-report.md` (this report)

## Self-review findings

Re-read the full file after writing:

- All 5 YAML blocks present, in brief order, each with a single top-level key = entity name.
- `statut: structure` on Instruction d'occupation and Affectation; `statut: derive` on Succession de cultures; omitted (physique) on the other two.
- `derive: oui` present on `enchainement` (Succession de cultures) only.
- All 3 controlled lists present with their values.
- « Date cible » note present at the end of the `## Entités` section.
- Résumé table complete: 5 rows, correct Nature values, main relations per row.
- No placeholder text; every field has a non-empty description; French throughout.
- YAML blocks well-formed (confirmed by the verifier, which parses each block).
- Section order matches the global constraint (Entêtes → Entités → Listes contrôlées → Résumé).

No issues found.

## Issues / concerns

None. The 2 warnings are expected (files 07 and 08 belong to tasks 8 and 9, not yet written).
