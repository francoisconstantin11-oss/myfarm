# Domaine 1 — Cultures & Semences

Référentiel des plantes cultivées et gestion du stock des consommables de semis (graines, Easyplug, plateaux).

## Fonctions

### F-CS-01 — Gérer le référentiel des cultures

```yaml
F-CS-01:
  nom: Gérer le référentiel des cultures
  description: Créer, modifier, consulter et supprimer les cultures (type de plante) et leur unité de récolte.
  domaine: Cultures & Semences
  processus: []
  entites:
    - entite: Culture
      roles: [création, lecture, écriture, suppression]
  regles:
    - L'unité de récolte (g / kg / pièce) est portée par la culture et est éditable.
```

### F-CS-02 — Gérer les emplacements adaptés par culture

```yaml
F-CS-02:
  nom: Gérer les emplacements adaptés par culture
  description: Définir, pour chaque culture, les types d'emplacement adaptés (godet, seau, zone de bac) avec un ordre de préférence.
  domaine: Cultures & Semences
  processus: []
  entites:
    - entite: Emplacement adapté
      roles: [création, lecture, écriture, suppression]
    - entite: Culture
      roles: [lecture]
  regles:
    - La compatibilité culture ↔ type d'emplacement est définie par culture (toutes les variétés partagent les mêmes supports) ; pas d'alvéole (support de semis, pas de croissance).
```

### F-CS-03 — Gérer le référentiel des variétés

```yaml
F-CS-03:
  nom: Gérer le référentiel des variétés
  description: Créer, modifier, consulter et supprimer les variétés et leurs caractéristiques agronomiques (périodes de semis/récolte, température et éclairage de germination, durée de germination).
  domaine: Cultures & Semences
  processus: []
  entites:
    - entite: Variété
      roles: [création, lecture, écriture, suppression]
    - entite: Culture
      roles: [lecture]
  regles:
    - Les périodes de semis et de récolte sont des plages de mois, multiples, retour sur l'année possible.
```

### F-CS-04 — Gérer les associations symbiotiques

```yaml
F-CS-04:
  nom: Gérer les associations symbiotiques
  description: Créer, modifier, consulter et supprimer les associations symbiotiques entre cultures (l'une repousse les nuisibles de l'autre).
  domaine: Cultures & Semences
  processus: []
  entites:
    - entite: Association symbiotique
      roles: [création, lecture, écriture, suppression]
    - entite: Culture
      roles: [lecture]
  regles:
    - Une espèce peut apparaître dans plusieurs associations.
```

### F-CS-05 — Gérer le référentiel des fournisseurs

```yaml
F-CS-05:
  nom: Gérer le référentiel des fournisseurs
  description: Créer, modifier, consulter et supprimer les fournisseurs (graines, plants).
  domaine: Cultures & Semences
  processus: []
  entites:
    - entite: Fournisseur
      roles: [création, lecture, écriture, suppression]
```

### F-CS-06 — Importer des données de référence (IA)

```yaml
F-CS-06:
  nom: Importer des données de référence (IA)
  description: Coller une URL ou le texte d'une fiche fournisseur ; l'IA extrait les champs structurés (culture, variété, caractéristiques, associations, emplacements adaptés) ; l'utilisateur valide/corrige avant enregistrement.
  domaine: Cultures & Semences
  processus: []
  entites:
    - entite: Culture
      roles: [création, écriture]
    - entite: Variété
      roles: [création, écriture]
    - entite: Association symbiotique
      roles: [création, écriture]
    - entite: Emplacement adapté
      roles: [création, écriture]
  ia: oui
  regles:
    - L'utilisateur valide/corrige les champs extraits avant enregistrement.
```

### F-CS-07 — Gérer les lots de graines

