# Domaine 5 — Tâches

Actions à réaliser sur les plants et sur le système, avec rappels.

## Entités

### Tâche

```yaml
Tâche:
  description: "Action à réaliser sur un plant, un groupe de plants ou sur le système aquaponique (culture ou maintenance), avec type, cible, date prévue et statut ; les tâches récurrentes portent une fréquence libre."
  champs:
    - nom: type
      type: référence (Type de tâche)
      obligatoire: oui
      description: Type de la tâche (liste contrôlée éditable par l'utilisateur).
    - nom: cible
      type: liste (Cible de tâche)
      obligatoire: oui
      description: "Cible de l'action : plant, groupe de plants ou système."
    - nom: cible_plant
      type: référence (Plant)
      obligatoire: "oui (si cible = plant)"
      description: Plant visé par la tâche.
    - nom: cible_groupe
      type: référence (Groupe de plants)
      obligatoire: "oui (si cible = groupe)"
      description: Groupe de plants visé par la tâche.
    - nom: date_prevue
      type: date
      obligatoire: oui
      description: Date prévue de réalisation de la tâche.
    - nom: statut
      type: liste (Statut de tâche)
      obligatoire: oui
      description: Statut de la tâche (à faire, faite ou annulée).
    - nom: date_realisation
      type: date
      obligatoire: "oui (si statut = faite)"
      description: Date de réalisation effective de la tâche.
    - nom: observations
      type: texte libre
      obligatoire: non
      description: Observations libres sur la tâche.
    - nom: recurrente
      type: booléen
      obligatoire: oui
      description: "Flag tâche récurrente (défaut : non)."
    - nom: frequence
      type: texte libre
      obligatoire: "oui (si recurrente = oui)"
      description: "Fréquence libre de la tâche récurrente (ex. « toutes les 2 semaines », « saisonnière : 2 sem. mars–oct. »)."
    - nom: prochaine_echeance
      type: date
      obligatoire: oui
      derive: oui
      description: Prochaine échéance d'une tâche récurrente.
  relations:
    - "N:1 — Type de tâche (via type)"
    - "N:1 — Plant (via cible_plant)"
    - "N:1 — Groupe de plants (via cible_groupe)"
```

### Type de tâche

```yaml
Type de tâche:
  description: "Type de tâche ; liste contrôlée éditable par l'utilisateur."
  champs:
    - nom: nom
      type: texte
      obligatoire: oui
      description: Liste contrôlée éditable par l'utilisateur.
  relations:
    - "1:N — Tâche (via tache.type)"
```

### Distribution d'alimentation

```yaml
Distribution d'alimentation:
  description: "Distribution de granulés d'alimentation des poissons via le distributeur automatique : quantité chargée, quantité distribuée effective et valeur paramétrée en vigueur."
  champs:
    - nom: date
      type: date
      obligatoire: oui
      description: Date de la distribution.
    - nom: quantite_chargee
      type: decimal
      obligatoire: oui
      description: Grammes chargés dans le distributeur.
    - nom: quantite_distribuee
      type: decimal
      obligatoire: non
      description: Grammes distribués effectivement.
    - nom: reglage
      type: référence (Réglage)
      obligatoire: non
      description: Valeur paramétrée en vigueur au moment de la distribution.
  relations:
    - "N:1 — Réglage (via reglage)"
```

### Réglage

```yaml
Réglage:
  description: Historique des réglages du distributeur automatique (date + valeur paramétrée).
  champs:
    - nom: date
      type: date
      obligatoire: oui
      description: Date du réglage.
    - nom: valeur
      type: decimal
      obligatoire: oui
      description: Quantité de distribution paramétrée sur le distributeur (grammes).
  relations:
    - "1:N — Distribution d'alimentation (via distribution.reglage)"
```

### Apport de sels minéraux

