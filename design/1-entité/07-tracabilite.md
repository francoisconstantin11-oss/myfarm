# Domaine 7 — Traçabilité & Amélioration continue

Domaine transversal : trace toutes les opérations et leurs résultats dans le temps, pour une analyse d'année en année.

## Entités

### Journal des opérations

```yaml
Journal des opérations:
  description: "Table physique unique enregistrant à la fois les opérations (dérivées automatiquement) et les notes / observations libres datées."
  champs:
    - nom: date
      type: date
      obligatoire: oui
      description: Date de l'opération ou de la note.
    - nom: type_operation
      type: liste (Type d'opération)
      obligatoire: oui
      description: Nature de l'opération enregistrée (ou de la note libre).
    - nom: details
      type: texte
      obligatoire: non
      description: Détails de l'opération ou contenu de la note libre.
    - nom: resultat
      type: texte
      obligatoire: non
      description: Résultat de l'opération.
    - nom: operation_source
      type: texte
      obligatoire: non
      description: "Référence à l'opération d'origine (ex. « Mouvement du 12/03 ») ; vide si note libre. Lien polymorphe (semis, repiquage, récolte, arrachage, maintenance, production de graines…)."
  relations: []
```

### Campagne

```yaml
Campagne:
  description: "Regroupement pour l'analyse, bornes de dates libres ; chaque opération est rattachée à la campagne dont l'intervalle contient sa date."
  champs:
    - nom: nom
      type: texte
      obligatoire: oui
      description: "Nom de la campagne (ex. « 2026 »)."
    - nom: date_debut
      type: date
      obligatoire: oui
      description: "Date de début de la campagne (défaut : 1er janvier)."
    - nom: date_fin
      type: date
      obligatoire: oui
      description: "Date de fin de la campagne (défaut : 31 décembre)."
  relations: []
```

### Indicateur

```yaml
Indicateur:
  statut: hors_v1
  description: "Métrique agrégée sur une campagne (rendement par variété, taux de gaspillage, taux de germination, taux d'occupation des emplacements, etc.)."
  champs:
    - nom: campagne
      type: référence (Campagne)
      obligatoire: oui
      description: Campagne sur laquelle la métrique est agrégée.
    - nom: nom
      type: texte
      obligatoire: oui
      description: "Nom de la métrique (ex. « rendement par variété », « taux de gaspillage »)."
    - nom: valeur
      type: decimal
      obligatoire: oui
      description: Valeur de la métrique sur la campagne.
  relations:
    - "N:1 — Campagne (via campagne)"
```

## Listes contrôlées

### Type d'opération

- Valeurs : `semis`, `germination`, `déplacement`, `repiquage`, `récolte`, `arrachage`, `production de graines`, `achat`, `maintenance`, `distribution d'alimentation`, `apport de sels minéraux`, `mesure d'eau`, `note libre`

## Résumé

| Entité | Nature | Relations principales |
|---|---|---|
| Journal des opérations | physique | — |
| Campagne | physique | — |
| Indicateur | hors v1 | N:1 Campagne |
