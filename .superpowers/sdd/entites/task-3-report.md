# Task 3 Report — 02-emplacements.md

## What was implemented

Created `design/1-entité/02-emplacements.md` documenting Domaine 2 — Emplacements, with the 4 required sections in order:

1. `# Domaine 2 — Emplacements` + description « Structure physique de la serre et occupation des emplacements. » (prise de `02-domaines.md`).
2. `## Entités` — 5 entités, chacune avec un `### <Entité>` + bloc YAML conforme au schéma (clé de niveau 1 = nom, `description`, `champs`, `relations` toujours présent) :
   - **Bac** — `numero` (texte, oui) ; relation 1:N Emplacement (via emplacement.bac).
   - **Tour** — `numero` (texte, oui) ; relation 1:N Emplacement (via emplacement.tour).
   - **Plateau de semis** — `numero` (texte, oui), `statut` (liste (Statut du plateau), oui, `derive: oui`) ; relations 1:N Emplacement (via emplacement.plateau), 1:1 Placement du plateau (via placement.plateau).
   - **Emplacement** — `type`, `tour`, `bac`, `plateau`, `position`, `nom`, `ordre` avec les obligations conditionnelles du brief (`"oui (si type = ...)"`) ; 6 relations (N:1 Tour / Bac / Plateau de semis ; 1:N Plant / Groupe de plants / Mouvement).
   - **Placement du plateau** — `plateau`, `lieu`, `exposition`, `statut` ; relation 1:1 Plateau de semis (via plateau).
3. `## Listes contrôlées` — 5 listes avec leurs valeurs : Type d'emplacement (`godet`, `seau`, `alvéole`, `zone de bac`), Statut du plateau (`occupé`, `disponible`, dérivé), Lieu (`serre`, `maison`), Exposition (`noir`, `lumière`), Statut de placement (`suggéré`, `validé`).
4. `## Résumé` — table des 5 entités (toutes physiques) avec relations principales.

Tous les noms de champs, types, obligatoires et relations sont repris verbatim du brief. Les descriptions (entités et champs) sont en français, 1 ligne chacune, fidèles au contexte métier (`02-domaines.md` §2, `01-terminologie.md` « Infrastructure physique »). Les descriptions contenant `: ` sont guillemetées (convention YAML, même pratique que dans `01-cultures-semences.md`).

## Verification

Command (from `C:\llm\proto-method`) :

```
python design/tools/verify-entites.py --no-xref
```

Output exact (accents altérés par la console Windows, comme prévu) :

```
AVERTISSEMENT: 03-plants.md: fichier manquant
AVERTISSEMENT: 04-recoltes.md: fichier manquant
AVERTISSEMENT: 05-taches.md: fichier manquant
AVERTISSEMENT: 06-planification.md: fichier manquant
AVERTISSEMENT: 07-tracabilite.md: fichier manquant
AVERTISSEMENT: 08-achat.md: fichier manquant
OK — 15 entités/structures vérifiées dans 3 fichiers.
```

Exit code : 0. Conforme à l'attendu (6 avertissements « fichier manquant » + OK 15 entités/structures dans 3 fichiers).

## Files changed

- Créé : `design/1-entité/02-emplacements.md` (157 lignes)

## Self-review findings

- 5 entités présentes, chacune avec bloc YAML bien formé (vérifié par le script, exit 0).
- 5 listes contrôlées présentes avec leurs valeurs ; les noms correspondent exactement aux types `liste (Nom)` utilisés dans les champs.
- Table du résumé complète (5 lignes, nature « physique » pour toutes).
- Pas de placeholder ; chaque champ a une description non vide.
- Tout en français ; structure du fichier dans l'ordre obligatoire (Entêtes → Entités → Listes contrôlées → Résumé).
- Champs, types, obligatoires et relations identiques au brief, sans champ inventé.

## Issues / concerns

Aucun.