```yaml
Apport de sels minéraux:
  description: "Ajout manuel de sels minéraux (K, Mg, Fe) au bassin ; liste des sels fixe, quantités ajustables à chaque apport, fréquence saisonnière (2 sem. mars–oct., 4 sem. oct.–mars)."
  champs:
    - nom: date
      type: date
      obligatoire: oui
      description: Date de l'apport.
    - nom: quantite_k
      type: decimal
      obligatoire: oui
      description: Grammes réellement versés (sulfate de potassium).
    - nom: quantite_mg
      type: decimal
      obligatoire: oui
      description: Grammes réellement versés (sulfate de magnésium).
    - nom: quantite_fe
      type: decimal
      obligatoire: oui
      description: Grammes réellement versés (chélate de fer).
  relations: []
```

### Mesure d'eau

```yaml
Mesure d'eau:
  description: "Enregistrement d'un paramètre d'eau du bassin ; un enregistrement par paramètre, les fréquences de mesure pouvant différer par paramètre."
  champs:
    - nom: date
      type: date
      obligatoire: oui
      description: Date de la mesure.
    - nom: parametre
      type: liste (Paramètre d'eau)
      obligatoire: oui
      description: Paramètre d'eau mesuré (NO3, pH, température, KH, NO2).
    - nom: valeur
      type: decimal
      obligatoire: oui
      description: Valeur mesurée du paramètre.
    - nom: type_test
      type: liste (Type de test)
      obligatoire: oui
      description: Type de test utilisé pour la mesure (bandelette, goutte ou numérique).
  relations: []
```

### Valeur cible de paramètre d'eau

```yaml
Valeur cible de paramètre d'eau:
  description: "Valeur cible d'un paramètre d'eau du bassin (NO3, pH, température, KH, NO2) ; référentiel éditable, cibles par défaut issues du calendrier d'entretien ; chaque mesure est comparée à sa cible (signal d'alerte hors-plage)."
  champs:
    - nom: parametre
      type: liste (Paramètre d'eau)
      obligatoire: oui
      description: Paramètre d'eau concerné (NO3, pH, température, KH, NO2).
    - nom: valeur_min
      type: decimal
      obligatoire: non
      description: "Borne basse de la cible (ex. NO3 25 mg/L) ; vide si pas de borne basse."
    - nom: valeur_max
      type: decimal
      obligatoire: non
      description: "Borne haute de la cible (ex. NO3 100 mg/L) ; vide si pas de borne haute."
    - nom: unite
      type: texte
      obligatoire: non
      description: Unité de mesure (mg/L, °C, etc.).
  relations: []
```

### Rappel

```yaml
Rappel:
  statut: derive
  description: "Vue in-app « tâches du jour / en retard » (pas de notification externe) ; vue dérivée de l'échéance de la tâche."
  champs:
    - nom: tache
      type: référence (Tâche)
      obligatoire: oui
      description: Tâche dont l'échéance déclenche le rappel.
    - nom: echeance
      type: date
      obligatoire: oui
      description: Date d'échéance.
    - nom: en_retard
      type: booléen
      obligatoire: oui
      derive: oui
      description: Vrai si l'échéance est dépassée.
  relations:
    - "N:1 — Tâche (via tache)"
```

## Listes contrôlées

### Statut de tâche

- Valeurs : `à faire`, `faite`, `annulée`
- *à faire* → *faite* (avec `date_realisation`) ou *annulée*.

### Cible de tâche

- Valeurs : `plant`, `groupe`, `système`
- *plant* → `cible_plant` ; *groupe* → `cible_groupe` ; *système* → aucune cible plant/groupe.

### Paramètre d'eau

- Valeurs : `NO3`, `pH`, `température`, `KH`, `NO2`
- Cibles (bassin Passion, 800 L) : NO3 25 – 100 mg/L ; pH 6,5 – 7 ; température < 30 °C ; KH > 60 mg/L ; NO2 = 0 mg/L.

### Type de test

- Valeurs : `bandelette`, `goutte`, `numérique`

## Résumé

| Entité | Nature | Relations principales |
|---|---|---|
| Tâche | physique | N:1 Type de tâche, Plant, Groupe de plants |
| Type de tâche | physique | 1:N Tâche |
| Distribution d'alimentation | physique | N:1 Réglage |
| Réglage | physique | 1:N Distribution d'alimentation |
| Apport de sels minéraux | physique | — |
| Mesure d'eau | physique | — |
| Valeur cible de paramètre d'eau | physique | — |
| Rappel | dérivé | N:1 Tâche |
