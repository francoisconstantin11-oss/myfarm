# Task 6 Report — 04-recoltes.md

## What was implemented

Création de `design/2-fonction/04-recoltes.md` (Domaine 4 — Récoltes) avec les 5 fonctions du brief, chacune dans un bloc YAML (clé de niveau 1 = id) :

| Id | Fonction | Processus | Entités (rôles) | Statut |
|---|---|---|---|---|
| F-RE-01 | Enregistrer une récolte | Récolte | Récolte (C), Plant (L), Groupe de plants (L) | v1 (défaut) |
| F-RE-02 | Enregistrer un gaspillage | Post-récolte | Gaspillage (C), Motif de gaspillage (L), Variété (L), Plant (L) | v1 (défaut) |
| F-RE-03 | Gérer les motifs de gaspillage | — | Motif de gaspillage (C/L/E/S) | v1 (défaut) |
| F-RE-04 | Consulter les récoltes et gaspillages | — | Récolte (L), Gaspillage (L) | v1 (défaut) |
| F-RE-05 | Calculer les rendements par variété | Post-récolte | Rendement (C/L), Récolte (L), Variété (L) | **hors_v1** |

Détails :
- En-tête `# Domaine 4 — Récoltes` + phrase de description « Prélèvements sur les plants et suivi post-récolte. » (verbatim du brief).
- `domaine: Récoltes` sur les 5 fonctions ; `statut`/`ia` omis sauf F-RE-05 (`statut: hors_v1`, 1re fonction hors v1 du projet).
- Rôles C/L/E/S traduits en `création`/`lecture`/`écriture`/`suppression`.
- Règle F-RE-01 (contient `: `) entourée de guillemets doubles, texte verbatim : `"Récolte successive : le plant reste en place et reste récoltable ; récolte finale : procéder à l'arrachage."`
- Section `## Résumé` avec la table des 5 fonctions (F-RE-05 noté « hors v1 »).
- Format identique aux fichiers existants (01, 02, 03) : `### <id> — <nom>` + bloc YAML, processus vide affiché `—` dans la table.

## Verification

Commande (depuis `C:\llm\proto-method`) :

```
python design/tools/verify-fonctions.py --no-xref
```

Sortie exacte :

```
AVERTISSEMENT: 05-taches.md: fichier manquant
AVERTISSEMENT: 06-planification.md: fichier manquant
AVERTISSEMENT: 07-tracabilite.md: fichier manquant
AVERTISSEMENT: 08-achat.md: fichier manquant
OK — 29 fonctions verifiees dans 5 fichiers.
```

Code de sortie : **0** (conforme à l'attendu : 4 avertissements « fichier manquant » + OK 29 fonctions dans 5 fichiers). Note : le tiret cadratin de « OK — » s'affiche `?` dans la console Windows (accents altérés) ; seul le code de sortie et le comptage font foi.

## Files changed

- Créé : `design/2-fonction/04-recoltes.md`
- Créé : `.superpowers/sdd/task-6-report.md` (ce rapport)
- Aucune autre modification (script `verify-fonctions.py` non modifié, aucun commit).

## Self-review findings

- 5 blocs YAML, ids F-RE-01…F-RE-05 séquentiels, préfixe F-RE cohérent avec le fichier.
- F-RE-05 porte bien `statut: hors_v1` ; F-RE-01…04 sans `statut` (défaut v1).
- Chaque fonction a nom, description non vide, domaine, processus (liste, `[]` pour F-RE-03/04), entités avec rôles non vides.
- Rôles conformes au vocabulaire (création/lecture/écriture/suppression).
- Seule chaîne contenant `: ` (règle F-RE-01) est quotée en guillemets doubles ; aucune autre description/règle ne contient `: `.
- Processus `Récolte` et `Post-récolte` existent dans `0-contexte/03-processus.md` ; entités Récolte, Plant, Groupe de plants, Gaspillage, Motif de gaspillage, Variété, Rendement existent dans `1-entité/`.
- Section `## Résumé` présente, F-RE-05 noté hors v1 ; tout en français ; aucun placeholder.

## Issues/concerns

- Aucune. Le seul point d'attention est cosmétique : l'affichage des accents/tirets dans la console Windows (documenté dans les contraintes globales).
