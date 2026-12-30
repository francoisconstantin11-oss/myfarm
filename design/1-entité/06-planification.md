# Domaine 6 — Planification

Anticipation des semis et des récoltes pour optimiser l'utilisation des emplacements.

## Entités

### Plan de semis

```yaml
Plan de semis:
  description: "Semis prévu : variété, date prévue, mode (plateau ou direct), cible (plateau de semis ou emplacement), quantité et dates cibles de germination/récolte ; alimente le domaine Achat (achats de graines à réaliser)."
  champs:
    - nom: variete
      type: référence (Variété)
      obligatoire: oui
      description: Variété à semer.
    - nom: date_prevue
      type: date
      obligatoire: oui
      description: Date prévue du semis.
    - nom: mode
      type: liste (Mode de semis)
      obligatoire: oui
      description: "Mode de semis : plateau (suivi individuel par plant) ou direct (suivi par groupe de plants)."
    - nom: plateau_cible
      type: référence (Plateau de semis)
      obligatoire: "oui (si mode = plateau)"
      description: Plateau de semis cible du semis.
    - nom: emplacement_cible
      type: référence (Emplacement)
      obligatoire: "oui (si mode = direct)"
      description: "Emplacement cible du semis direct : zone de bac ou seau."
    - nom: quantite
      type: entier
      obligatoire: oui
      description: "Nombre de plants (mode plateau) ou nombre de graines approximatif (mode direct)."
    - nom: date_cible_germination
      type: date
      obligatoire: non
      description: Date cible de germination.
    - nom: date_cible_recolte
      type: date
      obligatoire: non
      description: Date cible de récolte.
    - nom: statut
      type: liste (Statut de plan de semis)
      obligatoire: oui
      description: "Statut du plan de semis (planifié, réalisé ou annulé)."
  relations:
    - "N:1 — Variété (via variete)"
    - "N:1 — Plateau de semis (via plateau_cible)"
    - "N:1 — Emplacement (via emplacement_cible)"
    - "1:N — Achat à réaliser (via achat.plan_semis)"
```

### Plan d'occupation

```yaml
Plan d'occupation:
  description: "Planification de l'occupation des emplacements (godet, seau, zone de bac) par variété et par période, calculé par l'IA (optimisation) à partir des instructions de l'utilisateur (contraintes structurées + texte libre) puis validé par l'utilisateur."
  champs:
    - nom: date_creation
      type: date
      obligatoire: oui
      description: Date de création du plan.
    - nom: instructions_texte
      type: texte libre
      obligatoire: non
      description: Orientations générales de l'utilisateur (texte libre).
    - nom: statut_validation
      type: liste (Statut de validation)
      obligatoire: oui
      description: "Statut de validation du plan (en attente, validé ou rejeté)."
    - nom: date_validation
      type: date
      obligatoire: "oui (si statut_validation = validé ou rejeté)"
      description: Date de validation ou de rejet du plan.
    - nom: instructions
      type: liste de structures (Instruction d'occupation)
      obligatoire: oui
      description: Contraintes structurées par variété (emplacement imposé, quantité cible, période).
    - nom: affectations
      type: liste de structures (Affectation)
      obligatoire: oui
      description: "Plan calculé par l'IA : affectations emplacement / variété / période."
  relations:
    - "1:N — Instruction d'occupation (via instructions)"
    - "1:N — Affectation (via affectations)"
```

### Instruction d'occupation

```yaml
Instruction d'occupation:
  statut: structure
  description: "Contrainte structurée de l'utilisateur sur une variété : emplacement imposé, quantité cible et période d'occupation."
  champs:
    - nom: variete
      type: référence (Variété)
      obligatoire: oui
      description: Variété concernée par la contrainte.
    - nom: emplacement_impose
      type: référence (Emplacement)
      obligatoire: non
      description: Emplacement imposé pour la variété.
    - nom: quantite_cible
      type: entier
      obligatoire: oui
      description: Quantité cible de plants pour la variété.
    - nom: periode
      type: structure (Plage de dates)
      obligatoire: oui
      description: Période d'occupation visée (plage de dates).
  relations:
    - "N:1 — Variété (via variete)"
    - "N:1 — Emplacement (via emplacement_impose)"
```

### Affectation

```yaml
Affectation:
  statut: structure
  description: "Affectation calculée par l'IA : une variété dans un emplacement sur une période."
  champs:
    - nom: variete
      type: référence (Variété)
      obligatoire: oui
      description: Variété affectée.
    - nom: emplacement
      type: référence (Emplacement)
      obligatoire: oui
      description: Emplacement occupé (godet, seau ou zone de bac).
    - nom: periode
      type: structure (Plage de dates)
      obligatoire: oui
      description: Période d'occupation (plage de dates).
  relations:
    - "N:1 — Variété (via variete)"
    - "N:1 — Emplacement (via emplacement)"
```

### Succession de cultures

```yaml
Succession de cultures:
  statut: derive
  description: "Enchaînement des cultures dans un même emplacement, dérivé de l'historique d'occupation (pas d'entité dédiée) ; sert à optimiser l'utilisation des emplacements et limiter les périodes vides."
  champs:
    - nom: emplacement
      type: référence (Emplacement)
      obligatoire: oui
      description: Emplacement concerné.
    - nom: enchainement
      type: texte
      obligatoire: oui
      derive: oui
      description: "Enchaînement des cultures dans l'emplacement avec périodes (ex. « Laitue (mars–juin) → Tomate (juillet–oct.) »)."
  relations:
    - "N:1 — Emplacement (via emplacement)"
```

Date cible — pas d'entité autonome : champs `date_cible_germination` / `date_cible_recolte` du Plan de semis, du Plant et du Groupe de plants.

## Listes contrôlées

### Mode de semis

- Valeurs : `plateau`, `direct`
- *plateau* → `plateau_cible` ; *direct* → `emplacement_cible` (zone de bac ou seau).

### Statut de plan de semis

- Valeurs : `planifié`, `réalisé`, `annulé`

### Statut de validation

- Valeurs : `en attente`, `validé`, `rejeté`
- *en attente* → *validé* ou *rejeté* (avec `date_validation`).

## Résumé

| Entité | Nature | Relations principales |
|---|---|---|
| Plan de semis | physique | N:1 Variété, Plateau de semis, Emplacement ; 1:N Achat à réaliser |
| Plan d'occupation | physique | 1:N Instruction d'occupation, Affectation |
| Instruction d'occupation | structure | N:1 Variété, Emplacement |
| Affectation | structure | N:1 Variété, Emplacement |
| Succession de cultures | dérivé | N:1 Emplacement |
