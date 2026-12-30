# Domaine 6 — Planification

Anticipation des semis et des récoltes pour optimiser l'utilisation des emplacements.

## Fonctions

### F-PA-01 — Planifier un semis

```yaml
F-PA-01:
  nom: Planifier un semis
  description: Planifier un semis (variété, date prévue, mode plateau / direct, cible, quantité, dates cibles de germination/récolte).
  domaine: Planification
  processus: [Planification]
  entites:
    - entite: Plan de semis
      roles: [création, écriture]
    - entite: Variété
      roles: [lecture]
    - entite: Plateau de semis
      roles: [lecture]
    - entite: Emplacement
      roles: [lecture]
  regles:
    - Mode plateau → plateau_cible ; mode direct → emplacement_cible (zone de bac ou seau).
```

### F-PA-02 — Saisir les instructions d'occupation

```yaml
F-PA-02:
  nom: Saisir les instructions d'occupation
  description: "Saisir les instructions de l'utilisateur pour le plan d'occupation : champs structurés (contraintes par variété — emplacement imposé, quantité cible, période) et texte libre (orientations générales)."
  domaine: Planification
  processus: [Planification]
  entites:
    - entite: Plan d'occupation
      roles: [création, écriture]
    - entite: Instruction d'occupation
      roles: [création]
    - entite: Variété
      roles: [lecture]
    - entite: Emplacement
      roles: [lecture]
```

### F-PA-03 — Calculer le plan d'occupation (IA)

```yaml
F-PA-03:
  nom: Calculer le plan d'occupation (IA)
  description: "Calculer le plan d'occupation via l'IA (affectations emplacement / variété / période) : succession des cultures, éviter les emplacements vides, regrouper les plants d'une même variété, associer des espèces en symbiose, en tenant compte des emplacements adaptés à chaque culture et des instructions de l'utilisateur."
  domaine: Planification
  processus: [Planification]
  entites:
    - entite: Plan d'occupation
      roles: [écriture]
    - entite: Affectation
      roles: [création]
    - entite: Emplacement
      roles: [lecture]
    - entite: Variété
      roles: [lecture]
    - entite: Association symbiotique
      roles: [lecture]
    - entite: Emplacement adapté
      roles: [lecture]
  ia: oui
```

### F-PA-04 — Valider / rejeter le plan d'occupation

```yaml
F-PA-04:
  nom: Valider / rejeter le plan d'occupation
  description: Valider ou rejeter le plan d'occupation calculé par l'IA (avec date de validation).
  domaine: Planification
  processus: [Planification]
  entites:
    - entite: Plan d'occupation
      roles: [écriture]
  regles:
    - "Statut de validation : en attente → validé ou rejeté (avec date_validation)."
```

### F-PA-05 — Consulter le calendrier de semis

```yaml
F-PA-05:
  nom: Consulter le calendrier de semis
  description: Consulter le calendrier des semis planifiés.
  domaine: Planification
  processus: []
  entites:
    - entite: Plan de semis
      roles: [lecture]
```

### F-PA-06 — Consulter la succession des cultures

```yaml
F-PA-06:
  nom: Consulter la succession des cultures
  description: Consulter la succession des cultures dans chaque emplacement (dérivée de l'historique d'occupation).
  domaine: Planification
  processus: []
  entites:
    - entite: Succession de cultures
      roles: [lecture]
    - entite: Emplacement
      roles: [lecture]
```

### F-PA-07 — Mettre à jour le statut d'un plan de semis

```yaml
F-PA-07:
  nom: Mettre à jour le statut d'un plan de semis
  description: Mettre à jour le statut d'un plan de semis (planifié → réalisé / annulé).
  domaine: Planification
  processus: [Planification, Semis]
  entites:
    - entite: Plan de semis
      roles: [écriture]
```

### F-PA-08 — Ajuster le plan d'occupation

