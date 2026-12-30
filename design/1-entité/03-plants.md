# Domaine 3 — Plants

Cycle de vie d'un plant, de sa création (semis ou achat) à son arrachage.

## Entités

### Plant

```yaml
Plant:
  description: "Individu végétal suivi de sa création (semis en plateau ou achat) à son arrachage ; un plant par plug au semis, scindé en cas de germination multiple ; un plant acheté démarre à l'état *en croissance*."
  champs:
    - nom: variete
      type: référence (Variété)
      obligatoire: oui
      description: Variété du plant.
    - nom: origine
      type: liste (Origine du plant)
      obligatoire: oui
      description: Mode d'acquisition du plant (semis ou achat).
    - nom: lot_graines
      type: référence (Lot de graines)
      obligatoire: "oui (si origine = semis)"
      description: Lot de graines d'où proviennent les graines semées.
    - nom: date_semis
      type: date
      obligatoire: "oui (si origine = semis)"
      description: Date du semis.
    - nom: nombre_graines
      type: entier
      obligatoire: "oui (si origine = semis)"
      description: "Nombre de graines semées dans le plug (1 à plusieurs) ; alimente le stock restant et le taux de germination du lot."
    - nom: fournisseur
      type: référence (Fournisseur)
      obligatoire: "oui (si origine = achat)"
      description: Fournisseur du plant acheté.
    - nom: reference_fournisseur
      type: texte
      obligatoire: non
      description: Référence fournisseur du plant acheté.
    - nom: date_achat
      type: date
      obligatoire: "oui (si origine = achat)"
      description: Date d'achat du plant.
    - nom: emplacement
      type: référence (Emplacement)
      obligatoire: oui
      description: Emplacement courant du plant.
    - nom: etat
      type: liste (État du plant)
      obligatoire: oui
      description: État courant du plant dans son cycle de vie.
    - nom: historique_etat
      type: liste de structures (Historique d'état)
      obligatoire: oui
      description: Historique des états du plant (séquence des transitions datées).
    - nom: production_graines
      type: booléen
      obligatoire: oui
      description: "Flag plant de production de graines (défaut : non)."
    - nom: date_cible_germination
      type: date
      obligatoire: non
      description: Date cible de germination (planification).
    - nom: date_cible_recolte
      type: date
      obligatoire: non
      description: Date cible de récolte (planification).
    - nom: date_arrachage
      type: date
      obligatoire: "oui (si état = arraché)"
      description: Date de l'arrachage (fin de cycle).
  relations:
    - "N:1 — Variété (via variete)"
    - "N:1 — Lot de graines (via lot_graines)"
    - "N:1 — Fournisseur (via fournisseur)"
    - "N:1 — Emplacement (via emplacement)"
    - "1:N — Mouvement (via mouvement.plant)"
    - "1:N — Récolte (via recolte.plant)"
    - "1:N — Tâche (via tache.cible_plant)"
```

### Origine du plant

```yaml
Origine du plant:
  statut: structure
  description: Mode d'acquisition du plant, discriminé par Plant.origine ; champs matérialisés à plat sur Plant.
  champs:
    - nom: origine
      type: liste (Origine du plant)
      obligatoire: oui
      description: Mode d'acquisition du plant (semis ou achat).
    - nom: lot_graines
      type: référence (Lot de graines)
      obligatoire: "oui (si origine = semis)"
      description: Lot de graines d'où proviennent les graines semées.
    - nom: fournisseur
      type: référence (Fournisseur)
      obligatoire: "oui (si origine = achat)"
      description: Fournisseur du plant acheté.
    - nom: reference_fournisseur
      type: texte
      obligatoire: non
      description: Référence fournisseur du plant acheté.
    - nom: date_achat
      type: date
      obligatoire: "oui (si origine = achat)"
      description: Date d'achat du plant.
  relations: []
```

### Historique d'état

