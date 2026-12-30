# Task 1 Report — README.md (conventions + structures partagées)

## What was implemented

Created `design/1-entité/README.md` with the 4 required sections:

1. **Titre** : `# Modèle d'entités — Serre aquaponique` (+ 1 phrase d'introduction).
2. **`## Index`** : table des 8 fichiers de domaine avec les entités de chacun, construite depuis la table *File Structure* du plan (`design/plans/2026-11-20-modele-entites.md`) :
   - `01-cultures-semences.md` — 8 entités (Culture, Variété, Caractéristiques de culture, Lot de graines, Consommable de semis, Fournisseur, Emplacement adapté, Association symbiotique)
   - `02-emplacements.md` — 5 entités (Bac, Tour, Plateau de semis, Emplacement, Placement du plateau)
   - `03-plants.md` — 4 blocs (Plant, Origine du plant (structure), Groupe de plants, Mouvement)
   - `04-recoltes.md` — 4 blocs (Récolte, Gaspillage, Motif de gaspillage, Rendement (hors v1))
   - `05-taches.md` — 7 blocs (Tâche, Type de tâche, Distribution d'alimentation, Réglage, Apport de sels minéraux, Mesure d'eau, Rappel (dérivé))
   - `06-planification.md` — 5 blocs (Plan de semis, Plan d'occupation, Instruction d'occupation (structure), Affectation (structure), Succession de cultures (dérivé))
   - `07-tracabilite.md` — 3 blocs (Journal des opérations, Campagne, Indicateur (hors v1))
   - `08-achat.md` — 1 entité (Achat à réaliser)
3. **`## Conventions`** : 6 sous-sections copiées depuis *Global Constraints* — schéma du bloc YAML, vocabulaire des types, marquages `statut`, notation des relations, obligation conditionnelle, structure d'un fichier de domaine (4 sections).
4. **`## Structures partagées`** : `### Plage de mois` et `### Plage de dates`, chacun avec son bloc YAML **verbatim** du brief.

## Verification

Command (run from `C:\llm\proto-method`) :

```
python design/tools/verify-entites.py --no-xref
```

Exact output (accents altérés dans la console Windows, comme prévu) :

```
AVERTISSEMENT: 01-cultures-semences.md: fichier manquant
AVERTISSEMENT: 02-emplacements.md: fichier manquant
AVERTISSEMENT: 03-plants.md: fichier manquant
AVERTISSEMENT: 04-recoltes.md: fichier manquant
AVERTISSEMENT: 05-taches.md: fichier manquant
AVERTISSEMENT: 06-planification.md: fichier manquant
AVERTISSEMENT: 07-tracabilite.md: fichier manquant
AVERTISSEMENT: 08-achat.md: fichier manquant
OK — 2 entités/structures vérifiées dans 1 fichiers.
```

Exit code : **0**. Conforme à l'attendu (8 avertissements « fichier manquant » + OK 2 entités/structures dans 1 fichier).

## Files changed

- Created : `design/1-entité/README.md`

## Self-review findings

- Les 4 sections requises sont présentes, dans l'ordre du brief.
- Les deux blocs YAML des structures partagées sont verbatim du brief (y compris « oct.–mars » avec tiret demi-cadratin et « si fin < début »).
- Pas de placeholder ; tout est en français.
- Le fichier contient exactement 2 blocs ` ```yaml ` (les deux structures), comme l'exige le comptage du script.

## Issues / concerns

- **Écart volontaire (justifié)** : l'exemple du schéma de bloc YAML dans `## Conventions` est présenté dans une clôture ` ```text ` au lieu de ` ```yaml `. Raison : `verify-entites.py` parse **tous** les blocs ` ```yaml ` comme des entités — avec une clôture `yaml`, le script compterait `NomDeLEntite` comme 3e entité et échouerait sur le type `<type conceptuel>` (exit 1). Le contenu du schéma est copié verbatim de *Global Constraints* ; seule la balise de clôture diffère.
- Aucun autre écart.