```yaml
F-PA-08:
  nom: Ajuster le plan d'occupation
  description: Modifier manuellement les affectations du plan d'occupation (déplacer une variété d'un emplacement à l'autre, ajuster une période) avant validation.
  domaine: Planification
  processus: [Planification]
  entites:
    - entite: Plan d'occupation
      roles: [écriture]
    - entite: Affectation
      roles: [création, écriture, suppression]
    - entite: Emplacement
      roles: [lecture]
    - entite: Variété
      roles: [lecture]
  regles:
    - L'ajustement est possible uniquement avant validation (statut_validation = en attente).
```

### F-PA-09 — Consulter le plan d'occupation

```yaml
F-PA-09:
  nom: Consulter le plan d'occupation
  description: Consulter le plan d'occupation (affectations emplacement / variété / période), en cours de calcul ou validé.
  domaine: Planification
  processus: []
  entites:
    - entite: Plan d'occupation
      roles: [lecture]
    - entite: Affectation
      roles: [lecture]
    - entite: Emplacement
      roles: [lecture]
    - entite: Variété
      roles: [lecture]
```

### F-PA-10 — Prolonger l'occupation (production de graines)

```yaml
F-PA-10:
  nom: Prolonger l'occupation (production de graines)
  description: Prolonger l'occupation d'un emplacement dans le plan d'occupation lorsqu'un plant est sélectionné pour la production de graines.
  domaine: Planification
  processus: [Planification, Production de graines]
  entites:
    - entite: Plan d'occupation
      roles: [écriture]
    - entite: Affectation
      roles: [écriture]
    - entite: Emplacement
      roles: [lecture]
  regles:
    - Déclenché par F-PL-07 (sélection d'un plant pour la production de graines).
```

### F-PA-11 — Suivre les écarts planifié/réel

```yaml
F-PA-11:
  nom: Suivre les écarts planifié/réel
  description: Consulter les écarts entre le planifié et le réel (date prévue vs réelle, emplacement prévu vs réel, quantité prévue vs réelle) pour les plans de semis et le plan d'occupation.
  domaine: Planification
  processus: []
  entites:
    - entite: Plan de semis
      roles: [lecture]
    - entite: Plan d'occupation
      roles: [lecture]
    - entite: Plant
      roles: [lecture]
    - entite: Récolte
      roles: [lecture]
```

## Résumé

| Id | Fonction | Processus | Entités (rôles) | Statut |
|---|---|---|---|---|
| F-PA-01 | Planifier un semis | Planification | Plan de semis (C/E), Variété (L), Plateau de semis (L), Emplacement (L) | v1 |
| F-PA-02 | Saisir les instructions d'occupation | Planification | Plan d'occupation (C/E), Instruction d'occupation (C), Variété (L), Emplacement (L) | v1 |
| F-PA-03 | Calculer le plan d'occupation (IA) | Planification | Plan d'occupation (E), Affectation (C), Emplacement (L), Variété (L), Association symbiotique (L), Emplacement adapté (L) | v1 (ia: oui) |
| F-PA-04 | Valider / rejeter le plan d'occupation | Planification | Plan d'occupation (E) | v1 |
| F-PA-05 | Consulter le calendrier de semis | — | Plan de semis (L) | v1 |
| F-PA-06 | Consulter la succession des cultures | — | Succession de cultures (L), Emplacement (L) | v1 |
| F-PA-07 | Mettre à jour le statut d'un plan de semis | Planification, Semis | Plan de semis (E) | v1 |
| F-PA-08 | Ajuster le plan d'occupation | Planification | Plan d'occupation (E), Affectation (C/E/S), Emplacement (L), Variété (L) | v1 |
| F-PA-09 | Consulter le plan d'occupation | — | Plan d'occupation (L), Affectation (L), Emplacement (L), Variété (L) | v1 |
| F-PA-10 | Prolonger l'occupation (production de graines) | Planification, Production de graines | Plan d'occupation (E), Affectation (E), Emplacement (L) | v1 |
| F-PA-11 | Suivre les écarts planifié/réel | — | Plan de semis (L), Plan d'occupation (L), Plant (L), Récolte (L) | v1 |
