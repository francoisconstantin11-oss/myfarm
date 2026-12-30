# Domaine 4 — Récoltes

Prélèvements sur les plants et suivi post-récolte.

## Fonctions

### F-RE-01 — Enregistrer une récolte

```yaml
F-RE-01:
  nom: Enregistrer une récolte
  description: Enregistrer une récolte sur un plant ou un groupe de plants (date, quantité dans l'unité de récolte de la culture, type unique / successive).
  domaine: Récoltes
  processus: [Récolte]
  entites:
    - entite: Récolte
      roles: [création]
    - entite: Plant
      roles: [lecture]
    - entite: Groupe de plants
      roles: [lecture]
    - entite: Journal des opérations
      roles: [écriture]
  regles:
    - "Récolte successive : le plant reste en place et reste récoltable ; récolte finale : procéder à l'arrachage."
```

### F-RE-02 — Enregistrer un gaspillage

```yaml
F-RE-02:
  nom: Enregistrer un gaspillage
  description: Enregistrer une quantité perdue/jetée (date, variété, quantité, motif, plant le cas échéant).
  domaine: Récoltes
  processus: [Post-récolte]
  entites:
    - entite: Gaspillage
      roles: [création]
    - entite: Motif de gaspillage
      roles: [lecture]
    - entite: Variété
      roles: [lecture]
    - entite: Plant
      roles: [lecture]
    - entite: Journal des opérations
      roles: [écriture]
```

### F-RE-03 — Gérer les motifs de gaspillage

```yaml
F-RE-03:
  nom: Gérer les motifs de gaspillage
  description: Créer, modifier, consulter et supprimer les motifs de gaspillage (liste contrôlée éditable).
  domaine: Récoltes
  processus: []
  entites:
    - entite: Motif de gaspillage
      roles: [création, lecture, écriture, suppression]
```

### F-RE-04 — Consulter les récoltes et gaspillages

```yaml
F-RE-04:
  nom: Consulter les récoltes et gaspillages
  description: Consulter les récoltes et les gaspillages enregistrés.
  domaine: Récoltes
  processus: []
  entites:
    - entite: Récolte
      roles: [lecture]
    - entite: Gaspillage
      roles: [lecture]
```

### F-RE-05 — Calculer les rendements par variété

```yaml
F-RE-05:
  nom: Calculer les rendements par variété
  description: Calculer les rendements par variété (agrégat des quantités récoltées).
  domaine: Récoltes
  processus: [Post-récolte]
  entites:
    - entite: Rendement
      roles: [création, lecture]
    - entite: Récolte
      roles: [lecture]
    - entite: Variété
      roles: [lecture]
  statut: hors_v1
```

## Résumé

| Id | Fonction | Processus | Entités (rôles) | Statut |
|---|---|---|---|---|
| F-RE-01 | Enregistrer une récolte | Récolte | Récolte (C), Plant (L), Groupe de plants (L), Journal des opérations (E) | v1 |
| F-RE-02 | Enregistrer un gaspillage | Post-récolte | Gaspillage (C), Motif de gaspillage (L), Variété (L), Plant (L), Journal des opérations (E) | v1 |
| F-RE-03 | Gérer les motifs de gaspillage | — | Motif de gaspillage (C/L/E/S) | v1 |
| F-RE-04 | Consulter les récoltes et gaspillages | — | Récolte (L), Gaspillage (L) | v1 |
| F-RE-05 | Calculer les rendements par variété | Post-récolte | Rendement (C/L), Récolte (L), Variété (L) | hors v1 |
