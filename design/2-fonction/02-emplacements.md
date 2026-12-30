# Domaine 2 — Emplacements

Structure physique de la serre et occupation des emplacements.

## Fonctions

### F-EM-01 — Gérer la structure physique (bacs, tours, plateaux)

```yaml
F-EM-01:
  nom: Gérer la structure physique (bacs, tours, plateaux)
  description: Créer, modifier, consulter et supprimer les bacs (B1…B3), les tours (T1…T12) et les plateaux de semis (P1…P8, extensibles, numéro persistant).
  domaine: Emplacements
  processus: []
  entites:
    - entite: Bac
      roles: [création, lecture, écriture, suppression]
    - entite: Tour
      roles: [création, lecture, écriture, suppression]
    - entite: Plateau de semis
      roles: [création, lecture, écriture, suppression]
  regles:
    - Le numéro du plateau est persistant en cas de remplacement (le nouveau plateau reprend le même numéro).
```

### F-EM-02 — Gérer les emplacements (godets, seaux, alvéoles, zones)

```yaml
F-EM-02:
  nom: Gérer les emplacements (godets, seaux, alvéoles, zones)
  description: Gérer les emplacements (godet, seau, alvéole, zone de bac) ; découpage dynamique des bacs en zones (nom + ordre).
  domaine: Emplacements
  processus: []
  entites:
    - entite: Emplacement
      roles: [création, lecture, écriture, suppression]
    - entite: Bac
      roles: [lecture]
    - entite: Tour
      roles: [lecture]
    - entite: Plateau de semis
      roles: [lecture]
  regles:
    - "Capacité maximale : godet = 1, autres illimitées ; la zone de bac est définie par un nom et un ordre (pas de géométrie)."
```

### F-EM-03 — Gérer le placement des plateaux

```yaml
F-EM-03:
  nom: Gérer le placement des plateaux
  description: "Enregistrer le placement d'un plateau de semis (lieu : serre / maison, exposition : noir / lumière) ; suggéré par l'application (éclairage de germination de la variété + stade de pousse), validé par l'utilisateur."
  domaine: Emplacements
  processus: [Semis, Germination]
  entites:
    - entite: Placement du plateau
      roles: [création, écriture]
    - entite: Plateau de semis
      roles: [lecture]
    - entite: Variété
      roles: [lecture]
  regles:
    - Un plateau a un historique de placements ; le plus récent est le placement courant.
```

### F-EM-04 — Consulter l'occupation des emplacements

```yaml
F-EM-04:
  nom: Consulter l'occupation des emplacements
  description: Consulter l'occupation de chaque emplacement (plants et groupes de plants présents).
  domaine: Emplacements
  processus: []
  entites:
    - entite: Emplacement
      roles: [lecture]
    - entite: Plant
      roles: [lecture]
    - entite: Groupe de plants
      roles: [lecture]
    - entite: Placement du plateau
      roles: [lecture]
```

## Résumé

| Id | Fonction | Processus | Entités (rôles) | Statut |
|---|---|---|---|---|
| F-EM-01 | Gérer la structure physique (bacs, tours, plateaux) | — | Bac (C/L/E/S), Tour (C/L/E/S), Plateau de semis (C/L/E/S) | v1 |
| F-EM-02 | Gérer les emplacements (godets, seaux, alvéoles, zones) | — | Emplacement (C/L/E/S), Bac (L), Tour (L), Plateau de semis (L) | v1 |
| F-EM-03 | Gérer le placement des plateaux | Semis, Germination | Placement du plateau (C/E), Plateau de semis (L), Variété (L) | v1 |
| F-EM-04 | Consulter l'occupation des emplacements | — | Emplacement (L), Plant (L), Groupe de plants (L), Placement du plateau (L) | v1 |
