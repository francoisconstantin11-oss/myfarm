# Task 8 Report — 07-tracabilite.md

## What was implemented

Created `design/1-entité/07-tracabilite.md` — the cross-cutting traceability domain (Domaine 7), with the 4 required sections in order:

1. `# Domaine 7 — Traçabilité & Amélioration continue` + 1-line description (« Domaine transversal : trace toutes les opérations et leurs résultats dans le temps, pour une analyse d'année en année. »).
2. `## Entités` — 3 `### <Entité>` + YAML blocks:
   - **Journal des opérations** (physique) — champs `date` (date, oui), `type_operation` (liste (Type d'opération), oui), `details` (texte, non), `resultat` (texte, non), `operation_source` (texte, non — polymorphic reference kept as `texte` per brief, empty for free notes); `relations: []`.
   - **Campagne** (physique) — champs `nom` (texte, oui), `date_debut` (date, oui, défaut 1er janvier), `date_fin` (date, oui, défaut 31 décembre); `relations: []`.
   - **Indicateur** (`statut: hors_v1`) — champs `campagne` (référence (Campagne), oui), `nom` (texte, oui), `valeur` (decimal, oui); `relations: ["N:1 — Campagne (via campagne)"]`.
3. `## Listes contrôlées` — `### Type d'opération` with its 12 values: `semis`, `germination`, `repiquage`, `récolte`, `arrachage`, `production de graines`, `achat`, `maintenance`, `distribution d'alimentation`, `apport de sels minéraux`, `mesure d'eau`, `note libre`.
4. `## Résumé` — table of the 3 blocks: Journal des opérations = physique, Campagne = physique, Indicateur = hors v1 (empty relations rendered as `—`, matching the convention in 05-taches.md / 03-plants.md).

All field names, types, obligatoires, and relations taken verbatim from the task brief; French descriptions (1 line each) written faithful to `02-domaines.md` §7 and `01-terminologie.md`.

## Verification

Command (from `C:\llm\proto-method`):

```
python design/tools/verify-entites.py --no-xref
```

Exact output (accents garbled in Windows console, as expected — exit code and counts are authoritative):

```
AVERTISSEMENT: 08-achat.md: fichier manquant
OK — 38 entités/structures vérifiées dans 8 fichiers.
```

Exit code: 0. Matches the expected result (1 warning « fichier manquant » for the not-yet-written 08-achat.md + OK line with 38 entities/structures in 8 files).

## Files changed

- Created: `design/1-entité/07-tracabilite.md`

## Self-review findings

- All 3 YAML blocks present, well-formed (parsed by the verifier), one entity per block, top-level key = entity name.
- `statut: hors_v1` present on Indicateur only; Journal des opérations and Campagne have no `statut` (physique by omission).
- `relations` present on all 3 blocks (`[]` for the two first, one relation for Indicateur).
- Controlled list present with all 12 values.
- Résumé table complete with correct Nature values (physique / physique / hors v1).
- No placeholder text; every field has a non-empty description; French throughout.
- `operation_source` kept as `texte` (not turned into a référence), per the brief.
- One fix during the run: two unquoted YAML descriptions containing `défaut : ...` (colon + space) broke YAML parsing; quoted them (`date_debut`, `date_fin` of Campagne).

## Issues or concerns

- None. (Note: the file was initially written to a doubled path `proto-method\proto-method\...` by mistake; it was moved to the correct location and the stray directory removed before verification — final state verified.)
