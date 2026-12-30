# Task 6 Report — 05-taches.md

## What was implemented

Created `design/1-entité/05-taches.md` — the Domaine 5 (Tâches) documentation file, following the global-constraints file structure (header + 1-line description, `## Entités`, `## Listes contrôlées`, `## Résumé`):

- **Header** : `# Domaine 5 — Tâches` + « Actions à réaliser sur les plants et sur le système, avec rappels. » (verbatim from `02-domaines.md` §5).
- **7 YAML blocks** (one `### <Entité>` + block each), fields/types/obligatoires/relations taken verbatim from the task brief:
  1. **Tâche** — 11 champs (dont `prochaine_echeance` avec `derive: oui`) ; 3 relations (N:1 Type de tâche, Plant, Groupe de plants).
  2. **Type de tâche** — 1 champ (`nom`) ; 1 relation (1:N Tâche).
  3. **Distribution d'alimentation** — 4 champs ; 1 relation (N:1 Réglage).
  4. **Réglage** — 2 champs ; 1 relation (1:N Distribution d'alimentation).
  5. **Apport de sels minéraux** — 4 champs ; `relations: []`.
  6. **Mesure d'eau** — 4 champs ; `relations: []`.
  7. **Rappel** — `statut: derive`, 3 champs (dont `en_retard` avec `derive: oui`) ; 1 relation (N:1 Tâche).
- **4 listes contrôlées** avec leurs valeurs : Statut de tâche, Cible de tâche, Paramètre d'eau, Type de test (règles courtes ajoutées : transitions de statut, mapping cible → champ, cibles des paramètres d'eau d'après `04-calendrier-entretien.md`).
- **Résumé** : table des 7 blocs — 6 physiques + Rappel dérivé.

Descriptions en français, 1 ligne par champ, fidèles au contexte métier (`02-domaines.md`, `04-calendrier-entretien.md`, `01-terminologie.md`).

## Verification

Command (from `C:\llm\proto-method`) :

```
python design/tools/verify-entites.py --no-xref
```

Exact output (accents garbled in the Windows console, as expected — exit code and counts are authoritative) :

```
AVERTISSEMENT: 06-planification.md: fichier manquant
AVERTISSEMENT: 07-tracabilite.md: fichier manquant
AVERTISSEMENT: 08-achat.md: fichier manquant
OK — 30 entités/structures vérifiées dans 6 fichiers.
```

Exit code : **0**. Matches the expected result exactly (3 avertissements « fichier manquant » + OK 30 entités dans 6 fichiers).

## Files changed

- Created : `design/1-entité/05-taches.md` (227 lines)

## Self-review findings

- All 7 YAML blocks present, each with a single top-level key, non-empty `description`, complete `champs` (nom/type/obligatoire/description), and `relations` (list, `[]` where none).
- `statut: derive` on Rappel only ; `derive: oui` on `Tâche.prochaine_echeance` and `Rappel.en_retard` as marked in the brief.
- All 4 controlled lists present with their values ; résumé table complete with correct Nature values (6 physique + 1 dérivé).
- No placeholder text ; French throughout.
- One issue found and fixed during verification : the plain-scalar description `Cible de l'action : plant, groupe de plants ou système.` contained a colon+space, which is invalid in a YAML plain scalar — quoted it. Re-ran verification : pass.
- Minor wording polish : « apport ajustable à chaque apport » → « quantités ajustables à chaque apport » (redundancy).

## Issues / concerns

None. Note for task 10 (full verification without `--no-xref`) : all `référence (...)` targets in this file (Type de tâche, Plant, Groupe de plants, Réglage, Tâche) and all `liste (...)` names are defined either in this file or in already-written files (03-plants.md), so no cross-file errors are expected from this file.
