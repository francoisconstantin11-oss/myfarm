# Domaine 4 — Récoltes

Prélèvements sur les plants et suivi post-récolte.

## Entités

### Récolte

```yaml
Récolte:
  description: "Prélèvement d'un produit sur un plant (ou sur un groupe de plants) : date, quantité dans l'unité de récolte de la culture, type (unique ou successive)."
  champs:
    - nom: plant
      type: référence (Plant)
      obligatoire: "oui (si non groupe)"
      description: Plant sur lequel le prélèvement est réalisé.
    - nom: groupe
      type: référence (Groupe de plants)
      obligatoire: "oui (si non plant)"
      description: Groupe de plants sur lequel le prélèvement est réalisé.
    - nom: date
      type: date
      obligatoire: oui
      description: Date de la récolte.
    - nom: quantite
      type: decimal
      obligatoire: oui
      description: Quantité récoltée, dans l'unité de récolte de la culture.
    - nom: type
      type: liste (Type de récolte)
      obligatoire: oui
      description: Type de récolte (unique ou successive).
  relations:
    - "N:1 — Plant (via plant)"
    - "N:1 — Groupe de plants (via groupe)"
```

### Gaspillage

```yaml
Gaspillage:
  description: "Quantité perdue ou jetée, avec motif (liste contrôlée éditable par l'utilisateur) ; suivi post-récolte."
  champs:
    - nom: date
      type: date
      obligatoire: oui
      description: Date du gaspillage.
    - nom: variete
      type: référence (Variété)
      obligatoire: oui
      description: Variété concernée.
    - nom: quantite
      type: decimal
      obligatoire: oui
      description: Quantité perdue, dans l'unité de récolte de la culture.
    - nom: motif
      type: référence (Motif de gaspillage)
      obligatoire: oui
      description: Motif du gaspillage.
    - nom: plant
      type: référence (Plant)
      obligatoire: non
      description: Plant concerné, le cas échéant.
  relations:
    - "N:1 — Variété (via variete)"
    - "N:1 — Motif de gaspillage (via motif)"
    - "N:1 — Plant (via plant)"
```

### Motif de gaspillage

```yaml
Motif de gaspillage:
  description: "Motif de gaspillage ; liste contrôlée éditable par l'utilisateur."
  champs:
    - nom: nom
      type: texte
      obligatoire: oui
      description: Liste contrôlée éditable par l'utilisateur.
  relations:
    - "1:N — Gaspillage (via gaspillage.motif)"
```

### Rendement

```yaml
Rendement:
  statut: hors_v1
  description: "Agrégat des quantités récoltées par variété (indicateur, hors v1)."
  champs:
    - nom: variete
      type: référence (Variété)
      obligatoire: oui
      description: Variété concernée.
    - nom: quantite_totale
      type: decimal
      obligatoire: oui
      derive: oui
      description: Somme des récoltes dans l'unité de récolte de la culture de la variété.
  relations:
    - "N:1 — Variété (via variete)"
```

## Listes contrôlées

### Type de récolte

- Valeurs : `unique`, `successive`
- *successive* : plusieurs récoltes sur un même plant (ou groupe) avant son arrachage.

## Résumé

| Entité | Nature | Relations principales |
|---|---|---|
| Récolte | physique | N:1 Plant, Groupe de plants |
| Gaspillage | physique | N:1 Variété, Motif de gaspillage, Plant |
| Motif de gaspillage | physique | 1:N Gaspillage |
| Rendement | hors v1 | N:1 Variété |
