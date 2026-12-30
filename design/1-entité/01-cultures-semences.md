# Domaine 1 — Cultures & Semences

Référentiel des plantes cultivées et gestion du stock des consommables de semis (graines, Easyplug, plateaux).

## Entités

### Culture

```yaml
Culture:
  description: Type de plante cultivée (ex. laitue, basilic, tomate). Définit les emplacements adaptés et l'unité de récolte ; toutes les variétés d'une culture partagent les mêmes supports.
  champs:
    - nom: nom
      type: texte
      obligatoire: oui
      description: Nom de la culture (ex. « Laitue »).
    - nom: unite_recolte
      type: liste (Unité de récolte)
      obligatoire: oui
      description: Unité de récolte (g / kg / pièce), éditable par culture.
  relations:
    - "1:N — Variété (via variete.culture)"
    - "1:N — Emplacement adapté (via emplacement_adapte.culture)"
    - "1:N — Association symbiotique (via association_symbiotique.culture_a)"
    - "1:N — Association symbiotique (via association_symbiotique.culture_b)"
```

### Variété

```yaml
Variété:
  description: Sous-type d'une culture (ex. « Batavia » pour la laitue). Porte les caractéristiques agronomiques de la variété (périodes de semis et de récolte, température et éclairage de germination, durée de germination).
  champs:
    - nom: nom
      type: texte
      obligatoire: oui
      description: Nom de la variété (ex. « Batavia »).
    - nom: culture
      type: référence (Culture)
      obligatoire: oui
      description: Culture dont la variété est un sous-type.
    - nom: periode_semis
      type: liste de structures (Plage de mois)
      obligatoire: non
      description: Période(s) de semis, retour sur l'année possible (ex. oct.–mars).
    - nom: periode_recolte
      type: liste de structures (Plage de mois)
      obligatoire: non
      description: Période(s) de récolte, retour sur l'année possible (ex. oct.–mars).
    - nom: temperature_germination_min
      type: decimal
      obligatoire: non
      description: Température minimale favorisant la germination (°C).
    - nom: temperature_germination_max
      type: decimal
      obligatoire: non
      description: Température maximale favorisant la germination (°C).
    - nom: eclairage_germination
      type: booléen
      obligatoire: non
      description: Éclairage recommandé pour la germination (oui/non).
    - nom: duree_germination_min
      type: entier
      obligatoire: non
      description: Durée minimale de germination (jours).
    - nom: duree_germination_max
      type: entier
      obligatoire: non
      description: Durée maximale de germination (jours).
  relations:
    - "N:1 — Culture (via culture)"
    - "1:N — Gaspillage (via gaspillage.variete)"
```

### Lot de graines

```yaml
Lot de graines:
  description: Stock de graines d'une variété, suivi en quantité initiale et stock restant. Créé à l'achat (un lot par achat) ou à partir de la production interne (graines récoltées sur un plant de production).
  champs:
    - nom: variete
      type: référence (Variété)
      obligatoire: oui
      description: Variété du lot.
    - nom: type_semence
      type: liste (Type de semence)
      obligatoire: oui
      description: "Type de semence : fertile (savable, fidèle au type) ou hybride F1 (non savable)."
    - nom: origine
      type: liste (Origine du lot)
      obligatoire: oui
      description: Origine du lot (achat ou production interne).
    - nom: fournisseur
      type: référence (Fournisseur)
      obligatoire: "oui (si origine = achat)"
      description: Fournisseur du lot de graines acheté.
    - nom: reference_fournisseur
      type: texte
      obligatoire: non
      description: Référence fournisseur du produit.
    - nom: date_achat
      type: date
      obligatoire: "oui (si origine = achat)"
      description: Date d'achat du lot de graines.
    - nom: plant_production
      type: référence (Plant)
      obligatoire: "oui (si origine = production interne)"
      description: Plant de production de graines d'origine.
    - nom: date_recolte_graines
      type: date
      obligatoire: "oui (si origine = production interne)"
      description: Date de récolte des graines sur le plant de production.
    - nom: quantite_initiale
      type: decimal
      obligatoire: oui
      description: Quantité initiale du lot.
    - nom: unite
      type: liste (Unité de quantité de graines)
      obligatoire: oui
      description: Unité de la quantité (graines ou grammes).
    - nom: stock_restant
      type: decimal
      obligatoire: oui
      derive: oui
      description: "Quantité restante ; dérivé : quantité initiale − graines semées."
    - nom: taux_germination
      type: decimal
      obligatoire: non
      derive: oui
      description: "Taux de germination (%) ; dérivé : levées / semées."
  relations:
    - "N:1 — Variété (via variete)"
    - "N:1 — Fournisseur (via fournisseur)"
    - "N:1 — Plant (via plant_production)"
```

