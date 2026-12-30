# AGENTS.md

## Vue d'ensemble

Projet de **conception** (pas de code applicatif) d'une application web de gestion de culture en **serre aquaponique familiale non chauffée** : cycle complet du plant (semis → germination → repiquage → croissance → récolte → post-récolte) + maintenance du système aquaponique. Saisie manuelle uniquement, application web responsive, 2 utilisateurs, sans gestion de comptes.

Le livrable est un **modèle métier documenté en Markdown + YAML**, organisé en 3 couches :

| Couche | Dossier | Rôle |
|---|---|---|
| Contexte métier | `design/0-contexte/` | **Source de vérité métier** : terminologie, domaines (8), processus, calendrier d'entretien, référentiels de format |
| Modèle d'entités | `design/1-entité/` | 8 fichiers de domaine + README de conventions ; chaque entité = bloc YAML (champs, types conceptuels, relations, listes contrôlées) |
| Modèle de fonctions | `design/2-fonction/` | 8 fichiers de domaine + README ; 52 fonctions, chacune = bloc YAML (id `F-<PRÉFIXE>-<NN>`, entités avec rôles, statut, ia, règles) |

Autres dossiers :

- `design/specs/` — specs de conception **validées** (source de vérité du modèle ; une spec par modèle)
- `design/plans/` — plans d'implémentation tâche par tâche (checkboxes `- [ ]`), destinés aux workers agentiques
- `design/tools/` — scripts Python de vérification
- `.superpowers/sdd/` — artefacts de suivi (briefs, rapports, progress) de l'exécution des plans en subagent-driven development

## Commandes de vérification

Python 3.13 + PyYAML 6.0.3. Lancer depuis la racine du projet :

```powershell
python design/tools/verify-entites.py      # vérifie design/1-entité (schéma YAML, types, statuts, relations, xref)
python design/tools/verify-fonctions.py    # vérifie design/2-fonction (schéma, ids, rôles, xref, couverture)
```

- Exit 0 = conforme ; exit 1 = erreurs listées.
- `--no-xref` : saute les vérifications croisées (et la couverture pour `verify-fonctions.py`) — à utiliser pour la vérification **incrémentale** en cours d'écriture d'un fichier.
- `--refs` (fonctions uniquement) : affiche les données de référence parsées (entités, processus, domaines) et quitte.
- **Console Windows** : l'affichage des accents peut être altéré ; seul le **code de sortie** et le **comptage** font foi.

## Conventions obligatoires

- **Tout en français** : entités, champs, fonctions, descriptions, règles, noms de fichiers de domaine.
- **Pas de placeholder** : chaque entité/fonction a une description non vide ; chaque champ a une description ; chaque fonction a au moins une entité avec rôles ; chaque liste contrôlée a ses valeurs.
- **Pas de dépôt git** → pas de commits.
- **Un fichier par domaine** (8 domaines, numérotés `01` à `08`) + un `README.md` de conventions par dossier.
- **Structure d'un fichier de domaine** (ordre imposé) :
  1. `# Domaine <N> — <Nom>` + 1 phrase de description (prise dans `0-contexte/02-domaines.md`)
  2. `## Entités` ou `## Fonctions` — un `### <nom/id>` + bloc YAML par élément
  3. `## Listes contrôlées` (entités uniquement)
  4. `## Résumé` — table de synthèse
- **Blocs YAML** : extraits par les scripts via ```yaml ... ``` ; une entité/fonction par bloc, clé de niveau 1 = nom de l'entité ou id de la fonction.
- **Vocabulaire des types** (entités) : `texte`, `texte libre`, `entier`, `decimal`, `date`, `datetime`, `booléen`, `liste (Nom)`, `référence (Entité)`, `structure (Nom)`, `liste de structures (Nom)`.
- **Marquages `statut`** (entités) : `physique` (omis par défaut), `derive`, `hors_v1`, `structure`. Fonctions : `statut: v1 | hors_v1`, `ia: oui | non`.
- **Relations** : `"<cardinalité> — <Entité> (via <champ>)"`, cardinalité ∈ {`1:1`, `1:N`, `N:1`, `N:M`}.
- **Rôles** (fonctions) : `création`, `lecture`, `écriture`, `suppression`.
- **Références croisées exactes** : les noms d'entités doivent exister dans `1-entité/`, les domaines dans le bloc `Domaines:` de `0-contexte/02-domaines.md`, les processus dans le bloc `Processus:` de `0-contexte/03-processus.md`.
- **Chaînes YAML contenant `: `** : à quoter en double.
- Les conventions détaillées (schémas complets, structures partagées `Plage de mois` / `Plage de dates`) sont dans `design/1-entité/README.md` et `design/2-fonction/README.md`.

## Hiérarchie des sources

En cas de conflit : `design/0-contexte/` (métier) > `design/specs/` (décisions validées) > `design/plans/` (exécution) > fichiers de domaine (livrables). Les specs sont la source de vérité du modèle ; les plans en dérivent.

## Workflow

- Les plans de `design/plans/` s'exécutent tâche par tâche (subagent-driven development ou executing-plans) ; le suivi est dans `.superpowers/sdd/` (`progress.md`, briefs et rapports par tâche).
- Ordre d'écriture imposé par les plans (références croisées) : script de vérification → README → `01` → … → `08` → vérification finale complète (sans `--no-xref`).
- Après modification d'un fichier de domaine : relancer le script de vérification correspondant.

## État actuel

- Modèle d'entités : **complet** (9 fichiers, vérifié).
- Modèle de fonctions : **complet** (9 fichiers, 52 fonctions, vérifié — `verify-fonctions.py` exit 0).
