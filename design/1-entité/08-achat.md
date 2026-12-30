# Domaine 8 — Achat

Suivi des achats de plants et de graines à réaliser, dérivés de la planification ou saisis manuellement.

## Entités

### Achat à réaliser

```yaml
Achat à réaliser:
  description: "Achat de plants ou de graines à effectuer, dérivé de la planification (plan de semis) ou saisi manuellement ; à l'achat d'une graine, crée un nouveau Lot de graines ; à l'achat d'un plant, crée les plants (domaine Plants)."
  champs:
    - nom: type
      type: liste (Type d'achat)
      obligatoire: oui
      description: "Type d'achat : plant ou graine."
    - nom: variete
      type: référence (Variété)
      obligatoire: oui
      description: Variété faisant l'objet de l'achat.
    - nom: quantite
      type: decimal
      obligatoire: oui
      description: "Quantité à acheter (nombre de graines ou grammes pour une graine ; nombre de plants pour un plant)."
    - nom: unite
      type: liste (Unité d'achat)
      obligatoire: oui
      description: "Unité de la quantité : graines, grammes ou plants."
    - nom: date_cible
      type: date
      obligatoire: oui
      description: Date cible d'achat.
    - nom: origine
      type: liste (Origine de l'achat)
      obligatoire: oui
      description: "Origine de l'achat : dérivé de la planification (plan de semis) ou saisi manuellement."
    - nom: plan_semis
      type: référence (Plan de semis)
      obligatoire: "oui (si origine = planification)"
      description: Plan de semis d'origine de l'achat.
    - nom: statut
      type: liste (Statut d'achat)
      obligatoire: oui
      description: "Statut de l'achat : à acheter ou acheté."
    - nom: fournisseur
      type: référence (Fournisseur)
      obligatoire: "oui (si statut = acheté)"
      description: Fournisseur auprès duquel l'achat a été effectué.
    - nom: reference_fournisseur
      type: texte
      obligatoire: non
      description: Référence fournisseur de l'achat ; à renseigner à l'achat.
    - nom: date_achat
      type: date
      obligatoire: "oui (si statut = acheté)"
      description: Date d'achat effective.
    - nom: lot_cree
      type: référence (Lot de graines)
      obligatoire: "oui (si type = graine et statut = acheté)"
      description: "Lot de graines créé à l'achat ; un nouveau lot est créé à chaque achat."
  relations:
    - "N:1 — Variété (via variete)"
    - "N:1 — Plan de semis (via plan_semis)"
    - "N:1 — Fournisseur (via fournisseur)"
    - "1:1 — Lot de graines (via lot_cree)"
```

## Listes contrôlées

### Type d'achat

- Valeurs : `plant`, `graine`

### Unité d'achat

- Valeurs : `graines`, `grammes`, `plants`

### Origine de l'achat

- Valeurs : `planification`, `manuel`

### Statut d'achat

- Valeurs : `à acheter`, `acheté`
- *à acheter* → *acheté* (avec `fournisseur`, `reference_fournisseur`, `date_achat`).

## Résumé

| Entité | Nature | Relations principales |
|---|---|---|
| Achat à réaliser | physique | N:1 Variété, Plan de semis, Fournisseur ; 1:1 Lot de graines |