### Consommable de semis

```yaml
Consommable de semis:
  description: Élément utilisé pour les semis, suivi en stock avec seuil d'alerte (Easyplug consommé au semis, ou plateau de semis réutilisable libéré au repiquage).
  champs:
    - nom: type
      type: liste (Type de consommable)
      obligatoire: oui
      description: Type de consommable (easyplug ou plateau).
    - nom: stock
      type: entier
      obligatoire: oui
      description: Stock disponible ; pour le type plateau, dérivé du nombre de plateaux disponibles (domaine Emplacements).
    - nom: seuil_alerte
      type: entier
      obligatoire: oui
      description: Seuil sous lequel le réapprovisionnement est signalé.
    - nom: reapprovisionnement
      type: booléen
      obligatoire: oui
      derive: oui
      description: Flag de réapprovisionnement ; vrai si stock < seuil d'alerte.
  relations: []
```

### Fournisseur

```yaml
Fournisseur:
  description: Référentiel des fournisseurs (graines, plants). Utilisé par les lots de graines d'origine achat et les plants achetés.
  champs:
    - nom: nom
      type: texte
      obligatoire: oui
      description: Nom du fournisseur (graines, plants).
  relations:
    - "1:N — Lot de graines (via lot_graines.fournisseur)"
    - "1:N — Plant (via plant.fournisseur)"
    - "1:N — Achat à réaliser (via achat.fournisseur)"
```

### Emplacement adapté

```yaml
Emplacement adapté:
  description: Type d'emplacement convenant à une culture donnée, avec un ordre de préférence ; la compatibilité est définie par culture (toutes les variétés partagent les mêmes supports).
  champs:
    - nom: culture
      type: référence (Culture)
      obligatoire: oui
      description: Culture concernée.
    - nom: type_emplacement
      type: liste (Type d'emplacement adapté)
      obligatoire: oui
      description: Type d'emplacement adapté (godet, seau ou zone de bac).
    - nom: preference
      type: entier
      obligatoire: oui
      description: Ordre de préférence (1 = plus adapté).
  relations:
    - "N:1 — Culture (via culture)"
```

### Association symbiotique

```yaml
Association symbiotique:
  description: Association de deux cultures où l'une repousse les nuisibles de l'autre ; utilisée pour regrouper les plants dans les emplacements.
  champs:
    - nom: culture_a
      type: référence (Culture)
      obligatoire: oui
      description: Première culture de l'association.
    - nom: culture_b
      type: référence (Culture)
      obligatoire: oui
      description: Seconde culture de l'association.
    - nom: benefice
      type: texte
      obligatoire: non
      description: Bénéfice / effet de l'association (ex. « repousse les pucerons »).
  relations:
    - "N:1 — Culture (via culture_a)"
    - "N:1 — Culture (via culture_b)"
```

## Listes contrôlées

### Unité de récolte

- Valeurs : `g`, `kg`, `pièce`
- Éditable par culture (portée par l'entité Culture).

### Origine du lot

- Valeurs : `achat`, `production interne`

### Type de semence

- Valeurs : `fertile`, `hybride F1`
- Fertile : savable, fidèle au type. Hybride F1 : non savable.

### Unité de quantité de graines

- Valeurs : `graines`, `grammes`

### Type de consommable

- Valeurs : `easyplug`, `plateau`

### Type d'emplacement adapté

- Valeurs : `godet`, `seau`, `zone de bac`
- Pas d'alvéole : l'alvéole est un support de semis, pas de croissance.
- Mapping depuis le référentiel 05 (associations cultures↔emplacements) : `T` (Tour) → `godet`, `B` (Bac) → `zone de bac`, `S` (Seau) → `seau`.

## Résumé

| Entité | Nature | Relations principales |
|---|---|---|
| Culture | physique | 1:N Variété, Emplacement adapté, Association symbiotique (culture_a / culture_b) |
| Variété | physique | N:1 Culture ; 1:N Gaspillage |
| Lot de graines | physique | N:1 Variété, Fournisseur, Plant |
| Consommable de semis | physique | — |
| Fournisseur | physique | 1:N Lot de graines, Plant, Achat à réaliser |
| Emplacement adapté | physique | N:1 Culture |
| Association symbiotique | physique | N:1 Culture (culture_a / culture_b) |
