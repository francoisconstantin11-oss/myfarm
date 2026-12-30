# Task 5 Report — 03-plants.md

## What was implemented

Création de `design/2-fonction/03-plants.md` (Domaine 3 — Plants) avec les 10 fonctions F-PL-01…F-PL-10, conformément au brief (`.superpowers/sdd/task-5-brief.md`) et aux contraintes globales :

- En-tête `# Domaine 3 — Plants` + phrase de description « Cycle de vie d'un plant, de sa création (semis ou achat) à son arrachage. »
- Section `## Fonctions` : un `### <id> — <nom>` + bloc YAML par fonction (clé de niveau 1 = id), avec `nom`, `description`, `domaine: Plants`, `processus`, `entites` (entité + rôles), et `regles` le cas échéant. `statut`/`ia` omis (défauts v1/non).
- Fonctions :
  - F-PL-01 — Enregistrer un semis en plateau (Semis)
  - F-PL-02 — Enregistrer un semis direct (Semis)
  - F-PL-03 — Enregistrer la germination (Germination)
  - F-PL-04 — Scinder un plant (germination multiple) (Germination)
  - F-PL-05 — Enregistrer un repiquage (Repiquage)
  - F-PL-06 — Mettre à jour l'état d'un plant / groupe (Croissance)
  - F-PL-07 — Sélectionner un plant pour la production de graines (Production de graines)
  - F-PL-08 — Enregistrer l'arrachage (Arrachage)
  - F-PL-09 — Enregistrer l'achat de plants (création des plants) (Achat de plants)
  - F-PL-10 — Consulter les plants et groupes (processus `[]`)
- Section `## Résumé` : table `| Id | Fonction | Processus | Entités (rôles) | Statut |` des 10 fonctions (toutes v1).
- Rôles C/L/E/S traduits en `création`/`lecture`/`écriture`/`suppression`.
- La règle F-PL-03 contenant `: ` (« Taux de germination du lot : levées / semées (indicatif pour un semis direct). ») est entourée de guillemets doubles ; texte verbatim.
- Noms de processus et d'entités vérifiés contre `0-contexte/03-processus.md` et `1-entité/` (tous existent).

## Verification

Commande (depuis `C:\llm\proto-method`) :

```
python design/tools/verify-fonctions.py --no-xref
```

Sortie exacte (accents altérés en console Windows, sans signification) :

```
AVERTISSEMENT: 04-recoltes.md: fichier manquant
AVERTISSEMENT: 05-taches.md: fichier manquant
AVERTISSEMENT: 06-planification.md: fichier manquant
AVERTISSEMENT: 07-tracabilite.md: fichier manquant
AVERTISSEMENT: 08-achat.md: fichier manquant
OK — 24 fonctions verifiees dans 4 fichiers.
```

Code de sortie : **0** (conforme à l'attendu : 5 avertissements « fichier manquant » + OK 24 fonctions dans 4 fichiers).

Vérification complémentaire (script Python ad hoc, supprimé après usage) : 10 blocs YAML parsés, ids F-PL-01…F-PL-10, champs obligatoires présents, rôles valides, aucune valeur scalaire contenant `: ` non quotée.

## Files changed

- Créé : `design/2-fonction/03-plants.md`
- (Script temporaire `check_plants_tmp.py` créé puis supprimé ; aucun autre fichier modifié, script de vérification intact, aucun commit.)

## Self-review findings

- 10 blocs YAML, ids F-PL-01…F-PL-10 séquentiels, préfixe F-PL cohérent avec le fichier.
- Chaque fonction a nom/description/domaine/processus/entites ; rôles corrects (vocabulaire création/lecture/écriture/suppression).
- Chaînes contenant `: ` quotées (règle F-PL-03) ; texte verbatim du brief.
- Section `## Résumé` présente avec les 10 lignes, statut v1.
- Tout en français, pas de placeholder.
- Format identique aux fichiers existants (01-cultures-semences.md, 02-emplacements.md).

## Issues/concerns

- Aucune. Les 5 avertissements « fichier manquant » sont attendus (fichiers des tâches 6-9 non créés). La vérification complète (sans `--no-xref`) restera à faire en task 11.
