# Task 4 Report — 03-plants.md

## What was implemented

Created `design/1-entité/03-plants.md` — the plant life-cycle domain file, following the brief verbatim and the global-constraints schema:

- **Header** : `# Domaine 3 — Plants` + « Cycle de vie d'un plant, de sa création (semis ou achat) à son arrachage. » (prise de `02-domaines.md`).
- **`## Entités`** — 4 blocs YAML, un `### <Entité>` chacun, dans l'ordre du brief :
  1. **Plant** (physique) — 13 champs (variete, origine, lot_graines, date_semis, fournisseur, reference_fournisseur, date_achat, emplacement, etat, production_graines, date_cible_germination, date_cible_recolte, date_arrachage) avec obligations conditionnelles `"oui (si origine = semis)"` / `"oui (si origine = achat)"` / `"oui (si état = arraché)"` ; 7 relations (N:1 Variété, Lot de graines, Fournisseur, Emplacement ; 1:N Mouvement, Récolte, Tâche).
  2. **Origine du plant** (`statut: structure`) — 5 champs (origine, lot_graines, fournisseur, reference_fournisseur, date_achat), `relations: []`.
  3. **Groupe de plants** (physique) — 9 champs (variete, emplacement, lot_graines, nombre_graines, date_semis, etat, date_cible_germination, date_cible_recolte, date_arrachage) ; 4 relations (N:1 Variété, Emplacement, Lot de graines ; 1:N Récolte via recolte.groupe).
  4. **Mouvement** (physique) — 4 champs (plant, date, emplacement_origine, emplacement_destination) ; 3 relations (N:1 Plant, Emplacement ×2).
- **`## Listes contrôlées`** — 2 listes :
  - **État du plant** : `semé`, `germé`, `en croissance`, `récoltable`, `en production de graines`, `arraché` + règles de transition complètes (levée ; repiquage à 4 feuilles pour un plant de plateau / directement après germination pour un groupe ; passage à *récoltable* manuel ; sélection → *en production de graines* ; → *arraché* fin de cycle ; plant acheté démarre à *en croissance* ; après récolte successive le plant reste *récoltable*).
  - **Origine du plant** : `semis`, `achat`.
- **`## Résumé`** — table des 4 blocs avec Nature correcte : Plant / Groupe de plants / Mouvement = physique, Origine du plant = structure.

Descriptions métier en français, 1 ligne par champ, fidèles au contexte (`02-domaines.md` §3, `01-terminologie.md` « Plant & cycle de vie »). Aucun champ inventé au-delà du brief.

## Verification

Command (from `C:\llm\proto-method`) :

```
python design/tools/verify-entites.py --no-xref
```

Exact output (accents altérés dans la console Windows, comme prévu) :

```
AVERTISSEMENT: 04-recoltes.md: fichier manquant
AVERTISSEMENT: 05-taches.md: fichier manquant
AVERTISSEMENT: 06-planification.md: fichier manquant
AVERTISSEMENT: 07-tracabilite.md: fichier manquant
AVERTISSEMENT: 08-achat.md: fichier manquant
OK — 19 entités/structures vérifiées dans 4 fichiers.
```

Exit code : **0**. Conforme à l'attendu (5 avertissements « fichier manquant » + OK 19 entités/structures dans 4 fichiers).

## Files changed

- Created : `design/1-entité/03-plants.md`
- Created : `.superpowers/sdd/task-4-report.md` (ce rapport)

## Self-review findings

- 4 blocs YAML présents, dans l'ordre du brief, un seul par bloc, clé de niveau 1 = nom de l'entité.
- `statut: structure` uniquement sur Origine du plant ; `relations` toujours présent (`[]` pour Origine du plant).
- Les 2 listes contrôlées présentes ; État du plant inclut les 4 règles exigées (plant acheté → *en croissance* ; groupe *germé* → *en croissance* directement ; *récoltable* manuel ; reste *récoltable* après récolte successive).
- Table Résumé complète (4 lignes), Nature correctes.
- Pas de placeholder ; tout en français ; YAML bien formé (validé par le script).
- Conventions alignées sur 01/02 (guillemets sur les valeurs conditionnelles et descriptions contenant « : », notation des relations identique).

## Issues / concerns

Aucun.
