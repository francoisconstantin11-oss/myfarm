# Task 8 Report — 06-planification.md

## What was implemented

Création de `design/2-fonction/06-planification.md` (Domaine 6 — Planification) avec les 7 fonctions F-PA-01…F-PA-07, chacune en bloc YAML (clé de niveau 1 = id) sous un `### <id> — <nom>`, conformément au format des fichiers 01–05 :

| Id | Fonction | Processus | ia |
|---|---|---|---|
| F-PA-01 | Planifier un semis | Planification | — |
| F-PA-02 | Saisir les instructions d'occupation | Planification | — |
| F-PA-03 | Calculer le plan d'occupation (IA) | Planification | **oui** |
| F-PA-04 | Valider / rejeter le plan d'occupation | Planification | — |
| F-PA-05 | Consulter le calendrier de semis | — | — |
| F-PA-06 | Consulter la succession des cultures | — | — |
| F-PA-07 | Mettre à jour le statut d'un plan de semis | Planification, Semis | — |

- En-tête : `# Domaine 6 — Planification` + « Anticipation des semis et des récoltes pour optimiser l'utilisation des emplacements. »
- `domaine: Planification` sur les 7 fonctions ; `statut` omis (défaut v1) ; `ia: oui` uniquement sur F-PA-03.
- Rôles C/L/E/S traduits en `création`/`lecture`/`écriture`/`suppression`.
- Chaînes contenant `: ` entourées de guillemets doubles (texte verbatim) : description F-PA-02, description F-PA-03, règle F-PA-04.
- Section `## Résumé` : table `| Id | Fonction | Processus | Entités (rôles) | Statut |` des 7 fonctions (toutes v1 ; F-PA-03 noté `v1 (ia: oui)`, processus vides notés `—`, comme dans 05-taches.md).

## Verification

Commande (depuis `C:\llm\proto-method`) :

```
python design/tools/verify-fonctions.py --no-xref
```

Sortie exacte (accents altérés en console Windows, comme prévu) :

```
AVERTISSEMENT: 07-tracabilite.md: fichier manquant
AVERTISSEMENT: 08-achat.md: fichier manquant
OK  45 fonctions verifiees dans 7 fichiers.
```

Code de sortie : **0** (OK). Les 2 avertissements « fichier manquant » concernent les fichiers des tasks 9–10 (07-tracabilite.md, 08-achat.md), attendus à ce stade. Comptage : 45 fonctions dans 7 fichiers (38 existantes + 7 nouvelles).

## Files changed

- Créé : `design/2-fonction/06-planification.md`
- Créé : `.superpowers/sdd/task-8-report.md` (ce rapport)
- Aucune autre modification (script `verify-fonctions.py` non modifié, aucun commit).

## Self-review findings

- 7 blocs YAML, ids F-PA-01…F-PA-07 séquentiels ✓
- F-PA-03 porte `ia: oui` (2e fonction avec `ia: oui` après F-CS-06) ; aucune autre fonction n'a de champ `ia` ✓
- Chaque fonction a `nom`, `description` non vide, `domaine: Planification`, `processus`, `entites` avec rôles ✓
- Rôles conformes au vocabulaire (création/lecture/écriture/suppression) ✓
- Chaînes contenant `: ` quotées en double : F-PA-02 (description), F-PA-03 (description), F-PA-04 (règle « Statut de validation : … ») ; aucune autre chaîne non quotée ne contient `: ` ✓
- Noms d'entités vérifiés dans `design/1-entité/` (Plan de semis, Plan d'occupation, Instruction d'occupation, Affectation, Succession de cultures, Plateau de semis, Emplacement, Variété, Association symbiotique, Emplacement adapté) et noms de processus dans `03-processus.md` (Planification, Semis) ✓
- Section `## Résumé` présente, F-PA-03 noté ia ✓
- Tout en français, pas de placeholder ✓

## Issues/concerns

- Aucune. Les 2 avertissements de fichiers manquants sont attendus (tasks 9 et 10 à venir) et disparaîtront après leur réalisation.
