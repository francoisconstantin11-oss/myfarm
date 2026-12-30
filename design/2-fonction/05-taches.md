# Domaine 5 — Tâches

Actions à réaliser sur les plants et sur le système, avec rappels.

## Fonctions

### F-TA-01 — Gérer les types de tâches

```yaml
F-TA-01:
  nom: Gérer les types de tâches
  description: Créer, modifier, consulter et supprimer les types de tâches (liste contrôlée éditable).
  domaine: Tâches
  processus: []
  entites:
    - entite: Type de tâche
      roles: [création, lecture, écriture, suppression]
```

### F-TA-02 — Planifier une tâche

```yaml
F-TA-02:
  nom: Planifier une tâche
  description: "Planifier une tâche (type, cible : plant / groupe / système, date prévue) ; les tâches récurrentes portent une fréquence libre."
  domaine: Tâches
  processus: [Maintenance du système]
  entites:
    - entite: Tâche
      roles: [création]
    - entite: Type de tâche
      roles: [lecture]
    - entite: Plant
      roles: [lecture]
    - entite: Groupe de plants
      roles: [lecture]
  regles:
    - La fréquence est libre par tâche (ex. régulièrement, toutes les 2 semaines, saisonnière).
```

### F-TA-03 — Réaliser / annuler une tâche

```yaml
F-TA-03:
  nom: Réaliser / annuler une tâche
  description: Marquer une tâche comme faite (avec date de réalisation et observations) ou annulée.
  domaine: Tâches
  processus: [Maintenance du système]
  entites:
    - entite: Tâche
      roles: [écriture]
    - entite: Journal des opérations
      roles: [écriture]
```

### F-TA-04 — Consulter les rappels (du jour / en retard)

```yaml
F-TA-04:
  nom: Consulter les rappels (du jour / en retard)
  description: Consulter la vue des rappels (tâches du jour / en retard), dérivée de l'échéance des tâches.
  domaine: Tâches
  processus: [Maintenance du système]
  entites:
    - entite: Rappel
      roles: [lecture]
    - entite: Tâche
      roles: [lecture]
  regles:
    - In-app uniquement (pas de notification externe).
```

### F-TA-05 — Enregistrer une distribution d'alimentation

```yaml
F-TA-05:
  nom: Enregistrer une distribution d'alimentation
  description: Enregistrer une distribution de granulés d'alimentation (date, quantité chargée, quantité distribuée effective, valeur paramétrée en vigueur).
  domaine: Tâches
  processus: [Maintenance du système]
  entites:
    - entite: Distribution d'alimentation
      roles: [création]
    - entite: Réglage
      roles: [lecture]
    - entite: Journal des opérations
      roles: [écriture]
```

### F-TA-06 — Enregistrer un réglage du distributeur

```yaml
F-TA-06:
  nom: Enregistrer un réglage du distributeur
  description: Enregistrer un nouveau réglage du distributeur automatique (date, valeur paramétrée) ; historique des réglages.
  domaine: Tâches
  processus: [Maintenance du système]
  entites:
    - entite: Réglage
      roles: [création]
    - entite: Journal des opérations
      roles: [écriture]
```

### F-TA-07 — Enregistrer un apport de sels minéraux

```yaml
F-TA-07:
  nom: Enregistrer un apport de sels minéraux
  description: Enregistrer un apport de sels minéraux (K, Mg, Fe) au bassin (date, quantité réelle versée par sel).
  domaine: Tâches
  processus: [Maintenance du système]
  entites:
    - entite: Apport de sels minéraux
      roles: [création]
    - entite: Journal des opérations
      roles: [écriture]
  regles:
    - La liste des sels est fixe (K, Mg, Fe) ; les quantités sont ajustables à chaque apport ; fréquence saisonnière (2 sem. mars–oct., 4 sem. oct.–mars).
```

### F-TA-08 — Enregistrer une mesure d'eau

```yaml
F-TA-08:
  nom: Enregistrer une mesure d'eau
  description: "Enregistrer une mesure d'un paramètre d'eau du bassin (date, paramètre : NO3 / pH / température / KH / NO2, valeur, type de test)."
  domaine: Tâches
  processus: [Maintenance du système]
  entites:
    - entite: Mesure d'eau
      roles: [création]
    - entite: Journal des opérations
      roles: [écriture]
  regles:
    - Un enregistrement par paramètre ; les fréquences de mesure peuvent différer par paramètre.
```

### F-TA-09 — Consulter les mesures d'eau et l'alimentation

```yaml
F-TA-09:
  nom: Consulter les mesures d'eau et l'alimentation
  description: Consulter les mesures d'eau, les distributions d'alimentation et les réglages du distributeur.
  domaine: Tâches
  processus: []
  entites:
    - entite: Mesure d'eau
      roles: [lecture]
    - entite: Distribution d'alimentation
      roles: [lecture]
    - entite: Réglage
      roles: [lecture]
    - entite: Apport de sels minéraux
      roles: [lecture]
```

### F-TA-10 — Gérer les valeurs cibles des paramètres d'eau

```yaml
F-TA-10:
  nom: Gérer les valeurs cibles des paramètres d'eau
  description: "Gérer les valeurs cibles des paramètres d'eau du bassin (NO3, pH, température, KH, NO2) : référentiel éditable des cibles, et comparaison de chaque mesure à sa cible (signal d'alerte hors-plage)."
  domaine: Tâches
  processus: [Maintenance du système]
  entites:
    - entite: Valeur cible de paramètre d'eau
      roles: [création, lecture, écriture, suppression]
    - entite: Mesure d'eau
      roles: [lecture]
  regles:
    - "Cibles par défaut (calendrier d'entretien) : NO3 25–100 mg/L, pH 6,5–7, température < 30 °C, KH > 60 mg/L, NO2 = 0 mg/L ; éditables."
```

## Résumé

| Id | Fonction | Processus | Entités (rôles) | Statut |
|---|---|---|---|---|
| F-TA-01 | Gérer les types de tâches | — | Type de tâche (C/L/E/S) | v1 |
| F-TA-02 | Planifier une tâche | Maintenance du système | Tâche (C), Type de tâche (L), Plant (L), Groupe de plants (L) | v1 |
| F-TA-03 | Réaliser / annuler une tâche | Maintenance du système | Tâche (E), Journal des opérations (E) | v1 |
| F-TA-04 | Consulter les rappels (du jour / en retard) | Maintenance du système | Rappel (L), Tâche (L) | v1 |
| F-TA-05 | Enregistrer une distribution d'alimentation | Maintenance du système | Distribution d'alimentation (C), Réglage (L), Journal des opérations (E) | v1 |
| F-TA-06 | Enregistrer un réglage du distributeur | Maintenance du système | Réglage (C), Journal des opérations (E) | v1 |
| F-TA-07 | Enregistrer un apport de sels minéraux | Maintenance du système | Apport de sels minéraux (C), Journal des opérations (E) | v1 |
| F-TA-08 | Enregistrer une mesure d'eau | Maintenance du système | Mesure d'eau (C), Journal des opérations (E) | v1 |
| F-TA-09 | Consulter les mesures d'eau et l'alimentation | — | Mesure d'eau (L), Distribution d'alimentation (L), Réglage (L), Apport de sels minéraux (L) | v1 |
| F-TA-10 | Gérer les valeurs cibles des paramètres d'eau | Maintenance du système | Valeur cible de paramètre d'eau (C/L/E/S), Mesure d'eau (L) | v1 |
