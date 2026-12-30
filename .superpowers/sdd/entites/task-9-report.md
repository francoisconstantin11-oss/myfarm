# Task 9 Report — 08-achat.md

## What was implemented

Created `design/1-entité/08-achat.md` (domaine 8 — Achat), the last domain file, with the 4 required sections in order:

1. `# Domaine 8 — Achat` + 1-line description (verbatim from the brief).
2. `## Entités` — one `### Achat à réaliser` + YAML block following the global-constraints schema (top-level key = entity name, `description`, `champs`, `relations`).
   - 12 fields, in the brief's order, with the brief's types and obligatoires verbatim: `type` (liste (Type d'achat)), `variete` (référence (Variété)), `quantite` (decimal), `unite` (liste (Unité d'achat)), `date_cible` (date), `origine` (liste (Origine de l'achat)), `plan_semis` (référence (Plan de semis), "oui (si origine = planification)"), `statut` (liste (Statut d'achat)), `fournisseur` (référence (Fournisseur), "oui (si statut = acheté)"), `reference_fournisseur` (texte, "non (si statut = acheté)"), `date_achat` (date, "oui (si statut = acheté)"), `lot_cree` (référence (Lot de graines), "oui (si type = graine et statut = acheté)").
   - 1-line French description for every field, faithful to `02-domaines.md` §8 and `03-processus.md` §12.
   - 5 relations verbatim from the brief (N:1 Variété, N:1 Plan de semis, N:1 Fournisseur, 1:1 Lot de graines, 1:N Plant).
3. `## Listes contrôlées` — 4 lists with their values: Type d'achat (`plant`, `graine`), Unité d'achat (`graines`, `grammes`, `plants`), Origine de l'achat (`planification`, `manuel`), Statut d'achat (`à acheter`, `acheté` + transition rule, matching the style of `05-taches.md`).
4. `## Résumé` — table with the single entity, Nature = physique, main relations.

## Verification

Command (from `C:\llm\proto-method`):

```
python design/tools/verify-entites.py --no-xref
```

Exact output (accents garbled in the Windows console, as expected — exit code and counts are authoritative):

```
OK — 39 entités/structures vérifiées dans 9 fichiers.
```

Exit code: 0. No warnings, no errors. Matches the expected result.

## Files changed

- Created: `design/1-entité/08-achat.md`
- Created: `.superpowers/sdd/task-9-report.md` (this report)

## Self-review findings

- Entity block present, well-formed YAML (parsed by the verifier), top-level key = entity name.
- All 4 controlled lists present with values; no placeholder text anywhere.
- Résumé table complete (1 row, Nature = physique).
- French throughout; field descriptions are 1 line each.
- Conventions match sibling files (quoted `obligatoire` conditions, quoted descriptions containing apostrophes, unquoted `liste (…)` types with apostrophes as in `07-tracabilite.md`).

## Issues / concerns

- `reference_fournisseur` has `obligatoire: "non (si statut = acheté)"` — kept verbatim from the brief, but note this form is not among the three documented values in the README convention (`oui`, `non`, `"oui (si <condition>)"`). The verifier accepts it (non-empty string). If the README convention is to be strict, the brief's wording would need clarification; per instructions the brief is the source of truth, so it was used as-is.
