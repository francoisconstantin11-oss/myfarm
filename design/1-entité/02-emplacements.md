# Domaine 2 — Emplacements

Structure physique de la serre et occupation des emplacements.

## Entités

### Bac

```yaml
Bac:
  description: Bac de culture de 100 × 40 cm (3 bacs dans la serre, B1…B3). Découpé en zones dynamiques (créées / découpées librement par l'utilisateur) pour accueillir différentes variétés.
  champs:
    - nom: numero
      type: texte
      obligatoire: oui
      description: Numéro du bac (B1…B3).
  relations:
    - "1:N — Emplacement (via emplacement.bac)"
```

### Tour

```yaml
Tour:
  description: Structure verticale de culture composée de 9 godets (12 tours dans la serre, T1…T12) ; chaque tour se termine en base par un seau (S1…S12, un par tour).
  champs:
    - nom: numero
      type: texte
      obligatoire: oui
      description: Numéro de la tour (T1…T12).
  relations:
    - "1:N — Emplacement (via emplacement.tour)"
```

### Plateau de semis

```yaml
Plateau de semis:
  description: Support de semis de 24 alvéoles (6 × 4), chacune accueillant un Easyplug. 8 plateaux (P1…P8), extensibles ; réutilisable, libéré lorsque les plants sont transférés vers les emplacements de croissance.
  champs:
    - nom: numero
      type: texte
      obligatoire: oui
      description: Numéro du plateau (P1…P8), extensible ; numéro persistant en cas de remplacement.
    - nom: statut
      type: liste (Statut du plateau)
      obligatoire: oui
      derive: oui
      description: "Statut du plateau ; dérivé : occupé tant qu'une alvéole est occupée, disponible sinon."
  relations:
    - "1:N — Emplacement (via emplacement.plateau)"
    - "1:N — Placement du plateau (via placement.plateau)"
```

### Emplacement

```yaml
Emplacement:
  description: "Unité de position modélisée comme une entité unifiée avec un type (godet, seau, alvéole, zone de bac). Conteneur de 0 à N plants ; capacité maximale : godet = 1, autres illimitées."
  champs:
    - nom: type
      type: liste (Type d'emplacement)
      obligatoire: oui
      description: Type d'emplacement (godet, seau, alvéole ou zone de bac).
    - nom: tour
      type: référence (Tour)
      obligatoire: "oui (si type = godet ou seau)"
      description: Tour à laquelle l'emplacement appartient (godet ou seau).
    - nom: bac
      type: référence (Bac)
      obligatoire: "oui (si type = zone de bac)"
      description: Bac auquel l'emplacement appartient (zone de bac).
    - nom: plateau
      type: référence (Plateau de semis)
      obligatoire: "oui (si type = alvéole)"
      description: Plateau de semis auquel l'alvéole appartient.
    - nom: position
      type: entier
      obligatoire: "oui (si type = godet ou alvéole)"
      description: "Position dans le support ; godet : 1-9 ; alvéole : 1-24."
    - nom: nom
      type: texte
      obligatoire: "oui (si type = zone de bac)"
      description: Nom de la zone (découpage dynamique du bac).
    - nom: ordre
      type: entier
      obligatoire: "oui (si type = zone de bac)"
      description: Ordre de la zone dans le bac.
  relations:
    - "N:1 — Tour (via tour)"
    - "N:1 — Bac (via bac)"
    - "N:1 — Plateau de semis (via plateau)"
    - "1:N — Plant (via plant.emplacement)"
    - "1:N — Groupe de plants (via groupe.emplacement)"
    - "1:N — Mouvement (via mouvement.emplacement_origine / emplacement_destination)"
```

### Placement du plateau

```yaml
Placement du plateau:
  description: "Position physique d'un plateau de semis : lieu (serre / maison) et exposition (noir / lumière). Suggéré par l'application (éclairage de germination de la variété + stade de pousse) et validé par l'utilisateur."
  champs:
    - nom: plateau
      type: référence (Plateau de semis)
      obligatoire: oui
      description: Plateau concerné.
    - nom: date
      type: date
      obligatoire: oui
      description: Date du placement ; un plateau a un historique de placements, le plus récent étant le placement courant.
    - nom: lieu
      type: liste (Lieu)
      obligatoire: oui
      description: Lieu où se trouve le plateau (serre ou maison).
    - nom: exposition
      type: liste (Exposition)
      obligatoire: oui
      description: Exposition à la lumière du plateau (noir ou lumière).
    - nom: statut
      type: liste (Statut de placement)
      obligatoire: oui
      description: Statut du placement (suggéré par l'application, validé par l'utilisateur).
  relations:
    - "N:1 — Plateau de semis (via plateau)"
```

## Listes contrôlées

### Type d'emplacement

- Valeurs : `godet`, `seau`, `alvéole`, `zone de bac`

### Statut du plateau

- Valeurs : `occupé`, `disponible`
- Dérivé : occupé tant qu'une alvéole est occupée, disponible sinon.

### Lieu

- Valeurs : `serre`, `maison`

### Exposition

- Valeurs : `noir`, `lumière`
- Dépend de la variété et du stade de pousse (germination, premières feuilles).

### Statut de placement

- Valeurs : `suggéré`, `validé`
- Suggéré par l'application (éclairage de germination de la variété + stade de pousse), validé par l'utilisateur.

## Résumé

| Entité | Nature | Relations principales |
|---|---|---|
| Bac | physique | 1:N Emplacement |
| Tour | physique | 1:N Emplacement |
| Plateau de semis | physique | 1:N Emplacement ; 1:N Placement du plateau |
| Emplacement | physique | N:1 Tour, Bac, Plateau de semis ; 1:N Plant, Groupe de plants, Mouvement |
| Placement du plateau | physique | N:1 Plateau de semis |
