# Plan d'implémentation — Modèle d'entités (`design/1-entité`)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Créer la documentation des entités des 8 domaines métier dans `design/1-entité/` (9 fichiers Markdown), selon le formalisme YAML validé dans la spec.

**Architecture:** Un fichier Markdown par domaine + un `README.md` de conventions. Chaque entité est un bloc YAML (champs, types conceptuels, obligatoire, relations), chaque fichier a une section *Listes contrôlées* et une table *Résumé*. Un script Python (PyYAML) vérifie le formalisme et les références croisées.

**Tech Stack:** Markdown + YAML, Python 3.13 + PyYAML 6.0.3 (disponibilité vérifiée).

## Global Constraints

- **Spec (source de vérité du modèle)** : `design/specs/2026-11-20-modele-entites-design.md`.
- **Contexte métier** : `design/0-contexte/` (surtout `02-domaines.md` et `01-terminologie.md`).
- **Tout en français** (entités, champs, descriptions).
- **Script de vérification** : `design/tools/verify-entites.py` (créé et testé).
  - Lancer : `python design/tools/verify-entites.py` (dossier par défaut : `design/1-entité`).
  - `--no-xref` : saute les vérifications croisées entre fichiers (références, listes, structures) — à utiliser pour la vérification incrémentale tâche par tâche (les références vers des entités de fichiers non encore écrits sont normales en cours de route).
  - Sans flag : vérification complète (à utiliser en task 10, quand les 9 fichiers existent).
  - Exit 0 = OK ; exit 1 = erreurs listées.
  - L'affichage des accents peut être altéré dans la console Windows : seul le code de sortie et le comptage font foi.
- **Schéma d'un bloc YAML** (obligatoire, une entité par bloc, clé de niveau 1 = nom de l'entité) :

```yaml
NomDeLEntite:
  statut: derive            # optionnel ; valeurs : physique (omis), derive, hors_v1, structure
  description: <1-2 phrases métier>
  champs:
    - nom: <champ>
      type: <type conceptuel>
      obligatoire: oui      # ou : non, ou : "oui (si <condition>)"
      derive: oui           # optionnel ; champ dérivé (non stocké, calculé)
      description: <texte non vide>
  relations:                # toujours présent ; liste vide [] si aucune
    - "1:N — EntitéCible (via champ)"
```

- **Vocabulaire des types** : `texte`, `texte libre`, `entier`, `decimal`, `date`, `datetime`, `booléen`, `liste (Nom)`, `référence (Entité)`, `structure (Nom)`, `liste de structures (Nom)`.
- **Notation des relations** : `"<cardinalité> — <Entité> (via <champ>)"`, cardinalité ∈ {`1:1`, `1:N`, `N:1`, `N:M`}.
- **Structure d'un fichier de domaine** (obligatoire, dans cet ordre) :
  1. `# Domaine <N> — <Nom>` + 1 phrase de description (prise dans `02-domaines.md`)
  2. `## Entités` — un `### <Entité>` + bloc YAML par entité
  3. `## Listes contrôlées` — un `### <Liste>` par liste, avec `- Valeurs : ...` et règles éventuelles
  4. `## Résumé` — table `| Entité | Nature | Relations principales |` (Nature ∈ physique / dérivé / hors v1 / structure)
- **Pas de dépôt git** → pas de commits.
- **Pas de placeholder** : chaque champ a une description non vide ; chaque liste contrôlée a ses valeurs.

## File Structure

| Fichier | Responsabilité |
|---|---|
| `design/1-entité/README.md` | Index des 8 domaines + conventions + structures partagées (Plage de mois, Plage de dates) |
| `design/1-entité/01-cultures-semences.md` | 7 entités : Culture, Variété, Lot de graines, Consommable de semis, Fournisseur, Emplacement adapté, Association symbiotique |
| `design/1-entité/02-emplacements.md` | 5 entités : Bac, Tour, Plateau de semis, Emplacement, Placement du plateau |
| `design/1-entité/03-plants.md` | 5 blocs : Plant, Origine du plant (structure), Historique d'état (structure), Groupe de plants, Mouvement + liste État du plant |
| `design/1-entité/04-recoltes.md` | 4 blocs : Récolte, Gaspillage, Motif de gaspillage, Rendement (hors v1) |
| `design/1-entité/05-taches.md` | 7 blocs : Tâche, Type de tâche, Distribution d'alimentation, Réglage, Apport de sels minéraux, Mesure d'eau, Rappel (dérivé) |
| `design/1-entité/06-planification.md` | 5 blocs : Plan de semis, Plan d'occupation, Instruction d'occupation (structure), Affectation (structure), Succession de cultures (dérivé) |
| `design/1-entité/07-tracabilite.md` | 3 blocs : Journal des opérations, Campagne, Indicateur (hors v1) |
| `design/1-entité/08-achat.md` | 1 entité : Achat à réaliser |

