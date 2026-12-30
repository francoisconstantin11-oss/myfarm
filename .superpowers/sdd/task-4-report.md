# Task 4 Report — 02-emplacements.md

## What was implemented

Création de `design/2-fonction/02-emplacements.md` (Domaine 2 — Emplacements) avec les 4 fonctions du brief, en suivant le format de `01-cultures-semences.md` :

- `# Domaine 2 — Emplacements` + phrase de description « Structure physique de la serre et occupation des emplacements. »
- `## Fonctions` — 4 sections `### <id> — <nom>`, chacune avec un bloc YAML (clé de niveau 1 = id) :
  - **F-EM-01 — Gérer la structure physique (bacs, tours, plateaux)** : processus `[]` ; entités Bac (C/L/E/S), Tour (C/L/E/S), Plateau de semis (C/L/E/S) ; règle sur le numéro persistant du plateau.
  - **F-EM-02 — Gérer les emplacements (godets, seaux, alvéoles, zones)** : processus `[]` ; entités Emplacement (C/L/E/S), Bac (L), Tour (L), Plateau de semis (L) ; règle capacité (godet = 1, autres illimitées) + zone de bac (nom + ordre, pas de géométrie).
  - **F-EM-03 — Gérer le placement des plateaux** : processus `[Semis, Germination]` ; entités Placement du plateau (C/E), Plateau de semis (L), Variété (L) ; règle historique de placements (le plus récent = placement courant).
  - **F-EM-04 — Consulter l'occupation des emplacements** : processus `[]` ; entités Emplacement (L), Plant (L), Groupe de plants (L) ; pas de règles.
- `## Résumé` — table `| Id | Fonction | Processus | Entités (rôles) | Statut |` des 4 fonctions (toutes v1).
- `domaine: Emplacements` partout ; `statut`/`ia` omis (défauts v1/non) ; rôles en vocabulaire `création`/`lecture`/`écriture`/`suppression`.

## Verification

Commande (depuis `C:\llm\proto-method`) :

```
python design/tools/verify-fonctions.py --no-xref
```

Sortie exacte :

```
AVERTISSEMENT: 03-plants.md: fichier manquant
AVERTISSEMENT: 04-recoltes.md: fichier manquant
AVERTISSEMENT: 05-taches.md: fichier manquant
AVERTISSEMENT: 06-planification.md: fichier manquant
AVERTISSEMENT: 07-tracabilite.md: fichier manquant
AVERTISSEMENT: 08-achat.md: fichier manquant
OK — 14 fonctions verifiees dans 3 fichiers.
```

Code de sortie : **0** (conforme à l'attendu : 6 avertissements « fichier manquant » + OK 14 fonctions dans 3 fichiers).

Vérification complémentaire (parse YAML des 4 blocs) : 4 blocs, ids F-EM-01…04, chaque fonction a nom/description/domaine/processus/entites, rôles conformes, `regles` en listes de chaînes, section `## Résumé` présente.

## Files changed

- Créé : `design/2-fonction/02-emplacements.md`
- Créé : `.superpowers/sdd/task-4-report.md` (ce rapport)
- Non modifié : `design/tools/verify-fonctions.py` (aucun changement au script).

## Self-review findings

- 4 blocs YAML, ids F-EM-01…04 séquentiels, préfixe F-EM cohérent avec le fichier.
- Chaque fonction : nom, description non vide, domaine `Emplacements`, processus (liste, `[]` si aucun), entités avec rôles du vocabulaire autorisé.
- Noms d'entités vérifiés contre `design/1-entité/` (Bac, Tour, Plateau de semis, Emplacement, Placement du plateau dans `02-emplacements.md` ; Plant, Groupe de plants dans `03-plants.md` ; Variété dans `01-cultures-semences.md`) ; processus `Semis`/`Germination` vérifiés contre `03-processus.md`.
- Section `## Résumé` présente avec les 4 lignes, statut v1.
- Tout en français, pas de placeholder.

## Issues/concerns

- **Écart de format (justifié)** : la description de F-EM-03 et la règle de F-EM-02 contiennent `: ` (deux-points + espace), invalide dans un scalaire YAML non quoté. Sans guillemets, le script échouait (`bloc YAML invalide: mapping values are not allowed here`). Ces deux chaînes ont donc été entourées de guillemets doubles, texte verbatim du brief conservé. À noter pour les tâches suivantes : tout texte contenant `: ` doit être quoté dans les blocs YAML.
- Accents altérés dans la console Windows (ex. `OK —` affiché `OK ?`) : attendu, seul le code de sortie et le comptage font foi (sortie UTF-8 du script confirmée par le parse direct).
