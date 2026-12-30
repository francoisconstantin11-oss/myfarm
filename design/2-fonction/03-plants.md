# Domaine 3 — Plants

Cycle de vie d'un plant, de sa création (semis ou achat) à son arrachage.

## Fonctions

### F-PL-01 — Enregistrer un semis en plateau

```yaml
F-PL-01:
  nom: Enregistrer un semis en plateau
  description: Saisir un semis en plateau (variété, lot, plateau, alvéoles/plugs, nombre de graines par plug) ; crée un plant par plug à l'état semé, consomme les graines et les Easyplug.
  domaine: Plants
  processus: [Semis]
  entites:
    - entite: Plant
      roles: [création]
    - entite: Lot de graines
      roles: [écriture]
    - entite: Consommable de semis
      roles: [écriture]
    - entite: Emplacement
      roles: [écriture]
    - entite: Plateau de semis
      roles: [lecture]
    - entite: Placement du plateau
      roles: [création]
    - entite: Variété
      roles: [lecture]
    - entite: Journal des opérations
      roles: [écriture]
  regles:
    - Un plant est créé par plug, à l'état semé (suivi individuel).
    - Le plateau n'est pas consommé (libéré au repiquage).
    - Le placement initial du plateau est suggéré par l'application (éclairage de germination) et validé par l'utilisateur.
    - Définir la date cible de germination.
```

### F-PL-02 — Enregistrer un semis direct

```yaml
F-PL-02:
  nom: Enregistrer un semis direct
  description: Saisir un semis direct en zone de bac ou en seau (variété, lot, emplacement, nombre de graines approximatif) ; crée un groupe de plants à l'état semé.
  domaine: Plants
  processus: [Semis]
  entites:
    - entite: Groupe de plants
      roles: [création]
    - entite: Lot de graines
      roles: [écriture]
    - entite: Emplacement
      roles: [écriture]
    - entite: Variété
      roles: [lecture]
    - entite: Journal des opérations
      roles: [écriture]
  regles:
    - Le groupe de plants est créé à l'état semé (suivi par groupe, pas individuel).
    - Consommer les graines du lot (quantité approximative).
    - Définir la date cible de germination.
```

### F-PL-03 — Enregistrer la germination

```yaml
F-PL-03:
  nom: Enregistrer la germination
  description: Enregistrer la levée (date de germination) d'un plant ou d'un groupe de plants ; mettre à jour l'état (semé → germé) ; calculer le taux de germination du lot.
  domaine: Plants
  processus: [Germination]
  entites:
    - entite: Plant
      roles: [écriture]
    - entite: Groupe de plants
      roles: [écriture]
    - entite: Lot de graines
      roles: [écriture]
    - entite: Journal des opérations
      roles: [écriture]
  regles:
    - Le plant reste à l'état germé sur le plateau jusqu'à la présence de 4 feuilles.
    - Pour un semis direct, le groupe passe à germé puis en croissance (immédiatement, pas de repiquage).
    - "Taux de germination du lot : levées / semées (indicatif pour un semis direct)."
```

### F-PL-04 — Scinder un plant (germination multiple)

```yaml
F-PL-04:
  nom: Scinder un plant (germination multiple)
  description: En cas de germination multiple dans un même plug, scinder le plant en plusieurs plants et repiquer les plants supplémentaires vers d'autres plugs.
  domaine: Plants
  processus: [Germination]
  entites:
    - entite: Plant
      roles: [création, écriture]
    - entite: Emplacement
      roles: [écriture]
    - entite: Journal des opérations
      roles: [écriture]
  regles:
    - Chaque plant scindé est rattaché à un plug/alvéole.
```

### F-PL-05 — Enregistrer un repiquage

```yaml
F-PL-05:
  nom: Enregistrer un repiquage
  description: Transférer un plant du plateau vers l'emplacement cible (planifié si disponible, sinon un emplacement disponible) ; enregistrer le mouvement, libérer l'alvéole, occuper l'emplacement cible, mettre à jour l'état (germé → en croissance).
  domaine: Plants
  processus: [Repiquage]
  entites:
    - entite: Plant
      roles: [écriture]
    - entite: Mouvement
      roles: [création]
    - entite: Emplacement
      roles: [écriture]
    - entite: Plateau de semis
      roles: [écriture]
    - entite: Journal des opérations
      roles: [écriture]
  regles:
    - L'emplacement cible est planifié (déterminé lors de la planification).
    - S'il est indisponible, choisir un emplacement disponible.
    - Lorsque tous les plants d'un plateau sont transférés, libérer le plateau (disponible pour réutilisation).
```

### F-PL-06 — Mettre à jour l'état d'un plant / groupe

```yaml
F-PL-06:
  nom: Mettre à jour l'état d'un plant / groupe
  description: Mettre à jour l'état d'un plant ou d'un groupe de plants (transition manuelle, ex. en croissance → récoltable).
  domaine: Plants
  processus: [Croissance]
  entites:
    - entite: Plant
      roles: [écriture]
    - entite: Groupe de plants
      roles: [écriture]
    - entite: Journal des opérations
      roles: [écriture]
  regles:
    - Le passage à l'état récoltable est manuel (décision de l'utilisateur).
    - L'historique des transitions datées est conservé.
```

### F-PL-07 — Sélectionner un plant pour la production de graines

