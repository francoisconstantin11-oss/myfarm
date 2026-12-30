# Task 10 Report — 08-achat.md

## What was implemented

Création du fichier de domaine `design/2-fonction/08-achat.md` (dernier fichier de domaine du plan), contenant les 3 fonctions du domaine **Achat** :

- **F-AC-01 — Créer un achat à réaliser** : processus `[Achat (plants et graines) à réaliser]` ; entités Achat à réaliser (création), Plan de semis (lecture), Variété (lecture) ; règle « Origine planification → rattaché à un plan de semis. »
- **F-AC-02 — Enregistrer l'achat (statut → acheté)** : processus `[Achat (plants et graines) à réaliser]` ; entités Achat à réaliser (écriture), Fournisseur (lecture), Lot de graines (création) ; règle (quotée, contient `: `) « Si type = graine : créer un nouveau Lot de graines (un lot par achat) ; si type = plant : déclencher F-PL-09 (création des plants). »
- **F-AC-03 — Consulter les achats à réaliser** : processus `[]` ; entité Achat à réaliser (lecture).

Structure conforme aux contraintes globales : `# Domaine 8 — Achat` + phrase de description (verbatim du brief, issue de `02-domaines.md`), `## Fonctions` (un `### <id> — <nom>` + bloc YAML par fonction, clé de niveau 1 = id), `## Résumé` (table `| Id | Fonction | Processus | Entités (rôles) | Statut |`, toutes v1). `statut`/`ia` omis (défauts v1/non). Tout en français, aucun placeholder.

## Verification

Commande (depuis `C:\llm\proto-method`) :

```
python design/tools/verify-fonctions.py --no-xref
```

Sortie exacte (accents altérés en console Windows, comme prévu) :

```
OK — 52 fonctions verifiees dans 9 fichiers.
```

Code de sortie : **0** (aucun avertissement).

## Files changed

- Créé : `design/2-fonction/08-achat.md`
- Créé : `.superpowers/sdd/task-10-report.md` (ce rapport)

Aucun autre fichier modifié ; le script `design/tools/verify-fonctions.py` n'a pas été touché.

## Self-review findings

- 3 blocs YAML, ids F-AC-01…F-AC-03 séquentiels ✓
- Chaque fonction a nom / description / domaine / processus / entites ✓
- Rôles conformes au vocabulaire (création/lecture/écriture/suppression) et au brief (C/L/E) ✓
- Règle F-AC-02 entourée de guillemets doubles (contient `: `), texte verbatim ✓
- `domaine: Achat` sur les 3 fonctions ✓
- Noms d'entités vérifiés dans `design/1-entité/` (Achat à réaliser, Plan de semis, Variété, Fournisseur, Lot de graines) ✓
- Nom de processus vérifié dans `03-processus.md` : « Achat (plants et graines) à réaliser » ✓
- Section `## Résumé` présente, 3 lignes, statut v1 ✓
- Tout en français, pas de placeholder ✓

## Issues/concerns

Aucun.