Ordre d'exécution imposé (références croisées) : README → 01 → 02 → 03 → 04 → 05 → 06 → 07 → 08.

---

### Task 1: README.md (conventions + structures partagées)

**Files:**
- Create: `design/1-entité/README.md`

**Interfaces:**
- Consumes: rien (premier fichier)
- Produces: les conventions utilisées par toutes les tâches suivantes ; les structures partagées `Plage de mois` et `Plage de dates` (référencées par les tâches 3 et 8)

- [ ] **Step 1: Écrire README.md**

Contenu :
- Titre `# Modèle d'entités — Serre aquaponique`
- `## Index` : table des 8 fichiers de domaine (fichier + entités qu'il contient)
- `## Conventions` : schéma du bloc YAML, vocabulaire des types, marquages `statut`, notation des relations, obligation conditionnelle, structure d'un fichier de domaine (copier depuis la section *Global Constraints* de ce plan)
- `## Structures partagées` : un `### <Structure>` + bloc YAML par structure :

```yaml
Plage de mois:
  statut: structure
  description: Plage de mois de l'année ; retour sur l'année possible (ex. oct.–mars).
  champs:
    - nom: debut_mois
      type: entier
      obligatoire: oui
      description: Mois de début (1-12).
    - nom: fin_mois
      type: entier
      obligatoire: oui
      description: Mois de fin (1-12) ; si fin < début, la plage retourne sur l'année.
  relations: []
```

```yaml
Plage de dates:
  statut: structure
  description: Plage de dates, bornes incluses.
  champs:
    - nom: date_debut
      type: date
      obligatoire: oui
      description: Date de début.
    - nom: date_fin
      type: date
      obligatoire: oui
      description: Date de fin.
  relations: []
```

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-entites.py --no-xref`
Expected: 8 avertissements « fichier manquant » + `OK — 2 entités/structures vérifiées dans 1 fichiers.` (exit 0)

---

### Task 2: 01-cultures-semences.md

**Files:**
- Create: `design/1-entité/01-cultures-semences.md`

**Interfaces:**
- Consumes: conventions du README (task 1), structure `Plage de mois` (task 1)
- Produces: Culture, Variété, Lot de graines, Consommable de semis, Fournisseur, Emplacement adapté, Association symbiotique (référencés par les tâches 4, 5, 6, 8, 9, 10)

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 1 — Cultures & Semences` + « Référentiel des plantes cultivées et gestion du stock des consommables de semis (graines, Easyplug, plateaux). »

Entités (champs : nom — type — obligatoire — description) :

1. **Culture**
   - `nom` — texte — oui — Nom de la culture (ex. « Laitue »).
   - `unite_recolte` — liste (Unité de récolte) — oui — Unité de récolte (g / kg / pièce), éditable.
    - relations : `1:N — Variété (via variete.culture)` ; `1:N — Emplacement adapté (via emplacement_adapte.culture)` ; `1:N — Association symbiotique (via association_symbiotique.culture_a)` ; `1:N — Association symbiotique (via association_symbiotique.culture_b)`
2. **Variété**
   - `nom` — texte — oui — Nom de la variété (ex. « Batavia »).
   - `culture` — référence (Culture) — oui — Culture dont la variété est un sous-type.
   - `periode_semis` — liste de structures (Plage de mois) — non — Période(s) de semis, retour sur l'année possible.
   - `periode_recolte` — liste de structures (Plage de mois) — non — Période(s) de récolte, retour sur l'année possible.
   - `temperature_germination_min` — decimal — non — Température minimale favorisant la germination (°C).
   - `temperature_germination_max` — decimal — non — Température maximale favorisant la germination (°C).
   - `eclairage_germination` — booléen — non — Éclairage recommandé pour la germination (oui/non).
   - `duree_germination_min` — entier — non — Durée minimale de germination (jours).
   - `duree_germination_max` — entier — non — Durée maximale de germination (jours).
    - relations : `N:1 — Culture (via culture)` ; `1:N — Gaspillage (via gaspillage.variete)`
3. **Lot de graines**
    - `variete` — référence (Variété) — oui — Variété du lot.
    - `type_semence` — liste (Type de semence) — oui — fertile | hybride F1.
    - `origine` — liste (Origine du lot) — oui — achat | production interne.
   - `fournisseur` — référence (Fournisseur) — oui (si origine = achat)
   - `reference_fournisseur` — texte — non — Référence fournisseur du produit.
   - `date_achat` — date — oui (si origine = achat)
   - `plant_production` — référence (Plant) — oui (si origine = production interne) — Plant de production de graines d'origine.
   - `date_recolte_graines` — date — oui (si origine = production interne)
   - `quantite_initiale` — decimal — oui — Quantité initiale du lot.
   - `unite` — liste (Unité de quantité de graines) — oui — graines | grammes.
   - `stock_restant` — decimal — oui — `derive: oui` — Quantité restante ; dérivé : quantité initiale − graines semées.
   - `taux_germination` — decimal — non — `derive: oui` — Taux de germination (%) ; dérivé : levées / semées.
   - relations : `N:1 — Variété (via variete)` ; `N:1 — Fournisseur (via fournisseur)` ; `N:1 — Plant (via plant_production)`
4. **Consommable de semis**
   - `type` — liste (Type de consommable) — oui — easyplug | plateau.
   - `stock` — entier — oui — Stock disponible ; pour *plateau*, dérivé du nombre de plateaux disponibles (domaine Emplacements).
   - `seuil_alerte` — entier — oui — Seuil sous lequel le réapprovisionnement est signalé.
   - `reapprovisionnement` — booléen — oui — `derive: oui` — Flag de réapprovisionnement ; vrai si stock < seuil d'alerte.
   - relations : `[]`
5. **Fournisseur**
   - `nom` — texte — oui — Nom du fournisseur (graines, plants).
   - relations : `1:N — Lot de graines (via lot_graines.fournisseur)` ; `1:N — Plant (via plant.fournisseur)` ; `1:N — Achat à réaliser (via achat.fournisseur)`
6. **Emplacement adapté**
   - `culture` — référence (Culture) — oui — Culture concernée.
   - `type_emplacement` — liste (Type d'emplacement adapté) — oui — godet | seau | zone de bac.
   - `preference` — entier — oui — Ordre de préférence (1 = plus adapté).
   - relations : `N:1 — Culture (via culture)`
7. **Association symbiotique**
   - `culture_a` — référence (Culture) — oui — Première culture de l'association.
   - `culture_b` — référence (Culture) — oui — Seconde culture de l'association.
   - `benefice` — texte — non — Bénéfice / effet (ex. « repousse les pucerons »).
   - relations : `N:1 — Culture (via culture_a)` ; `N:1 — Culture (via culture_b)`

Listes contrôlées (section `## Listes contrôlées`) :
- **Unité de récolte** — `g`, `kg`, `pièce` (éditable par culture)
- **Origine du lot** — `achat`, `production interne`
- **Type de semence** — `fertile`, `hybride F1`
- **Unité de quantité de graines** — `graines`, `grammes`
- **Type de consommable** — `easyplug`, `plateau`
- **Type d'emplacement adapté** — `godet`, `seau`, `zone de bac` (pas d'alvéole : support de semis, pas de croissance)

Résumé : table des 7 entités (toutes physiques).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-entites.py --no-xref`
Expected: 7 avertissements « fichier manquant » + `OK — 9 entités/structures vérifiées dans 2 fichiers.` (exit 0)

---

### Task 3: 02-emplacements.md

**Files:**
- Create: `design/1-entité/02-emplacements.md`

**Interfaces:**
- Consumes: conventions du README (task 1)
- Produces: Bac, Tour, Plateau de semis, Emplacement, Placement du plateau (référencés par les tâches 5, 7, 8)

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 2 — Emplacements` + « Structure physique de la serre et occupation des emplacements. »

Entités :

1. **Bac**
   - `numero` — texte — oui — Numéro du bac (B1…B3).
   - relations : `1:N — Emplacement (via emplacement.bac)`
2. **Tour**
   - `numero` — texte — oui — Numéro de la tour (T1…T12).
   - relations : `1:N — Emplacement (via emplacement.tour)`
3. **Plateau de semis**
   - `numero` — texte — oui — Numéro du plateau (P1…P8), extensible ; numéro persistant en cas de remplacement.
   - `statut` — liste (Statut du plateau) — oui — `derive: oui` — occupé tant qu'une alvéole est occupée, disponible sinon.
    - relations : `1:N — Emplacement (via emplacement.plateau)` ; `1:N — Placement du plateau (via placement.plateau)`
4. **Emplacement**
   - `type` — liste (Type d'emplacement) — oui — godet | seau | alvéole | zone de bac.
   - `tour` — référence (Tour) — oui (si type = godet ou seau)
   - `bac` — référence (Bac) — oui (si type = zone de bac)
   - `plateau` — référence (Plateau de semis) — oui (si type = alvéole)
   - `position` — entier — oui (si type = godet ou alvéole) — godet : 1-9 ; alvéole : 1-24.
   - `nom` — texte — oui (si type = zone de bac) — Nom de la zone (découpage dynamique).
   - `ordre` — entier — oui (si type = zone de bac) — Ordre de la zone dans le bac.
   - Description de l'entité : conteneur de 0 à N plants ; capacité maximale : godet = 1, autres illimitées.
   - relations : `N:1 — Tour (via tour)` ; `N:1 — Bac (via bac)` ; `N:1 — Plateau de semis (via plateau)` ; `1:N — Plant (via plant.emplacement)` ; `1:N — Groupe de plants (via groupe.emplacement)` ; `1:N — Mouvement (via mouvement.emplacement_origine / emplacement_destination)`
5. **Placement du plateau**
    - `plateau` — référence (Plateau de semis) — oui — Plateau concerné.
    - `date` — date — oui — Date du placement ; un plateau a un historique de placements, le plus récent étant le placement courant.
    - `lieu` — liste (Lieu) — oui — serre | maison.
   - `exposition` — liste (Exposition) — oui — noir | lumière.
   - `statut` — liste (Statut de placement) — oui — suggéré | validé (suggéré par l'application, validé par l'utilisateur).
    - relations : `N:1 — Plateau de semis (via plateau)`

Listes contrôlées :
- **Type d'emplacement** — `godet`, `seau`, `alvéole`, `zone de bac`
- **Statut du plateau** — `occupé`, `disponible` (dérivé)
- **Lieu** — `serre`, `maison`
- **Exposition** — `noir`, `lumière`
- **Statut de placement** — `suggéré`, `validé`

Résumé : table des 5 entités (toutes physiques).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-entites.py --no-xref`
Expected: 6 avertissements + `OK — 14 entités/structures vérifiées dans 3 fichiers.` (exit 0)

---

### Task 4: 03-plants.md

**Files:**
- Create: `design/1-entité/03-plants.md`

**Interfaces:**
- Consumes: Variété, Lot de graines, Fournisseur (task 2) ; Emplacement (task 3)
- Produces: Plant, Origine du plant (structure), Groupe de plants, Mouvement (référencés par les tâches 5, 6, 7, 9, 10)

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 3 — Plants` + « Cycle de vie d'un plant, de sa création (semis ou achat) à son arrachage. »

Entités :

1. **Plant**
   - `variete` — référence (Variété) — oui
   - `origine` — liste (Origine du plant) — oui — semis | achat.
   - `lot_graines` — référence (Lot de graines) — oui (si origine = semis)
   - `date_semis` — date — oui (si origine = semis)
   - `fournisseur` — référence (Fournisseur) — oui (si origine = achat)
    - `reference_fournisseur` — texte — non
    - `date_achat` — date — oui (si origine = achat)
    - `emplacement` — référence (Emplacement) — oui — Emplacement courant.
    - `etat` — liste (État du plant) — oui
    - `historique_etat` — liste de structures (Historique d'état) — oui — Séquence des transitions d'état datées.
    - `production_graines` — booléen — oui — Flag plant de production de graines (défaut : non).
   - `date_cible_germination` — date — non
   - `date_cible_recolte` — date — non
   - `date_arrachage` — date — oui (si état = arraché)
   - Description : suivi individuel (semis en plateau, achat) ; un plant par plug au semis, scindé en cas de germination multiple ; un plant acheté démarre à l'état *en croissance*.
   - relations : `N:1 — Variété (via variete)` ; `N:1 — Lot de graines (via lot_graines)` ; `N:1 — Fournisseur (via fournisseur)` ; `N:1 — Emplacement (via emplacement)` ; `1:N — Mouvement (via mouvement.plant)` ; `1:N — Récolte (via recolte.plant)` ; `1:N — Tâche (via tache.cible_plant)`
2. **Origine du plant** — `statut: structure`
   - Description : mode d'acquisition du plant, discriminé par `Plant.origine` ; champs matérialisés à plat sur Plant.
   - `origine` — liste (Origine du plant) — oui — semis | achat.
   - `lot_graines` — référence (Lot de graines) — oui (si origine = semis)
   - `fournisseur` — référence (Fournisseur) — oui (si origine = achat)
   - `reference_fournisseur` — texte — non
   - `date_achat` — date — oui (si origine = achat)
    - relations : `[]`
 3. **Historique d'état** — `statut: structure`
    - Description : transition d'état du plant (ou du groupe) avec sa date ; séquence des états parcourus.
    - `etat` — liste (État du plant) — oui — État atteint lors de la transition.
    - `date` — date — oui — Date de la transition.
    - relations : `[]`
 4. **Groupe de plants**
   - `variete` — référence (Variété) — oui
   - `emplacement` — référence (Emplacement) — oui — Zone de bac ou seau (semis direct).
   - `lot_graines` — référence (Lot de graines) — oui
   - `nombre_graines` — entier — oui — Nombre de graines approximatif.
   - `date_semis` — date — oui
    - `etat` — liste (État du plant) — oui — Pas de repiquage : *germé* → *en croissance* directement.
    - `historique_etat` — liste de structures (Historique d'état) — oui — Séquence des transitions d'état datées.
    - `date_cible_germination` — date — non
   - `date_cible_recolte` — date — non
   - `date_arrachage` — date — oui (si état = arraché)
   - Description : ensemble de plants issus d'un semis direct, suivi par groupe ; arraché en bloc en fin de cycle ; un emplacement peut accueillir plusieurs groupes successifs (historique conservé).
    - relations : `N:1 — Variété (via variete)` ; `N:1 — Emplacement (via emplacement)` ; `N:1 — Lot de graines (via lot_graines)` ; `1:N — Récolte (via recolte.groupe)` ; `1:N — Tâche (via tache.cible_groupe)`
 5. **Mouvement**
   - `plant` — référence (Plant) — oui
   - `date` — date — oui
   - `emplacement_origine` — référence (Emplacement) — oui
   - `emplacement_destination` — référence (Emplacement) — oui
   - relations : `N:1 — Plant (via plant)` ; `N:1 — Emplacement (via emplacement_origine)` ; `N:1 — Emplacement (via emplacement_destination)`

Listes contrôlées :
- **État du plant** — `semé`, `germé`, `en croissance`, `récoltable`, `en production de graines`, `arraché`
  - Règles de transition : *semé* → *germé* (levée) ; *germé* → *en croissance* (repiquage à 4 feuilles pour un plant de plateau ; directement après germination pour un groupe) ; *en croissance* → *récoltable* (manuel) ; *en croissance* / *récoltable* → *en production de graines* (sélection) ; → *arraché* (fin de cycle). Un plant acheté démarre à *en croissance*. Après une récolte successive, le plant reste *récoltable*.
- **Origine du plant** — `semis`, `achat`

Résumé : table des 5 blocs (Plant, Groupe de plants, Mouvement physiques ; Origine du plant, Historique d'état structures).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-entites.py --no-xref`
Expected: 5 avertissements + `OK — 19 entités/structures vérifiées dans 4 fichiers.` (exit 0)

---

### Task 5: 04-recoltes.md

**Files:**
- Create: `design/1-entité/04-recoltes.md`

**Interfaces:**
- Consumes: Plant, Groupe de plants (task 4) ; Culture (task 2)
- Produces: Récolte, Gaspillage, Motif de gaspillage, Rendement (hors v1)

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 4 — Récoltes` + « Prélèvements sur les plants et suivi post-récolte. »

Entités :

1. **Récolte**
   - `plant` — référence (Plant) — oui (si non groupe)
   - `groupe` — référence (Groupe de plants) — oui (si non plant)
   - `date` — date — oui
   - `quantite` — decimal — oui — Dans l'unité de récolte de la culture.
   - `type` — liste (Type de récolte) — oui — unique | successive.
   - relations : `N:1 — Plant (via plant)` ; `N:1 — Groupe de plants (via groupe)`
2. **Gaspillage**
   - `date` — date — oui
    - `variete` — référence (Variété) — oui
    - `quantite` — decimal — oui — Dans l'unité de récolte de la culture.
    - `motif` — référence (Motif de gaspillage) — oui
   - `plant` — référence (Plant) — non
    - relations : `N:1 — Variété (via variete)` ; `N:1 — Motif de gaspillage (via motif)` ; `N:1 — Plant (via plant)`
3. **Motif de gaspillage**
   - `nom` — texte — oui — Liste contrôlée éditable par l'utilisateur.
   - relations : `1:N — Gaspillage (via gaspillage.motif)`
 4. **Rendement** — `statut: hors_v1`
    - `variete` — référence (Variété) — oui
    - `quantite_totale` — decimal — oui — `derive: oui` — Somme des récoltes dans l'unité de récolte de la culture de la variété.
    - relations : `N:1 — Variété (via variete)`

Listes contrôlées :
- **Type de récolte** — `unique`, `successive`

Résumé : table des 4 blocs (Récolte, Gaspillage, Motif de gaspillage physiques ; Rendement hors v1).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-entites.py --no-xref`
Expected: 4 avertissements + `OK — 23 entités/structures vérifiées dans 5 fichiers.` (exit 0)

---

### Task 6: 05-taches.md

**Files:**
- Create: `design/1-entité/05-taches.md`

**Interfaces:**
- Consumes: Plant, Groupe de plants (task 4)
- Produces: Tâche, Type de tâche, Distribution d'alimentation, Réglage, Apport de sels minéraux, Mesure d'eau, Rappel (dérivé)

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 5 — Tâches` + « Actions à réaliser sur les plants et sur le système, avec rappels. »

Entités :

1. **Tâche**
   - `type` — référence (Type de tâche) — oui
   - `cible` — liste (Cible de tâche) — oui — plant | groupe | système.
   - `cible_plant` — référence (Plant) — oui (si cible = plant)
   - `cible_groupe` — référence (Groupe de plants) — oui (si cible = groupe)
   - `date_prevue` — date — oui
   - `statut` — liste (Statut de tâche) — oui — à faire | faite | annulée.
   - `date_realisation` — date — oui (si statut = faite)
   - `observations` — texte libre — non
   - `recurrente` — booléen — oui — Défaut : non.
   - `frequence` — texte libre — oui (si recurrente = oui) — Fréquence libre par tâche (ex. « toutes les 2 semaines », « saisonnière : 2 sem. mars–oct. »).
   - `prochaine_echeance` — date — oui — `derive: oui` — Prochaine échéance d'une tâche récurrente.
   - relations : `N:1 — Type de tâche (via type)` ; `N:1 — Plant (via cible_plant)` ; `N:1 — Groupe de plants (via cible_groupe)`
2. **Type de tâche**
   - `nom` — texte — oui — Liste contrôlée éditable par l'utilisateur.
   - relations : `1:N — Tâche (via tache.type)`
3. **Distribution d'alimentation**
   - `date` — date — oui
   - `quantite_chargee` — decimal — oui — Grammes chargés dans le distributeur.
   - `quantite_distribuee` — decimal — non — Grammes distribués effectivement.
   - `reglage` — référence (Réglage) — non — Valeur paramétrée en vigueur au moment de la distribution.
   - relations : `N:1 — Réglage (via reglage)`
4. **Réglage**
   - `date` — date — oui
   - `valeur` — decimal — oui — Quantité de distribution paramétrée sur le distributeur (grammes).
   - Description : historique des réglages du distributeur automatique.
   - relations : `1:N — Distribution d'alimentation (via distribution.reglage)`
5. **Apport de sels minéraux**
   - `date` — date — oui
   - `quantite_k` — decimal — oui — Grammes réellement versés (sulfate de potassium).
   - `quantite_mg` — decimal — oui — Grammes réellement versés (sulfate de magnésium).
   - `quantite_fe` — decimal — oui — Grammes réellement versés (chélate de fer).
   - Description : liste des sels fixe (K, Mg, Fe) ; apport manuel et ajustable ; fréquence saisonnière (2 sem. mars–oct., 4 sem. oct.–mars).
   - relations : `[]`
6. **Mesure d'eau**
   - `date` — date — oui
   - `parametre` — liste (Paramètre d'eau) — oui — NO3 | pH | température | KH | NO2.
   - `valeur` — decimal — oui
   - `type_test` — liste (Type de test) — oui — bandelette | goutte | numérique.
   - Description : un enregistrement par paramètre ; les fréquences de mesure peuvent différer par paramètre.
   - relations : `[]`
7. **Rappel** — `statut: derive`
   - `tache` — référence (Tâche) — oui — Tâche dont l'échéance déclenche le rappel.
   - `echeance` — date — oui — Date d'échéance.
   - `en_retard` — booléen — oui — `derive: oui` — Vrai si l'échéance est dépassée.
   - Description : vue in-app « tâches du jour / en retard » (pas de notification externe).
   - relations : `N:1 — Tâche (via tache)`

Listes contrôlées :
- **Statut de tâche** — `à faire`, `faite`, `annulée`
- **Cible de tâche** — `plant`, `groupe`, `système`
- **Paramètre d'eau** — `NO3`, `pH`, `température`, `KH`, `NO2`
- **Type de test** — `bandelette`, `goutte`, `numérique`

Résumé : table des 7 blocs (6 physiques + Rappel dérivé).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-entites.py --no-xref`
Expected: 3 avertissements + `OK — 30 entités/structures vérifiées dans 6 fichiers.` (exit 0)

---

### Task 7: 06-planification.md

**Files:**
- Create: `design/1-entité/06-planification.md`

**Interfaces:**
- Consumes: Variété (task 2) ; Plateau de semis, Emplacement (task 3) ; structure `Plage de dates` (task 1)
- Produces: Plan de semis, Plan d'occupation, Instruction d'occupation (structure), Affectation (structure), Succession de cultures (dérivé) ; Plan de semis référencé par la task 10

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 6 — Planification` + « Anticipation des semis et des récoltes pour optimiser l'utilisation des emplacements. »

Entités :

1. **Plan de semis**
   - `variete` — référence (Variété) — oui
   - `date_prevue` — date — oui
   - `mode` — liste (Mode de semis) — oui — plateau | direct.
   - `plateau_cible` — référence (Plateau de semis) — oui (si mode = plateau)
   - `emplacement_cible` — référence (Emplacement) — oui (si mode = direct) — Zone de bac ou seau.
   - `quantite` — entier — oui — Nombre de plants (plateau) ou nombre de graines approximatif (direct).
   - `date_cible_germination` — date — non
   - `date_cible_recolte` — date — non
   - `statut` — liste (Statut de plan de semis) — oui — planifié | réalisé | annulé.
   - relations : `N:1 — Variété (via variete)` ; `N:1 — Plateau de semis (via plateau_cible)` ; `N:1 — Emplacement (via emplacement_cible)` ; `1:N — Achat à réaliser (via achat.plan_semis)`
2. **Plan d'occupation**
   - `date_creation` — date — oui
   - `instructions_texte` — texte libre — non — Orientations générales de l'utilisateur.
   - `statut_validation` — liste (Statut de validation) — oui — en attente | validé | rejeté.
   - `date_validation` — date — oui (si statut_validation = validé ou rejeté)
   - `instructions` — liste de structures (Instruction d'occupation) — oui — Contraintes structurées par variété.
   - `affectations` — liste de structures (Affectation) — oui — Plan calculé par l'IA (affectations emplacement / variété / période).
   - relations : `1:N — Instruction d'occupation (via instructions)` ; `1:N — Affectation (via affectations)`
3. **Instruction d'occupation** — `statut: structure`
   - `variete` — référence (Variété) — oui
   - `emplacement_impose` — référence (Emplacement) — non
   - `quantite_cible` — entier — oui
   - `periode` — structure (Plage de dates) — oui
   - relations : `N:1 — Variété (via variete)` ; `N:1 — Emplacement (via emplacement_impose)`
4. **Affectation** — `statut: structure`
   - `variete` — référence (Variété) — oui
   - `emplacement` — référence (Emplacement) — oui
   - `periode` — structure (Plage de dates) — oui
   - relations : `N:1 — Variété (via variete)` ; `N:1 — Emplacement (via emplacement)`
5. **Succession de cultures** — `statut: derive`
   - `emplacement` — référence (Emplacement) — oui
   - `enchainement` — texte — oui — `derive: oui` — Enchaînement des cultures dans l'emplacement avec périodes (ex. « Laitue (mars–juin) → Tomate (juillet–oct.) »).
   - Description : dérivée de l'historique d'occupation (pas d'entité dédiée).
   - relations : `N:1 — Emplacement (via emplacement)`

Note de fin de section *Entités* : « Date cible — pas d'entité autonome : champs `date_cible_germination` / `date_cible_recolte` du Plan de semis, du Plant et du Groupe de plants. »

Listes contrôlées :
- **Mode de semis** — `plateau`, `direct`
- **Statut de plan de semis** — `planifié`, `réalisé`, `annulé`
- **Statut de validation** — `en attente`, `validé`, `rejeté`

Résumé : table des 5 blocs (Plan de semis, Plan d'occupation physiques ; Instruction d'occupation, Affectation structures ; Succession de cultures dérivé).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-entites.py --no-xref`
Expected: 2 avertissements + `OK — 35 entités/structures vérifiées dans 7 fichiers.` (exit 0)

---

### Task 8: 07-tracabilite.md

**Files:**
- Create: `design/1-entité/07-tracabilite.md`

**Interfaces:**
- Consumes: rien de nouveau (domaine transversal)
- Produces: Journal des opérations, Campagne, Indicateur (hors v1)

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 7 — Traçabilité & Amélioration continue` + « Domaine transversal : trace toutes les opérations et leurs résultats dans le temps, pour une analyse d'année en année. »

Entités :

1. **Journal des opérations**
   - `date` — date — oui
   - `type_operation` — liste (Type d'opération) — oui
   - `details` — texte — non
   - `resultat` — texte — non
   - `operation_source` — texte — non — Référence à l'opération d'origine (ex. « Mouvement du 12/03 ») ; vide si note libre. Lien polymorphe (semis, repiquage, récolte, arrachage, maintenance, production de graines…).
   - Description : table physique unique enregistrant à la fois les opérations (dérivées automatiquement) et les notes / observations libres datées.
   - relations : `[]`
2. **Campagne**
   - `nom` — texte — oui — Ex. « 2026 ».
   - `date_debut` — date — oui — Défaut : 1er janvier.
   - `date_fin` — date — oui — Défaut : 31 décembre.
   - Description : regroupement pour l'analyse, bornes de dates libres ; chaque opération est rattachée à la campagne dont l'intervalle contient sa date.
   - relations : `[]`
3. **Indicateur** — `statut: hors_v1`
   - `campagne` — référence (Campagne) — oui
   - `nom` — texte — oui — Ex. « rendement par culture », « taux de gaspillage ».
   - `valeur` — decimal — oui
   - relations : `N:1 — Campagne (via campagne)`

Listes contrôlées :
- **Type d'opération** — `semis`, `germination`, `repiquage`, `récolte`, `arrachage`, `production de graines`, `achat`, `maintenance`, `distribution d'alimentation`, `apport de sels minéraux`, `mesure d'eau`, `note libre`

Résumé : table des 3 blocs (Journal des opérations, Campagne physiques ; Indicateur hors v1).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-entites.py --no-xref`
Expected: 1 avertissement + `OK — 38 entités/structures vérifiées dans 8 fichiers.` (exit 0)

---

### Task 9: 08-achat.md

**Files:**
- Create: `design/1-entité/08-achat.md`

**Interfaces:**
- Consumes: Variété, Fournisseur, Lot de graines (task 2) ; Plan de semis (task 7)
- Produces: Achat à réaliser (aucune référence entrante)

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 8 — Achat` + « Suivi des achats de plants et de graines à réaliser, dérivés de la planification ou saisis manuellement. »

Entités :

1. **Achat à réaliser**
   - `type` — liste (Type d'achat) — oui — plant | graine.
   - `variete` — référence (Variété) — oui
   - `quantite` — decimal — oui
   - `unite` — liste (Unité d'achat) — oui — graines | grammes | plants.
   - `date_cible` — date — oui — Date cible d'achat.
   - `origine` — liste (Origine de l'achat) — oui — planification | manuel.
   - `plan_semis` — référence (Plan de semis) — oui (si origine = planification)
   - `statut` — liste (Statut d'achat) — oui — à acheter | acheté.
   - `fournisseur` — référence (Fournisseur) — oui (si statut = acheté)
    - `reference_fournisseur` — texte — non
   - `date_achat` — date — oui (si statut = acheté)
   - `lot_cree` — référence (Lot de graines) — oui (si type = graine et statut = acheté) — Un nouveau lot est créé à chaque achat.
   - Description : à l'achat d'une graine, crée un nouveau Lot de graines ; à l'achat d'un plant, crée les plants (domaine Plants).
   - relations : `N:1 — Variété (via variete)` ; `N:1 — Plan de semis (via plan_semis)` ; `N:1 — Fournisseur (via fournisseur)` ; `1:1 — Lot de graines (via lot_cree)` ; `1:N — Plant (via création à l'achat)`

Listes contrôlées :
- **Type d'achat** — `plant`, `graine`
- **Unité d'achat** — `graines`, `grammes`, `plants`
- **Origine de l'achat** — `planification`, `manuel`
- **Statut d'achat** — `à acheter`, `acheté`

Résumé : table de l'entité (physique).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-entites.py --no-xref`
Expected: `OK — 39 entités/structures vérifiées dans 9 fichiers.` (exit 0, aucun avertissement)

---

### Task 10: Vérification finale et couverture spec

**Files:**
- Modify: aucun (contrôle uniquement)

**Interfaces:**
- Consumes: les 9 fichiers des tâches 1-9
- Produces: confirmation que le livrable est complet et conforme

- [ ] **Step 1: Vérification formelle complète**

Run: `python design/tools/verify-entites.py`
Expected: `OK — 39 entités/structures vérifiées dans 9 fichiers.` (exit 0, aucun avertissement)

- [ ] **Step 2: Contrôle de couverture spec**

Vérifier manuellement, en croisant `design/specs/2026-11-20-modele-entites-design.md` :
1. Les 39 blocs YAML correspondent à l'inventaire de la spec (section 5) : 8 (01) + 5 (02) + 4 (03) + 4 (04) + 7 (05) + 5 (06) + 3 (07) + 1 (08) + 2 structures partagées (README).
2. Chaque marquage `statut` correspond à la spec : dérivés = stock restant, taux de germination, réapprovisionnement, statut du plateau, prochaine échéance, en_retard, enchainement, quantite_totale ; hors v1 = Rendement, Indicateur ; structures = Origine du plant, Instruction d'occupation, Affectation, Plage de mois, Plage de dates.
3. Chaque fichier de domaine a ses 4 sections (`## Entités`, `## Listes contrôlées`, `## Résumé`) et sa table de résumé complète.
4. Les 10 décisions de modélisation de la spec (section 6) sont respectées (surtout : Emplacement adapté en entité, unité de récolte sur Culture, plan d'occupation avec 2 structures, journal en table unique).

- [ ] **Step 3: Corriger les écarts éventuels**

Pour chaque écart trouvé : corriger le fichier concerné, relancer `python design/tools/verify-entites.py` (exit 0 attendu).