```yaml
F-PL-07:
  nom: Sélectionner un plant pour la production de graines
  description: Sélectionner un plant (en croissance ou récoltable) pour la production de graines ; le plant passe à l'état en production de graines et prolonge l'occupation de son emplacement.
  domaine: Plants
  processus: [Production de graines]
  entites:
    - entite: Plant
      roles: [écriture]
    - entite: Journal des opérations
      roles: [écriture]
  regles:
    - Modélisé par un flag sur le plant (production_graines).
```

### F-PL-08 — Enregistrer l'arrachage

```yaml
F-PL-08:
  nom: Enregistrer l'arrachage
  description: Retirer un plant (ou un groupe de plants) de son emplacement après la dernière récolte ; libérer l'emplacement, mettre à jour l'état (arraché).
  domaine: Plants
  processus: [Arrachage]
  entites:
    - entite: Plant
      roles: [écriture]
    - entite: Groupe de plants
      roles: [écriture]
    - entite: Emplacement
      roles: [écriture]
    - entite: Journal des opérations
      roles: [écriture]
  regles:
    - L'arrachage clôt le cycle du plant (fin de vie).
```

### F-PL-09 — Enregistrer l'achat de plants (création des plants)

```yaml
F-PL-09:
  nom: Enregistrer l'achat de plants (création des plants)
  description: Enregistrer l'achat de plants déjà développés (fournisseur, référence, variété, date, quantité) ; créer les plants à l'état en croissance, choisir l'emplacement de chaque plant, occuper les emplacements.
  domaine: Plants
  processus: [Achat de plants]
  entites:
    - entite: Plant
      roles: [création]
    - entite: Emplacement
      roles: [écriture]
    - entite: Fournisseur
      roles: [lecture]
    - entite: Journal des opérations
      roles: [écriture]
  regles:
    - Un plant acheté démarre directement à l'état en croissance (sans passer par semé ni germé).
```

### F-PL-10 — Consulter les plants et groupes

```yaml
F-PL-10:
  nom: Consulter les plants et groupes
  description: Consulter la liste des plants et groupes de plants (état, emplacement, historique).
  domaine: Plants
  processus: []
  entites:
    - entite: Plant
      roles: [lecture]
    - entite: Groupe de plants
      roles: [lecture]
    - entite: Emplacement
      roles: [lecture]
    - entite: Mouvement
      roles: [lecture]
```

### F-PL-11 — Déplacer un plant d'un plateau à un autre

```yaml
F-PL-11:
  nom: Déplacer un plant d'un plateau à un autre
  description: Déplacer un plant (avec son Easyplug) d'une alvéole de plateau de semis vers une autre alvéole disponible (sur le même plateau ou un autre plateau) ; enregistrer le mouvement, mettre à jour les emplacements et libérer le plateau d'origine s'il devient vide.
  domaine: Plants
  processus: [Semis]
  entites:
    - entite: Plant
      roles: [écriture]
    - entite: Mouvement
      roles: [création]
    - entite: Emplacement
      roles: [écriture]
    - entite: Plateau de semis
      roles: [lecture, écriture]
    - entite: Journal des opérations
      roles: [écriture]
  regles:
    - Le plant doit être situé dans une alvéole d'un plateau de semis (état semé ou germé).
    - L'emplacement de destination doit être une autre alvéole disponible (sur le même plateau ou un autre plateau de semis).
    - L'état du plant n'est pas modifié par le déplacement (contrairement au repiquage).
    - Aucun nouvel Easyplug n'est consommé (le plug est déplacé avec le plant).
    - Si le plateau d'origine n'a plus aucune alvéole occupée, il est libéré (statut disponible).
```

## Résumé

| Id | Fonction | Processus | Entités (rôles) | Statut |
|---|---|---|---|---|
| F-PL-01 | Enregistrer un semis en plateau | Semis | Plant (C), Lot de graines (E), Consommable de semis (E), Emplacement (E), Plateau de semis (L), Placement du plateau (C), Variété (L), Journal des opérations (E) | v1 |
| F-PL-02 | Enregistrer un semis direct | Semis | Groupe de plants (C), Lot de graines (E), Emplacement (E), Variété (L), Journal des opérations (E) | v1 |
| F-PL-03 | Enregistrer la germination | Germination | Plant (E), Groupe de plants (E), Lot de graines (E), Journal des opérations (E) | v1 |
| F-PL-04 | Scinder un plant (germination multiple) | Germination | Plant (C/E), Emplacement (E), Journal des opérations (E) | v1 |
| F-PL-05 | Enregistrer un repiquage | Repiquage | Plant (E), Mouvement (C), Emplacement (E), Plateau de semis (E), Journal des opérations (E) | v1 |
| F-PL-06 | Mettre à jour l'état d'un plant / groupe | Croissance | Plant (E), Groupe de plants (E), Journal des opérations (E) | v1 |
| F-PL-07 | Sélectionner un plant pour la production de graines | Production de graines | Plant (E), Journal des opérations (E) | v1 |
| F-PL-08 | Enregistrer l'arrachage | Arrachage | Plant (E), Groupe de plants (E), Emplacement (E), Journal des opérations (E) | v1 |
| F-PL-09 | Enregistrer l'achat de plants (création des plants) | Achat de plants | Plant (C), Emplacement (E), Fournisseur (L), Journal des opérations (E) | v1 |
| F-PL-10 | Consulter les plants et groupes | — | Plant (L), Groupe de plants (L), Emplacement (L), Mouvement (L) | v1 |
| F-PL-11 | Déplacer un plant d'un plateau à un autre | Semis | Plant (E), Mouvement (C), Emplacement (E), Plateau de semis (L/E), Journal des opérations (E) | v1 |