```yaml
Historique d'état:
  statut: structure
  description: Transition d'état du plant (ou du groupe de plants) avec sa date ; séquence des états parcourus au cours du cycle.
  champs:
    - nom: etat
      type: liste (État du plant)
      obligatoire: oui
      description: État atteint lors de la transition.
    - nom: date
      type: date
      obligatoire: oui
      description: Date de la transition vers cet état.
  relations: []
```

### Groupe de plants

```yaml
Groupe de plants:
  description: Ensemble de plants issus d'un semis direct en zone de bac ou en seau, suivi par groupe ; arraché en bloc en fin de cycle ; un emplacement peut accueillir plusieurs groupes successifs (historique conservé).
  champs:
    - nom: variete
      type: référence (Variété)
      obligatoire: oui
      description: Variété du groupe.
    - nom: emplacement
      type: référence (Emplacement)
      obligatoire: oui
      description: Zone de bac ou seau (semis direct).
    - nom: lot_graines
      type: référence (Lot de graines)
      obligatoire: oui
      description: Lot de graines d'où proviennent les graines semées.
    - nom: nombre_graines
      type: entier
      obligatoire: oui
      description: Nombre de graines approximatif.
    - nom: date_semis
      type: date
      obligatoire: oui
      description: Date du semis.
    - nom: etat
      type: liste (État du plant)
      obligatoire: oui
      description: "État courant du groupe ; pas de repiquage : *germé* → *en croissance* directement."
    - nom: historique_etat
      type: liste de structures (Historique d'état)
      obligatoire: oui
      description: Historique des états du groupe (séquence des transitions datées).
    - nom: date_cible_germination
      type: date
      obligatoire: non
      description: Date cible de germination (planification).
    - nom: date_cible_recolte
      type: date
      obligatoire: non
      description: Date cible de récolte (planification).
    - nom: date_arrachage
      type: date
      obligatoire: "oui (si état = arraché)"
      description: Date de l'arrachage (fin de cycle).
  relations:
    - "N:1 — Variété (via variete)"
    - "N:1 — Emplacement (via emplacement)"
    - "N:1 — Lot de graines (via lot_graines)"
    - "1:N — Récolte (via recolte.groupe)"
    - "1:N — Tâche (via tache.cible_groupe)"
```

### Mouvement

```yaml
Mouvement:
  description: Changement d'emplacement d'un plant (repiquage ou déplacement entre plateaux), avec date.
  champs:
    - nom: plant
      type: référence (Plant)
      obligatoire: oui
      description: Plant déplacé.
    - nom: date
      type: date
      obligatoire: oui
      description: Date du mouvement.
    - nom: emplacement_origine
      type: référence (Emplacement)
      obligatoire: oui
      description: Emplacement de départ.
    - nom: emplacement_destination
      type: référence (Emplacement)
      obligatoire: oui
      description: Emplacement d'arrivée.
  relations:
    - "N:1 — Plant (via plant)"
    - "N:1 — Emplacement (via emplacement_origine)"
    - "N:1 — Emplacement (via emplacement_destination)"
```

## Listes contrôlées

### État du plant

- Valeurs : `semé`, `germé`, `en croissance`, `récoltable`, `en production de graines`, `arraché`
- Règles de transition : *semé* → *germé* (levée) ; *germé* → *en croissance* (repiquage à 4 feuilles pour un plant de plateau ; directement après germination pour un groupe) ; *en croissance* → *récoltable* (manuel) ; *en croissance* / *récoltable* → *en production de graines* (sélection) ; → *arraché* (fin de cycle). Un plant acheté démarre à *en croissance*. Après une récolte successive, le plant reste *récoltable*.

### Origine du plant

- Valeurs : `semis`, `achat`

## Résumé

| Entité | Nature | Relations principales |
|---|---|---|
| Plant | physique | N:1 Variété, Lot de graines, Fournisseur, Emplacement ; 1:N Mouvement, Récolte, Tâche |
| Origine du plant | structure | — |
| Historique d'état | structure | — |
| Groupe de plants | physique | N:1 Variété, Emplacement, Lot de graines ; 1:N Récolte, Tâche |
| Mouvement | physique | N:1 Plant, Emplacement (origine / destination) |
