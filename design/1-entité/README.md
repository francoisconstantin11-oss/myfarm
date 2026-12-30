# Modèle d'entités — Serre aquaponique

Documentation des entités métier de l'application de gestion de serre aquaponique : 8 fichiers de domaine (`01` à `08`) + ce fichier de conventions et de structures partagées.

## Index

| Fichier | Entités |
|---|---|
| `01-cultures-semences.md` | Culture, Variété, Lot de graines, Consommable de semis, Fournisseur, Emplacement adapté, Association symbiotique |
| `02-emplacements.md` | Bac, Tour, Plateau de semis, Emplacement, Placement du plateau |
| `03-plants.md` | Plant, Origine du plant (structure), Historique d'état (structure), Groupe de plants, Mouvement |
| `04-recoltes.md` | Récolte, Gaspillage, Motif de gaspillage, Rendement (hors v1) |
| `05-taches.md` | Tâche, Type de tâche, Distribution d'alimentation, Réglage, Apport de sels minéraux, Mesure d'eau, Rappel (dérivé) |
| `06-planification.md` | Plan de semis, Plan d'occupation, Instruction d'occupation (structure), Affectation (structure), Succession de cultures (dérivé) |
| `07-tracabilite.md` | Journal des opérations, Campagne, Indicateur (hors v1) |
| `08-achat.md` | Achat à réaliser |

## Conventions

### Schéma d'un bloc YAML

Obligatoire : une entité par bloc, clé de niveau 1 = nom de l'entité.

```text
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

### Vocabulaire des types

`texte`, `texte libre`, `entier`, `decimal`, `date`, `datetime`, `booléen`, `liste (Nom)`, `référence (Entité)`, `structure (Nom)`, `liste de structures (Nom)`.

### Marquages `statut`

Champ `statut` optionnel du bloc YAML ; valeurs : `physique` (omis par défaut), `derive`, `hors_v1`, `structure`.

### Notation des relations

`"<cardinalité> — <Entité> (via <champ>)"`, cardinalité ∈ {`1:1`, `1:N`, `N:1`, `N:M`}.

### Obligation conditionnelle

`obligatoire` prend la valeur `oui`, `non`, ou `"oui (si <condition>)"` pour une obligation conditionnelle (ex. `obligatoire: "oui (si origine = achat)"`).

### Structure d'un fichier de domaine

Obligatoire, dans cet ordre :

1. `# Domaine <N> — <Nom>` + 1 phrase de description (prise dans `02-domaines.md`)
2. `## Entités` — un `### <Entité>` + bloc YAML par entité
3. `## Listes contrôlées` — un `### <Liste>` par liste, avec `- Valeurs : ...` et règles éventuelles
4. `## Résumé` — table `| Entité | Nature | Relations principales |` (Nature ∈ physique / dérivé / hors v1 / structure)

## Structures partagées

Structures réutilisables, référencées par les domaines via les types `structure (Nom)` et `liste de structures (Nom)`.

### Plage de mois

```yaml
Plage de mois:
  statut: structure
  description: Plage de mois de l'année ; retour sur l'année possible (ex. oct.–mars).
  champs:
    - nom: debut_mois
      type: entier
      obligatoire: oui
      description: Mois de début (1-12).
    - nom: fin_mois
      type: entier
      obligatoire: oui
      description: Mois de fin (1-12) ; si fin < début, la plage retourne sur l'année.
  relations: []
```

### Plage de dates

```yaml
Plage de dates:
  statut: structure
  description: Plage de dates, bornes incluses.
  champs:
    - nom: date_debut
      type: date
      obligatoire: oui
      description: Date de début.
    - nom: date_fin
      type: date
      obligatoire: oui
      description: Date de fin.
  relations: []
```

## Scripts

Scripts Python situés dans `design/tools/` :

| Script | Rôle |
|---|---|
| `design/tools/verify-entites.py` | Vérifie le formalisme des 9 fichiers (schéma YAML, vocabulaire des types, marquages `statut`, notation des relations, valeurs d'`obligatoire`) et les références croisées (entités, listes contrôlées, structures). Lancer : `python design/tools/verify-entites.py` (dossier par défaut `design/1-entité`) ; ajouter `--no-xref` pour sauter les vérifications croisées. Exit 0 = conforme. |
| `design/tools/extract-briefs.py` | Extrait de `design/plans/2026-11-20-modele-entites.md` les contraintes globales et le texte de chaque tâche vers `design/.superpowers/sdd/` (aide à l'exécution du plan, tâche par tâche). |
