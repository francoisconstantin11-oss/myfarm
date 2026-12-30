# Task 5 Report — 04-recoltes.md

## What was implemented

Created `design/1-entité/04-recoltes.md` — the harvest domain file (Domaine 4 — Récoltes), following the task brief and global constraints:

- Header `# Domaine 4 — Récoltes` + 1-line description (« Prélèvements sur les plants et suivi post-récolte. », taken from `02-domaines.md`).
- `## Entités` with 4 `### <Entité>` sections, each with one YAML block:
  1. **Récolte** — champs `plant` (réf. Plant, oui si non groupe), `groupe` (réf. Groupe de plants, oui si non plant), `date`, `quantite` (decimal, unité de récolte de la culture), `type` (liste Type de récolte) ; relations N:1 Plant, N:1 Groupe de plants.
  2. **Gaspillage** — champs `date`, `culture` (réf. Culture), `quantite` (decimal), `motif` (réf. Motif de gaspillage), `plant` (réf. Plant, non) ; relations N:1 Culture, N:1 Motif de gaspillage, N:1 Plant.
  3. **Motif de gaspillage** — champ `nom` (texte) ; relation 1:N Gaspillage (via gaspillage.motif).
  4. **Rendement** — `statut: hors_v1` ; champs `culture` (réf. Culture), `quantite_totale` (decimal, `derive: oui`) ; relation N:1 Culture.
- `## Listes contrôlées` — **Type de récolte** : valeurs `unique`, `successive` + règle sur *successive* (plusieurs récoltes avant arrachage, fidèle à la terminologie).
- `## Résumé` — table des 4 blocs : Récolte / Gaspillage / Motif de gaspillage = physique ; Rendement = hors v1.

All field names, types, obligatoires and relations are verbatim from the brief. Descriptions are 1-line French, faithful to `01-terminologie.md` (section « Récolte & post-récolte ») and `02-domaines.md` (section « 4. Domaine Récoltes »). No fields invented beyond the brief.

## Verification

Command (from `C:\llm\proto-method`):

```
python design/tools/verify-entites.py --no-xref
```

Exact output (accents garbled in the Windows console, as expected — exit code and counts are authoritative):

```
AVERTISSEMENT: 05-taches.md: fichier manquant
AVERTISSEMENT: 06-planification.md: fichier manquant
AVERTISSEMENT: 07-tracabilite.md: fichier manquant
AVERTISSEMENT: 08-achat.md: fichier manquant
OK — 23 entités/structures vérifiées dans 5 fichiers.
```

Exit code: **0**. Matches the expected result exactly (4 « fichier manquant » warnings + OK line with 23 entities/structures in 5 files).

## Files changed

- Created: `design/1-entité/04-recoltes.md`

## Self-review findings

Re-read the file after writing:

- All 4 YAML blocks present, in the brief's order, one entity per block, top-level key = entity name.
- `statut: hors_v1` on Rendement only; `derive: oui` on `quantite_totale` only.
- Every field has `nom`, `type`, `obligatoire`, non-empty `description`; types all from the controlled vocabulary.
- `relations` present on every block, all matching the `"<cardinalité> — <Entité> (via <champ>)"` notation.
- Controlled list present with its values; résumé table complete with correct Nature values (physique ×3, hors v1 ×1).
- No placeholder text; French throughout; YAML blocks parse cleanly (confirmed by the verifier).

## Issues / concerns

None.
