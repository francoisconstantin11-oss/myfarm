# Domaine 8 — Achat

Suivi des achats de plants et de graines à réaliser, dérivés de la planification ou saisis manuellement.

## Fonctions

### F-AC-01 — Créer un achat à réaliser

```yaml
F-AC-01:
  nom: Créer un achat à réaliser
  description: Créer un achat à réaliser (type plant / graine, variété, quantité, unité, date cible, origine planification / manuel).
  domaine: Achat
  processus: [Achat (plants et graines) à réaliser]
  entites:
    - entite: Achat à réaliser
      roles: [création]
    - entite: Plan de semis
      roles: [lecture]
    - entite: Variété
      roles: [lecture]
    - entite: Journal des opérations
      roles: [écriture]
  regles:
    - Origine planification → rattaché à un plan de semis.
```

### F-AC-02 — Enregistrer l'achat (statut → acheté)

```yaml
F-AC-02:
  nom: Enregistrer l'achat (statut → acheté)
  description: Enregistrer l'achat effectif (fournisseur, référence, date d'achat) ; statut → acheté ; si graine, créer un lot de graines ; si plant, créer les plants.
  domaine: Achat
  processus: [Achat (plants et graines) à réaliser]
  entites:
    - entite: Achat à réaliser
      roles: [écriture]
    - entite: Fournisseur
      roles: [lecture]
    - entite: Lot de graines
      roles: [création]
    - entite: Journal des opérations
      roles: [écriture]
  regles:
    - "Si type = graine : créer un nouveau Lot de graines (un lot par achat) ; si type = plant : déclencher F-PL-09 (création des plants)."
```

### F-AC-03 — Consulter les achats à réaliser

```yaml
F-AC-03:
  nom: Consulter les achats à réaliser
  description: Consulter les achats à réaliser (statut à acheter / acheté).
  domaine: Achat
  processus: []
  entites:
    - entite: Achat à réaliser
      roles: [lecture]
```

## Résumé

| Id | Fonction | Processus | Entités (rôles) | Statut |
|---|---|---|---|---|
| F-AC-01 | Créer un achat à réaliser | Achat (plants et graines) à réaliser | Achat à réaliser (C), Plan de semis (L), Variété (L), Journal des opérations (E) | v1 |
| F-AC-02 | Enregistrer l'achat (statut → acheté) | Achat (plants et graines) à réaliser | Achat à réaliser (E), Fournisseur (L), Lot de graines (C), Journal des opérations (E) | v1 |
| F-AC-03 | Consulter les achats à réaliser | — | Achat à réaliser (L) | v1 |
