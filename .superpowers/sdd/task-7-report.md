# Task 7 Report — 05-taches.md

## What was implemented

Création de `design/2-fonction/05-taches.md` (Domaine 5 — Tâches) avec les 9 fonctions F-TA-01…F-TA-09, conformément au brief `task-7-brief.md` :

- En-tête `# Domaine 5 — Tâches` + phrase de description « Actions à réaliser sur les plants et sur le système, avec rappels. »
- Section `## Fonctions` : un `### <id> — <nom>` + bloc YAML par fonction (clé de niveau 1 = id), valeurs verbatim du brief :
  - F-TA-01 — Gérer les types de tâches (Type de tâche : C/L/E/S)
  - F-TA-02 — Planifier une tâche (Tâche C, Type de tâche L, Plant L, Groupe de plants L ; règle fréquence libre)
  - F-TA-03 — Réaliser / annuler une tâche (Tâche E)
  - F-TA-04 — Consulter les rappels (du jour / en retard) (Rappel L, Tâche L ; règle in-app uniquement)
  - F-TA-05 — Enregistrer une distribution d'alimentation (Distribution d'alimentation C, Réglage L)
  - F-TA-06 — Enregistrer un réglage du distributeur (Réglage C)
  - F-TA-07 — Enregistrer un apport de sels minéraux (Apport de sels minéraux C ; règle liste fixe K/Mg/Fe + fréquence saisonnière)
  - F-TA-08 — Enregistrer une mesure d'eau (Mesure d'eau C ; règle un enregistrement par paramètre)
  - F-TA-09 — Consulter les mesures d'eau et l'alimentation (Mesure d'eau L, Distribution d'alimentation L, Réglage L)
- `domaine: Tâches` partout ; `processus: [Maintenance du système]` pour F-TA-02/03/05/06/07/08, `[]` pour F-TA-01/04/09 ; `statut`/`ia` omis (défauts v1/non).
- Section `## Résumé` : table `| Id | Fonction | Processus | Entités (rôles) | Statut |` des 9 fonctions (toutes v1).
- YAML : les descriptions contenant `: ` sont entourées de guillemets doubles (F-TA-02 « cible : plant / groupe / système », F-TA-08 « paramètre : NO3 / pH / température / KH / NO2 ») ; texte verbatim.

## Verification

Commande (depuis `C:\llm\proto-method`) :

```
python design/tools/verify-fonctions.py --no-xref
```

Sortie exacte :

```
AVERTISSEMENT: 06-planification.md: fichier manquant
AVERTISSEMENT: 07-tracabilite.md: fichier manquant
AVERTISSEMENT: 08-achat.md: fichier manquant
OK — 38 fonctions verifiees dans 6 fichiers.
```

Code de sortie : 0. (L'accent de « OK — » apparaît altéré en console Windows : « OK — 38 fonctions verifiees dans 6 fichiers. » — seul le code de sortie et le comptage font foi, comme prévu par les contraintes globales.)

Conforme à l'attendu : 3 avertissements « fichier manquant » (06/07/08, tâches futures) + `OK — 38 fonctions verifiees dans 6 fichiers.` (29 fonctions existantes + 9 nouvelles).

## Files changed

- Créé : `design/2-fonction/05-taches.md`
- Créé : `.superpowers/sdd/task-7-report.md` (ce rapport)
- Aucune autre modification (script `verify-fonctions.py` non modifié, aucun commit).

## Self-review findings

- 9 blocs YAML, ids F-TA-01…F-TA-09 séquentiels, préfixe F-TA cohérent avec le fichier.
- Chaque fonction a `nom`, `description` (non vide), `domaine: Tâches`, `processus` (liste), `entites` (≥1, avec rôles).
- Rôles conformes au vocabulaire : `création`/`lecture`/`écriture`/`suppression` (C/L/E/S du brief).
- Chaînes contenant `: ` quotées en double : F-TA-02 (description), F-TA-08 (description) ; aucune autre chaîne ne contient `: `.
- Section `## Résumé` présente, 9 lignes, toutes v1, processus « — » quand vide.
- Tout en français ; pas de placeholder.
- Noms d'entités vérifiés existants dans `design/1-entité/05-taches.md` (Tâche, Type de tâche, Rappel, Distribution d'alimentation, Réglage, Apport de sels minéraux, Mesure d'eau) ; processus « Maintenance du système » vérifié dans `0-contexte/03-processus.md`.
- Format identique aux fichiers existants (01…04) : en-tête, `## Fonctions`, `### <id> — <nom>`, blocs ```yaml, `## Résumé`.

## Issues/concerns

- Aucun. Les 3 avertissements « fichier manquant » sont attendus (fichiers 06/07/08 créés dans les tâches suivantes). La vérification complète avec xref et couverture sera faite en task 11.
