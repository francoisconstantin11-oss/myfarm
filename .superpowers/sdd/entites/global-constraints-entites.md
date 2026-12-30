## Global Constraints

- **Spec (source de vérité du modèle)** : `design/specs/2026-11-20-modele-entites-design.md`.
- **Contexte métier** : `design/0-contexte/` (surtout `02-domaines.md` et `01-terminologie.md`).
- **Tout en français** (entités, champs, descriptions).
- **Script de vérification** : `design/tools/verify-entites.py` (créé et testé).
  - Lancer : `python design/tools/verify-entites.py` (dossier par défaut : `design/1-entité`).
  - `--no-xref` : saute les vérifications croisées entre fichiers (références, listes, structures) — à utiliser pour la vérification incrémentale tâche par tâche (les références vers des entités de fichiers non encore écrits sont normales en cours de route).
  - Sans flag : vérification complète (à utiliser en task 10, quand les 9 fichiers existent).
  - Exit 0 = OK ; exit 1 = erreurs listées.
  - L'affichage des accents peut être altéré dans la console Windows : seul le code de sortie et le comptage font foi.
- **Schéma d'un bloc YAML** (obligatoire, une entité par bloc, clé de niveau 1 = nom de l'entité) :

```yaml
NomDeLEntite:
  statut: derive            # optionnel ; valeurs : physique (omis), derive, hors_v1, structure
  description: <1-2 phrases métier>
  champs:
    - nom: <champ>
      type: <type conceptuel>
      obligatoire: oui      # ou : non, ou : "oui (si <condition>)"
      derive: oui           # optionnel ; champ dérivé (non stocké, calculé)
      description: <texte non vide>
  relations:                # toujours présent ; liste vide [] si aucune
    - "1:N — EntitéCible (via champ)"
```

- **Vocabulaire des types** : `texte`, `texte libre`, `entier`, `decimal`, `date`, `datetime`, `booléen`, `liste (Nom)`, `référence (Entité)`, `structure (Nom)`, `liste de structures (Nom)`.
- **Notation des relations** : `"<cardinalité> — <Entité> (via <champ>)"`, cardinalité ∈ {`1:1`, `1:N`, `N:1`, `N:M`}.
- **Structure d'un fichier de domaine** (obligatoire, dans cet ordre) :
  1. `# Domaine <N> — <Nom>` + 1 phrase de description (prise dans `02-domaines.md`)
  2. `## Entités` — un `### <Entité>` + bloc YAML par entité
  3. `## Listes contrôlées` — un `### <Liste>` par liste, avec `- Valeurs : ...` et règles éventuelles
  4. `## Résumé` — table `| Entité | Nature | Relations principales |` (Nature ∈ physique / dérivé / hors v1 / structure)
- **Pas de dépôt git** → pas de commits.
- **Pas de placeholder** : chaque champ a une description non vide ; chaque liste contrôlée a ses valeurs.

