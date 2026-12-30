# Task 2 Report — README.md (conventions) de `design/2-fonction/`

## What was implemented

Création de `design/2-fonction/README.md`, fichier de conventions du modèle de fonctions, conformément au brief (`task-2-brief.md`) et aux contraintes globales (`global-constraints.md`). Contenu :

- Titre `# Modèle de fonctions — Serre aquaponique` + phrase d'intro verbatim du brief : « Documentation des fonctions de l'application, par domaine : 8 fichiers de domaine (`01` à `08`) + ce fichier de conventions. »
- `## Index` : table des 8 fichiers de domaine (fichier, domaine, préfixe id, nombre de fonctions) reproduite verbatim du brief.
- `## Conventions` :
  - Schéma du bloc YAML de fonction, contenu copié verbatim de *Global Constraints*, placé dans un bloc ` ```text ` (et non ` ```yaml `) pour ne pas être compté comme fonction par `verify-fonctions.py`.
  - Vocabulaire des rôles : `création`, `lecture`, `écriture`, `suppression`.
  - Ids : `F-<préfixe>-<NN>`, préfixes par domaine (F-CS, F-EM, F-PL, F-RE, F-TA, F-PA, F-TR, F-AC), `NN` séquentiel par fichier.
  - `statut` : `v1` (défaut) | `hors_v1`.
  - `ia` : `oui` | `non` (défaut).
  - Structure d'un fichier de domaine (3 sections obligatoires, dans l'ordre : titre + description, `## Fonctions`, `## Résumé`).
- `## Scripts` : table référençant `design/tools/verify-fonctions.py` (rôle, commande de lancement, flags `--no-xref` et `--refs`, sémantique des codes de sortie).

Style aligné sur `design/1-entité/README.md` (sous-sections `###` dans `## Conventions`, table `| Script | Rôle |` dans `## Scripts`).

## Verification

Commande (exécutée depuis `C:\llm\proto-method`) :

```
python design/tools/verify-fonctions.py --no-xref
```

Sortie exacte observée (console Windows ; le tiret médian de « OK — » est altéré en `�` dans la console, comme prévu par les contraintes globales) :

```
AVERTISSEMENT: 01-cultures-semences.md: fichier manquant
AVERTISSEMENT: 02-emplacements.md: fichier manquant
AVERTISSEMENT: 03-plants.md: fichier manquant
AVERTISSEMENT: 04-recoltes.md: fichier manquant
AVERTISSEMENT: 05-taches.md: fichier manquant
AVERTISSEMENT: 06-planification.md: fichier manquant
AVERTISSEMENT: 07-tracabilite.md: fichier manquant
AVERTISSEMENT: 08-achat.md: fichier manquant
OK — 0 fonctions verifiees dans 1 fichiers.
```

Code de sortie : **0** (vérifié via `$LASTEXITCODE`).

Conforme à l'attendu du brief : 8 avertissements « fichier manquant » (les 8 fichiers de domaine pas encore créés) + `OK — 0 fonctions verifiees dans 1 fichiers.` (le seul fichier présent est `README.md`, qui ne contient aucun bloc ` ```yaml `).

## Files changed

- Créé : `design/2-fonction/README.md` (68 lignes)
- Créé : `.superpowers/sdd/task-2-report.md` (ce rapport)

Aucun autre fichier modifié. Aucun commit (pas de dépôt git).

## Self-review findings

- Les 4 sections attendues sont présentes dans l'ordre : titre + intro, `## Index`, `## Conventions`, `## Scripts`. ✅
- Le schéma YAML est bien dans un bloc ` ```text ` (lignes 24–36) ; aucun bloc ` ```yaml ` dans le fichier (vérifié par relecture complète). ✅
- Contenu du schéma identique verbatim au bloc de *Global Constraints* (seule la balise du bloc diffère : `text`). ✅
- Table `## Index` reproduite verbatim du brief (8 lignes, mêmes domaines, préfixes et compteurs). ✅
- Phrase d'intro verbatim du brief. ✅
- Tout le contenu est en français. ✅
- Pas de placeholder hors schéma (les `<...>` du schéma sont le gabarit attendu, copié de *Global Constraints*). ✅
- La section `## Scripts` référence bien le script de la Task 1 avec rôle, lancement et les deux flags. ✅

## Issues/concerns

- Aucune. Seule particularité connue et documentée : l'affichage des accents/tirets médians peut être altéré dans la console Windows ; seul le code de sortie (0) et le comptage (8 avertissements, 0 fonction, 1 fichier) font foi, et ils sont conformes.
