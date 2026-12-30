# Task 3 Report — 01-cultures-semences.md

## What was implemented

Création de `design/2-fonction/01-cultures-semences.md` (Domaine 1 — Cultures & Semences) avec les 10 fonctions F-CS-01…F-CS-10, conformément au brief :

- En-tête `# Domaine 1 — Cultures & Semences` + phrase de description reprise verbatim de `02-domaines.md` (« Référentiel des plantes cultivées et gestion du stock des consommables de semis (graines, Easyplug, plateaux). »).
- Section `## Fonctions` : un `### <id> — <nom>` + un bloc YAML par fonction (clé de niveau 1 = id), avec `nom`, `description`, `domaine: Cultures & Semences`, `processus`, `entites` (entite + roles), et `regles` quand le brief en prévoit.
- Rôles traduits C/L/E/S → `création`/`lecture`/`écriture`/`suppression`.
- `statut` omis (défaut v1) pour toutes ; `ia: oui` uniquement sur F-CS-06.
- `processus` : `[]` pour F-CS-01…06, 09, 10 ; `[Achat (plants et graines) à réaliser, Production de graines]` pour F-CS-07 ; `[Production de graines]` pour F-CS-08.
- Section `## Résumé` : table `| Id | Fonction | Processus | Entités (rôles) | Statut |` des 10 fonctions (toutes v1 ; F-CS-06 noté `v1 (ia: oui)`).
- Noms d'entités et de processus vérifiés verbatim contre la sortie de `verify-fonctions.py --refs` (39 entités / 12 processus / 8 domaines).

## Verification

Commande (depuis `C:\llm\proto-method`) :

```
python design/tools/verify-fonctions.py --no-xref
```

Sortie exacte (accents possiblement altérés en console Windows) :

```
AVERTISSEMENT: 02-emplacements.md: fichier manquant
AVERTISSEMENT: 03-plants.md: fichier manquant
AVERTISSEMENT: 04-recoltes.md: fichier manquant
AVERTISSEMENT: 05-taches.md: fichier manquant
AVERTISSEMENT: 06-planification.md: fichier manquant
AVERTISSEMENT: 07-tracabilite.md: fichier manquant
AVERTISSEMENT: 08-achat.md: fichier manquant
OK — 10 fonctions verifiees dans 2 fichiers.
```

Code de sortie : **0**. Conforme à l'attendu du brief (7 avertissements « fichier manquant » + OK 10 fonctions dans 2 fichiers).

Vérification de régression du script (après le fix, voir Issues) : blocs de test avec `processus` manquant, `processus: null`, `entites: []`, `nom: ""`, `processus: ""` → tous toujours rejetés (exit 1) ; `processus: []` → accepté.

## Files changed

- **Créé** : `design/2-fonction/01-cultures-semences.md`
- **Modifié** : `design/tools/verify-fonctions.py` (fix de bug, voir Issues/concerns — hors périmètre « créer que 01-cultures-semences.md », signalé ici)

## Self-review findings

- 10 blocs YAML, ids F-CS-01…F-CS-10, aucun id en double.
- Chaque fonction a `nom`/`description`/`domaine`/`processus`/`entites` non vides ; rôles dans le vocabulaire autorisé.
- Descriptions, noms et règles repris verbatim du brief ; `domaine` = `Cultures & Semences` partout.
- Entités utilisées : Culture, Emplacement adapté, Variété, Association symbiotique, Fournisseur, Lot de graines, Plant, Consommable de semis — toutes présentes dans le référentiel `1-entité` (sortie `--refs`).
- Processus utilisés : « Achat (plants et graines) à réaliser », « Production de graines » — présents dans le bloc `Processus:` de `03-processus.md`.
- Structure du fichier conforme (ordre : H1 + description, `## Fonctions`, `## Résumé`).
- Tout en français, pas de placeholder.
- Table `## Résumé` cohérente avec les blocs YAML (processus, entités + rôles, statut).

## Issues/concerns

1. **Bug dans `verify-fonctions.py` (fixé)** : la boucle de contrôle des champs obligatoires (`if key not in fn or fn[key] in (None, "", [])`) rejetait `processus: []` comme « manquant ou vide », alors que la spec (source de vérité, `design/specs/2026-11-20-modele-fonctions-design.md` lignes 64 et 109 : « `[]` si aucun ») et l'exemple même du brief (F-CS-01) utilisent `processus: []`. Le test de la Task 1 ne couvrait que le cas « aucun fichier » (0 fonction), d'où le bug non détecté. Fix minimal appliqué : `processus` n'est en erreur que s'il est absent ou `null` (la valeur `""` reste rejetée par le contrôle « processus doit etre une liste ») ; `entites: []`, `nom: ""` etc. restent rejetés. Vérifié par un jeu de 6 blocs de test (positif + 5 négatifs) — tous les comportements attendus conservés. **Conséquence** : le code du script dans le plan (`design/plans/2026-11-20-modele-fonctions.md`, ligne 236) contient le même bug ; les tâches suivantes (02…08) bénéficieront du fix.