```yaml
F-CS-07:
  nom: Gérer les lots de graines
  description: Créer, modifier, consulter et supprimer les lots de graines (variété, type de semence, origine, quantité initiale, unité) ; le stock restant et le taux de germination sont dérivés des semis.
  domaine: Cultures & Semences
  processus: [Achat (plants et graines) à réaliser, Production de graines]
  entites:
    - entite: Lot de graines
      roles: [création, lecture, écriture, suppression]
    - entite: Variété
      roles: [lecture]
    - entite: Fournisseur
      roles: [lecture]
  regles:
    - Un lot d'origine achat est créé à partir d'un Achat à réaliser (chaque achat crée un nouveau lot) ; le stock restant et le taux de germination sont dérivés des événements de semis.
```

### F-CS-08 — Créer un lot de graines à partir de la production interne

```yaml
F-CS-08:
  nom: Créer un lot de graines à partir de la production interne
  description: Créer un lot de graines à partir des graines récoltées sur un plant de production de graines (variété, quantité, date de récolte des graines).
  domaine: Cultures & Semences
  processus: [Production de graines]
  entites:
    - entite: Lot de graines
      roles: [création]
    - entite: Plant
      roles: [lecture]
    - entite: Journal des opérations
      roles: [écriture]
  regles:
    - L'origine du lot est « production interne », rattachée au plant de production et à la date de récolte des graines.
```

### F-CS-09 — Gérer les consommables de semis

```yaml
F-CS-09:
  nom: Gérer les consommables de semis
  description: Gérer le stock des consommables de semis (Easyplug, plateaux) avec seuil d'alerte ; le réapprovisionnement est signalé par un flag lorsque le stock passe sous le seuil.
  domaine: Cultures & Semences
  processus: []
  entites:
    - entite: Consommable de semis
      roles: [création, lecture, écriture, suppression]
  regles:
    - L'Easyplug est consommé au semis (compteur de stock) ; le plateau est réutilisable (libéré au repiquage) ; pour le type plateau, le stock est dérivé du nombre de plateaux disponibles.
```

### F-CS-10 — Consulter les stocks (graines, consommables)

```yaml
F-CS-10:
  nom: Consulter les stocks (graines, consommables)
  description: Consulter le stock des lots de graines (stock restant, taux de germination) et des consommables de semis (stock, seuil, réapprovisionnement).
  domaine: Cultures & Semences
  processus: []
  entites:
    - entite: Lot de graines
      roles: [lecture]
    - entite: Consommable de semis
      roles: [lecture]
```

## Résumé

| Id | Fonction | Processus | Entités (rôles) | Statut |
|---|---|---|---|---|
| F-CS-01 | Gérer le référentiel des cultures | — | Culture (C/L/E/S) | v1 |
| F-CS-02 | Gérer les emplacements adaptés par culture | — | Emplacement adapté (C/L/E/S), Culture (L) | v1 |
| F-CS-03 | Gérer le référentiel des variétés | — | Variété (C/L/E/S), Culture (L) | v1 |
| F-CS-04 | Gérer les associations symbiotiques | — | Association symbiotique (C/L/E/S), Culture (L) | v1 |
| F-CS-05 | Gérer le référentiel des fournisseurs | — | Fournisseur (C/L/E/S) | v1 |
| F-CS-06 | Importer des données de référence (IA) | — | Culture (C/E), Variété (C/E), Association symbiotique (C/E), Emplacement adapté (C/E) | v1 (ia: oui) |
| F-CS-07 | Gérer les lots de graines | Achat (plants et graines) à réaliser, Production de graines | Lot de graines (C/L/E/S), Variété (L), Fournisseur (L) | v1 |
| F-CS-08 | Créer un lot de graines à partir de la production interne | Production de graines | Lot de graines (C), Plant (L), Journal des opérations (E) | v1 |
| F-CS-09 | Gérer les consommables de semis | — | Consommable de semis (C/L/E/S) | v1 |
| F-CS-10 | Consulter les stocks (graines, consommables) | — | Lot de graines (L), Consommable de semis (L) | v1 |
